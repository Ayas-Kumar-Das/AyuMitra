// Rebuilds public.medicine_generics.uses from the per-brand uses in public.indian_medicines,
// for a database loaded before stray single-brand uses were filtered out. The old values are
// saved in public.medicine_generics_uses_backup. Medicines the catalog does not describe are
// left as they are.
//
// Usage: node --env-file=.env.local src/scripts/repair-medicine-uses.js [--write]
import pg from 'pg';
import { genericKey } from '../medicines/medicine-generic-key.js';
import { createUseTally } from '../medicines/medicine-uses.js';

const form = (name) =>
  String(name)
    .match(
      /\b(tablet|capsule|syrup|suspension|injection|infusion|cream|gel|ointment|drop|spray|inhaler|lotion|powder|solution)s?\b/i,
    )?.[1]
    ?.toLowerCase();

const client = new pg.Client({
  connectionString: process.env.DATABASE_URL_UNPOOLED || process.env.DATABASE_URL,
});
await client.connect();
try {
  const brands = await client.query(
    'SELECT name, salt_composition, catalog_uses FROM public.indian_medicines',
  );
  const tallies = new Map();
  for (const row of brands.rows) {
    const key = genericKey(row.salt_composition);
    if (!key || !row.catalog_uses) continue;
    if (!tallies.has(key)) tallies.set(key, createUseTally());
    tallies.get(key).add(row.catalog_uses.split(';'), form(row.name));
  }
  const generics = await client.query('SELECT key, uses FROM public.medicine_generics');
  const changes = [];
  for (const row of generics.rows) {
    const uses = tallies.get(row.key)?.supported();
    if (uses?.length && JSON.stringify(uses) !== JSON.stringify(row.uses))
      changes.push({ key: row.key, uses });
  }
  console.log('Generics to update:', changes.length, 'of', generics.rows.length);
  if (process.argv.includes('--write') && changes.length) {
    await client.query('BEGIN');
    try {
      await client.query(
        'CREATE TABLE IF NOT EXISTS public.medicine_generics_uses_backup (key TEXT PRIMARY KEY, uses TEXT[] NOT NULL)',
      );
      await client.query(
        `INSERT INTO public.medicine_generics_uses_backup
         SELECT key, uses FROM public.medicine_generics WHERE key = ANY($1::text[])
         ON CONFLICT (key) DO NOTHING`,
        [changes.map((change) => change.key)],
      );
      await client.query(
        `UPDATE public.medicine_generics AS g
         SET uses = ARRAY(SELECT jsonb_array_elements_text(c.uses))
         FROM jsonb_to_recordset($1::jsonb) AS c(key text, uses jsonb)
         WHERE g.key = c.key`,
        [JSON.stringify(changes)],
      );
      await client.query('COMMIT');
      console.log('Updated.');
    } catch (error) {
      await client.query('ROLLBACK');
      throw error;
    }
  }
} finally {
  await client.end();
}
