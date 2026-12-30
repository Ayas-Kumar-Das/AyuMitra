// Lets people without an account try a few messages with each assistant, and remembers how many
// they used after they close the tab, open a private window or clear their browser.
//
// A visitor is recognised in two ways, and the higher count wins:
//   1. a private cookie, which still works when they change network;
//   2. their network and kind of device together, which still works when the cookie is gone.
// The network alone is never used for this, because a whole college or mobile area can share one.
// Only keyed fingerprints and a number are stored, never an address, a message or a name.

import { ApiError } from '../routes/api-error.js';

export const guestMessageLimit = 10;
/** A backstop against scripts that pretend to be a new device for every message. */
const networkDailyLimit = 200;
const day = 24 * 60 * 60_000;

export function createGuestMessages({ query, bucket, now }) {
  /** The counters one visitor falls under. `visitor` holds { cookie, network, browser, device }. */
  function counters(module, visitor) {
    const today = Math.floor(now() / day);
    const device = [visitor.network, visitor.browser, visitor.device].join('|');
    return [
      { id: bucket('guest-cookie-' + module, visitor.cookie), slot: 0, days: 365 },
      { id: bucket('guest-device-' + module, device), slot: 0, days: 90 },
      {
        id: bucket('guest-network', visitor.network),
        slot: today,
        days: 2,
        most: networkDailyLimit,
      },
    ];
  }
  const left = (rows, counts) =>
    Math.max(
      0,
      Math.min(
        guestMessageLimit,
        ...rows.map((row) => (row.most ?? guestMessageLimit) - (counts.get(row.id) ?? 0)),
      ),
    );
  const ids = (rows) => rows.flatMap((row) => [row.id, row.slot]);
  const isOneOf = (rows) =>
    '(' +
    rows.map((_, i) => `(bucket = $${i * 2 + 1} AND slot = $${i * 2 + 2}::bigint)`).join(' OR ') +
    ')';

  /** How many messages this visitor still has with one assistant. */
  async function remaining(module, visitor) {
    const rows = counters(module, visitor);
    const found = await query(
      `SELECT bucket, count FROM ayu_attempts WHERE ${isOneOf(rows)} AND expires_at > $7`,
      [...ids(rows), new Date(now()).toISOString()],
    );
    return left(rows, new Map(found.rows.map((row) => [row.bucket, row.count])));
  }

  /**
   * Counts one message before it is answered, so several tabs cannot slip past together.
   * `undo` gives it back when no answer arrived.
   */
  async function use(module, visitor) {
    const rows = counters(module, visitor);
    const values = rows.map((row) => [
      row.id,
      row.slot,
      new Date(now() + row.days * day).toISOString(),
    ]);
    const { rows: counted } = await query(
      `INSERT INTO ayu_attempts (bucket, slot, expires_at)
       VALUES ($1, $2, $3), ($4, $5, $6), ($7, $8, $9)
       ON CONFLICT (bucket, slot) DO UPDATE SET
         count = CASE WHEN ayu_attempts.expires_at <= $10 THEN 1 ELSE ayu_attempts.count + 1 END,
         expires_at = excluded.expires_at
       RETURNING bucket, count`,
      [...values.flat(), new Date(now()).toISOString()],
    );
    if (Math.random() < 0.02)
      query('DELETE FROM ayu_attempts WHERE expires_at < $1', [
        new Date(now()).toISOString(),
      ]).catch(() => {});
    const undo = () =>
      query(
        `UPDATE ayu_attempts SET count = GREATEST(count - 1, 0) WHERE ${isOneOf(rows)}`,
        ids(rows),
      );
    const counts = new Map(counted.map((row) => [row.bucket, row.count]));
    if (rows.some((row) => counts.get(row.id) > (row.most ?? guestMessageLimit))) {
      await undo();
      throw new ApiError(
        403,
        'guest_limit',
        'Your free messages are used up. Create a free account to keep chatting.',
      );
    }
    return { left: left(rows, counts), undo };
  }
  return { remaining, use };
}
