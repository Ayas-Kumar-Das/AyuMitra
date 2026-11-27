// Checks which guideline passages and reviewed notes can be sent to an outside model. AyuTann
// clinical search and AyuMann note selection use these checks before including evidence in
// replies.

/** Checks exact note permissions or canonical, provenance-verified AyuTann PDF evidence.
 * Embedding approval remains separate; empty or garbled review pages stay local.
 */
import { readFileSync, existsSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import { knowledgePath } from './knowledge-db.js';
import { cleanClinicalExcerpt } from './clinical-text.js';
import { digest, root } from './knowledge-db.js';

const approvals = new Map(
  JSON.parse(readFileSync(new URL('inventory.json', root), 'utf8')).map((note) => [
    note.id,
    note,
  ]),
);

// Public publisher provenance is checked against the preserved manifest and the
// canonical indexed passage. A bulk flag alone never grants hosted eligibility.
const clinicalSources = new Map();
const canonicalStatements = new WeakMap();
for (const name of ['icmr', 'clinical-resources']) {
  const path = new URL('../medical-knowledge/processed/' + name + '/manifest.json', root);
  // Serverless readers use the separately approved Neon corpus. Missing local
  // manifests grant no local PDF permissions and must not crash module loading.
  if (!existsSync(path)) continue;
  const manifest = JSON.parse(readFileSync(path, 'utf8').replace(/^\uFEFF/, ''));
  for (const doc of manifest.documents) {
    const url = doc.officialSourceUrl || doc.sourceUrl;
    if (
      !url ||
      !/Indian Council of Medical Research|World Health Organization|Ministry of Health|Centers for Disease Control/i.test(
        doc.publisher,
      )
    )
      continue;
    if (
      ![
        'www.icmr.gov.in',
        'www.who.int',
        'iris.who.int',
        'nhm.gov.in',
        'www.nhm.gov.in',
        'www.cdc.gov',
      ].includes(new URL(url).hostname)
    )
      continue;
    clinicalSources.set(doc.sha256, { publisher: doc.publisher, url });
  }
}
// This is a text-quality gate, not a clinical or flowchart-layout validation.
// Keep Unicode letters for Indian languages; reject corrupted/control characters
// and pages dominated by symbols or isolated OCR glyphs.
export function readableClinicalExcerpt(text) {
  if (typeof text !== 'string') return false;
  const cleaned = cleanClinicalExcerpt(text);
  if (cleaned.length < 120 || /[\uFFFD\u0000-\u0008\u000B\u000E-\u001F]/u.test(cleaned))
    return false;
  const letters = cleaned.match(/\p{L}/gu) ?? [];
  const words = cleaned.match(/[\p{L}\p{M}]{2,}/gu) ?? [];
  return (
    letters.length / cleaned.length >= 0.45 &&
    words.length >= 12 &&
    !/([^\s])\1{12,}/u.test(cleaned) &&
    !/\S{100,}/u.test(cleaned)
  );
}
function permitsClinicalPassage(source, canonicalDb) {
  const authority = clinicalSources.get(source.sourceHash);
  if (
    !authority ||
    source.module !== 'tann' ||
    source.kind !== 'pdf_excerpt' ||
    source.publisherHomepageOnly ||
    source.publisher !== authority.publisher ||
    source.url !== authority.url
  )
    return false;
  const db = canonicalDb ?? new DatabaseSync(knowledgePath, { readOnly: true });
  try {
    if (!canonicalStatements.has(db))
      canonicalStatements.set(db, db.prepare('SELECT data FROM passages WHERE id=?'));
    const row = canonicalStatements.get(db).get(source.id);
    if (!row) return false;
    const stored = JSON.parse(row.data);
    return (
      stored.module === 'tann' &&
      stored.kind === 'pdf_excerpt' &&
      !stored.publisherHomepageOnly &&
      stored.publisher === authority.publisher &&
      stored.url === authority.url &&
      stored.sourceHash === source.sourceHash &&
      stored.hash === source.hash &&
      (!stored.reviewRequired || readableClinicalExcerpt(stored.excerpt)) &&
      (stored.bulk ? cleanClinicalExcerpt(stored.excerpt) : stored.excerpt) ===
        source.excerpt
    );
  } finally {
    if (!canonicalDb) db.close();
  }
}

export function permitsHostedEvidence(source, operation, { db } = {}) {
  const note = approvals.get(source.id);
  if (!note)
    return operation === 'google-synthetic' && permitsClinicalPassage(source, db);
  if (
    !note ||
    !note.permissions ||
    source.hosted !== true ||
    source.bulk ||
    (source.kind && source.kind !== 'author_note') ||
    note.module !== source.module ||
    note.title !== source.title ||
    note.url !== source.url ||
    note.page !== source.page ||
    note.section !== source.section ||
    typeof source.excerpt !== 'string' ||
    digest(source.excerpt) !== note.permissions.textSha256
  )
    return false;
  return operation === 'embed'
    ? note.permissions.hostedEmbedding === true
    : operation === 'google-synthetic' && note.permissions.hostedGeneration === operation;
}
