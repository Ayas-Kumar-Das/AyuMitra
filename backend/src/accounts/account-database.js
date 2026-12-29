// Connects accounts to Postgres. The same small query function is used by the sign-in library
// and by our own profile and chat storage.

import { readFile } from 'node:fs/promises';
import { neon } from '@neondatabase/serverless';

/** Runs SQL against Neon over HTTPS, which suits short-lived server functions. */
export function neonQuery(url) {
  const sql = neon(url);
  return async (text, values = []) => {
    const result = await sql.query(text, values, { fullResults: true });
    return { rows: result.rows, rowCount: result.rowCount, command: result.command };
  };
}

/** Runs SQL against a throwaway database inside this process, for tests and the test copy. */
export async function localQuery(folder) {
  const { PGlite } = await import('@electric-sql/pglite');
  const database = await PGlite.create(folder);
  await database.exec(
    await readFile(new URL('../../migrations/008_accounts.sql', import.meta.url), 'utf8'),
  );
  const query = async (text, values = []) => {
    const result = await database.query(text, values);
    return {
      rows: result.rows,
      rowCount: result.affectedRows ?? result.rows.length,
      command: text.trim().split(/\s/u)[0].toUpperCase(),
    };
  };
  return { query, close: () => database.close() };
}

/** Presents the query function to the sign-in library as a Postgres connection pool. */
export async function databaseDialect(query) {
  const { PostgresDialect } = await import('kysely');
  return new PostgresDialect({
    pool: {
      connect: async () => ({
        query: (statement, values) =>
          typeof statement === 'string'
            ? query(statement, values)
            : query(statement.text, values ?? statement.values),
        release() {},
      }),
      end: async () => {},
    },
  });
}
