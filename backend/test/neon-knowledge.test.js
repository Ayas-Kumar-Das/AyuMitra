/** Validates additive Neon schema, batching, semantic/FTS fallbacks and citation provenance
 * against isolated PostgreSQL. No configured database or external API is contacted. */
import test from 'node:test';
import assert from 'node:assert/strict';
import { PGlite } from '@electric-sql/pglite';
import { syncClinicalKnowledge } from '../src/knowledge/neon-knowledge-sync.js';
import {
  createNeonKnowledgeSearch,
  clinicalDocumentMatches,
} from '../src/knowledge/neon-knowledge-search.js';
import { readableSourceFile } from '../src/knowledge/knowledge-sync-records.js';
import { expandClinicalQuery, conceptsOf } from '../src/knowledge/clinical-search-rules.js';
import { digest, dimension, vectorBlob } from '../src/knowledge/knowledge-db.js';

const env = { AYU_PREVIEW_DEMO: 'true', AYU_PREVIEW_RAG_ENABLED: 'true' };
function sqlFor(db) {
  const sql = (parts, ...values) => {
    let text = parts[0];
    values.forEach((value, i) => {
      text += '$' + (i + 1) + parts[i + 1];
    });
    return db.query(text, values).then((result) => result.rows);
  };
  sql.query = (text, values) => db.query(text, values).then((result) => result.rows);
  return sql;
}
const unit = (index) => Array.from({ length: dimension }, (_, i) => Number(i === index));
function fixtures() {
  const documents = [
    ['dengue', 'Synthetic Dengue Workflows'],
    ['diabetes', 'Synthetic Diabetes Guideline'],
    ['abortion', 'Abortion care guideline'],
  ].map(([id, title]) => ({
    document_slug: id,
    source_file_name: title + '.pdf',
    document_title: title,
    publisher_organization: 'Indian Council of Medical Research (ICMR)',
    source_url: 'https://www.icmr.gov.in/' + id + '.pdf',
    source_file_hash: digest(id),
    original_document_ids: [id],
    passage_count: 0,
  }));
  const passages = [];
  for (let i = 0; i < 203; i++) {
    const document = documents[i < 201 ? 0 : i === 201 ? 1 : 2],
      text =
        i < 201
          ? 'Synthetic reference text for testing dengue warning signs only, fixture passage ' + i
          : i === 201
            ? 'Synthetic reference text about insulin resistance for database tests only.'
            : 'Synthetic abortion reference fixture for specialist-scope tests only.';
    passages.push({
      passage_id: document.document_slug + '-' + i,
      document_slug: document.document_slug,
      source_file_name: document.source_file_name,
      document_title: document.document_title,
      section_heading: 'Synthetic fixture',
      page_number: i + 1,
      passage_text: text,
      passage_hash: digest(text),
      clean_text_hash: digest(text),
      source_kind: 'pdf_excerpt',
      source_rights_note: 'Synthetic test fixture, not medical guidance',
      review_required: false,
      hosted_approved: true,
      embedding_model: 'gemini-embedding-2',
      embedding_dimension: dimension,
      embedding_vector: unit(i === 0 || i === 202 ? 0 : 1),
    });
  }
  for (const document of documents)
    document.passage_count = passages.filter(
      (p) => p.document_slug === document.document_slug,
    ).length;
  return { model: 'gemini-embedding-2', dimension, integrity: 'ok', documents, passages };
}
test('clinical Neon schema and retrieval keep imports idempotent and search read-only', async (t) => {
  const db = new PGlite();
  t.after(() => db.close());
  const sql = sqlFor(db),
    records = fixtures(),
    progress = [];
  const first = await syncClinicalKnowledge(sql, records, {
    progress: (row) => progress.push(row.savedPassages),
  });
  assert.equal(first.documents, 3);
  assert.equal(first.passages, 203);
  assert.equal(first.embedded_passages, 203);
  assert.deepEqual(progress, [200, 203]);
  const again = await syncClinicalKnowledge(sql, records);
  assert.equal(again.passages, 203);
  assert.equal(again.documents, 3);
  // Adding one page leaves every other record approved and in place.
  const extra = 'Synthetic added page text for database tests only.';
  const added = {
    ...records,
    documents: [{ ...records.documents[0], document_slug: 'added', passage_count: 1 }],
    passages: [
      {
        ...records.passages[0],
        passage_id: 'added-1',
        document_slug: 'added',
        passage_text: extra,
        passage_hash: digest(extra),
        clean_text_hash: digest(extra),
      },
    ],
  };
  assert.equal((await syncClinicalKnowledge(sql, added, { addOnly: true })).passages, 204);
  const [approved] =
    await sql`SELECT count(*)::int AS n FROM ayumitra_clinical_passages WHERE hosted_approved`;
  assert.equal(approved.n, 204);
  await sql`DELETE FROM ayumitra_clinical_passages WHERE passage_id='added-1'`;
  await sql`DELETE FROM ayumitra_clinical_documents WHERE document_slug='added'`;
  const indexes =
    await sql`SELECT indexname FROM pg_indexes WHERE tablename='ayumitra_clinical_passages'`;
  assert.ok(indexes.some((row) => row.indexname === 'idx_ayumitra_clinical_passages_tsv'));
  assert.ok(indexes.some((row) => row.indexname === 'idx_ayumitra_clinical_passages_doc'));
  await t.test(
    'semantic matches require a clinical topic, retain scores/pages and exclude unrelated specialist sources',
    async () => {
      let embedded = 0;
      const retrieval = createNeonKnowledgeSearch({
        env,
        sql,
        embeddings: {
          enabled: true,
          query: async () => {
            embedded++;
            return vectorBlob(unit(0));
          },
        },
      });
      const rows = await retrieval.searchAsync('tann', 'dengue warning signs', {
        externalConsent: true,
      });
      assert.equal(rows[0].id, 'dengue-0');
      assert.ok(rows[0].similarity > 0.99);
      assert.equal(rows[0].storage, 'neon');
      assert.equal(rows[0].page, 1);
      assert.ok(rows.every((row) => !row.title.includes('Abortion')));
      assert.ok(rows.length <= 4);
      await retrieval.searchAsync('tann', 'dengue warning signs', { externalConsent: true });
      assert.equal(embedded, 1);
      assert.ok(rows.every((row) => row.similarity >= 0.68));
      const low = createNeonKnowledgeSearch({
        env,
        sql,
        embeddings: { enabled: true, query: async () => vectorBlob(unit(2)) },
      });
      assert.deepEqual(
        await low.searchAsync('tann', 'dengue warning signs', { externalConsent: true }),
        [],
      );
      low.close();
      // A naturally worded question can sit a little below 0.68 in meaning (here 0.6) while
      // its words clearly match; strong word evidence keeps the guideline.
      const near = createNeonKnowledgeSearch({
        env,
        sql,
        embeddings: {
          enabled: true,
          query: async () => vectorBlob(unit(0).map((value, i) => value * 0.6 + unit(1)[i] * 0.8)),
        },
      });
      const nearRows = await near.searchAsync('tann', 'dengue warning signs', {
        externalConsent: true,
      });
      assert.ok(nearRows.length > 0 && nearRows.every((row) => row.id.startsWith('dengue')));
      near.close();
      const stats = await retrieval.stats();
      assert.equal(stats.passages, 203);
      assert.equal(stats.vectors, 203);
      assert.deepEqual(
        await retrieval.searchAsync('mann', 'novel phrasing', { externalConsent: true }),
        [],
      );
      assert.equal(embedded, 1);
      retrieval.close();
    },
  );
  await t.test(
    '429 and missing consent fall back to English PostgreSQL full-text matches',
    async () => {
      let requests = 0;
      const retrieval = createNeonKnowledgeSearch({
        env,
        sql,
        embeddings: {
          enabled: true,
          query: async () => {
            requests++;
            const error = new Error('synthetic quota');
            error.status = 429;
            throw error;
          },
        },
      });
      const rows = await retrieval.searchAsync('tann', 'dengue warning signs', {
        externalConsent: true,
      });
      assert.ok(rows.length > 0);
      assert.equal(requests, 1);
      assert.ok(
        (await retrieval.searchAsync('tann', 'insulin resistance', { externalConsent: true })).some(
          (row) => row.document === 'diabetes',
        ),
      );
      assert.equal(requests, 1);
      await retrieval.searchAsync('tann', 'dengue warning signs', { externalConsent: false });
      assert.equal(requests, 1);
      retrieval.close();
    },
  );
  await t.test('tampered evidence and invalid vector dimensions are rejected', async () => {
    await sql`UPDATE public.ayumitra_clinical_passages SET passage_text='tampered' WHERE passage_id='dengue-0'`;
    const retrieval = createNeonKnowledgeSearch({
      env,
      sql,
      embeddings: { enabled: true, query: async () => vectorBlob(unit(0)) },
    });
    const rows = await retrieval.searchAsync('tann', 'novel phrasing', { externalConsent: true });
    assert.ok(rows.every((row) => row.id !== 'dengue-0'));
    await assert.rejects(
      sql`UPDATE public.ayumitra_clinical_passages SET embedding_vector=${[1, 2]}::real[] WHERE passage_id='dengue-0'`,
    );
    retrieval.close();
  });
});
test('readable filenames and scope gates preserve domain boundaries', () => {
  assert.equal(
    readableSourceFile({ filename: 'C:/temporary/' + 'a'.repeat(32) + '_ICMR_Fever.pdf' }),
    'ICMR_Fever.pdf',
  );
  assert.equal(
    clinicalDocumentMatches(
      { document_title: 'Abortion care guideline', source_file_name: 'guide.pdf' },
      'ordinary spotting',
    ),
    false,
  );
  assert.equal(
    clinicalDocumentMatches(
      { document_title: 'Paediatrics (All)', source_file_name: 'guide.pdf' },
      'dengue warning signs',
    ),
    false,
  );
  assert.equal(
    clinicalDocumentMatches(
      { document_title: 'Paediatrics (All)', source_file_name: 'guide.pdf' },
      'child dengue warning signs',
    ),
    true,
  );
  assert.equal(
    clinicalDocumentMatches(
      { document_title: 'Vaginal discharge', source_file_name: 'note.txt' },
      'peeing so much and feeling thirsty',
    ),
    false,
  );
});

// Timeout behavior is deliberately exercised without a provider request.
test('query embedding timeout retains useful PostgreSQL lexical retrieval', async (t) => {
  const db = new PGlite();
  t.after(() => db.close());
  const sql = sqlFor(db);
  await syncClinicalKnowledge(sql, fixtures());
  const reader = createNeonKnowledgeSearch({
    env,
    sql,
    embeddings: {
      enabled: true,
      query: async () => {
        const error = new Error('synthetic timeout');
        error.name = 'TimeoutError';
        throw error;
      },
    },
  });
  const rows = await reader.searchAsync('tann', 'insulin resistance', { externalConsent: true });
  assert.ok(rows.some((row) => row.document === 'diabetes'));
  assert.equal(reader.embeddingStatus, 'unavailable');
  reader.close();
});

test('clinical query expansion retains vernacular and expands exact brands and abbreviations', () => {
  const original = 'Pan-D, DOLO 650, HbA1c, CBC aur pet mein jalan';
  const expanded = expandClinicalQuery(original);
  assert.ok(expanded.startsWith(original + ' '));
  for (const term of [
    'pantoprazole domperidone',
    'paracetamol',
    'glycated hemoglobin diabetes blood sugar',
    'complete blood count anemia',
    'gastritis',
  ])
    assert.ok(expanded.includes(term));
  assert.equal(expandClinicalQuery('adolor and pantocid-d'), 'adolor and pantocid-d');
  assert.ok(conceptsOf('ଉଚ୍ଚ ରକ୍ତଚାପ and खांसी').has('hypertension'));
  assert.ok(conceptsOf('ଉଚ୍ଚ ରକ୍ତଚାପ and खांसी').has('respiratory'));
});

test('Neon attaches only verified sequential PDF context and keeps the original citation ID', async (t) => {
  const db = new PGlite();
  t.after(() => db.close());
  const sql = sqlFor(db),
    records = fixtures(),
    first = records.passages[0];
  first.passage_id = 'dengue-p1-1';
  const text =
    'Dengue warning continuation. Seek prompt clinical assessment when concerning signs are present.';
  records.passages.push({
    ...first,
    passage_id: 'dengue-p2-2',
    page_number: 2,
    passage_text: text,
    clean_text_hash: digest(text),
    passage_hash: digest(text),
    embedding_model: 'gemini-embedding-z',
  });
  await syncClinicalKnowledge(sql, records);
  const reader = createNeonKnowledgeSearch({
    env,
    sql,
    embeddings: { enabled: true, query: async () => vectorBlob(unit(0)) },
  });
  const find = () => reader.searchAsync('tann', 'dengue warning signs', { externalConsent: true });
  const [source, ...others] = await find();
  assert.equal(source.id, first.passage_id);
  assert.equal(source.page, 1);
  assert.ok(source.excerpt.startsWith(first.passage_text));
  assert.match(source.excerpt, /Adjacent context \(page 2\)/);
  assert.ok(source.excerpt.endsWith(text));
  assert.equal(others.length, 0, 'Near-identical passages should not fill the shortlist');
  await sql`UPDATE public.ayumitra_clinical_passages SET passage_text='tampered' WHERE passage_id='dengue-p2-2'`;
  assert.equal((await find())[0].excerpt, first.passage_text);
  reader.close();
});

test('catalog resolves exact Indian variants in a bounded parameterized lookup and caches misses', async () => {
  const { createIndianMedicineCatalog } =
    await import('../src/medicines/indian-medicine-catalog.js');
  let calls = 0;
  const catalog = createIndianMedicineCatalog({
    env: {},
    query: async (text, [brands], signal) => {
      calls++;
      assert.match(text, /unnest\(\$1::text\[\]\)/);
      assert.deepEqual(brands, ['montair lc', 'montair', 'shelcal', 'unknown']);
      assert.ok(signal instanceof AbortSignal);
      return [
        { brand: 'montair', salt_composition: 'Montelukast (10mg)' },
        { brand: 'montair lc', salt_composition: 'Levocetirizine (5mg) + Montelukast (10mg)' },
        {
          brand: 'shelcal',
          salt_composition: 'Calcium Carbonate (500mg) + Cholecalciferol (250 IU)',
        },
      ];
    },
  });
  const query = ['Montair LC', 'montair', 'shelcal', 'unknown'];
  const salts = await catalog.exactSalts(query);
  assert.deepEqual(salts, [
    'Levocetirizine',
    'Montelukast',
    'Calcium Carbonate',
    'Cholecalciferol',
  ]);
  assert.deepEqual(await catalog.exactSalts(query), salts);
  assert.equal(calls, 1);
});

test('catalog SQL finds dose-suffixed brands without widening to a different variant', async (t) => {
  const { createIndianMedicineCatalog } =
    await import('../src/medicines/indian-medicine-catalog.js');
  const db = new PGlite();
  t.after(() => db.close());
  const sql = sqlFor(db);
  await db.exec(
    "CREATE TABLE indian_medicines (name text, salt_composition text); INSERT INTO indian_medicines VALUES ('Montair LC 5mg Tablet','Montelukast (10mg) + Levocetirizine (5mg)'),('Zifi 200 Tablet','Cefixime (200mg)'),('Zifi-O Tablet','Cefixime (200mg) + Ofloxacin (200mg)');",
  );
  const catalog = createIndianMedicineCatalog({ env: {}, query: sql.query });
  assert.deepEqual((await catalog.exactSalts(['montair lc', 'zifi'])).sort(), [
    'Cefixime',
    'Levocetirizine',
    'Montelukast',
  ]);
});

test('Hindi, Odia, Hinglish and Odinglish rewrite only clinical cues and skip English', async () => {
  const { createClinicalQueryRewriter } =
    await import('../src/knowledge/clinical-query-rewrite.js');
  let calls = 0;
  const terms = ['fever', 'headache', 'body temperature', 'head pain'];
  const rewrite = createClinicalQueryRewriter({
    env: { GEMINI_API_KEY_TANN: 'fixture', GEMINI_FREE_TIER_CONFIRMED: 'true' },
    fetcher: async (_url, init) => {
      calls++;
      const cue = JSON.parse(init.body).contents[0].parts[0].text;
      assert.doesNotMatch(cue, /PrivateName|mujhe|heuchi/iu);
      return Response.json({
        candidates: [{ content: { parts: [{ text: JSON.stringify(terms) }] } }],
      });
    },
  });
  const flags = { externalConsent: true };
  assert.deepEqual(await rewrite('Headache and fever', flags), []);
  for (const input of [
    'बुखार और सिर दर्द',
    'ମୁଣ୍ଡ ବିନ୍ଧା ଏବଂ ଜ୍ୱର',
    'PrivateName mujhe bukhar hai',
    'mora mundabindha heuchi',
  ])
    assert.deepEqual(await rewrite(input, flags), terms);
  assert.deepEqual(await rewrite('mora mundabindha heuchi', flags), terms);
  assert.deepEqual(await rewrite('mujhe bukhar hai'), []);
  assert.deepEqual(await rewrite('mujhe bukhar hai secret@example.com', flags), []);
  assert.equal(calls, 4);
});

test('Neon uses catalog salts and profile hints without changing the embedding query or scope', async (t) => {
  const db = new PGlite();
  t.after(() => db.close());
  const sql = sqlFor(db);
  const records = fixtures();
  const text = 'Synthetic cefixime medication reference covering hypertension precautions.';
  Object.assign(records.passages[201], {
    passage_text: text,
    clean_text_hash: digest(text),
    passage_hash: digest(text),
    embedding_vector: unit(0),
  });
  await syncClinicalKnowledge(sql, records);
  const original = 'Zifi medication';
  let embeddingInput;
  const reader = createNeonKnowledgeSearch({
    env,
    sql,
    catalog: {
      exactSalts: async (names) => {
        assert.ok(names.includes('zifi'));
        return ['Cefixime'];
      },
    },
    rewrite: async () => [],
    embeddings: {
      enabled: true,
      query: async (_model, question) => {
        embeddingInput = question;
        return vectorBlob(unit(0));
      },
    },
  });
  const search = (hints) =>
    reader.searchAsync('tann', original, { externalConsent: true, profileHints: hints });
  const plain = (await search())[0];
  const boosted = (await search({ conditions: ['Hypertension'], allergies: ['cefixime'] }))[0];
  assert.equal(embeddingInput, original);
  assert.equal(plain.id, 'diabetes-201');
  assert.equal(boosted.id, plain.id);
  assert.ok(Math.abs(boosted.score - plain.score - 0.08) < 1e-8);
  assert.equal(
    (await search({ conditions: ['abortion'] })).some((source) => source.document === 'abortion'),
    false,
  );
  reader.close();
});
