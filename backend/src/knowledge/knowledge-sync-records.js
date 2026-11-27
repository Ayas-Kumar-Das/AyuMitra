// Reads eligible AyuTann clinical passages from the local database and prepares human-readable
// document and passage records. The upload command uses these records to copy approved
// clinical references to the online database.

/** Reads the canonical SQLite library and exports only hosted-approved, embedded
 * AyuTann passages. Public titles and real source filenames become Console labels.
 * Raw datasets, SQLite IDs, source hashes and original source rights are preserved.
 */
import { DatabaseSync } from 'node:sqlite';
import { readFileSync } from 'node:fs';
import {
  knowledgePath,
  storedVectorModel,
  dimension,
  digest,
  root,
} from './knowledge-db.js';
import { permitsHostedEvidence } from './hosted-evidence-policy.js';
import { cleanClinicalExcerpt } from './clinical-text.js';

const slug = (value) =>
  String(value)
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 170) || 'clinical-document';
const noteFiles = new Map(
  JSON.parse(readFileSync(new URL('inventory.json', root), 'utf8')).map((note) => [
    note.id,
    note.file,
  ]),
);
export function readableSourceFile(source) {
  const original = String(
    source.filename || source.origin || noteFiles.get(source.id) || '',
  )
    .replace(/\\/g, '/')
    .split('/')
    .at(-1);
  const name = original
    ?.replace(/^(?:[a-f0-9]{16,64}[-_])+/i, '')
    .replace(/[\u0000-\u001f]/g, '')
    .trim();
  return name && /[a-z]{2}/i.test(name)
    ? name
    : String(source.title || source.id)
        .replace(/[<>:"/\\|?*]/g, ' ')
        .trim() + (source.kind === 'pdf_excerpt' ? '.pdf' : '.txt');
}
const publisherPrefix = (value) =>
  /ICMR|Indian Council/i.test(value)
    ? 'icmr'
    : /World Health|WHO/i.test(value)
      ? 'who'
      : /Ministry|MoHFW|NHM/i.test(value)
        ? 'mohfw'
        : /CDC|Centers for Disease/i.test(value)
          ? 'cdc'
          : 'clinical';

export function clinicalSyncRecords(path = knowledgePath) {
  const db = new DatabaseSync(path, { readOnly: true });
  try {
    const model = storedVectorModel(db),
      groups = new Map(),
      passages = [];
    const vector = db.prepare(
      "SELECT vector FROM vectors WHERE model=? AND dimension=? AND kind='passage' AND hash=?",
    );
    let missing = 0;
    for (const { data } of db
      .prepare("SELECT data FROM passages WHERE module='tann' ORDER BY id")
      .all()) {
      const source = JSON.parse(data),
        cleaned = {
          ...source,
          excerpt: source.bulk ? cleanClinicalExcerpt(source.excerpt) : source.excerpt,
        };
      if (!permitsHostedEvidence(cleaned, 'google-synthetic', { db })) continue;
      const blob = vector.get(model, dimension, source.hash)?.vector;
      if (!blob) {
        missing++;
        continue;
      }
      if (blob.byteLength !== dimension * 4)
        throw new Error('Clinical vector dimension validation failed.');
      const values = Array.from({ length: dimension }, (_, i) =>
        new DataView(blob.buffer, blob.byteOffset, blob.byteLength).getFloat32(
          i * 4,
          true,
        ),
      );
      if (values.some((value) => !Number.isFinite(value)) || !Math.hypot(...values))
        throw new Error('Clinical vector contains invalid values.');
      const file = readableSourceFile(source),
        key = source.sourceHash || source.document || source.id;
      if (!groups.has(key))
        groups.set(key, {
          key,
          document_title: source.title,
          source_file_name: file,
          publisher_organization:
            source.publisher || source.source || 'Reviewed reference note',
          source_url: source.url,
          source_file_hash: source.sourceHash || null,
          original_document_ids: new Set(),
          passage_count: 0,
        });
      const document = groups.get(key);
      document.original_document_ids.add(source.document || source.id);
      document.passage_count++;
      passages.push({
        passage_id: source.id,
        group: key,
        source_file_name: document.source_file_name,
        document_title: source.title,
        section_heading: source.section || null,
        page_number:
          Number.isInteger(source.page) && source.page > 0 ? source.page : null,
        passage_text: cleaned.excerpt,
        passage_hash: source.hash,
        clean_text_hash: digest(cleaned.excerpt),
        source_kind: source.kind || 'author_note',
        source_rights_note: source.rights || null,
        review_required: Boolean(source.reviewRequired),
        hosted_approved: true,
        embedding_model: model,
        embedding_dimension: dimension,
        embedding_vector: values,
      });
    }
    if (missing)
      throw new Error(
        'Finish clinical embedding before syncing: ' +
          missing +
          ' eligible passages are missing vectors.',
      );
    const used = new Set(),
      documents = [...groups.values()].sort((a, b) => a.key.localeCompare(b.key));
    for (const document of documents) {
      const prefix = publisherPrefix(document.publisher_organization),
        base = slug(prefix + ' ' + document.document_title);
      let label = base;
      if (used.has(label))
        label = slug(base + ' ' + document.source_file_name.replace(/\.[^.]+$/, ''));
      let suffix = 2,
        unique = label;
      while (used.has(unique)) unique = label + '-version-' + suffix++;
      document.document_slug = unique;
      document.original_document_ids = [...document.original_document_ids];
      used.add(unique);
    }
    const labels = new Map(
      documents.map((document) => [document.key, document.document_slug]),
    );
    return {
      model,
      dimension,
      documents: documents.map(({ key, ...document }) => document),
      passages: passages.map(({ group, ...passage }) => ({
        ...passage,
        document_slug: labels.get(group),
      })),
      integrity: db.prepare('PRAGMA integrity_check').get().integrity_check,
    };
  } finally {
    db.close();
  }
}
