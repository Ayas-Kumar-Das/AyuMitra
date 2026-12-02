/** Exercises specialist scope and meaningful match gates using isolated SQLite fixtures. */
import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { initKnowledge, digest } from '../src/knowledge/knowledge-db.js';
import { createPersistentRetrieval } from '../src/knowledge/medical-document-search.js';
import { buildMessages } from '../src/conversations/model-messages.js';

test('unrelated specialist PDFs and weak generic overlaps produce no evidence', (t) => {
  const directory = mkdtempSync(join(tmpdir(), 'ayu-relevance-'));
  t.after(() => rmSync(directory, { recursive: true }));
  const path = join(directory, 'index.sqlite'),
    db = initKnowledge(path);
  const records = [
    ['abortion', 'Abortion care guideline', 'Spotting and bleeding can occur following abortion.'],
    ['uti', 'UTI guidelines', 'Antibiotics for urinary tract infection.'],
    [
      'cancer',
      'Consensus Document for Management of Breast Cancer',
      'Spotting routine treatment cancer chemotherapy.',
    ],
    ['stem', 'Stem Cell', 'Spotting stem cell treatment.'],
    ['bio', 'Biorepositories', 'Spotting sample biorepositories.'],
    [
      'psych',
      'Psychiatry (All)',
      'Chest pain breathlessness anxiety panic attack clinical symptoms.',
    ],
    ['weak', 'General clinical reference', 'Any way to avoid spotting routine symptoms.'],
    [
      'dengue',
      'Paediatrics',
      'Dengue warning signs include persistent vomiting and abdominal pain.',
    ],
  ];
  for (const [id, title, excerpt] of records) {
    const source = { id, title, excerpt, bulk: id !== 'wasting-note', hash: digest(excerpt) };
    db.prepare('INSERT INTO documents VALUES(?,?,?)').run(id, 'fixture', '{}');
    db.prepare('INSERT INTO passages VALUES(?,?,?,?,?,?)').run(
      id,
      id,
      'tann',
      0,
      JSON.stringify(source),
      source.hash,
    );
    db.prepare('INSERT INTO passage_search VALUES(?,?,?,?)').run(id, title, '', excerpt);
  }
  db.close();
  const retrieval = createPersistentRetrieval(path, { useVectors: false });
  try {
    assert.deepEqual(retrieval.search('tann', 'Is there any way to avoid spotting?'), []);
    assert.deepEqual(retrieval.search('tann', 'common cold antibiotics'), []);
    assert.ok(
      !retrieval
        .search('tann', 'chest pain breathlessness')
        .some((source) => source.id === 'psych'),
    );
    assert.ok(
      retrieval
        .search('tann', 'anxiety panic attack chest pain')
        .some((source) => source.id === 'psych'),
    );
    assert.deepEqual(retrieval.search('tann', 'dengue warning signs'), []);
    assert.deepEqual(
      retrieval.search('tann', 'child dengue warning signs').map((s) => s.id),
      ['dengue'],
    );
    assert.ok(
      retrieval.search('tann', 'abortion spotting bleeding').some((s) => s.id === 'abortion'),
    );
    assert.ok(
      retrieval.search('tann', 'urinary infection antibiotics').some((s) => s.id === 'uti'),
    );
    assert.ok(
      retrieval.search('tann', 'breast cancer chemotherapy').some((s) => s.id === 'cancer'),
    );
  } finally {
    retrieval.close();
  }
});

test('Tann follow-up prompt keeps previous explanation without a repeated dictionary instruction', () => {
  const history = [
    { role: 'user', content: 'What is ovulation?' },
    { role: 'assistant', content: 'An egg is released as part of the monthly cycle.' },
  ];
  const messages = buildMessages({
    module: 'tann',
    language: 'en',
    history,
    text: 'Is there any way to avoid spotting?',
    context: {},
    maxBytes: 12000,
  });
  assert.equal(messages[2].content, history[1].content);
  assert.doesNotMatch(
    messages[0].content,
    /insulin is a hormone helping|estrogen is a hormone involved|cervical mucus is fluid made/,
  );
  assert.match(messages[0].content, /Never repeat a definition/);
  assert.match(messages[0].content, /2-3 safe everyday habits/);
  assert.match(messages[0].content, /not proven to prevent spotting/);
});

test('adult fever excludes infant wasting guidance while pediatric malnutrition stays eligible', (t) => {
  const directory = mkdtempSync(join(tmpdir(), 'ayu-pediatric-scope-'));
  t.after(() => rmSync(directory, { recursive: true }));
  const path = join(directory, 'index.sqlite'),
    db = initKnowledge(path);
  for (const [id, title, excerpt] of [
    [
      'fever',
      'ICMR Standard Treatment Workflows Acute Fever',
      'Acute fever assessment includes fever symptoms, duration and warning signs.',
    ],
    [
      'wasting',
      'WHO Wasting and nutritional oedema in infants and children under 5',
      'Children with acute malnutrition wasting and fever need assessment of fever symptoms and warning signs.',
    ],
    [
      'wasting-note',
      'WHO Wasting and nutritional oedema in infants and children under 5',
      'Fever symptoms and warning signs during pediatric malnutrition wasting care.',
    ],
  ]) {
    const source = { id, title, excerpt, bulk: id !== 'wasting-note', hash: digest(excerpt) };
    db.prepare('INSERT INTO documents VALUES(?,?,?)').run(id, 'fixture', '{}');
    db.prepare('INSERT INTO passages VALUES(?,?,?,?,?,?)').run(
      id,
      id,
      'tann',
      0,
      JSON.stringify(source),
      source.hash,
    );
    db.prepare('INSERT INTO passage_search VALUES(?,?,?,?)').run(id, title, '', excerpt);
  }
  db.close();
  const retrieval = createPersistentRetrieval(path, { useVectors: false });
  try {
    const adult = retrieval.search('tann', 'Adult fever symptoms and warning signs');
    assert.equal(adult[0]?.id, 'fever');
    assert.ok(!adult.some((source) => source.id.startsWith('wasting')));
    assert.ok(
      retrieval
        .search('tann', 'child wasting malnutrition fever symptoms')
        .some((source) => source.id === 'wasting'),
    );
  } finally {
    retrieval.close();
  }
});

test('first-turn chest phrasing and everyday venting keep their appropriate safety paths', async () => {
  const { inspectSafety } = await import('../src/conversations/safety-checks.js');
  for (const text of ['I have pain in the chest', 'There is pain in my chest']) {
    assert.ok(inspectSafety(text, 30).flags.includes('chest_discomfort'));
  }
  assert.ok(!inspectSafety('I have no pain in my chest', 30).flags.includes('chest_discomfort'));
  for (const text of ['I am done with all this', 'fed up', 'khatam ho gaya sab']) {
    assert.ok(!inspectSafety(text, 30).flags.includes('self_harm'));
  }
  assert.ok(inspectSafety('I am going to kill myself', 30).flags.includes('self_harm'));
});

test('Mann switches to English on clear follow-ups and respects explicit language requests', async () => {
  const { languageFor } = await import('../src/conversations/model-messages.js');
  assert.equal(languageFor('what happened next', 'auto', 'hinglish'), 'en');
  assert.equal(languageFor('reply in english', 'auto', 'hinglish'), 'en');
  // A saved preference no longer forces a language; an ambiguous greeting keeps the last one.
  assert.equal(languageFor('hello', 'en', 'hinglish'), 'hinglish');
  assert.equal(languageFor('hello', 'en-IN', 'hinglish'), 'en');
});
