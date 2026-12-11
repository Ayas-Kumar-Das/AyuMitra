// Looks up Indian brand names and their active ingredients in the existing medicine catalog.
// Medicine Search and AyuTann use those read-only results to connect brand names with suitable
// guides.
/** Reads the existing Indian brand/salt catalog without changing Neon data.
 * Search terms are parameterized. A public brand-word dictionary lets chat find
 * medicine mentions locally instead of sending symptom messages to PostgreSQL.
 */
import { neon } from '@neondatabase/serverless';
import { sameIngredients } from './plain-medicine-language.js';
import { ingredientNames } from './medicine-formulation.js';
import { medicineSearchKey, ingredientSetKey } from './medicine-search-groups.js';
import { genericKey } from './medicine-generic-key.js';
import { brandUses } from './medicine-uses.js';
export function createIndianMedicineCatalog({ env = process.env, query, now = Date.now } = {}) {
  const connection =
    env.AYU_LOCAL_MEDICINE_DATABASE_URL || env.DATABASE_URL || env.DATABASE_URL_UNPOOLED;
  if (!query && connection) {
    const sql = neon(connection);
    query = async (text, parameters, signal) => {
      // Allow a suspended Free Neon compute to resume; this never blocks HTTP
      // listen() and does not retry or upgrade a provider/account restriction.
      const [rows] = await sql.transaction([sql.query(text, parameters)], {
        readOnly: true,
        fetchOptions: { signal: signal ?? AbortSignal.timeout(12000) },
      });
      return rows;
    };
  }
  const cached = new Map(),
    brandCache = new Map(),
    saltCache = new Map();
  let dictionary,
    loading,
    until = 0,
    status = query ? 'not_checked' : 'not_configured';
  // A few brand rows carry another medicine's uses, so each is checked against its generic.
  async function limitToGenericUses(rows) {
    const keys = [
      ...new Set(
        rows
          .filter((row) => row.catalog_uses)
          .map(keyOf)
          .filter(Boolean),
      ),
    ];
    if (!keys.length) return;
    try {
      const generics = await query(
        'SELECT key, uses FROM public.medicine_generics WHERE key = ANY($1::text[])',
        [keys],
      );
      const uses = new Map(generics.map((generic) => [generic.key, generic.uses]));
      for (const row of rows) row.catalog_uses = brandUses(row.catalog_uses, uses.get(keyOf(row)));
    } catch {
      // A database without the generic table keeps the catalog's own wording.
    }
  }
  const keyOf = (row) => genericKey(row.salt_composition);
  return {
    configured: Boolean(query),
    async exactProducts(names) {
      if (!query || !names.length) return [];
      try {
        return await query(
          'SELECT name,salt_composition FROM public.indian_medicines WHERE lower(name)=ANY($1::text[]) LIMIT 100',
          [[...new Set(names.map((name) => name.toLowerCase()))].slice(0, 30)],
        );
      } catch {
        return [];
      }
    },
    get status() {
      return status;
    },
    async search(term) {
      const text = String(term).trim();
      if (!query || text.length < 2 || text.length > 100) return [];
      const key = medicineSearchKey(text);
      if (key.length < 2) return [];
      const hit = cached.get(key);
      if (hit && hit.until > now()) {
        cached.delete(key);
        cached.set(key, hit);
        return hit.rows;
      }
      try {
        const rows = await query(
          `SELECT name,salt_composition,
          (to_jsonb(indian_medicines)->>'habit_forming')::boolean AS habit_forming,
          to_jsonb(indian_medicines)->>'therapeutic_class' AS therapeutic_class,
          to_jsonb(indian_medicines)->>'catalog_uses' AS catalog_uses,
          to_jsonb(indian_medicines)->>'catalog_side_effects' AS catalog_side_effects,
          to_jsonb(indian_medicines)->>'image_url' AS image_url,
          to_jsonb(indian_medicines)->'substitutes' AS substitutes
          FROM public.indian_medicines
          WHERE regexp_replace(lower(name),'[^a-z0-9]','','g') LIKE $1 OR regexp_replace(lower(salt_composition),'[^a-z0-9]','','g') LIKE $1
          ORDER BY CASE WHEN regexp_replace(lower(regexp_replace(name,'[[:space:]]+([0-9]|[Tt]ablet|[Cc]apsule|[Ss]uspension|[Ss]yrup|[Dd]rops|[Oo]ral|[Ii]njection|[Ii]nfusion|[Cc]ream|[Gg]el|[Oo]intment).*','','')),'[^a-z0-9]','','g')=$3 THEN 0
          WHEN regexp_replace(lower(name),'[^a-z0-9]','','g') LIKE $2 THEN 1 ELSE 2 END,
          length(name),lower(name),salt_composition LIMIT 180`,
          ['%' + key + '%', key + '%', key],
        );
        const clean = [
          ...new Map(
            rows
              .filter(
                (row) => typeof row.name === 'string' && typeof row.salt_composition === 'string',
              )
              .map((row) => [
                row.name + '|' + row.salt_composition,
                {
                  name: row.name,
                  salt_composition: row.salt_composition,
                  habit_forming: row.habit_forming === true,
                  therapeutic_class: row.therapeutic_class,
                  catalog_uses: row.catalog_uses,
                  catalog_side_effects: row.catalog_side_effects,
                  image_url: row.image_url,
                  substitutes: row.substitutes,
                },
              ]),
          ).values(),
        ];
        await limitToGenericUses(clean);
        status = 'ready';
        cached.set(key, { rows: clean, until: now() + 300000 });
        if (cached.size > 128) cached.delete(cached.keys().next().value);
        return clean;
      } catch {
        status = 'unavailable';
        return [];
      }
    },
    async exactSalts(candidates, { signal } = {}) {
      if (!query || signal?.aborted) return [];
      const keys = [
        ...new Set(
          candidates
            .map((value) => value.toLowerCase())
            .filter((value) => /^[a-z][a-z0-9-]{1,39}(?: [a-z0-9-]{1,24})?$/u.test(value)),
        ),
      ].slice(0, 32);
      const missing = keys.filter((key) => !(saltCache.get(key)?.until > now()));
      if (missing.length) {
        const deadline = AbortSignal.any([AbortSignal.timeout(800), ...(signal ? [signal] : [])]);
        const lookup = query(
          `SELECT c.brand, m.salt_composition FROM unnest($1::text[]) AS c(brand)
          CROSS JOIN LATERAL (
            SELECT salt_composition FROM public.indian_medicines
            WHERE lower(name)>=c.brand AND lower(name)<c.brand || '!'
            AND (lower(name)=c.brand OR lower(name) LIKE c.brand || ' %'
            AND substring(lower(name) FROM length(c.brand)+2) ~ '^(?:[0-9]|(?:tablet|capsule|syrup|suspension|drops|cream|gel)(?:[[:space:]]|$))')
            ORDER BY (lower(name)=c.brand) DESC,length(name) LIMIT 12
          ) m`,
          [missing],
          deadline,
        );
        const rows = await new Promise((resolve) => {
          const abort = () => resolve(null);
          deadline.addEventListener('abort', abort, { once: true });
          if (deadline.aborted) abort();
          Promise.resolve(lookup)
            .then(resolve, () => resolve(null))
            .finally(() => deadline.removeEventListener('abort', abort));
        });
        if (rows && !deadline.aborted) {
          for (const key of missing) {
            const compositions = new Map();
            for (const row of rows.filter((row) => row.brand === key)) {
              const salts = ingredientNames(row.salt_composition ?? '').filter((value) =>
                /^[\p{L}][\p{L}\p{M} -]{1,65}$/u.test(value),
              );
              if (salts.length)
                compositions.set(
                  salts
                    .map((salt) => salt.toLowerCase())
                    .sort()
                    .join('|'),
                  salts,
                );
            }
            // A brand family with conflicting formulations is not an exact match.
            saltCache.set(key, {
              salts: compositions.size === 1 ? [...compositions.values()][0] : [],
              until: now() + 300000,
            });
            if (saltCache.size > 512) saltCache.delete(saltCache.keys().next().value);
          }
        }
      }
      const matched = keys.filter(
        (key) => saltCache.get(key)?.until > now() && saltCache.get(key).salts.length,
      );
      return [
        ...new Set(
          matched
            .filter((key) => !matched.some((other) => other.startsWith(key + ' ')))
            .flatMap((key) => saltCache.get(key).salts),
        ),
      ];
    },
    async matchingBrands(compositions) {
      if (!query || !compositions.length) return [];
      const keys = [...new Set(compositions.map(ingredientSetKey))].sort(),
        key = keys.join('|'),
        hit = brandCache.get(key);
      if (hit && hit.until > now()) return hit.rows;
      try {
        const parameters = [];
        const clauses = compositions
          .map(
            (composition) =>
              '(' +
              ingredientNames(composition)
                .map((salt) => {
                  parameters.push('%' + salt.replace(/[%_\\]/g, '') + '%');
                  return `salt_composition ILIKE $${parameters.length}`;
                })
                .join(' AND ') +
              ')',
          )
          .filter((clause) => clause !== '()');
        if (!clauses.length) return [];
        const candidates = await query(
          `SELECT name,salt_composition FROM public.indian_medicines WHERE ${clauses.join(' OR ')} ORDER BY length(name),lower(name) LIMIT 1200`,
          parameters,
        );
        const rows = candidates.filter((row) =>
          compositions.some((composition) => sameIngredients(composition, row.salt_composition)),
        );
        brandCache.set(key, { rows, until: now() + 300000 });
        if (brandCache.size > 128) brandCache.delete(brandCache.keys().next().value);
        return rows;
      } catch {
        return [];
      }
    },
    async brandWords() {
      if (!query) return new Set();
      if (dictionary && until > now()) return dictionary;
      loading ??= (async () => {
        try {
          const rows = await query(
            "SELECT DISTINCT lower(split_part(name,' ',1)) AS word FROM public.indian_medicines WHERE length(split_part(name,' ',1)) BETWEEN 3 AND 50",
            [],
          );
          dictionary = new Set(rows.map((row) => row.word));
          until = now() + 6 * 3600000;
          status = 'ready';
          return dictionary;
        } catch {
          status = 'unavailable';
          return new Set();
        } finally {
          loading = undefined;
        }
      })();
      return loading;
    },
  };
}
