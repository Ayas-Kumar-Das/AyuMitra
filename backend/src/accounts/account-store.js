// Reads and writes account, profile and approved memory records through SQL.
// The API supplies the database connection for the current server mode.

import { randomUUID } from 'node:crypto';

export function createStore(query) {
  const first = async (statement, args) => (await query(statement, args))[0];

  return {
    async account(id) {
      const existing = await first('SELECT settings FROM ayu.accounts WHERE id=$1', [id]);
      if (existing) return existing;
      await query(
        `WITH initialized AS (
        INSERT INTO ayu.accounts(id) VALUES ($1) ON CONFLICT DO NOTHING RETURNING id
      ) INSERT INTO ayu.profiles(account_id,id,kind) SELECT id,$2::uuid,'self' FROM initialized`,
        [id, randomUUID()],
      );
      return first('SELECT settings FROM ayu.accounts WHERE id=$1', [id]);
    },
    settings: (id, patch) =>
      first(
        'UPDATE ayu.accounts SET settings=settings || $2::jsonb WHERE id=$1 RETURNING settings',
        [id, JSON.stringify(patch)],
      ),
    profiles: (id) =>
      query(
        `SELECT id,kind,details,consent AS "authorization",updated_at FROM ayu.profiles
      WHERE account_id=$1 ORDER BY kind,id LIMIT 100`,
        [id],
      ),
    profile: (id, profileId) =>
      first(
        `SELECT id,kind,details,consent AS "authorization",updated_at FROM ayu.profiles
      WHERE account_id=$1 AND id=$2`,
        [id, profileId],
      ),
    addProfile: (id, kind, details, authorization) =>
      first(
        `INSERT INTO ayu.profiles
      (account_id,id,kind,details,consent) VALUES ($1,$2,$3,$4,$5)
      RETURNING id,kind,details,consent AS "authorization",updated_at`,
        [id, randomUUID(), kind, JSON.stringify(details), JSON.stringify(authorization)],
      ),
    updateProfile: (id, profileId, patch, authorization) =>
      first(
        `UPDATE ayu.profiles SET
      details=details || $3::jsonb, updated_at=now(),
      consent=CASE WHEN $4::jsonb IS NULL THEN consent ELSE $4::jsonb END
      WHERE account_id=$1 AND id=$2 RETURNING id,kind,details,consent AS "authorization",updated_at`,
        [
          id,
          profileId,
          JSON.stringify(patch),
          authorization === undefined ? null : JSON.stringify(authorization),
        ],
      ),
    removeProfile: (id, profileId) =>
      first(
        `DELETE FROM ayu.profiles WHERE account_id=$1 AND id=$2
      AND kind <> 'self' RETURNING id`,
        [id, profileId],
      ),
    memory: (id, profileId, kind, before) =>
      query(
        `SELECT id,module,kind,content,share,created_at,confirmed_at,corrections
      FROM ayu.memory WHERE account_id=$1 AND profile_id=$2 AND kind=$3
      AND (kind='fact' OR created_at > now()-interval '30 days')
      AND ($4::uuid IS NULL OR id > $4) ORDER BY id LIMIT 50`,
        [id, profileId, kind, before],
      ),
    context: (id, profileId, module, cross) =>
      query(
        `SELECT module,kind,content FROM ayu.memory
      WHERE account_id=$1 AND profile_id=$2 AND (module=$3 OR ($4 AND share))
      AND (kind='fact' OR created_at > now()-interval '30 days')
      ORDER BY confirmed_at DESC LIMIT 24`,
        [id, profileId, module, cross],
      ),
    addMemory: (id, profileId, module, kind, content, share) =>
      first(
        `INSERT INTO ayu.memory
      (account_id,profile_id,id,module,kind,content,share)
      SELECT $1,$2,$3,$4,$5,$6,$7 FROM ayu.accounts a JOIN ayu.profiles p ON p.account_id=a.id
      WHERE a.id=$1 AND p.id=$2 AND a.settings->>'memoryEnabled'='true'
      AND (p.kind='self' OR p.consent->>'granted'='true')
      AND (p.kind='self' OR $4='tann')
      RETURNING id,module,kind,content,share,created_at,confirmed_at`,
        [id, profileId, randomUUID(), module, kind, content, share],
      ),
    getMemory: (id, memoryId, kind) =>
      first(
        `SELECT m.id,m.module,m.kind,m.content,m.share,m.created_at,m.confirmed_at,m.corrections
      FROM ayu.memory m JOIN ayu.profiles p ON p.account_id=m.account_id AND p.id=m.profile_id
      WHERE m.account_id=$1 AND m.id=$2 AND m.kind=$3
      AND (m.kind='fact' OR m.created_at > now()-interval '30 days')
      AND (p.kind='self' OR p.consent->>'granted'='true')`,
        [id, memoryId, kind],
      ),
    updateMemory: (id, memoryId, content, share, kind) =>
      first(
        `UPDATE ayu.memory m SET
      corrections=corrections || jsonb_build_array(jsonb_build_object('content',content,'at',confirmed_at)),
      content=$3,share=$4,confirmed_at=now()
      WHERE m.account_id=$1 AND m.id=$2 AND m.kind=$5 AND jsonb_array_length(corrections)<20
      AND (m.kind='fact' OR m.created_at > now()-interval '30 days')
      AND EXISTS (SELECT 1 FROM ayu.accounts a JOIN ayu.profiles p ON p.account_id=a.id
        WHERE a.id=m.account_id AND p.id=m.profile_id AND a.settings->>'memoryEnabled'='true'
        AND (p.kind='self' OR p.consent->>'granted'='true'))
      RETURNING id,module,kind,content,share,created_at,confirmed_at,corrections`,
        [id, memoryId, content, share, kind],
      ),
    removeMemory: (id, memoryId, kind) =>
      first('DELETE FROM ayu.memory WHERE account_id=$1 AND id=$2 AND kind=$3 RETURNING id', [
        id,
        memoryId,
        kind,
      ]),
    purgeSummaries: () =>
      query(
        "DELETE FROM ayu.memory WHERE kind='summary' AND created_at <= now()-interval '30 days'",
      ),
    removeAccount: (id) => query('DELETE FROM ayu.accounts WHERE id=$1', [id]),
  };
}
