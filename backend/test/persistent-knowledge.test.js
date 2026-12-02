import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, rm, rmdir } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { readFileSync } from 'node:fs';
import { permitsHostedEvidence } from '../src/knowledge/hosted-evidence-policy.js';
import {
  initKnowledge,
  digest,
  dimension,
  vectorModel,
  vectorBlob,
} from '../src/knowledge/knowledge-db.js';
import {
  cleanClinicalExcerpt,
  createPersistentRetrieval,
} from '../src/knowledge/medical-document-search.js';

test('hosted evidence requires the authorized note, exact text and operation', () => {
  const root = new URL('../datasets/local-reference/', import.meta.url);
  const [note] = JSON.parse(readFileSync(new URL('inventory.json', root), 'utf8'));
  const approved = {
    ...note,
    hosted: true,
    kind: 'author_note',
    excerpt: readFileSync(new URL(note.file, root), 'utf8').trim(),
  };
  assert.equal(permitsHostedEvidence(approved, 'google-synthetic'), true);
  assert.equal(permitsHostedEvidence(approved, 'embed'), true);
  assert.equal(permitsHostedEvidence(approved, 'groq'), false);
  assert.equal(
    permitsHostedEvidence(
      { ...approved, excerpt: approved.excerpt + ' Changed.' },
      'google-synthetic',
    ),
    false,
  );
  assert.equal(permitsHostedEvidence({ ...approved, kind: 'pdf_excerpt' }, 'embed'), false);
  assert.equal(
    permitsHostedEvidence({ ...approved, section: 'different page' }, 'google-synthetic'),
    false,
  );
});

test('persistent lookup reopens, respects scope and supports concept retrieval with vectors disabled', async (t) => {
  const dir = await mkdtemp(join(tmpdir(), 'ayu-rag-test-'));
  const path = join(dir, 'test.sqlite');
  t.after(async () => {
    await rm(path);
    await rmdir(dir);
  });
  const db = initKnowledge(path);
  for (const [id, hosted, terms, requiresConcepts] of [
    ['raw-diabetes', 0, 'diabetes prevention definition'],
    ['author-diabetes', 1, 'diabetes insulin resistance'],
    ['author-cold', 1, 'common cold symptoms sore throat cough'],
    ['postnatal', 0, 'postnatal care duration definition', ['postnatal']],
  ]) {
    const data = {
      id,
      title: 'Synthetic document',
      excerpt: 'Synthetic passage for ' + terms,
      terms,
      page: 7,
      hosted: !!hosted,
      hash: digest(id),
      requiresConcepts,
    };
    db.prepare('INSERT INTO documents VALUES(?,?,?)').run(id, 'fixture', '{}');
    db.prepare('INSERT INTO passages VALUES(?,?,?,?,?,?)').run(
      id,
      id,
      'tann',
      hosted,
      JSON.stringify(data),
      data.hash,
    );
    db.prepare('INSERT INTO passage_search VALUES(?,?,?,?)').run(
      id,
      data.title,
      terms,
      data.excerpt,
    );
  }
  db.prepare('INSERT INTO vectors VALUES(?,?,?,?,?)').run(
    vectorModel,
    dimension,
    'query',
    digest('sample'),
    vectorBlob(Array(dimension).fill(1)),
  );
  db.close();
  const reopened = createPersistentRetrieval(path, { useVectors: false });
  try {
    assert.equal(reopened.passages, 4);
    assert.equal(reopened.search('tann', 'मधुमेह रोकथाम')[0]?.id, 'raw-diabetes');
    assert.equal(
      reopened
        .search('tann', 'diabetes prevention', { hosted: true })
        .some((r) => r.id === 'raw-diabetes'),
      false,
    );
    assert.equal(reopened.search('mann', 'I am stressed about my career.').length, 0);
    assert.equal(reopened.search('tann', 'diabetes prevention')[0]?.page, 7);
    assert.deepEqual(
      reopened.search('tann', 'ପ୍ରସବ ପରେ କେତେ ସପ୍ତାହ?').map((row) => row.id),
      ['postnatal'],
    );
    assert.deepEqual(
      reopened.search('tann', 'Postnatal period कितने सप्ताह होता है?', { hosted: true }),
      [],
    );
    assert.deepEqual(
      reopened.search('tann', 'What is the WHO definition of postnatal care?').map((row) => row.id),
      ['postnatal'],
    );
    assert.deepEqual(
      reopened.search('tann', 'What can cause an isolated sore throat?', { hosted: true }),
      [],
    );
    assert.deepEqual(
      reopened.search('tann', 'What can cause an isolated sore throat?', { hosted: false }),
      [],
    );
    assert.equal(
      reopened.search('tann', 'What symptoms occur with the common cold?', { hosted: true })[0]?.id,
      'author-cold',
    );
  } finally {
    reopened.close();
  }
});

test('clinical cleanup preserves doses and negations while removing explicit page furniture', () => {
  const cleaned = cleanClinicalExcerpt(
    'Page 12 of 30\nDo not give this medicine.\n500\nmg\n-----\n',
  );
  assert.equal(cleaned, 'Do not give this medicine.\n500\nmg');
});

test('bulk PDF and note candidates share ranking while hosted scope excludes PDFs', async (t) => {
  const dir = await mkdtemp(join(tmpdir(), 'ayu-bulk-ranking-'));
  const path = join(dir, 'test.sqlite');
  t.after(async () => {
    await rm(path);
    await rmdir(dir);
  });
  const db = initKnowledge(path);
  for (const [id, bulk, hosted, excerpt] of [
    ['bulk-page', true, 0, 'Dengue warning signs require assessment.'],
    ['reviewed-note', false, 1, 'Dengue warning information.'],
  ]) {
    const data = {
      id,
      title: 'Clinical reference',
      excerpt,
      terms: bulk ? '' : 'dengue warning',
      ...(bulk ? { bulk: true } : {}),
      hosted: !!hosted,
      hash: digest(excerpt),
    };
    db.prepare('INSERT INTO documents VALUES(?,?,?)').run(id, 'fixture', '{}');
    db.prepare('INSERT INTO passages VALUES(?,?,?,?,?,?)').run(
      id,
      id,
      'tann',
      hosted,
      JSON.stringify(data),
      data.hash,
    );
    db.prepare('INSERT INTO passage_search VALUES(?,?,?,?)').run(
      id,
      data.title,
      data.terms,
      excerpt,
    );
  }
  db.close();
  const retrieval = createPersistentRetrieval(path, { useVectors: false });
  try {
    assert.equal(retrieval.search('tann', 'dengue warning signs')[0].id, 'bulk-page');
    assert.deepEqual(
      retrieval.search('tann', 'dengue warning signs', { hosted: true }).map((s) => s.id),
      ['reviewed-note'],
    );
  } finally {
    retrieval.close();
  }
});
