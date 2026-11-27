// Loads a medicine CSV into the database configured for this command.
// The medicine search API reads the resulting records.

import { createReadStream } from 'node:fs';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { homedir, tmpdir } from 'node:os';
import { basename, join, sep } from 'node:path';
import { pipeline } from 'node:stream/promises';
import { loadEnvFile } from 'node:process';
import { performance } from 'node:perf_hooks';
import { fileURLToPath } from 'node:url';
import AdmZip from 'adm-zip';
import { parse } from 'csv-parse';
import pg from 'pg';
import { from as copyFrom } from 'pg-copy-streams';

const requiredHeaders = [
  'name',
  'price(₹)',
  'manufacturer_name',
  'pack_size_label',
  'short_composition1',
  'short_composition2',
];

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

function cleanPrice(value) {
  const price = value.trim();
  if (!/^[+-]?(?:\d+(?:\.\d*)?|\.\d+)$/.test(price)) return null;
  const rounded = Number(price).toFixed(2);
  return Math.abs(Number(rounded)) < 100000000 ? rounded : null;
}

async function importMedicines(csvPath, connectionString) {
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
    await client.query(`
      SELECT pg_advisory_xact_lock(hashtext('import:indian_medicines'));
      CREATE EXTENSION IF NOT EXISTS pg_trgm;
      DROP TABLE IF EXISTS indian_medicines;
      CREATE TABLE indian_medicines (
        id INT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
        name TEXT NOT NULL,
        price NUMERIC(10,2),
        manufacturer TEXT,
        salt_composition TEXT,
        pack_size TEXT
      );
    `);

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
      COPY indian_medicines (name, price, manufacturer, salt_composition, pack_size)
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
          const name = row.name.trim();
          if (!name || !name.replaceAll('\0', '')) {
            throw new Error(
              `Missing medicine name after ${imported + discontinued} data rows.`,
            );
          }
          const salts = [row.short_composition1, row.short_composition2]
            .map((salt) => salt.trim())
            .filter(Boolean)
            .join(' + ');
          const fields = [
            name,
            cleanPrice(row['price(₹)']),
            row.manufacturer_name.trim(),
            salts,
            row.pack_size_label.trim(),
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
      COMMIT;
    `);
    committed = true;
    // Vacuum runs separately because PostgreSQL forbids it inside a transaction.
    await client.query('VACUUM ANALYZE indian_medicines');

    const searchStart = performance.now();
    const { rows } = await client.query(
      `
      SELECT name, price, manufacturer, salt_composition, pack_size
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
             pg_size_pretty(pg_total_relation_size('indian_medicines')) AS pretty_size,
             pg_total_relation_size('indian_medicines') AS bytes
      FROM indian_medicines
    `);
    console.log(
      `Verified ${size.rows} rows. Table and indexes: ${size.pretty_size} (${size.bytes} bytes).`,
    );
  } catch (error) {
    if (committed) console.error('The import was committed before verification failed.');
    throw error;
  } finally {
    // Closing the connection also rolls back any unfinished transaction.
    await client.end();
  }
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

  const zipPath = process.argv[2] ?? join(homedir(), 'Downloads', 'archive.zip');
  const zip = new AdmZip(zipPath);
  const csvEntries = zip
    .getEntries()
    .filter(
      (entry) => !entry.isDirectory && entry.entryName.toLowerCase().endsWith('.csv'),
    );
  if (csvEntries.length !== 1)
    throw new Error('The ZIP must contain exactly one CSV file.');

  const tempRoot = tmpdir();
  const prefix = 'ayumitra-medicines-';
  const tempFolder = await mkdtemp(join(tempRoot, prefix));
  try {
    // Use our own filename so archive paths cannot write outside this folder.
    const csvPath = join(tempFolder, 'medicines.csv');
    console.log(`Extracting ${basename(csvEntries[0].entryName)}`);
    await writeFile(csvPath, csvEntries[0].getData());
    await importMedicines(csvPath, connectionString);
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
  console.error(`Medicine import failed: ${error.message}`);
  process.exitCode = 1;
});
