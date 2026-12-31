// One request counter shared by every Vercel instance, stored in Neon.
//
// Vercel runs many copies of the preview function at once, and each copy forgets what the
// others counted. An in-memory limit can therefore be multiplied by the number of copies.
// This counter lives in the database, so the limit holds however many copies are running.

/** Shared per-minute request counter for costly preview routes (chat, speech, sessions). */
import { neon } from '@neondatabase/serverless';

const createTable = `
  CREATE TABLE IF NOT EXISTS ayumitra_rate_limits (
    bucket text NOT NULL,
    minute bigint NOT NULL,
    count integer NOT NULL DEFAULT 1,
    PRIMARY KEY (bucket, minute)
  )`;

/**
 * Returns `hit(bucket)` that counts one request in the current minute and resolves to the
 * new count, or `null` when no database is configured (callers then keep the in-memory
 * limit only). `bucket` must already be anonymous, for example a hash of the address.
 */
export function createSharedRateLimit({ env = process.env, now = Date.now, sql } = {}) {
  const url = env.DATABASE_URL;
  if (!sql && !url) return null;
  const query = sql ?? neon(url);
  let ready;

  // `slot` is normally the current minute. A longer count passes the last minute of its period,
  // which also keeps the row from being cleared before that period is over.
  return async function hit(bucket, slot) {
    // Create the table on first use; retry next time if that fails.
    ready ??= query.query(createTable).catch((error) => {
      ready = undefined;
      throw error;
    });
    await ready;

    const minute = Math.floor(now() / 60_000);
    const rows = await query.query(
      `INSERT INTO ayumitra_rate_limits (bucket, minute, count) VALUES ($1, $2, 1)
       ON CONFLICT (bucket, minute)
       DO UPDATE SET count = ayumitra_rate_limits.count + 1
       RETURNING count`,
      [bucket, slot ?? minute],
    );

    // Now and then, drop counters older than ten minutes so the table stays tiny.
    if (Math.random() < 0.02)
      query
        .query('DELETE FROM ayumitra_rate_limits WHERE minute < $1', [minute - 10])
        .catch(() => {});

    return rows[0].count;
  };
}
