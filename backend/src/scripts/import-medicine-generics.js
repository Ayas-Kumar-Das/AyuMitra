// Builds one patient-friendly record per generic medicine (one active-ingredient combination)
// and loads it into Neon for the Medicines page and AyuTann chat.
//
// Inputs (raw files stay outside Git):
//   --az <csv>       Extensive A–Z Medicines Dataset of India (brands, ingredients, uses,
//                    side effects, classes, habit-forming flag)
//   --netmeds <csv>  "Medicine Dataset" scraped from Netmeds product pages (directions, food
//                    timing, warnings, how it works; its image links are blocked off-site)
//   Product images already stored in public.indian_medicines.image_url (1mg images from the
//   dmedhi/indian-medicines dataset) are reused by brand name.
//
// Output tables (replaced in one transaction; public.indian_medicines is never modified):
//   public.medicine_generics       one row per generic key
//   public.medicine_search_lookup  brand and generic names that point to a generic key
//
// Safety rules applied while building:
//   - No dose amounts, counts, schedules or maximum doses are kept from directions text.
//   - Food timing is stored only when product directions say it and most products agree.
//   - "Rx required" from Netmeds is not used: it is set on almost every product, including
//     common over-the-counter medicines, so it is not reliable.
//
// Usage:
//   node --env-file=.env.local src/scripts/import-medicine-generics.js \
//     --az <A-Z csv> --netmeds <medicines csv> [--write] [--summary <file.json>]
// Without --write it only builds and prints counts.
import { createReadStream, writeFileSync } from 'node:fs';
import { parse } from 'csv-parse';
import pg from 'pg';
import {
  genericKey,
  genericIngredients,
  genericDisplayName,
  searchKey,
} from '../medicines/medicine-generic-key.js';

const args = Object.fromEntries(
  process.argv.slice(2).reduce((pairs, value, index, list) => {
    if (value.startsWith('--'))
      pairs.push([
        value.slice(2),
        list[index + 1]?.startsWith('--') ? true : (list[index + 1] ?? true),
      ]);
    return pairs;
  }, []),
);
if (!args.az || !args.netmeds) {
  console.error('Usage: --az <csv> --netmeds <csv> [--write] [--summary <file>]');
  process.exit(1);
}

async function readCsv(path, onRow) {
  const parser = createReadStream(path).pipe(
    parse({ columns: true, relax_quotes: true, relax_column_count: true, bom: true }),
  );
  for await (const row of parser) onRow(row);
}

// ---------- helpers ----------
const clean = (text) =>
  String(text ?? '')
    .replace(/�/g, "'")
    .replace(/\s+/g, ' ')
    .trim();
const count = (map, key, by = 1) => key && map.set(key, (map.get(key) ?? 0) + by);
const top = (map, limit) =>
  [...map.entries()]
    .sort((a, b) => b[1] - a[1])
    .slice(0, limit)
    .map(([key]) => key);
const capitalize = (text) => text.charAt(0).toUpperCase() + text.slice(1);

// Friendly category names for the catalog's therapeutic classes.
const categories = {
  'ANTI INFECTIVES': 'Infections',
  'PAIN ANALGESICS': 'Pain relief',
  RESPIRATORY: 'Cough, cold & breathing',
  'GASTRO INTESTINAL': 'Stomach & digestion',
  CARDIAC: 'Heart & blood pressure',
  'ANTI DIABETIC': 'Diabetes',
  'NEURO CNS': 'Brain & nerves',
  DERMA: 'Skin',
  'VITAMINS MINERALS NUTRIENTS': 'Vitamins & supplements',
  HORMONES: 'Hormones',
  GYNAECOLOGICAL: "Women's health",
  OPHTHAL: 'Eye care',
  'OPHTHAL OTOLOGICALS': 'Eye & ear care',
  OTOLOGICALS: 'Ear care',
  UROLOGY: 'Kidney & urine',
  'ANTI MALARIALS': 'Malaria',
  'ANTI NEOPLASTICS': 'Cancer care',
  'BLOOD RELATED': 'Blood',
  'SEX STIMULANTS REJUVENATORS': 'Sexual health',
  VACCINES: 'Vaccines',
  'ANTI TB': 'Tuberculosis',
  'ANTI VIRALS': 'Viral infections',
  'ANTI FUNGALS': 'Fungal infections',
  'ANTI ALLERGY': 'Allergy',
};
const categoryName = (value) =>
  categories[value] ??
  (value ? value.toLowerCase().replace(/\b[a-z]/g, (letter) => letter.toUpperCase()) : null);

const formPattern =
  /\b(tablets?|capsules?|syrup|suspension|injection|infusion|cream|gel|ointment|drops?|spray|inhalers?|respules?|lotion|powder|sachets?|solution|soap|shampoo|patch|expectorant|granules|rotacaps?|lozenges?|mouthwash|paste|vial|kit|suppository|pessary|chewable|softgel)\b/i;
const formOf = (name) => {
  const form = name.match(formPattern)?.[1]?.toLowerCase().replace(/s$/, '');
  return form ? capitalize(form === 'drop' ? 'drops' : form) : null;
};
// Strength written the catalog way: "Paracetamol (650mg)" -> "650mg"; combos joined in key order.
function strengthOf(composition) {
  const parts = String(composition)
    .split(/\s*\+\s*/)
    .map((part) => ({
      key: genericKey(part),
      strength: part.match(/\(([^)]*\d[^)]*)\)/)?.[1]?.replace(/\s+/g, ''),
    }))
    .filter((part) => part.key && part.strength)
    .sort((a, b) => a.key.localeCompare(b.key));
  return parts.length ? parts.map((part) => part.strength).join(' + ') : null;
}
const firstNumber = (text) => Number(String(text).match(/\d+(?:\.\d+)?/)?.[0] ?? Infinity);

// ---------- Netmeds text sections ----------
const headingPattern =
  /(INTRODUCTION ABOUT [^a-z]*?(?=[A-Z][a-z])|USES OF [^a-z]*?(?=[A-Z][a-z]|\s{2})|HOW TO MANAGE SIDE EFFECTS|HOW [A-Z0-9][^a-z]*? WORKS|DIRECTIONS FOR USE|SIDE EFFECTS OF [^a-z]*?(?=[A-Z][a-z]|\s{2})|WARNING & PRECAUTIONS|Drug - Drug interaction|DRUG INTERACTIONS|SYNOPSIS|MORE INFORMATION|FAQS?\b|USEFUL DIAGNOSTIC TESTS|AUTHOR DETAILS|PRODUCT DETAILS|SAFETY ADVICE|DIET & LIFESTYLE)/g;
const sectionName = (heading) =>
  heading.startsWith('INTRODUCTION')
    ? 'intro'
    : heading.startsWith('USES OF')
      ? 'uses'
      : heading.startsWith('HOW TO MANAGE')
        ? 'manage'
        : heading.startsWith('HOW ')
          ? 'works'
          : heading.startsWith('DIRECTIONS')
            ? 'directions'
            : heading.startsWith('SIDE EFFECTS OF')
              ? 'sideEffects'
              : heading.startsWith('WARNING')
                ? 'warnings'
                : heading.toLowerCase().startsWith('drug')
                  ? 'interactions'
                  : heading.startsWith('FAQ')
                    ? 'faq'
                    : 'other';
function sections(content) {
  const found = [...content.matchAll(headingPattern)];
  const result = {};
  found.forEach((match, index) => {
    const name = sectionName(match[0]);
    const text = content.slice(
      match.index + match[0].length,
      found[index + 1]?.index ?? content.length,
    );
    if (!result[name]) result[name] = clean(text);
  });
  return result;
}

const warningHeads = [
  ['PREGNANCY', 'pregnancy'],
  ['BREASTFEEDING', 'breastfeeding'],
  ['DRIVING AND USING MACHINES', 'driving'],
  ['ALCOHOL', 'alcohol'],
  ['KIDNEY', 'kidney'],
  ['LIVER', 'liver'],
  ['HEART DISEASE', 'heart'],
  ['USE IN PEDIATRICS', 'children'],
  ['USE IN GERIATRICS', 'elderly'],
];
const verdicts = [
  ['safe if prescribed', 'Safe if prescribed'],
  ['use with caution', 'Use with caution'],
  ['consult your doctor', 'Ask your doctor'],
  ['contraindicated', 'Not to be used'],
  ['not recommended', 'Not recommended'],
  ['unsafe', 'Unsafe'],
  ['probably safe', 'Probably safe'],
  ['safe', 'Safe'],
  ['caution', 'Use with caution'],
];
// Sentences that carry a dose, amount, count, schedule or limit are never kept.
const doseLike =
  /\d|\bdos(?:e|es|age|ing)\b|\b(?:once|twice|thrice|times?|daily|every|hourly|hours?|maximum|exceed|overdos\w*|missed|forget|tablespoon|teaspoon|kg)\b/i;
const sentencesOf = (text) =>
  clean(text)
    .split(/(?<=[a-z0-9)]{2}[.!?])\s+(?=[A-Z])/)
    .map((sentence) => sentence.trim())
    .filter(Boolean);

function warningsOf(text) {
  const result = {};
  const heads = warningHeads
    .map(([head, key]) => ({ key, index: text.indexOf(head), head }))
    .filter((item) => item.index >= 0)
    .sort((a, b) => a.index - b.index);
  heads.forEach((item, index) => {
    const body = clean(
      text
        .slice(item.index + item.head.length, heads[index + 1]?.index ?? text.length)
        .replace(/OTHERS.*$/s, ''),
    );
    const verdict = verdicts.find(([word]) => body.toLowerCase().startsWith(word));
    if (!verdict) return;
    const note = sentencesOf(body.slice(verdict[0].length)).find(
      (sentence) => !doseLike.test(sentence) && sentence.length >= 25 && sentence.length <= 260,
    );
    result[item.key] = { verdict: verdict[1], ...(note ? { note } : {}) };
  });
  return result;
}

function foodOf(text) {
  const lower = text.toLowerCase();
  if (/with or without (?:food|meals?)/.test(lower)) return 'with or without food';
  if (/empty stomach|before (?:food|meals?|breakfast|eating)/.test(lower)) return 'before food';
  if (/after (?:food|meals?|a meal|eating)/.test(lower)) return 'after food';
  if (/with (?:food|meals?|a meal|milk)/.test(lower)) return 'with food';
  return null;
}
const foodNotes = {
  'with or without food': 'Can usually be taken with or without food.',
  'before food': 'Usually taken on an empty stomach, before food.',
  'after food': 'Usually taken after food.',
  'with food': 'Usually taken with food.',
};

// ---------- build ----------
const generics = new Map();
const getGeneric = (key) => {
  if (!generics.has(key))
    generics.set(key, {
      key,
      ingredients: key.split('+'),
      classes: new Map(),
      uses: new Map(),
      netmedsUses: new Map(),
      sideEffects: new Map(),
      strengths: new Map(),
      forms: new Map(),
      habit: 0,
      rows: 0,
      brands: new Map(),
      directions: new Map(),
      food: new Map(),
      foodProducts: 0,
      works: new Map(),
      serious: new Map(),
      warnings: new Map(),
      netmeds: 0,
      images: [],
    });
  return generics.get(key);
};
const addBrand = (generic, name, details) => {
  const id = searchKey(name);
  if (!id) return;
  const existing = generic.brands.get(id);
  generic.brands.set(id, {
    ...details,
    ...existing,
    name: existing?.name ?? name,
    image: existing?.image ?? details.image,
    listed: existing?.listed || details.listed,
  });
};

console.log('Reading the A–Z catalog…');
let azRows = 0;
// The A–Z file lists the best-selling products first within each starting letter, so the
// position inside that letter is a usable popularity rank for brands.
const letterPosition = new Map();
await readCsv(args.az, (row) => {
  if (row.Is_discontinued === 'True') return;
  const composition = [row.short_composition1, row.short_composition2]
    .map((part) => clean(part))
    .filter(Boolean)
    .join(' + ');
  const key = genericKey(composition);
  if (!key) return;
  azRows++;
  const letter = clean(row.name).charAt(0).toUpperCase();
  letterPosition.set(letter, (letterPosition.get(letter) ?? 0) + 1);
  const generic = getGeneric(key);
  generic.rows++;
  count(generic.classes, clean(row['Therapeutic Class']));
  for (const use of ['use0', 'use1', 'use2', 'use3', 'use4'].map((name) => clean(row[name]))) {
    if (!use) continue;
    count(
      generic.uses,
      capitalize(use.replace(/^treatment (?:and prevention )?of /i, '').replace(/\s+/g, ' ')),
    );
  }
  for (const effect of clean(row.Consolidated_Side_Effects).split(/\s*,\s*/))
    if (effect && effect.length <= 80 && !/^no\b|not known|^none/i.test(effect))
      count(generic.sideEffects, capitalize(effect));
  const strength = strengthOf(composition);
  if (strength) count(generic.strengths, strength + '|' + (formOf(row.name) ?? ''));
  count(generic.forms, formOf(row.name));
  if (/^yes$/i.test(row['Habit Forming'])) generic.habit++;
  addBrand(generic, clean(row.name), {
    rank: letterPosition.get(letter),
    strength: strengthOf(composition),
    form: formOf(row.name),
    maker: clean(row.manufacturer_name) || null,
  });
});

console.log('Reading the Netmeds dataset…');
let netmedsRows = 0;
await readCsv(args.netmeds, (row) => {
  const genericText = clean(row.generic_name)
    .replace(/^generic name\s*/i, '')
    .replace(/also known as.*$/i, '');
  const key = genericKey(genericText);
  if (!key) return;
  netmedsRows++;
  const generic = getGeneric(key);
  generic.netmeds++;
  const productName = clean(row.med_name).replace(/\s+\d+\s*'?s$/i, '');
  const brandWord = productName.split(' ')[0];
  const nameMention = new RegExp(
    '\\b' +
      brandWord.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') +
      "(?:[\\s-]+[A-Za-z0-9%.']+){0,4}?\\s+(?:tablets?|capsules?|syrup|suspension|injection|cream|gel|ointment|drops?|spray|solution|lotion|powder)\\b|\\b" +
      brandWord.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') +
      '\\b',
    'gi',
  );
  const neutral = (text) =>
    text.replace(nameMention, 'this medicine').replace(/^this medicine/, 'This medicine');
  // Netmeds blocks its images on other websites, so only 1mg catalog images are stored.
  const image = null;
  addBrand(generic, productName, { form: formOf(productName), image, listed: true });
  if (image) generic.images.push(image);
  const parts = sections(row.drug_content ?? '');
  if (parts.uses)
    for (const use of parts.uses.split(/\s{2,}|;|•/).map(clean))
      if (use.length >= 4 && use.length <= 60 && !/\d/.test(use))
        count(generic.netmedsUses, capitalize(neutral(use)));
  if (parts.works) {
    const first = sentencesOf(neutral(parts.works))[0];
    if (first && first.length <= 300) count(generic.works, first);
  }
  if (parts.directions) {
    for (const sentence of sentencesOf(neutral(parts.directions)))
      if (
        !sentence.endsWith('?') &&
        !doseLike.test(sentence) &&
        sentence.length >= 15 &&
        sentence.length <= 180 &&
        !/doctor will decide|as advised|as prescribed|as directed|consult|recommended/i.test(
          sentence,
        )
      )
        count(generic.directions, sentence);
    const food = foodOf(parts.directions + ' ' + (parts.faq ?? '').slice(0, 4000));
    if (food) {
      count(generic.food, food);
      generic.foodProducts++;
    }
  }
  if (parts.sideEffects) {
    const serious = sentencesOf(neutral(parts.sideEffects)).find((sentence) =>
      /stop (?:taking|using|applying)|contact your doctor immediately|seek (?:immediate|urgent) medical|consult your doctor in case of/i.test(
        sentence,
      ),
    );
    if (serious && serious.length <= 420 && !doseLike.test(serious))
      count(generic.serious, serious);
  }
  if (parts.warnings) {
    for (const [area, value] of Object.entries(warningsOf(parts.warnings))) {
      if (!generic.warnings.has(area)) generic.warnings.set(area, new Map());
      count(generic.warnings.get(area), JSON.stringify(value));
    }
  }
});

// Product images already in Neon (1mg images), matched by brand name.
const connection = process.env.DATABASE_URL_UNPOOLED || process.env.DATABASE_URL;
const client = connection ? new pg.Client({ connectionString: connection }) : null;
const imageByBrand = new Map();
if (client) {
  await client.connect();
  const { rows } = await client.query(
    "SELECT name, image_url FROM public.indian_medicines WHERE image_url LIKE 'https://%'",
  );
  for (const row of rows) imageByBrand.set(searchKey(row.name), row.image_url);
  console.log('Images available from the catalog:', imageByBrand.size);
}

// Keep at most six uses; skip a pharmacy phrase that repeats a catalog use.
function mergeUses(catalog, pharmacy) {
  const result = [...catalog];
  const words = (text) => new Set(text.toLowerCase().match(/[a-z]{4,}/g) ?? []);
  for (const use of pharmacy) {
    if (result.length >= 6) break;
    const mine = words(use);
    if (!result.some((known) => [...words(known)].some((word) => mine.has(word)))) result.push(use);
  }
  return result.slice(0, 6);
}
// Combine counts into the final records.
const records = [];
const lookups = [];
for (const generic of generics.values()) {
  const brands = [...generic.brands.entries()].map(([id, brand]) => ({
    ...brand,
    listed: Boolean(brand.listed),
    image: brand.image ?? imageByBrand.get(id) ?? null,
  }));
  // Position within its starting letter as a share of that letter (0 = best seller).
  const share = (brand) =>
    brand.rank ? brand.rank / (letterPosition.get(brand.name.charAt(0).toUpperCase()) ?? 1) : 2;
  const everyday = (form) => (['Tablet', 'Capsule', 'Syrup', 'Suspension'].includes(form) ? 1 : 0);
  brands.sort(
    (a, b) =>
      share(a) - share(b) ||
      Number(Boolean(b.image)) - Number(Boolean(a.image)) ||
      everyday(b.form) - everyday(a.form) ||
      a.name.length - b.name.length,
  );
  const foodTotal = generic.foodProducts;
  const [food, foodVotes] = [...generic.food.entries()].sort((a, b) => b[1] - a[1])[0] ?? [];
  const foodTiming = food && foodVotes / foodTotal >= 0.6 ? food : null;
  const warnings = {};
  for (const [area, votes] of generic.warnings) warnings[area] = JSON.parse(top(votes, 1)[0]);
  const strengths = [...generic.strengths.entries()]
    .sort((a, b) => b[1] - a[1])
    .slice(0, 8)
    .map(([pair, brandCount]) => ({
      strength: pair.split('|')[0],
      form: pair.split('|')[1] || null,
      brandCount,
    }))
    .sort(
      (a, b) =>
        (a.form ?? '').localeCompare(b.form ?? '') ||
        firstNumber(a.strength) - firstNumber(b.strength),
    );
  const name = genericDisplayName(generic.key);
  const record = {
    key: generic.key,
    name,
    ingredients: generic.ingredients.map(genericDisplayName),
    category: categoryName(top(generic.classes, 1)[0]),
    uses: mergeUses(top(generic.uses, 6), top(generic.netmedsUses, 6)),
    how_it_works: top(generic.works, 1)[0] ?? null,
    how_to_take: [...generic.directions.entries()]
      .filter(([, seen]) => seen >= Math.min(2, generic.netmeds))
      .sort((a, b) => b[1] - a[1])
      .slice(0, 4)
      .map(([sentence]) => sentence),
    food_timing: foodTiming,
    food_note: foodTiming ? foodNotes[foodTiming] : null,
    side_effects: [...generic.sideEffects.entries()]
      .filter(([, seen]) => seen >= Math.max(1, generic.rows * 0.03))
      .sort((a, b) => b[1] - a[1])
      .slice(0, 10)
      .map(([effect]) => effect),
    serious_signs: top(generic.serious, 1)[0] ?? null,
    warnings,
    strengths,
    forms: top(generic.forms, 6),
    habit_forming: generic.rows > 0 && generic.habit / generic.rows >= 0.5,
    brand_count: brands.length,
    brands: brands.slice(0, 40).map(({ rank, ...brand }) => brand),
    image_url: brands.find((brand) => brand.image)?.image ?? null,
    sources: [
      ...(generic.rows ? ['Extensive A–Z Medicines Dataset of India'] : []),
      ...(generic.netmeds ? ['Netmeds product information (Medicine Dataset)'] : []),
    ],
    popularity: brands.length + generic.netmeds * 25,
  };
  // Skip names that are not real ingredient lists (empty or numeric-only fragments).
  if (!record.ingredients.every((part) => /[a-z]/i.test(part))) continue;
  records.push(record);
  lookups.push({
    search_key: searchKey(name),
    label: name,
    generic_key: generic.key,
    kind: 'generic',
    rank: 2000 + Math.min(record.popularity, 5000),
  });
  for (const brand of brands)
    lookups.push({
      search_key: searchKey(brand.name),
      label: brand.name,
      generic_key: generic.key,
      kind: 'brand',
      rank: Math.round((1 - Math.min(share(brand), 1)) * 1000) + (brand.listed ? 50 : 0),
    });
}
// A brand name maps to exactly one generic: keep the most popular generic for duplicates.
const uniqueLookups = [
  ...new Map(
    lookups.sort((a, b) => b.rank - a.rank).map((row) => [row.kind + '|' + row.search_key, row]),
  ).values(),
].filter((row) => row.search_key.length >= 2);

const summary = {
  azRows,
  netmedsRows,
  generics: records.length,
  withNetmedsDetail: records.filter(
    (record) => record.sources.length === 2 || record.how_to_take.length,
  ).length,
  withFoodTiming: records.filter((record) => record.food_timing).length,
  withWarnings: records.filter((record) => Object.keys(record.warnings).length).length,
  withImage: records.filter((record) => record.image_url).length,
  lookupRows: uniqueLookups.length,
  sample: records.find((record) => record.key === 'paracetamol'),
};
console.log(JSON.stringify({ ...summary, sample: undefined }, null, 2));
if (args.summary && args.summary !== true)
  writeFileSync(args.summary, JSON.stringify(summary, null, 2));

if (args.write) {
  if (!client) throw new Error('DATABASE_URL is required to write.');
  console.log('Writing to Neon in one transaction…');
  await client.query('BEGIN');
  try {
    await client.query('CREATE EXTENSION IF NOT EXISTS pg_trgm');
    await client.query(`
      DROP TABLE IF EXISTS public.medicine_search_lookup;
      DROP TABLE IF EXISTS public.medicine_generics;
      CREATE TABLE public.medicine_generics (
        key TEXT PRIMARY KEY,
        name TEXT NOT NULL,
        ingredients TEXT[] NOT NULL,
        category TEXT,
        uses TEXT[] NOT NULL DEFAULT '{}',
        how_it_works TEXT,
        how_to_take TEXT[] NOT NULL DEFAULT '{}',
        food_timing TEXT,
        food_note TEXT,
        side_effects TEXT[] NOT NULL DEFAULT '{}',
        serious_signs TEXT,
        warnings JSONB NOT NULL DEFAULT '{}',
        strengths JSONB NOT NULL DEFAULT '[]',
        forms TEXT[] NOT NULL DEFAULT '{}',
        habit_forming BOOLEAN NOT NULL DEFAULT FALSE,
        brand_count INT NOT NULL DEFAULT 0,
        brands JSONB NOT NULL DEFAULT '[]',
        image_url TEXT,
        sources TEXT[] NOT NULL DEFAULT '{}',
        popularity INT NOT NULL DEFAULT 0
      );
      CREATE TABLE public.medicine_search_lookup (
        search_key TEXT NOT NULL,
        label TEXT NOT NULL,
        generic_key TEXT NOT NULL REFERENCES public.medicine_generics(key) ON DELETE CASCADE,
        kind TEXT NOT NULL CHECK (kind IN ('brand', 'generic')),
        rank INT NOT NULL DEFAULT 0
      );`);
    const insert = async (table, rows, columns) => {
      for (let start = 0; start < rows.length; start += 1000) {
        const batch = rows.slice(start, start + 1000);
        await client.query(
          `INSERT INTO public.${table} (${columns.join(',')})
           SELECT ${columns.join(',')} FROM json_populate_recordset(NULL::public.${table}, $1::json)`,
          [JSON.stringify(batch)],
        );
      }
    };
    await insert('medicine_generics', records, [
      'key',
      'name',
      'ingredients',
      'category',
      'uses',
      'how_it_works',
      'how_to_take',
      'food_timing',
      'food_note',
      'side_effects',
      'serious_signs',
      'warnings',
      'strengths',
      'forms',
      'habit_forming',
      'brand_count',
      'brands',
      'image_url',
      'sources',
      'popularity',
    ]);
    await insert('medicine_search_lookup', uniqueLookups, [
      'search_key',
      'label',
      'generic_key',
      'kind',
      'rank',
    ]);
    await client.query(`
      CREATE INDEX medicine_search_lookup_prefix ON public.medicine_search_lookup (search_key text_pattern_ops);
      CREATE INDEX medicine_search_lookup_trgm ON public.medicine_search_lookup USING gin (search_key gin_trgm_ops);
      CREATE INDEX medicine_generics_popularity ON public.medicine_generics (popularity DESC);`);
    await client.query('COMMIT');
    console.log('Imported', records.length, 'generics and', uniqueLookups.length, 'search names.');
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  }
}
await client?.end();
