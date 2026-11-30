// Finds and caches medicine guides for Medicine Search and AyuTann. Chat can read reviewed
// summaries from the cache, while separately enabled searches can look up an unfamiliar
// medicine name in public label services.
/** Patient-guide cache and exact brand resolver. Only medicine names go to public
 * label services; symptom messages, profiles and API credentials never do.
 * SQLite is the offline cache; an existing migrated PostgreSQL table is mirrored
 * when configured. Provider failures return an honest unavailable result.
 */
import {
  plainMedicineGuide,
  usIngredientName,
  normalizedIngredient,
} from './plain-medicine-language.js';
import { DatabaseSync } from 'node:sqlite';
import { readdirSync, createReadStream } from 'node:fs';
import { join } from 'node:path';
import { parse } from 'csv-parse';
import { neon } from '@neondatabase/serverless';
import { fileURLToPath } from 'node:url';
import { householdGuides } from './household-guides.js';
import { createLabelSimplifier } from './simplify-drug-label.js';
import { medicineSearchKey } from './medicine-search-groups.js';
export const normalizeMedicine = (value) =>
  String(value)
    .normalize('NFKC')
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim();
const publicGuide = (guide) => {
  const {
    id,
    name,
    genericName = name,
    uses,
    sideEffects,
    precautions,
    urgentSigns = [
      'For severe or worrying symptoms, seek urgent medical advice and check the complete label.',
    ],
    sourceUrl,
    status,
  } = guide;
  const metadata = Object.fromEntries(
    [
      'howToTake',
      'habitForming',
      'therapeuticCategory',
      'verifiedSubstitutes',
      'imageUrl',
      'strengthNote',
      'prescriptionStatus',
      'prescriptionCategory',
      'drugRegistryUrl',
      'regulatoryNote',
      'catalogComposition',
      'catalogSource',
      'guideCoverage',
      'sources',
      'unverifiedIngredients',
    ]
      .filter((key) => guide[key] !== undefined)
      .map((key) => [key, guide[key]]),
  );
  return {
    id,
    name,
    genericName,
    uses,
    sideEffects,
    precautions,
    urgentSigns,
    sourceUrl,
    status,
    ...metadata,
  };
};
const safeName = (name) =>
  typeof name === 'string' && name.length <= 100 && /^[\p{L}\p{N} +()./-]+$/u.test(name);
const escapeRegex = (value) => value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
// Separate SQL migration keeps live schema changes reviewable. This module never
// creates or alters a remote table automatically on a user's search request.
const knowledgePath = fileURLToPath(
  new URL('../../.ayu-knowledge.sqlite', import.meta.url),
);
// A single insertion, deletion or substitution can suggest a spelling only.
function oneEditApart(left, right) {
  if (Math.abs(left.length - right.length) > 1 || left === right) return false;
  const offset = [...left].findIndex((letter, index) => letter !== right[index]);
  if (offset === -1) return true;
  return left.length === right.length
    ? left.slice(offset + 1) === right.slice(offset + 1)
    : left.length < right.length
      ? left.slice(offset) === right.slice(offset + 1)
      : left.slice(offset + 1) === right.slice(offset);
}
export function createMedicineGuides({
  path = knowledgePath,
  env = process.env,
  fetcher = fetch,
  sql = env.DATABASE_URL ? neon(env.DATABASE_URL) : null,
  seed = householdGuides,
  readOnly = false,
  simplify = createLabelSimplifier({ env, fetcher }),
} = {}) {
  let db;
  try {
    db = new DatabaseSync(path, { readOnly });
    db.exec('PRAGMA busy_timeout=5000');
    if (!readOnly)
      db.exec(
        'CREATE TABLE IF NOT EXISTS medicine_guides (key TEXT PRIMARY KEY, data TEXT NOT NULL, updated_at TEXT NOT NULL)',
      );
  } catch {
    db?.close();
    db = null;
  } // Read-only deployment: seeded memory + remote table still work.
  const cache = new Map(),
    pending = new Map(),
    misses = new Map();
  const requests = [];
  let remoteStatus = sql ? 'not_checked' : 'not_configured';
  function remember(guide, persist = true) {
    const original = seed.find(
      (row) =>
        row.id === guide.id ||
        (row.sourceUrl === guide.sourceUrl && row.uses === guide.uses),
    );
    guide = plainMedicineGuide({
      ...guide,
      genericName: guide.genericName ?? original?.genericName ?? guide.name,
      urgentSigns: guide.urgentSigns ?? original?.urgentSigns,
    });
    for (const alias of guide.aliases ?? [guide.name]) {
      const key = normalizeMedicine(alias);
      cache.set(key, guide);
      if (persist && !readOnly)
        db?.prepare('INSERT OR REPLACE INTO medicine_guides VALUES(?,?,?)').run(
          key,
          JSON.stringify(guide),
          new Date().toISOString(),
        );
    }
    return guide;
  }
  if (db)
    try {
      for (const row of db.prepare('SELECT data FROM medicine_guides').all()) {
        try {
          remember(JSON.parse(row.data), false);
        } catch {
          /* Invalid cache records are not exposed. */
        }
      }
    } catch {
      /* A not-yet-prepared read-only cache uses bundled guides. */
    }
  if (db && !readOnly) db.exec('BEGIN IMMEDIATE');
  try {
    for (const guide of seed) remember(guide);
    if (db && !readOnly) db.exec('COMMIT');
  } catch (error) {
    if (db && !readOnly) db.exec('ROLLBACK');
    throw error;
  }
  const cached = (name) => cache.get(normalizeMedicine(name));
  const present = (guide, name) =>
    publicGuide({
      ...guide,
      name:
        guide.aliases?.find(
          (alias) => normalizeMedicine(alias) === normalizeMedicine(name),
        ) ?? guide.name,
    });
  async function mirror(guide) {
    if (!sql) return;
    try {
      for (const alias of guide.aliases ?? [guide.name])
        await sql`INSERT INTO medicine_guides (key,data,updated_at) VALUES (${normalizeMedicine(alias)},${JSON.stringify(guide)}::jsonb,now()) ON CONFLICT(key) DO UPDATE SET data=excluded.data,updated_at=excluded.updated_at`;
      remoteStatus = 'ready';
    } catch {
      remoteStatus = 'unavailable';
    } // No identifiers, names or connection strings in logs.
  }
  async function json(url) {
    const response = await fetcher(url, {
      signal: AbortSignal.timeout(4000),
      headers: { Accept: 'application/json' },
    });
    if (!response.ok) throw new Error('medicine_provider_unavailable');
    const text = await response.text();
    if (text.length > 2_000_000) throw new Error('medicine_provider_oversize');
    return JSON.parse(text);
  }
  async function resolve(name) {
    if (sql)
      try {
        const rows =
          await sql`SELECT data FROM medicine_guides WHERE key=${normalizeMedicine(name)} LIMIT 1`;
        if (rows[0]) {
          remoteStatus = 'ready';
          return remember(rows[0].data);
        }
      } catch {
        remoteStatus = 'unavailable';
      }
    // RxNorm normalized exact matches only. Never promote fuzzy candidates to a
    // medicine identity: strength/combination mistakes can cause real harm.
    try {
      const ids = await json(
        'https://rxnav.nlm.nih.gov/REST/rxcui.json?name=' +
          encodeURIComponent(usIngredientName(name)) +
          '&search=0',
      );
      const id = ids.idGroup?.rxnormId?.length === 1 ? ids.idGroup.rxnormId[0] : null;
      if (/^\d+$/.test(id ?? '')) {
        const related = await json(
          'https://rxnav.nlm.nih.gov/REST/rxcui/' + id + '/related.json?tty=IN',
        );
        const names = (related.relatedGroup?.conceptGroup ?? []).flatMap((group) =>
          (group.conceptProperties ?? []).map((row) => row.name),
        );
        if (names.length) {
          const ingredients = names
            .map((value) =>
              normalizeMedicine(value === 'acetaminophen' ? 'paracetamol' : value),
            )
            .sort();
          const match = [...new Set(cache.values())].find(
            (guide) =>
              (guide.genericName ?? guide.name)
                .split(' + ')
                .map(normalizeMedicine)
                .sort()
                .join('|') === ingredients.join('|'),
          );
          if (match)
            return {
              ...match,
              id: normalizeMedicine(name).replaceAll(' ', '-'),
              name,
              aliases: [name],
            };
        }
      }
    } catch {
      /* Try the independent exact FDA brand/generic bridge. */
    }
    try {
      const query =
        'openfda.brand_name.exact:' +
        JSON.stringify(name) +
        ' OR openfda.generic_name.exact:' +
        JSON.stringify(usIngredientName(name));
      const data = await json(
        'https://api.fda.gov/drug/label.json?search=' +
          encodeURIComponent(query) +
          '&limit=3',
      );
      const labels =
        data.results?.filter((row) =>
          [...(row.openfda?.brand_name ?? []), ...(row.openfda?.generic_name ?? [])].some(
            (value) => normalizedIngredient(value) === normalizedIngredient(name),
          ),
        ) ?? [];
      if (
        new Set(labels.map((row) => JSON.stringify(row.openfda?.generic_name ?? [])))
          .size > 1
      )
        return null;
      const label = labels[0];
      if (!label) return null;
      const ingredient = (label.openfda?.generic_name ?? [])[0];
      const match = cached(ingredient === 'ACETAMINOPHEN' ? 'Paracetamol' : ingredient);
      if (match)
        return {
          ...match,
          id: normalizeMedicine(name).replaceAll(' ', '-'),
          name,
          aliases: [name],
        };
      // Unreviewed labels are not automatically paraphrased into treatment advice.
      // A deterministic excerpt retains the label wording and flags its status.
      const section = (key) =>
        (label[key] ?? [])
          .join(' ')
          .replace(/<[^>]*>/g, ' ')
          .replace(/\s+/g, ' ')
          .trim();
      if (!section('indications_and_usage') && !section('purpose')) return null;
      const excerpt = (text) =>
        text.length > 650
          ? text.slice(0, 650) + '… Read the complete official label.'
          : text;
      const guide = {
        id: normalizeMedicine(name).replaceAll(' ', '-'),
        name,
        genericName: ingredient ?? name,
        aliases: [name],
        uses:
          'Official label wording (not yet simplified): ' +
          excerpt(section('indications_and_usage') || section('purpose')),
        sideEffects: [
          section('adverse_reactions')
            ? excerpt(section('adverse_reactions'))
            : 'A patient-friendly side-effect summary is not verified yet. Read the official label and ask a pharmacist.',
        ],
        precautions:
          'This label has not been reviewed as a patient guide. ' +
          (section('warnings')
            ? excerpt(section('warnings'))
            : 'Check the official label for warnings.') +
          ' Do not start, stop or change prescribed treatment from this summary.',
        urgentSigns: [
          section('boxed_warning') ||
            section('warnings') ||
            'For severe symptoms, seek urgent help and read the complete label.',
        ],
        sourceUrl:
          'https://dailymed.nlm.nih.gov/dailymed/search.cfm?query=' +
          encodeURIComponent(ingredient ?? name),
        status: 'label-excerpt',
      };
      const summary = await simplify({
        uses: section('indications_and_usage') || section('purpose'),
        sideEffects: section('adverse_reactions'),
        precautions: section('precautions') || section('warnings'),
      });
      // Keep original warning text available even when a model simplifies other
      // fields. AI-generated label summaries are not used as reviewed chat facts.
      return summary
        ? { ...guide, ...summary, status: 'source-grounded-summary' }
        : guide;
    } catch {
      return null;
    }
  }
  return {
    get remoteStatus() {
      return remoteStatus;
    },
    get guideCount() {
      return new Set([...cache.values()].map((guide) => guide.id)).size;
    },
    allGuides: () => [
      ...new Map([...cache.values()].map((guide) => [guide.id, guide])).values(),
    ],
    saveGuide: (guide) => {
      const saved = remember(guide);
      if (!readOnly) void mirror(saved);
      return saved;
    },
    cached: (name) => (cached(name) ? present(cached(name), name) : null),
    async lookup(name, { external = true } = {}) {
      if (!safeName(name)) return null;
      if (cached(name)) return present(cached(name), name);
      if (!external || (misses.get(normalizeMedicine(name)) ?? 0) > Date.now())
        return null;
      // Autocomplete is not permission to forward sentences or a stream of
      // keystrokes. Only short name-shaped queries leave the backend, within a
      // conservative shared budget. Known local names remain available offline.
      if (
        name.length < 3 ||
        name.trim().split(/\s+/u).length > 6 ||
        /\b(?:i|my|me|patient|pregnant|taking|suffering|password|aadhaar)\b/iu.test(name)
      )
        return null;
      const key = normalizeMedicine(name);
      if (!pending.has(key)) {
        if (pending.size >= 4) return null;
        while (requests.length && requests[0] < Date.now() - 60_000) requests.shift();
        if (requests.length >= 20) return null;
        requests.push(Date.now());
        pending.set(
          key,
          (async () => {
            const guide = await resolve(name);
            if (guide) {
              remember(guide);
              await mirror(guide);
            } else {
              if (misses.size >= 256) misses.delete(misses.keys().next().value);
              misses.set(key, Date.now() + 60_000);
            }
            return guide ? publicGuide(guide) : null;
          })().finally(() => pending.delete(key)),
        );
      }
      return pending.get(key);
    },
    async search(prefix, { external = true } = {}) {
      const key = medicineSearchKey(prefix);
      if (!key) return [];
      const results = [...cache.entries()]
        .filter(([alias]) => medicineSearchKey(alias).startsWith(key))
        .map(([alias, guide]) => ({
          ...guide,
          name:
            guide.aliases.find((name) => normalizeMedicine(name) === alias) ?? guide.name,
        }));
      if (!results.length) {
        const guide = await this.lookup(prefix, { external });
        if (guide) return [guide];
        // When no guide matches, suggest nearby spellings for the user to check.
        const didYouMean = [];
        if (safeName(prefix) && key.length >= 6 && key.length <= 100) {
          for (const [alias, candidate] of cache) {
            const name = medicineSearchKey(alias);
            if (
              name.length < 6 ||
              name.replace(/\D/g, '') !== key.replace(/\D/g, '') ||
              name[0] !== key[0] ||
              !oneEditApart(key, name)
            )
              continue;
            const display = candidate.aliases.find(
              (value) => normalizeMedicine(value) === alias,
            );
            if (display && !didYouMean.includes(display)) didYouMean.push(display);
            if (didYouMean.length === 3) break;
          }
        }
        // Keep the existing array contract for callers. HTTP handlers expose
        // suggestions separately from confirmed medicine results.
        return didYouMean.length
          ? Object.defineProperty([], 'didYouMean', { value: didYouMean })
          : [];
      }
      return [...new Map(results.map((guide) => [guide.id, guide])).values()]
        .slice(0, 10)
        .map(publicGuide);
    },
    // Only locally known, exact token-bounded names contribute to chat. No public
    // lookup is made for an entire symptom message or unknown name.
    medicationContext(text) {
      const normalized = normalizeMedicine(text),
        found = [];
      for (const [alias, guide] of cache) {
        const reportedName = guide.aliases.find(
          (name) => normalizeMedicine(name) === alias,
        );
        // A base name must not match a different hyphenated combination such as
        // Zerodol-SP. Keep literal product boundaries in addition to normalized search.
        const literal =
          reportedName &&
          new RegExp(
            '(?:^|[^\\p{L}\\p{N}])' +
              escapeRegex(reportedName) +
              '(?=$|[^\\p{L}\\p{N}-])',
            'iu',
          ).test(text);
        if (
          alias.length >= 3 &&
          literal &&
          new RegExp('(?:^| )' + escapeRegex(alias) + '(?: |$)', 'u').test(normalized) &&
          !found.some((row) => row.id === guide.id) &&
          guide.status === 'reviewed-summary'
        )
          found.push({ ...guide, reportedName });
      }
      return found.slice(0, 3).map((guide) => ({
        name: guide.name,
        genericName: guide.genericName,
        reportedName: guide.reportedName,
        uses: guide.uses,
        sideEffects: guide.sideEffects,
        precautions: guide.precautions,
        urgentSigns: guide.urgentSigns,
        sourceUrl: guide.sourceUrl,
      }));
    },
    async prewarm() {
      if (sql)
        try {
          const rows = [...cache].map(([key, guide]) => ({ key, data: guide }));
          await sql`INSERT INTO medicine_guides (key,data,updated_at) SELECT row->>'key',row->'data',now() FROM jsonb_array_elements(${JSON.stringify(rows)}::jsonb) AS row ON CONFLICT(key) DO UPDATE SET data=excluded.data,updated_at=excluded.updated_at`;
          remoteStatus = 'ready';
        } catch {
          remoteStatus = 'unavailable';
        }
      return { guides: this.guideCount, aliases: cache.size, remoteStatus };
    },
    // Optional existing CSVs are a name bridge only; catalog prices never escape.
    async importCsv(path) {
      let added = 0;
      for await (const row of createReadStream(path).pipe(
        parse({
          columns: true,
          bom: true,
          skip_empty_lines: true,
          max_record_size: 100_000,
        }),
      )) {
        const name = row.name ?? row.Name,
          composition = row.salt_composition ?? row.composition;
        if (!safeName(name) || typeof composition !== 'string') continue;
        const ingredient = composition.replace(/\([^)]*\)/g, '').trim();
        const guide = cached(ingredient);
        if (guide && !cached(name)) {
          remember({
            ...guide,
            id: normalizeMedicine(name).replaceAll(' ', '-'),
            name,
            aliases: [name],
          });
          added++;
        }
      }
      return added;
    },
    close() {
      db?.close();
    },
  };
}
let defaultStore;
export const medicineGuides = () => (defaultStore ??= createMedicineGuides());
let chatStore;
/** Chat reads the public cache without changing the knowledge index or calling providers. */
export const reportedMedicationContext = (text) =>
  (
    defaultStore ?? (chatStore ??= createMedicineGuides({ readOnly: true, env: {} }))
  ).medicationContext(text);
/** Finds only medicine-named CSVs under dataset folders, never unrelated patient datasets. */
export function findMedicineCsvs(directory, depth = 0) {
  if (depth > 6) return [];
  let entries;
  try {
    entries = readdirSync(directory, { withFileTypes: true });
  } catch {
    return [];
  }
  return entries.flatMap((entry) =>
    entry.isDirectory()
      ? findMedicineCsvs(join(directory, entry.name), depth + 1)
      : /medicine.*\.csv$|indian.*drug.*\.csv$/i.test(entry.name)
        ? [join(directory, entry.name)]
        : [],
  );
}
