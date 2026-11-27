// Creates and saves numerical representations of eligible AyuTann guideline passages so
// searches can match meaning as well as words. The knowledge preparation command uses it to
// resume incomplete batches and respect provider limits.

/** Checkpoints approved clinical document embeddings in SQLite, in batches of up
 * to 25. Explicit Free confirmation authorizes this offline preparation job.
 * Provider quota/access errors stop safely; completed batches survive a rerun.
 */
import { setTimeout as sleep } from 'node:timers/promises';
import { DatabaseSync } from 'node:sqlite';
import {
  initKnowledge,
  knowledgePath,
  dimension,
  selectVectorModel,
  storedVectorModel,
} from './knowledge-db.js';
import { cleanClinicalExcerpt } from './clinical-text.js';
import { permitsHostedEvidence } from './hosted-evidence-policy.js';
import { createGeminiEmbeddings } from './gemini-embeddings.js';

// Retry temporary minute limits, never a daily/access restriction. Honour a
// longer provider delay; 65 seconds is the minimum rate-limit backoff.
export function embeddingRateLimitWait(error) {
  if (error.status !== 429) return null;
  if (
    error.limits?.some(
      (limit) => /PerDay|daily/i.test(limit.id ?? '') || Number(limit.value) === 0,
    )
  )
    return null;
  if (
    error.limits?.length &&
    !error.limits.every((limit) => /PerMinute/i.test(limit.id ?? ''))
  )
    return null;
  return Math.max(65000, (Number(error.retryAfter) || 0) * 1000);
}

// This local-only operation also repairs links left by an interrupted job. It
// never contacts a provider, re-embeds text, or changes the clinical content.
export function clinicalEmbeddingStatus({
  path = knowledgePath,
  linkCached = false,
} = {}) {
  const db = new DatabaseSync(path, { readOnly: !linkCached });
  try {
    const model = storedVectorModel(db);
    const eligible = db
      .prepare("SELECT data FROM passages WHERE module='tann'")
      .all()
      .map((row) => JSON.parse(row.data))
      .map((row) => ({
        ...row,
        excerpt: row.bulk ? cleanClinicalExcerpt(row.excerpt) : row.excerpt,
      }))
      .filter((row) => permitsHostedEvidence(row, 'google-synthetic', { db }));
    const has = db.prepare(
      "SELECT 1 FROM vectors WHERE model=? AND dimension=? AND kind='passage' AND hash=?",
    );
    const covered = eligible.filter((row) => has.get(model, dimension, row.hash));
    if (linkCached) {
      db.exec('BEGIN IMMEDIATE');
      try {
        const update = db.prepare(
          "UPDATE passages SET data=json_set(data,'$.embeddingHash',hash) WHERE id=?",
        );
        covered.forEach((row) => update.run(row.id));
        db.exec('COMMIT');
      } catch (error) {
        db.exec('ROLLBACK');
        throw error;
      }
    }
    return {
      status: covered.length === eligible.length ? 'complete' : 'partial',
      model,
      dimension,
      eligiblePassages: eligible.length,
      coveredPassages: covered.length,
      eligibleUniqueHashes: new Set(eligible.map((row) => row.hash)).size,
      coveredUniqueHashes: new Set(covered.map((row) => row.hash)).size,
      remainingUniqueHashes: new Set(
        eligible
          .filter((row) => !has.get(model, dimension, row.hash))
          .map((row) => row.hash),
      ).size,
      integrity: db.prepare('PRAGMA integrity_check').get().integrity_check,
    };
  } finally {
    db.close();
  }
}

export async function embedClinicalPassages({
  env = process.env,
  path = knowledgePath,
  client = createGeminiEmbeddings({ env }),
  onProgress = console.log,
  wait = sleep,
} = {}) {
  const db = initKnowledge(path);
  let requests = 0,
    saved = 0;
  try {
    const model = await client.discover();
    selectVectorModel(db, model);
    const eligible = db
      .prepare("SELECT data FROM passages WHERE module='tann' ORDER BY id")
      .all()
      .map(({ data }) => JSON.parse(data))
      .map((source) => ({
        ...source,
        excerpt: source.bulk ? cleanClinicalExcerpt(source.excerpt) : source.excerpt,
      }))
      .filter((source) => permitsHostedEvidence(source, 'google-synthetic', { db }));
    const cached = db.prepare(
      "SELECT 1 FROM vectors WHERE model=? AND dimension=? AND kind='passage' AND hash=?",
    );
    const update = db.prepare('UPDATE passages SET data=? WHERE id=?');
    const remaining = [
      ...new Map(
        eligible
          .filter((row) => !cached.get(model, dimension, row.hash))
          .map((row) => [row.hash, row]),
      ).values(),
    ];
    const batchSize = 25,
      delay = Number(env.AYU_EMBED_BATCH_DELAY_MS ?? 13000);
    const cap = Number(env.AYU_EMBED_RPD ?? 200),
      chars = Number(env.AYU_EMBED_DAILY_CHARS ?? 20_000_000);
    if (
      !Number.isInteger(cap) ||
      cap < 1 ||
      cap > 1000 ||
      !Number.isInteger(chars) ||
      chars < 256 ||
      chars > 100_000_000
    )
      throw new Error('Invalid clinical embedding budget.');
    if (!Number.isInteger(delay) || delay < 13000 || delay > 300000)
      throw new Error('Embedding batch delay must be at least 13000 ms.');
    onProgress(
      JSON.stringify({
        event: 'clinical_embedding_start',
        model,
        dimension,
        eligible: eligible.length,
        pendingUniqueVectors: remaining.length,
        batchSize,
        delayMs: delay,
        batches: Math.ceil(remaining.length / batchSize),
      }),
    );
    for (let offset = 0; offset < remaining.length; offset += batchSize) {
      const rows = remaining.slice(offset, offset + batchSize),
        texts = rows.map(
          (row) =>
            'title: ' + row.title + ' | text: ' + cleanClinicalExcerpt(row.excerpt),
        );
      const cost = texts.reduce((n, text) => n + Buffer.byteLength(text), 0),
        day = new Date().toISOString().slice(0, 10);
      const budget = db.prepare('SELECT * FROM embedding_budget WHERE day=?').get(day);
      if ((budget?.attempts ?? 0) >= cap || (budget?.estimatedTokens ?? 0) + cost > chars)
        throw new Error('Local embedding budget reached; completed batches are saved.');
      db.prepare(
        `INSERT INTO embedding_budget VALUES(?,1,?) ON CONFLICT(day) DO UPDATE SET attempts=attempts+1,estimatedTokens=estimatedTokens+excluded.estimatedTokens`,
      ).run(day, cost);
      requests++;
      let blobs;
      for (let retry = 0; ; retry++) {
        try {
          blobs = await client.batch(model, texts);
          break;
        } catch (error) {
          // Respect explicit minute quota signals. Daily/project/access failures
          // are not retried, and no alternate key/project is used to evade quota.
          const backoff = embeddingRateLimitWait(error);
          if (backoff === null || retry >= 2) throw error;
          onProgress(
            JSON.stringify({
              event: 'clinical_embedding_quota_wait',
              seconds: backoff / 1000,
            }),
          );
          await wait(backoff);
        }
      }
      db.exec('BEGIN IMMEDIATE');
      try {
        const insert = db.prepare(
          "INSERT OR REPLACE INTO vectors VALUES(?,?,'passage',?,?)",
        );
        const link = db.prepare(
          "UPDATE passages SET data=json_set(data,'$.embeddingHash',hash) WHERE module='tann' AND hash=?",
        );
        rows.forEach((row, i) => {
          insert.run(model, dimension, row.hash, blobs[i]);
          link.run(row.hash);
        });
        db.exec('COMMIT');
      } catch (error) {
        db.exec('ROLLBACK');
        throw error;
      }
      saved += rows.length;
      onProgress(
        JSON.stringify({
          event: 'clinical_embedding_checkpoint',
          requests,
          saved,
          remaining: remaining.length - offset - rows.length,
        }),
      );
      if (offset + batchSize < remaining.length) await wait(delay);
    }
    // Refresh every linked passage, including duplicates and vectors cached by a
    // previous interrupted job. Keep old vectors/model families independently.
    db.exec('BEGIN IMMEDIATE');
    try {
      for (const row of eligible)
        if (cached.get(model, dimension, row.hash)) {
          const original = JSON.parse(
            db.prepare('SELECT data FROM passages WHERE id=?').get(row.id).data,
          );
          update.run(JSON.stringify({ ...original, embeddingHash: row.hash }), row.id);
        }
      db.exec('COMMIT');
    } catch (error) {
      db.exec('ROLLBACK');
      throw error;
    }
    return {
      model,
      dimension,
      eligiblePassages: eligible.length,
      coveredPassages: eligible.filter((row) => cached.get(model, dimension, row.hash))
        .length,
      requests,
      savedUniqueVectors: saved,
      integrity: db.prepare('PRAGMA integrity_check').get().integrity_check,
    };
  } finally {
    db.close();
  }
}
