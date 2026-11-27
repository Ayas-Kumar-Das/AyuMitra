// Imports reviewed source passages and can cache approved Gemini Embedding 2 vectors.
// The command uses source permissions from the local reference inventory.

import { readFileSync, statSync, writeFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { parseEnv } from 'node:util';
import { fileURLToPath } from 'node:url';
import { setTimeout as sleep } from 'node:timers/promises';
import { googleFixtures } from '../ai/google-fixtures.js';
import { permitsHostedEvidence } from '../knowledge/hosted-evidence-policy.js';
import {
  embedClinicalPassages,
  clinicalEmbeddingStatus,
} from '../knowledge/embed-clinical-passages.js';
import {
  root,
  knowledgePath,
  initKnowledge,
  digest,
  version,
  vectorBlob,
  vectorModel,
  dimension,
} from '../knowledge/knowledge-db.js';

const backend = new URL('../../', import.meta.url);
const load = (url) => JSON.parse(readFileSync(url, 'utf8').replace(/^\uFEFF/, ''));
const [action, ...flags] = process.argv.slice(2);
const env = { ...process.env };
for (const file of ['.env', '.env.local', '.env.conversation.local']) {
  try {
    Object.assign(env, parseEnv(readFileSync(new URL(file, backend), 'utf8')));
  } catch (error) {
    if (error.code !== 'ENOENT') throw error;
  }
}
Object.assign(env, process.env);

function inputs() {
  const notes = load(new URL('inventory.json', root)).map(
    ({ file, terms, requires, ...doc }) => ({
      ...doc,
      hosted: true,
      note: true,
      passages: [
        { terms, requires, excerpt: readFileSync(new URL(file, root), 'utf8').trim() },
      ],
    }),
  );
  const reviewed = load(new URL('documents.json', root));
  const bulk = [];
  const seen = new Set();
  const manifests = new URL('../medical-knowledge/processed/', root);
  const rights = load(
    new URL('clinical-resources/rights-report.json', manifests),
  ).documents;
  for (const manifest of ['icmr', 'clinical-resources']) {
    for (const doc of load(new URL(manifest + '/manifest.json', manifests)).documents) {
      const policy = rights[doc.id]?.rightsStatus ?? '';
      const url =
        doc.officialSourceUrl ??
        doc.sourceUrl ??
        (doc.id === 'clinical-1341a83bc53c2ea6aa9b'
          ? 'https://nhm.gov.in/nhm/index1.php?lang=1&level=2&lid=152&sublinkid=1081'
          : null);
      const icmr =
        manifest === 'icmr' &&
        doc.collection === 'icmr-guidelines' &&
        doc.publisher === 'Indian Council of Medical Research (ICMR)' &&
        url?.startsWith('https://www.icmr.gov.in/icmrobject/') &&
        doc.licenseStatus === 'unverified from sampled pages';
      const primary =
        (manifest === 'icmr'
          ? doc.collection === 'icmr-stw'
          : /\b(?:anemia|anaemia|menstru\w*|pcos|endometriosis|antenatal|postnatal|rti|sti)\b/i.test(
              doc.title + ' ' + (doc.sourcePaths ?? []).join(' '),
            ) && /Ministry of Health|National Health Mission/i.test(doc.publisher)) &&
        !/ethics|veterinary|c-ssrs|columbia|administrative/i.test(doc.title);
      const allowed =
        /^(CC BY-NC-SA 3\.0 IGO stated in PDF|Local notice permits reproduction and excerpts|CDC declares MMWR series material public domain)/.test(
          policy,
        );
      if (
        (!icmr && !allowed && !primary) ||
        (!url?.startsWith('https://') && !primary) ||
        seen.has(doc.sha256)
      )
        continue;
      seen.add(doc.sha256);
      bulk.push({
        id: 'bulk-' + doc.id,
        archiveDocument: doc.id,
        manifest,
        bulk: true,
        hosted: false,
        ...(doc.id === 'clinical-415409ec62455d27c224'
          ? { layoutReviewPages: [80] }
          : {}),
        localReview: primary || undefined,
        module: 'tann',
        ...(doc.sourceUrl || doc.officialSourceUrl
          ? {}
          : { sourceUrl: url || 'https://nhm.gov.in/', publisherHomepageOnly: !url }),
        language: doc.language ?? 'en',
        date: doc.publicationYear ?? doc.year,
        edition: doc.edition,
        rights:
          (primary
            ? 'User-requested private local text indexing; publication-specific rights and layout review remain recorded. No redistribution approval inferred.'
            : icmr
              ? 'ICMR official website reproduction policy, accurate attributed local reproduction.'
              : policy) +
          ' Indexed locally; any hosted evidence use requires a separate canonical provenance and page-review check.',
        policyUrl: icmr
          ? 'https://www.icmr.gov.in/copyright-policy'
          : (rights[doc.id]?.termsUrl ?? url),
      });
    }
  }
  const mhgap = reviewed.find((spec) => spec.id === 'who-mhgap-2023-anxiety');
  bulk.push({
    ...mhgap,
    id: 'bulk-who-mhgap-2023',
    bulk: true,
    extract: undefined,
    topic: undefined,
  });
  return [...notes, ...reviewed, ...bulk];
}

// Identify when a source or the extraction rules have changed since the last import.
function fingerprint(spec) {
  if (spec.note) return digest(JSON.stringify([version, spec]));
  const location = spec.file
    ? new URL('datasets/' + spec.file, backend)
    : new URL(
        load(
          new URL(
            'datasets/medical-knowledge/processed/' + spec.manifest + '/manifest.json',
            backend,
          ),
        ).archive.path,
        backend,
      );
  const { size, mtimeMs } = statSync(location);
  const extraction = readFileSync(
    new URL('../knowledge/extract-reference.py', import.meta.url),
    'utf8',
  );
  return digest(JSON.stringify([version, spec, size, mtimeMs, extraction]));
}

// Run the existing Python worker with one approved document selection and read the returned page data.
function extract(spec) {
  if (spec.note)
    return {
      meta: { title: spec.title, publisher: spec.publisher, url: spec.url },
      passages: spec.passages,
      failures: [],
    };
  const result = spawnSync(
    env.AYU_PYTHON || 'python',
    [fileURLToPath(new URL('../knowledge/extract-reference.py', import.meta.url))],
    {
      cwd: fileURLToPath(backend),
      input: JSON.stringify(spec),
      encoding: 'utf8',
      timeout: spec.bulk ? 240000 : 30000,
      maxBuffer: spec.bulk ? 24_000_000 : 400000,
    },
  );
  if (result.error || result.status !== 0)
    throw new Error(
      result.stderr?.trim().split('\n').at(-1) ||
        result.error?.message ||
        'PDF extraction failed',
    );
  return JSON.parse(result.stdout);
}

// Check source fingerprints and update the saved passages for reviewed selections that changed.
function ingest() {
  const notesOnly = flags.includes('--notes-only');
  const selectedIds = flags
    .find((flag) => flag.startsWith('--ids='))
    ?.slice(6)
    .split(',');
  const targeted = flags.includes('--primary-care') || Boolean(selectedIds);
  const specs = inputs().filter((spec) =>
    selectedIds
      ? selectedIds.includes(spec.id)
      : targeted
        ? spec.localReview
        : !notesOnly || spec.note,
  );
  const dry = flags.includes('--dry-run');
  const validate = flags.includes('--validate');
  const db = dry || validate ? null : initKnowledge();
  const report = [];
  try {
    for (const spec of specs) {
      try {
        if (!spec.rights || !['tann', 'mann'].includes(spec.module))
          throw new Error('Source requires a permission decision.');
        const key = fingerprint(spec);
        if (
          targeted &&
          !selectedIds &&
          db?.prepare('SELECT id FROM documents WHERE id=?').get(spec.id)
        ) {
          report.push({ id: spec.id, status: 'already_indexed' });
          continue;
        }
        if (dry) {
          report.push({
            id: spec.id,
            status: 'eligible',
            plannedPages: spec.extract?.length ?? 0,
            hosted: spec.hosted ?? false,
          });
          continue;
        }
        if (
          db?.prepare('SELECT fingerprint FROM documents WHERE id=?').get(spec.id)
            ?.fingerprint === key
        ) {
          const previous = JSON.parse(
            db.prepare('SELECT details FROM documents WHERE id=?').get(spec.id).details,
          );
          if (spec.bulk || !previous.failures.length) {
            report.push({ ...previous, status: 'unchanged' });
            continue;
          }
        }
        const result = extract(spec);
        // A page flagged during retrieval review cannot enter the index on the next run.
        for (const page of spec.layoutReviewPages ?? []) {
          result.passages = result.passages.filter((passage) => passage.page !== page);
          if (!result.failures.some((failure) => failure.page === page)) {
            result.failures.push({
              page,
              reason: 'Visual review found interleaved figure captions and prose',
            });
          }
        }
        if (!result.passages.length) {
          report.push({
            id: spec.id,
            bulk: spec.bulk,
            status: 'failed',
            pages: result.pages,
            reason: 'No eligible page produced usable passages',
            failures: result.failures,
          });
          continue;
        }
        const { title, publisher, filename, origin } = result.meta;
        const url = result.meta.url ?? spec.sourceUrl;
        if (new URL(url).protocol !== 'https:') throw new Error('Invalid source URL.');
        const seen = new Set();
        const rows = result.passages.flatMap((passage, index) => {
          const hash = digest(passage.excerpt);
          if (seen.has(hash)) return [];
          seen.add(hash);
          return [
            {
              id: spec.note ? spec.id : spec.id + '-p' + passage.page + '-' + (index + 1),
              document: spec.id,
              module: spec.module,
              title,
              publisher,
              url,
              filename,
              origin,
              sourceHash: result.sourceHash,
              language: spec.language ?? 'en',
              date: spec.date,
              topic: spec.topic,
              rights: spec.rights,
              policyUrl: spec.policyUrl,
              section: passage.section ?? spec.section,
              page: passage.page ?? spec.page,
              kind: spec.note ? 'author_note' : 'pdf_excerpt',
              localReview: spec.localReview,
              publisherHomepageOnly: spec.publisherHomepageOnly,
              hosted: spec.hosted === true,
              bulk: spec.bulk || undefined,
              edition: spec.edition,
              requiresConcepts: spec.requiresConcepts,
              hash,
              ...passage,
              section: passage.section ?? spec.section,
              page: passage.page ?? spec.page,
              embeddingHash: spec.hosted
                ? digest('title: ' + title + ' | text: ' + passage.excerpt)
                : null,
            },
          ];
        });
        const details = {
          id: spec.id,
          status: validate ? 'validated' : 'indexed',
          pages: result.pages ?? 0,
          selectedPages: spec.bulk ? result.pages : (spec.extract?.length ?? 0),
          indexedPages: [
            ...new Set(rows.map((row) => row.page).filter(Number.isInteger)),
          ],
          archiveDocument: spec.archiveDocument,
          bulk: spec.bulk,
          sourceHash: result.sourceHash,
          passages: rows.length,
          textBytes: rows.reduce((n, row) => n + Buffer.byteLength(row.excerpt), 0),
          duplicates: result.passages.length - rows.length,
          failures: result.failures,
        };
        if (db) {
          db.exec('BEGIN IMMEDIATE');
          try {
            db.prepare(
              'DELETE FROM passage_search WHERE id IN (SELECT id FROM passages WHERE document=?)',
            ).run(spec.id);
            db.prepare('DELETE FROM passages WHERE document=?').run(spec.id);
            const store = db.prepare('INSERT INTO passages VALUES(?,?,?,?,?,?)');
            const fts = db.prepare('INSERT INTO passage_search VALUES(?,?,?,?)');
            for (const row of rows) {
              store.run(
                row.id,
                spec.id,
                row.module,
                Number(row.hosted),
                JSON.stringify(row),
                row.hash,
              );
              fts.run(row.id, row.title, row.terms, row.excerpt);
            }
            db.prepare('INSERT OR REPLACE INTO documents VALUES(?,?,?)').run(
              spec.id,
              key,
              JSON.stringify(details),
            );
            db.exec('COMMIT');
          } catch (error) {
            db.exec('ROLLBACK');
            throw error;
          }
        }
        report.push(details);
      } catch (error) {
        const restricted =
          spec.bulk && error.message.includes('Publication-specific rights notice');
        report.push({
          id: spec.id,
          archiveDocument: spec.archiveDocument,
          bulk: spec.bulk,
          status: restricted ? 'excluded' : 'failed',
          reason: error.message,
        });
      }
    }
    if (db && !notesOnly && !targeted) {
      const allowed = new Set(specs.map((spec) => spec.id));
      const stale = db
        .prepare('SELECT id FROM documents')
        .all()
        .filter((row) => !allowed.has(row.id));
      db.exec('BEGIN IMMEDIATE');
      try {
        for (const { id } of stale) {
          db.prepare(
            'DELETE FROM passage_search WHERE id IN (SELECT id FROM passages WHERE document=?)',
          ).run(id);
          db.prepare('DELETE FROM passages WHERE document=?').run(id);
          db.prepare('DELETE FROM documents WHERE id=?').run(id);
        }
        db.exec('COMMIT');
      } catch (error) {
        db.exec('ROLLBACK');
        throw error;
      }
    }
  } finally {
    db?.close();
  }
  if (db)
    writeFileSync(
      new URL(
        selectedIds
          ? 'knowledge-selected-ingestion.json'
          : targeted
            ? 'knowledge-primary-care-ingestion.json'
            : notesOnly
              ? 'knowledge-notes-ingestion.json'
              : 'knowledge-ingestion.json',
        backend,
      ),
      JSON.stringify(report, null, 2) + '\n',
    );
  console.log(JSON.stringify({ index: db ? knowledgePath : null, report }, null, 2));
  if (
    report.some((row) => row.status === 'failed' || (!row.bulk && row.failures?.length))
  )
    process.exitCode = 1;
}

// Cache vectors for approved content so eligible searches can reuse them without a new request.
async function embeddings() {
  if (
    !flags.includes('--confirm-free') ||
    env.GEMINI_FREE_TIER_CONFIRMED !== 'true' ||
    !env.GEMINI_API_KEY
  ) {
    throw new Error(
      'Embedding requires the confirmed Free key and --confirm-free. Only approved notes and fixed queries are submitted.',
    );
  }
  statSync(knowledgePath);
  const db = initKnowledge();
  const base = 'https://generativelanguage.googleapis.com/v1beta/models/' + vectorModel;
  const headers = {
    'x-goog-api-key': env.GEMINI_API_KEY,
    'Content-Type': 'application/json',
  };
  const params = { headers, redirect: 'error', signal: AbortSignal.timeout(15000) };
  const cap = Number(env.AYU_EMBED_RPD ?? 20);
  const tokenCap = Number(env.AYU_EMBED_DAILY_CHARS ?? 22000);
  if (
    !Number.isInteger(cap) ||
    cap < 1 ||
    cap > 60 ||
    !Number.isInteger(tokenCap) ||
    tokenCap < 256 ||
    tokenCap > 50000
  )
    throw new Error('Invalid embedding budget.');
  let actual = 0,
    cached = 0;
  try {
    const notes = db
      .prepare('SELECT data FROM passages WHERE hosted=1 ORDER BY id')
      .all()
      .map((row) => JSON.parse(row.data))
      .filter((note) => permitsHostedEvidence(note, 'embed'));
    const approved = [
      ...notes.map((row) => ({
        kind: 'passage',
        value: 'title: ' + row.title + ' | text: ' + row.excerpt,
      })),
      ...Object.values(googleFixtures)
        .flat()
        .map((value) => ({ kind: 'query', value })),
    ];
    const cachedVector = db.prepare(
      'SELECT 1 FROM vectors WHERE model=? AND dimension=? AND kind=? AND hash=?',
    );
    const needsProvider = approved.some(
      ({ kind, value }) => !cachedVector.get(vectorModel, dimension, kind, digest(value)),
    );
    if (needsProvider) {
      const metadata = await fetch(base, params);
      if (
        !metadata.ok ||
        !(await metadata.json()).supportedGenerationMethods?.includes('embedContent')
      )
        throw new Error('Embedding 2 is unavailable to this key.');
    }
    for (const { kind, value } of approved) {
      const hash = digest(value);
      if (cachedVector.get(vectorModel, dimension, kind, hash)) {
        cached++;
        continue;
      }
      const day = new Date().toISOString().slice(0, 10);
      const cost = Buffer.byteLength(value);
      db.exec('BEGIN IMMEDIATE');
      try {
        const bucket = db.prepare('SELECT * FROM embedding_budget WHERE day=?').get(day);
        if (
          (bucket?.attempts ?? 0) >= cap ||
          (bucket?.estimatedTokens ?? 0) + cost > tokenCap
        )
          throw new Error(
            'Local daily embedding budget reached. Completed vectors were checkpointed.',
          );
        db.prepare(
          `INSERT INTO embedding_budget VALUES(?,1,?) ON CONFLICT(day) DO UPDATE SET
          attempts=attempts+1,estimatedTokens=estimatedTokens+excluded.estimatedTokens`,
        ).run(day, cost);
        db.exec('COMMIT');
      } catch (e) {
        db.exec('ROLLBACK');
        throw e;
      }
      const response = await fetch(base + ':embedContent', {
        ...params,
        signal: AbortSignal.timeout(15000),
        method: 'POST',
        body: JSON.stringify({
          model: 'models/' + vectorModel,
          content: {
            parts: [
              {
                text: kind === 'query' ? 'task: search result | query: ' + value : value,
              },
            ],
          },
          outputDimensionality: dimension,
        }),
      });
      if (!response.ok) {
        const retry = response.headers.get('retry-after');
        await response.body?.cancel();
        throw new Error(
          'Embedding HTTP ' +
            response.status +
            (retry ? ' (Retry-After ' + retry + ')' : '') +
            '. Resume by rerunning after the provider limit resets.',
        );
      }
      const data = await response.json();
      db.prepare('INSERT OR IGNORE INTO vectors VALUES(?,?,?,?,?)').run(
        vectorModel,
        dimension,
        kind,
        hash,
        vectorBlob(data.embedding?.values ?? []),
      );
      actual++;
      await sleep(800);
    }
  } finally {
    console.log(
      JSON.stringify({ model: vectorModel, dimension, requestsSaved: actual, cached }),
    );
    db.close();
  }
}

try {
  if (action === 'ingest') ingest();
  else if (action === 'embed' && !flags.includes('--notes-only')) {
    // Clinical batches default to 25 inputs / 13 seconds, with temporary quota
    // backoff inside the job. Daily provider quotas remain authoritative.
    if (!flags.includes('--confirm-free') || env.GEMINI_FREE_TIER_CONFIRMED !== 'true')
      throw new Error(
        'Clinical embedding requires --confirm-free and the configured Free project confirmation.',
      );
    let summary, blocked;
    try {
      summary = await embedClinicalPassages({ env });
    } catch (error) {
      blocked = {
        blockedBy: error.status === 429 ? 'provider_quota' : 'embedding_error',
        httpStatus: error.status,
        limits: error.limits,
        retryAfterSeconds: error.retryAfter,
      };
      throw error;
    } finally {
      const coverage = {
        ...summary,
        ...clinicalEmbeddingStatus({ linkCached: true }),
        ...blocked,
      };
      writeFileSync(
        new URL('knowledge-clinical-embeddings.json', backend),
        JSON.stringify(coverage, null, 2) + '\n',
      );
      console.log(JSON.stringify(coverage));
    }
  } else if (action === 'embed') await embeddings();
  else
    throw new Error(
      'Use ingest [--dry-run | --validate] or embed --confirm-free [--notes-only].',
    );
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
}
