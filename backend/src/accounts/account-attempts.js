// Slows down password guessing and code spamming. Counts live in the database, so the limits hold
// however many copies of the server are running.

import { createHmac } from 'node:crypto';
import { ApiError } from '../routes/api-error.js';

export function createAttempts({ query, secret, now }) {
  const bucket = (kind, value) =>
    createHmac('sha256', secret)
      .update(kind + ':' + value)
      .digest('base64url');

  /** Counts one try and stops the request once `most` tries were made within `minutes`. */
  async function hit(kind, value, most, minutes) {
    const slot = Math.floor(now() / (minutes * 60_000));
    const { rows } = await query(
      `INSERT INTO ayu_attempts (bucket, slot, expires_at) VALUES ($1, $2, $3)
       ON CONFLICT (bucket, slot) DO UPDATE SET count = ayu_attempts.count + 1
       RETURNING count`,
      [bucket(kind, value), slot, new Date((slot + 1) * minutes * 60_000).toISOString()],
    );
    if (Math.random() < 0.02)
      query('DELETE FROM ayu_attempts WHERE expires_at < $1', [
        new Date(now()).toISOString(),
      ]).catch(() => {});
    if (rows[0].count > most)
      throw new ApiError(
        429,
        'too_many_tries',
        `Too many tries. Please wait about ${minutes} minutes and try again.`,
      );
  }
  return { hit, bucket };
}
