// Generic-first medicine search for the Medicines page and AyuTann chat. Every brand points to
// one generic (active-ingredient combination), so a search shows one clear suggestion per
// medicine instead of dozens of look-alike brand names.
//
// Reads public.medicine_generics and public.medicine_search_lookup (built by
// src/scripts/import-medicine-generics.js). All queries are read-only and parameterised.
import { neon } from '@neondatabase/serverless';
import { searchKey } from './medicine-generic-key.js';
import { cleanMedicine, isMedicineKey } from './medicine-cleanup.js';
import { patientMedicineSearch } from './patient-medicine-search.js';

// Everyday medicines shown on the Medicines home screen, grouped by what people use them for.
// Keys are generic keys from the import; missing ones are skipped automatically.
export const everydayGenerics = [
  [
    'Fever & pain',
    ['paracetamol', 'ibuprofen+paracetamol', 'aceclofenac+paracetamol', 'diclofenac'],
  ],
  ['Acidity & stomach', ['pantoprazole', 'domperidone+pantoprazole', 'omeprazole', 'ondansetron']],
  [
    'Allergy & cold',
    ['cetirizine', 'levocetirizine', 'fexofenadine', 'levocetirizine+montelukast'],
  ],
  [
    'Infections',
    ['amoxycillin+clavulanic acid', 'azithromycin', 'cefixime', 'ofloxacin+ornidazole'],
  ],
  ['Everyday care', ['metformin', 'amlodipine', 'telmisartan', 'cholecalciferol']],
];

const detailColumns =
  'key, name, ingredients, category, uses, how_it_works, how_to_take, food_timing, food_note, side_effects, serious_signs, warnings, strengths, forms, habit_forming, brand_count, brands, image_url, sources';

/** Shapes a database row for the page and chat (camelCase, no internal ranking fields). */
function present(row) {
  return {
    key: row.key,
    name: row.name,
    ingredients: row.ingredients,
    category: row.category,
    uses: row.uses,
    howItWorks: row.how_it_works,
    howToTake: row.how_to_take,
    foodTiming: row.food_timing,
    foodNote: row.food_note,
    sideEffects: row.side_effects,
    seriousSigns: row.serious_signs,
    warnings: row.warnings,
    strengths: row.strengths,
    forms: row.forms,
    habitForming: row.habit_forming,
    brandCount: row.brand_count,
    brands: row.brands,
    imageUrl: row.image_url,
    sources: row.sources,
  };
}

// A brand's base name: the words before its form or strength ("Pan-D Capsule PR" -> "pand",
// "Dolo 650 Tablet" -> "dolo" and "dolo650"). Used to tell an exact brand from a look-alike.
const formWord =
  /^(?:tablets?|capsules?|syrup|suspension|injection|infusion|cream|gel|ointment|drops?|spray|inhalers?|respules?|lotion|powder|sachets?|solution|soap|shampoo|patch|expectorant|granules|lozenges?|mouthwash|paste|suppository|kit|oral|dry|eye|ear|nasal)$/i;
function baseKeys(label) {
  const words = String(label).split(/\s+/);
  const beforeForm = [];
  for (const word of words) {
    if (formWord.test(word)) break;
    beforeForm.push(word);
  }
  const beforeNumber = [];
  for (const word of beforeForm) {
    if (/\d/.test(word)) break;
    beforeNumber.push(word);
  }
  return [searchKey(beforeForm.join(' ')), searchKey(beforeNumber.join(' '))].filter(Boolean);
}
// Number of single-letter edits between two short words.
function editDistance(a, b) {
  const row = Array.from({ length: b.length + 1 }, (_, index) => index);
  for (let i = 1; i <= a.length; i++) {
    let previous = row[0];
    row[0] = i;
    for (let j = 1; j <= b.length; j++) {
      const current = row[j];
      row[j] = Math.min(row[j] + 1, row[j - 1] + 1, previous + (a[i - 1] === b[j - 1] ? 0 : 1));
      previous = current;
    }
  }
  return row[b.length];
}

export function createMedicineGenerics({ env = process.env, query, reviewedGuide } = {}) {
  const connection =
    env.AYU_LOCAL_MEDICINE_DATABASE_URL || env.DATABASE_URL || env.DATABASE_URL_UNPOOLED;
  if (!query && connection) {
    const sql = neon(connection);
    query = async (text, parameters) => {
      const [rows] = await sql.transaction([sql.query(text, parameters)], {
        readOnly: true,
        fetchOptions: { signal: AbortSignal.timeout(12000) },
      });
      return rows;
    };
  }
  const details = new Map();

  return {
    configured: Boolean(query),

    /**
     * Up to six suggestions, one per generic. A typed brand ("Dolo 650") shows under its
     * generic ("Paracetamol"). Typos fall back to closest-spelling matches, marked `fuzzy`.
     */
    async suggest(text) {
      const key = searchKey(text);
      if (!query || key.length < 2) return { results: [], fuzzy: false };
      let rows = await query(
        `SELECT generic_key, label, kind, rank FROM public.medicine_search_lookup
         WHERE search_key LIKE $1
         ORDER BY (search_key = $2) DESC, kind = 'generic' DESC, rank DESC, length(label)
         LIMIT 120`,
        [key + '%', key],
      );
      let fuzzy = false;
      // Exact brand or generic name typed: show only those medicines, not look-alike names.
      const exact = rows.filter(
        (row) => baseKeys(row.label).includes(key) || searchKey(row.label) === key,
      );
      if (exact.length) rows = exact;
      else if (!rows.length && key.length >= 4) {
        // Probable typo: compare with popular names sharing the first two letters.
        fuzzy = true;
        const candidates = await query(
          `SELECT generic_key, label, kind, rank FROM public.medicine_search_lookup
           WHERE search_key LIKE $1 ORDER BY rank DESC LIMIT 600`,
          [key.slice(0, 2) + '%'],
        );
        const allowed = key.length >= 7 ? 2 : 1;
        rows = candidates
          .map((row) => ({
            ...row,
            distance: Math.min(
              ...[...baseKeys(row.label), searchKey(row.label)].map((name) =>
                Math.min(editDistance(key, name), editDistance(key, name.slice(0, key.length + 1))),
              ),
            ),
          }))
          .filter((row) => row.distance <= allowed)
          .sort((a, b) => a.distance - b.distance || b.rank - a.rank);
      }
      const best = new Map();
      for (const row of rows) if (!best.has(row.generic_key)) best.set(row.generic_key, row);
      const keys = [...best.keys()].filter(isMedicineKey).slice(0, 6);
      if (!keys.length) return { results: [], fuzzy };
      const generics = await query(
        'SELECT key, name, category, brand_count, uses, forms FROM public.medicine_generics WHERE key = ANY($1::text[])',
        [keys],
      );
      const byKey = new Map(generics.map((row) => [row.key, row]));
      return {
        fuzzy,
        results: keys
          .map((genericKey) => {
            const generic = byKey.get(genericKey),
              hit = best.get(genericKey);
            if (!generic) return null;
            return {
              key: generic.key,
              name: generic.name,
              category: cleanMedicine(generic).category,
              brandCount: generic.brand_count,
              ...(hit.kind === 'brand' ? { matchedBrand: hit.label } : {}),
            };
          })
          .filter(Boolean),
      };
    },

    /** Full record for one generic, plus a reviewed guide with official links when one exists. */
    async detail(genericKey) {
      if (!query || typeof genericKey !== 'string' || !genericKey || genericKey.length > 300)
        return null;
      if (!isMedicineKey(genericKey)) return null;
      const cached = details.get(genericKey);
      if (cached && cached.until > Date.now()) return cached.value;
      const [row] = await query(
        `SELECT ${detailColumns} FROM public.medicine_generics WHERE key = $1`,
        [genericKey],
      );
      if (!row) return null;
      const value = present(cleanMedicine(row));
      try {
        const reviewed = await (reviewedGuide ?? defaultReviewedGuide)(value.name);
        if (reviewed) value.reviewed = reviewed;
      } catch {
        // Official references are optional; the dataset record still answers the page.
      }
      details.set(genericKey, { value, until: Date.now() + 10 * 60 * 1000 });
      if (details.size > 300) details.delete(details.keys().next().value);
      return value;
    },

    /**
     * Compact facts for AyuTann chat, keyed by generic key. Kept short (verdicts only, top side
     * effects) so several medicines fit in the model's context budget. Never includes doses.
     */
    async chatFacts(keys) {
      const wanted = [...new Set(keys.filter(Boolean))].slice(0, 3);
      if (!query || !wanted.length) return new Map();
      const rows = await query(
        `SELECT key, name, category, food_note, side_effects, serious_signs, habit_forming,
                brand_count, strengths, uses, forms
         FROM public.medicine_generics WHERE key = ANY($1::text[])`,
        [wanted],
      );
      return new Map(
        rows.map(cleanMedicine).map((row) => [
          row.key,
          {
            generic: row.name,
            category: row.category,
            ...(row.food_note ? { withFood: row.food_note } : {}),
            commonSideEffects: row.side_effects.slice(0, 6),
            ...(row.serious_signs ? { getHelpIf: row.serious_signs } : {}),
            // Without this the model could read missing warnings as "safe".
            suitability: 'Not verified here; confirm with a doctor or pharmacist.',
            habitForming: row.habit_forming,
            strengthsSold: [...row.strengths]
              .sort((a, b) => b.brandCount - a.brandCount)
              .slice(0, 4)
              .map((item) =>
                item.form ? item.strength + ' ' + item.form.toLowerCase() : item.strength,
              ),
            brandsInIndia: row.brand_count,
          },
        ]),
      );
    },

    /** Home-screen groups of everyday generics that exist in the database. */
    async everyday() {
      if (!query) return [];
      const keys = everydayGenerics.flatMap(([, list]) => list);
      const rows = await query(
        'SELECT key, name, category, brand_count FROM public.medicine_generics WHERE key = ANY($1::text[])',
        [keys],
      );
      const byKey = new Map(rows.map((row) => [row.key, row]));
      return everydayGenerics
        .map(([title, list]) => ({
          title,
          items: list
            .map((key) => byKey.get(key))
            .filter(Boolean)
            .map((row) => ({ key: row.key, name: row.name, brandCount: row.brand_count })),
        }))
        .filter((group) => group.items.length);
    },
  };
}

// Reviewed patient guides (with openFDA/DailyMed and drug-registry links) from the existing
// medicine guide service, reduced to the fields the page shows. Only reviewed statuses count.
async function defaultReviewedGuide(name) {
  const [guide] = await Promise.race([
    patientMedicineSearch().search(name),
    new Promise((resolve) => setTimeout(() => resolve([]), 6000)),
  ]);
  if (
    !guide ||
    !['reviewed-summary', 'source-grounded-summary', 'label-excerpt'].includes(guide.status)
  )
    return null;
  return {
    uses: guide.uses ?? null,
    precautions: guide.precautions ?? null,
    urgentSigns: guide.urgentSigns ?? null,
    sourceUrl: guide.sourceUrl ?? null,
    drugRegistryUrl: guide.drugRegistryUrl ?? null,
  };
}

let shared;
/** One shared instance per process. */
export const medicineGenerics = () => (shared ??= createMedicineGenerics());
