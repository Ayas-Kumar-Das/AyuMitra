// Reads and writes saved profiles and chats. Every statement is limited to one owner, whose id
// always comes from the verified sign-in session and never from the browser's request.

import { promisify } from 'node:util';
import { brotliCompress, brotliDecompress } from 'node:zlib';

const pack = promisify(brotliCompress);
const unpack = promisify(brotliDecompress);
const pageRows = 40;
const pageBytes = 3_000_000;

export function createAccountRecords(query) {
  return {
    async profile(owner) {
      const { rows } = await query('SELECT data FROM ayu_profiles WHERE user_id = $1', [owner]);
      return rows[0]?.data ?? null;
    },

    saveProfile: (owner, data) =>
      query(
        `INSERT INTO ayu_profiles (user_id, data) VALUES ($1, $2::jsonb)
         ON CONFLICT (user_id) DO UPDATE SET data = EXCLUDED.data, updated_at = now()`,
        [owner, JSON.stringify(data)],
      ),

    /** Newest chats first, one page at a time so a long history never becomes one huge reply. */
    async chats(owner, before) {
      const { rows } = await query(
        `SELECT id, module, title, updated_at, body FROM ayu_chats
         WHERE user_id = $1
           AND ($2::bigint IS NULL OR (updated_at, id) < ($2::bigint, $3::text))
         ORDER BY updated_at DESC, id DESC LIMIT ${pageRows + 1}`,
        [owner, before?.updatedAt ?? null, before?.id ?? null],
      );
      const chats = [];
      let size = 0;
      for (const row of rows.slice(0, pageRows)) {
        const text = (await unpack(Buffer.from(row.body, 'base64'))).toString('utf8');
        size += text.length;
        if (chats.length && size > pageBytes) break;
        chats.push({
          id: row.id,
          module: row.module,
          title: row.title,
          updatedAt: Number(row.updated_at),
          messages: JSON.parse(text),
        });
      }
      const last = chats.at(-1);
      return {
        chats,
        next: chats.length < rows.length ? { updatedAt: last.updatedAt, id: last.id } : null,
      };
    },

    async saveChat(owner, chat) {
      const body = (await pack(JSON.stringify(chat.messages))).toString('base64');
      await query(
        `INSERT INTO ayu_chats (user_id, id, module, title, updated_at, body)
         VALUES ($1, $2, $3, $4, $5, $6)
         ON CONFLICT (user_id, id) DO UPDATE
           SET title = EXCLUDED.title, updated_at = EXCLUDED.updated_at, body = EXCLUDED.body`,
        [owner, chat.id, chat.module, chat.title, chat.updatedAt, body],
      );
    },

    removeChat: (owner, id) =>
      query('DELETE FROM ayu_chats WHERE user_id = $1 AND id = $2', [owner, id]),

    /** Removes the person and everything of theirs in one step, keeping only unnamed reasons. */
    async removeEverything(owner, { codes, buckets, reasons, note }) {
      const { rows } = await query(
        `WITH codes AS (DELETE FROM ayu_codes WHERE "identifier" = ANY($2::text[])),
              attempts AS (DELETE FROM ayu_attempts WHERE bucket = ANY($3::text[])),
              reason AS (
                INSERT INTO ayu_leaving_reasons (reasons, note)
                SELECT $4::text[], $5::text
                WHERE cardinality($4::text[]) > 0 OR $5::text IS NOT NULL
              )
         DELETE FROM ayu_users WHERE "id" = $1 RETURNING "id"`,
        [owner, codes, buckets, reasons, note],
      );
      return rows.length === 1;
    },
  };
}
