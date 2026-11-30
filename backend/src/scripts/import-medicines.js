// Loads a medicine CSV into the database configured for this command.

// The medicine search API reads the resulting records.

import { createReadStream } from 'node:fs';

import { mkdtemp, rm, writeFile, readdir, readFile } from 'node:fs/promises';

import { homedir, tmpdir } from 'node:os';

import { join, sep } from 'node:path';

import { pipeline } from 'node:stream/promises';

import { loadEnvFile } from 'node:process';

import { performance } from 'node:perf_hooks';

import { fileURLToPath } from 'node:url';

import AdmZip from 'adm-zip';

import { parse } from 'csv-parse';

import pg from 'pg';

import { from as copyFrom } from 'pg-copy-streams';

import {
  medicineImportHeaders,
  buildMedicineEnrichment,
  patientMedicineRow,
} from '../medicines/medicine-import-data.js';

const requiredHeaders = medicineImportHeaders;

// Escape special characters so they stay inside their original field.

function copyField(value) {
  if (value == null || value === '') return '\\N';

  return value

    .replaceAll('\0', '')

    .replaceAll('\\', '\\\\')

    .replaceAll('\t', '\\t')

    .replaceAll('\n', '\\n')

    .replaceAll('\r', '\\r');
}

async function importMedicines(csvPath, connectionString, enrichment) {
  const databaseUrl = new URL(connectionString);

  // Make Neon's certificate and hostname verification explicit for this import.

  if (
    databaseUrl.hostname.endsWith('.neon.tech') &&
    databaseUrl.searchParams.get('sslmode') === 'require'
  ) {
    databaseUrl.searchParams.set('sslmode', 'verify-full');
  }

  const client = new pg.Client({
    connectionString: databaseUrl.href,

    connectionTimeoutMillis: 15000,
  });

  let imported = 0;

  let discontinued = 0;

  let committed = false;

  try {
    await client.connect();

    await client.query('BEGIN');

    // Rebuild in one transaction so a failed import preserves the previous table.

    await client.query(
      "SELECT pg_advisory_xact_lock(hashtext('import:indian_medicines'))",
    );

    await client.query(
      await readFile(
        new URL('../../migrations/006_patient_medicine_catalog.sql', import.meta.url),
        'utf8',
      ),
    );

    const parser = parse({
      bom: true,

      skip_empty_lines: true,

      columns(headers) {
        const missing = requiredHeaders.filter((header) => !headers.includes(header));

        if (missing.length) throw new Error(`Missing CSV columns: ${missing.join(', ')}`);

        console.log(`CSV headers: ${headers.join(', ')}`);

        return headers;
      },
    });

    const copy = client.query(
      copyFrom(`

      COPY public.indian_medicines (name, salt_composition, habit_forming, therapeutic_class, action_class, chemical_class, catalog_uses, catalog_side_effects, substitutes, image_url)

      FROM STDIN

    `),
    );

    const started = performance.now();

    await pipeline(
      createReadStream(csvPath),

      parser,

      async function* (rows) {
        for await (const row of rows) {
          if (row.Is_discontinued?.trim().toUpperCase() === 'TRUE') {
            discontinued++;

            continue;
          }

          const clean = patientMedicineRow(row, enrichment);

          const array =
            '{' +
            clean.substitutes
              .map(
                (value) =>
                  '"' + value.replaceAll('\\', '\\\\').replaceAll('"', '\\"') + '"',
              )
              .join(',') +
            '}';

          const fields = [
            clean.name,
            clean.salt_composition,
            String(clean.habit_forming),
            clean.therapeutic_class,
            clean.action_class,
            clean.chemical_class,
            clean.catalog_uses,
            clean.catalog_side_effects,
            array,
            clean.image_url,
          ];

          imported++;

          yield fields.map(copyField).join('\t') + '\n';
        }
      },

      copy,
    );

    if (imported === 0) throw new Error('The CSV contained no active medicines.');

    console.log(
      `Uploaded ${imported} medicines in ${((performance.now() - started) / 1000).toFixed(2)} seconds. Skipped ${discontinued} discontinued medicines.`,
    );

    await client.query(`

      CREATE INDEX idx_med_salt ON indian_medicines USING gin (salt_composition gin_trgm_ops);

      CREATE INDEX idx_med_name ON indian_medicines (lower(name));
      CREATE INDEX idx_med_name_normalized ON indian_medicines USING gin ((regexp_replace(lower(name),'[^a-z0-9]','','g')) gin_trgm_ops);
      CREATE INDEX idx_med_salt_normalized ON indian_medicines USING gin ((regexp_replace(lower(salt_composition),'[^a-z0-9]','','g')) gin_trgm_ops);

      COMMIT;

    `);

    committed = true;

    // Vacuum runs separately because PostgreSQL forbids it inside a transaction.

    await client.query('VACUUM ANALYZE indian_medicines');

    const searchStart = performance.now();

    const { rows } = await client.query(
      `

      SELECT name, salt_composition, habit_forming, therapeutic_class

      FROM indian_medicines

      WHERE lower(name) LIKE $1

      ORDER BY lower(name), id

      LIMIT 3

    `,

      ['augmentin%'],
    );

    console.log(
      `Augmentin search round trip: ${(performance.now() - searchStart).toFixed(2)} ms`,
    );

    console.table(rows);

    const {
      rows: [size],
    } = await client.query(`

      SELECT count(*)::int AS rows,
             count(*) FILTER (WHERE image_url <> '')::int AS images,

             pg_size_pretty(pg_total_relation_size('indian_medicines')) AS pretty_size,

             pg_total_relation_size('indian_medicines') AS bytes

      FROM indian_medicines

    `);

    console.log(
      `Verified ${size.rows} rows (${size.images} with matched images). Table and indexes: ${size.pretty_size} (${size.bytes} bytes).`,
    );
  } catch (error) {
    if (committed) console.error('The import was committed before verification failed.');

    throw error;
  } finally {
    // Closing the connection also rolls back any unfinished transaction.

    await client.end();
  }
}

// Validate the enriched header before opening the destructive replacement transaction.

async function compatible(buffer) {
  const reader = parse({ bom: true, to: 1 });

  reader.end(buffer);

  for await (const headers of reader)
    return requiredHeaders.every((key) => headers.includes(key));

  return false;
}

async function findDataset(explicit) {
  const candidates = explicit ? [explicit] : [];

  if (!explicit)
    for (const folder of [
      join(homedir(), 'Downloads'),
      join(homedir(), 'Downloads', 'Compressed'),
    ]) {
      const names = await readdir(folder).catch(() => []);

      candidates.push(
        ...names
          .filter((name) => /\.(zip|csv)$/i.test(name))
          .sort((a, b) => Number(/Extensive/i.test(b)) - Number(/Extensive/i.test(a)))
          .map((name) => join(folder, name)),
      );
    }

  for (const path of candidates) {
    if (/\.csv$/i.test(path)) {
      const buffer = await readFile(path);

      if (await compatible(buffer)) return buffer;
    } else {
      const zip = new AdmZip(path);

      for (const entry of zip
        .getEntries()
        .filter((entry) => !entry.isDirectory && /\.csv$/i.test(entry.entryName))) {
        const buffer = entry.getData();

        if (await compatible(buffer)) return buffer;
      }
    }
  }

  throw new Error('No compatible Extensive A-Z dataset found. Supply a ZIP or CSV path.');
}

async function fetchEnrichment() {
  const cachePath = join(tmpdir(), 'ayumitra-dmedhi-medicines.json');
  let rows = [];
  try {
    const cached = JSON.parse(await readFile(cachePath, 'utf8'));
    if (
      cached.dataset === 'dmedhi/indian-medicines' &&
      Date.now() - cached.fetchedAt < 7 * 86400000 &&
      Array.isArray(cached.rows)
    )
      rows = cached.rows;
    if (cached.complete && rows.length) {
      console.log(
        `Hugging Face enrichment rows: ${rows.length} (local public-data cache)`,
      );
      return buildMedicineEnrichment(rows);
    }
  } catch {
    /* A missing cache starts a fresh optional download. */
  }

  try {
    for (let offset = rows.length; offset < 100000; offset += 100) {
      const url = new URL('https://datasets-server.huggingface.co/rows');

      url.search = new URLSearchParams({
        dataset: 'dmedhi/indian-medicines',
        config: 'default',
        split: 'train',
        offset: String(offset),
        length: '100',
      });

      let data;
      for (let attempt = 0; attempt < 4; attempt++) {
        try {
          const response = await fetch(url, {
            headers: process.env.HF_TOKEN
              ? { Authorization: 'Bearer ' + process.env.HF_TOKEN.trim() }
              : {},
            signal: AbortSignal.timeout(15000),
          });
          if (!response.ok) throw new Error('dataset_unavailable');
          const parsed = await response.json();
          if (!Array.isArray(parsed.rows)) throw new Error('dataset_invalid');
          data = parsed;
          break;
        } catch {
          /* Retry body-read failures as well as failed HTTP requests. */
        }
        await new Promise((resolve) => setTimeout(resolve, 750 * (attempt + 1)));
      }
      if (!data) throw new Error('enrichment_unavailable');
      await new Promise((resolve) => setTimeout(resolve, 100));
      const batch = (data.rows ?? []).map((item) => item.row);

      rows.push(...batch);
      await writeFile(
        cachePath,
        JSON.stringify({
          dataset: 'dmedhi/indian-medicines',
          fetchedAt: Date.now(),
          complete: rows.length >= data.num_rows_total,
          rows,
        }),
      );

      if (!batch.length || rows.length >= data.num_rows_total) break;
    }
  } catch {
    console.log(
      'Optional Hugging Face enrichment unavailable or incomplete; local import can continue.',
    );
  }

  console.log(`Hugging Face enrichment rows: ${rows.length}`);

  return buildMedicineEnrichment(rows);
}

async function main() {
  // Load settings in the same order as the backend, keeping shell overrides.

  const envFiles = ['.env', '.env.local'].map((file) =>
    fileURLToPath(new URL(`../../${file}`, import.meta.url)),
  );

  for (const file of envFiles.reverse()) {
    try {
      loadEnvFile(file);
    } catch (error) {
      if (error.code !== 'ENOENT') throw error;
    }
  }

  const connectionString = process.env.DATABASE_URL_UNPOOLED || process.env.DATABASE_URL;

  if (!connectionString)
    throw new Error('Set DATABASE_URL_UNPOOLED in backend/.env.local.');

  const csvBuffer = await findDataset(process.argv[2]);

  const enrichment = await fetchEnrichment();

  const tempRoot = tmpdir();

  const prefix = 'ayumitra-medicines-';

  const tempFolder = await mkdtemp(join(tempRoot, prefix));

  try {
    // Use our own filename so archive paths cannot write outside this folder.

    const csvPath = join(tempFolder, 'medicines.csv');

    console.log('Importing validated Extensive A-Z dataset.');

    await writeFile(csvPath, csvBuffer);

    await importMedicines(csvPath, connectionString, enrichment);
  } finally {
    if (
      tempFolder.startsWith(join(tempRoot, prefix)) &&
      !tempFolder.slice(join(tempRoot, prefix).length).includes(sep)
    ) {
      await rm(tempFolder, { recursive: true, force: true });

      console.log('Removed the temporary CSV folder.');
    }
  }
}

main().catch((error) => {
  console.error(
    'Medicine import failed; credentials are not logged. No replacement is committed before successful ingestion.',
  );

  process.exitCode = 1;
});
