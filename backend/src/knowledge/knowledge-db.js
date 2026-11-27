// Defines how the local knowledge database stores documents, passages and their search
// representations. The indexing tools and local search use it for AyuTann clinical evidence
// and eligible AyuMann notes.

/** Opens the local knowledge index and defines how passages and search vectors are stored.
 * It is separate from the account and profile database.
 */

import { DatabaseSync } from 'node:sqlite';
import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { existsSync } from 'node:fs';

export const root = new URL('../../datasets/local-reference/', import.meta.url);
export const knowledgePath = fileURLToPath(
  new URL('../../.ayu-knowledge.sqlite', import.meta.url),
);
export const embeddingModels = [
  'gemini-embedding-2',
  'gemini-embedding-2-preview',
  'gemini-embedding-001',
  'text-embedding-004',
];
// Persist selection in the index so deployed readers use the document vectors'
// embedding space, rather than mixing model families after a process restart.
export function storedVectorModel(db) {
  if (!db.prepare("SELECT 1 FROM sqlite_master WHERE name='knowledge_settings'").get())
    return embeddingModels[0];
  const model = db
    .prepare("SELECT value FROM knowledge_settings WHERE key='embedding_model'")
    .get()?.value;
  return embeddingModels.includes(model) ? model : embeddingModels[0];
}
export let vectorModel = embeddingModels[0];
if (existsSync(knowledgePath)) {
  const db = new DatabaseSync(knowledgePath, { readOnly: true });
  try {
    vectorModel = storedVectorModel(db);
  } finally {
    db.close();
  }
}
export function selectVectorModel(db, model) {
  if (!embeddingModels.includes(model)) throw new Error('Unsupported embedding model');
  db.prepare("INSERT OR REPLACE INTO knowledge_settings VALUES('embedding_model',?)").run(
    model,
  );
  vectorModel = model;
}
export const dimension = 768;
export const version = 2;
export const digest = (text) => createHash('sha256').update(text).digest('hex');

export function initKnowledge(path = knowledgePath) {
  const db = new DatabaseSync(path);
  db.exec(`
    PRAGMA busy_timeout=4000;
    CREATE TABLE IF NOT EXISTS documents(id TEXT PRIMARY KEY, fingerprint TEXT NOT NULL, details TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS passages(id TEXT PRIMARY KEY, document TEXT NOT NULL, module TEXT NOT NULL,
      hosted INTEGER NOT NULL, data TEXT NOT NULL, hash TEXT NOT NULL);
    CREATE INDEX IF NOT EXISTS passages_module ON passages(module,hosted);
    CREATE VIRTUAL TABLE IF NOT EXISTS passage_search USING fts5(id UNINDEXED,title,terms,excerpt,
      tokenize='unicode61 remove_diacritics 2 categories ''L* N* Co M*''');
    CREATE TABLE IF NOT EXISTS vectors(model TEXT, dimension INTEGER, kind TEXT, hash TEXT, vector BLOB,
      PRIMARY KEY(model,dimension,kind,hash));
    CREATE TABLE IF NOT EXISTS embedding_budget(day TEXT PRIMARY KEY, attempts INTEGER NOT NULL, estimatedTokens INTEGER NOT NULL);
    CREATE TABLE IF NOT EXISTS knowledge_settings(key TEXT PRIMARY KEY,value TEXT NOT NULL);
  `);
  return db;
}

export function vectorBlob(values) {
  if (values.length !== dimension || values.some((value) => !Number.isFinite(value)))
    throw new Error('Invalid embedding vector.');
  const norm = Math.hypot(...values);
  if (!norm) throw new Error('Empty embedding vector.');
  const blob = Buffer.alloc(dimension * 4);
  values.forEach((value, index) => blob.writeFloatLE(value / norm, index * 4));
  return blob;
}

export function cosine(a, b) {
  if (!a || !b || !a.byteLength || a.byteLength !== b.byteLength || a.byteLength % 4)
    return 0;
  const left = new DataView(a.buffer, a.byteOffset, a.byteLength);
  const right = new DataView(b.buffer, b.byteOffset, b.byteLength);
  let score = 0,
    normA = 0,
    normB = 0;
  for (let i = 0; i < a.byteLength; i += 4) {
    const x = left.getFloat32(i, true),
      y = right.getFloat32(i, true);
    if (!Number.isFinite(x) || !Number.isFinite(y)) return 0;
    score += x * y;
    normA += x * x;
    normB += y * y;
  }
  return normA && normB ? Math.max(-1, Math.min(1, score / Math.sqrt(normA * normB))) : 0;
}
