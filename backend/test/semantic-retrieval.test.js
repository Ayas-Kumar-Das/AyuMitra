/** Isolated tests for model selection, embedding protocols, semantic-only matches,
 * permission boundaries, offline fallback and bounded in-memory query caching.
 * All provider requests here use synthetic fetch responses, never external APIs.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { spawnSync } from 'node:child_process';
import { createConversations } from '../src/conversations/conversation-manager.js';
import {
  initKnowledge,
  vectorBlob,
  dimension,
  cosine,
  digest,
} from '../src/knowledge/knowledge-db.js';
import { createGeminiEmbeddings } from '../src/knowledge/gemini-embeddings.js';
import { createPersistentRetrieval } from '../src/knowledge/medical-document-search.js';
import {
  embedClinicalPassages,
  embeddingRateLimitWait,
} from '../src/knowledge/embed-clinical-passages.js';

const env = {
  GEMINI_API_KEY_TANN: 'synthetic-tann-key',
  GEMINI_API_KEY: 'synthetic-generic-key',
  GEMINI_FREE_TIER_CONFIRMED: 'true',
};
const values = Array.from({ length: dimension }, (_, i) => Number(i === 0));

test('large cached vector library initializes before the server startup deadline', (t) => {
  const directory = mkdtempSync(join(tmpdir(), 'ayu-startup-'));
  t.after(() => rmSync(directory, { recursive: true }));
  const path = join(directory, 'index.sqlite'),
    db = initKnowledge(path);
  const passage = db.prepare('INSERT INTO passages VALUES(?,?,?,?,?,?)');
  const vector = db.prepare("INSERT INTO vectors VALUES(?,?,'passage',?,?)");
  const blob = vectorBlob(values);
  db.exec('BEGIN');
  for (let i = 0; i < 3000; i++) {
    const hash = 'startup-hash-' + i;
    const source = {
      id: 'startup-' + i,
      module: 'tann',
      bulk: true,
      hosted: false,
      hash,
      embeddingHash: hash,
      title: 'Synthetic education',
      excerpt: 'Synthetic clinical reference text. '.repeat(40),
    };
    passage.run(source.id, 'synthetic-document', 'tann', 0, JSON.stringify(source), hash);
    vector.run('gemini-embedding-2', dimension, hash, blob);
  }
  db.exec('COMMIT');
  db.close();
  // A separate process bounds a regression: the old vector-first joins can
  // block the main thread for minutes, before HTTP listen() is reached.
  const code = `import {createPersistentRetrieval} from ${JSON.stringify(new URL('../src/knowledge/medical-document-search.js', import.meta.url).href)};const r=createPersistentRetrieval(process.argv[1],{env:{},evidencePolicy:()=>true});console.log(JSON.stringify({documentVectors:r.documentVectors,semanticPassages:r.semanticPassages}));r.close();`;
  const result = spawnSync(process.execPath, ['--input-type=module', '-e', code, path], {
    encoding: 'utf8',
    timeout: 5000,
  });
  assert.equal(result.error, undefined, 'Full vector cache must open within five seconds');
  assert.equal(result.status, 0, result.stderr);
  assert.deepEqual(JSON.parse(result.stdout), { documentVectors: 3000, semanticPassages: 3000 });
});

test('embedding minute limits back off at least 65 seconds and daily limits stop', () => {
  assert.equal(
    embeddingRateLimitWait({
      status: 429,
      retryAfter: 5,
      limits: [{ id: 'TokensPerMinute', value: '30000' }],
    }),
    65000,
  );
  assert.equal(
    embeddingRateLimitWait({
      status: 429,
      retryAfter: 90,
      limits: [{ id: 'RequestsPerMinute', value: '100' }],
    }),
    90000,
  );
  assert.equal(embeddingRateLimitWait({ status: 429 }), 65000);
  assert.equal(
    embeddingRateLimitWait({ status: 429, limits: [{ id: 'RequestsPerDay', value: '1000' }] }),
    null,
  );
  assert.equal(
    embeddingRateLimitWait({ status: 429, limits: [{ id: 'RequestsPerMinute', value: '0' }] }),
    null,
  );
  assert.equal(embeddingRateLimitWait({ status: 403 }), null);
});

// Uses the real ICMR manifest, which stays outside Git; skipped where it is not available.
const icmrManifest = new URL(
  '../datasets/medical-knowledge/processed/icmr/manifest.json',
  import.meta.url,
);
test(
  'clinical job sends 25 passage batches, pauses 13 seconds and retries temporary quota once',
  { skip: !existsSync(icmrManifest) && 'local ICMR manifest not available' },
  async (t) => {
    const directory = mkdtempSync(join(tmpdir(), 'ayu-embed-pacing-'));
    t.after(() => rmSync(directory, { recursive: true }));
    const path = join(directory, 'index.sqlite'),
      db = initKnowledge(path);
    const manifest = JSON.parse(
      readFileSync(
        new URL('../datasets/medical-knowledge/processed/icmr/manifest.json', import.meta.url),
        'utf8',
      ).replace(/^\uFEFF/, ''),
    );
    const authority = manifest.documents.find(
      (row) =>
        (row.officialSourceUrl || row.sourceUrl)?.startsWith('https://www.icmr.gov.in/') &&
        /Indian Council of Medical Research/.test(row.publisher),
    );
    for (let i = 0; i < 26; i++) {
      const excerpt = 'Synthetic pacing fixture ' + i + '. This is not medical guidance.';
      const source = {
        id: 'pacing-' + i,
        module: 'tann',
        kind: 'pdf_excerpt',
        bulk: true,
        hosted: false,
        title: 'Synthetic fixture',
        publisher: authority.publisher,
        url: authority.officialSourceUrl || authority.sourceUrl,
        sourceHash: authority.sha256,
        excerpt,
        hash: digest(excerpt),
      };
      db.prepare('INSERT INTO documents VALUES(?,?,?)').run(source.id, 'fixture', '{}');
      db.prepare('INSERT INTO passages VALUES(?,?,?,?,?,?)').run(
        source.id,
        source.id,
        'tann',
        0,
        JSON.stringify(source),
        source.hash,
      );
    }
    db.close();
    const batches = [],
      waits = [];
    let first = true;
    const client = {
      discover: async () => 'gemini-embedding-2',
      batch: async (_model, texts) => {
        batches.push(texts.length);
        if (first) {
          first = false;
          const error = new Error('Synthetic minute quota');
          error.status = 429;
          error.retryAfter = 2;
          error.limits = [{ id: 'TokensPerMinute', value: '30000' }];
          throw error;
        }
        return texts.map(() => vectorBlob(values));
      },
    };
    const result = await embedClinicalPassages({
      path,
      client,
      onProgress: () => {},
      wait: async (delay) => waits.push(delay),
    });
    assert.deepEqual(batches, [25, 25, 1]);
    assert.deepEqual(waits, [65000, 13000]);
    assert.equal(result.coveredPassages, 26);
  },
);

test('discovery prioritizes active embedding models and uses version-correct task formatting', async () => {
  const calls = [];
  const client = createGeminiEmbeddings({
    env,
    fetcher: async (url, options) => {
      calls.push({ url, options, body: options.body ? JSON.parse(options.body) : undefined });
      if (url.includes('pageSize'))
        return Response.json({
          models: [
            { name: 'models/gemini-embedding-001', supportedGenerationMethods: ['embedContent'] },
            { name: 'models/gemini-embedding-2', supportedGenerationMethods: ['embedContent'] },
          ],
        });
      return Response.json(
        url.includes('batchEmbed') ? { embeddings: [{ values }] } : { embedding: { values } },
      );
    },
  });
  assert.equal(await client.discover(), 'gemini-embedding-2');
  await client.batch('gemini-embedding-2', ['title: Fixture | text: synthetic']);
  await client.query('gemini-embedding-2', 'Synthetic search');
  await client.query('gemini-embedding-001', 'Synthetic search');
  assert.ok(calls.every((call) => call.options.headers['x-goog-api-key'] === 'synthetic-tann-key'));
  assert.equal(calls[1].body.requests[0].taskType, undefined);
  assert.equal(calls[1].body.requests[0].outputDimensionality, 768);
  assert.match(calls[2].body.content.parts[0].text, /^task: search result \| query: /);
  assert.equal(calls[3].body.taskType, 'RETRIEVAL_QUERY');
  await assert.rejects(client.batch('gemini-embedding-2', Array(101).fill('fixture')));
});

test('cosine supports equal-length non-normalized Float32 blobs and rejects malformed inputs', () => {
  const blob = (numbers) => {
    const out = Buffer.alloc(numbers.length * 4);
    numbers.forEach((v, i) => out.writeFloatLE(v, i * 4));
    return out;
  };
  assert.equal(cosine(blob([2, 0]), blob([7, 0])), 1);
  assert.equal(cosine(blob([2, 0]), blob([0, 7])), 0);
  assert.equal(cosine(blob([2, 0]), blob([-7, 0])), -1);
  assert.equal(cosine(blob([0, 0]), blob([1, 0])), 0);
  assert.equal(cosine(blob([1]), blob([1, 0])), 0);
  assert.equal(cosine(blob([NaN, 0]), blob([1, 0])), 0);
});

test('semantic search rejects unsupported zero-overlap matches, respect scope and cache queries', async (t) => {
  let retrieval;
  const directory = mkdtempSync(join(tmpdir(), 'ayu-semantic-'));
  t.after(() => {
    retrieval?.close();
    rmSync(directory, { recursive: true });
  });
  const path = join(directory, 'index.sqlite'),
    db = initKnowledge(path);
  for (const [id, title, approved] of [
    ['right', 'Hydration reference', true],
    ['restricted', 'Unverified reference', false],
    ['oncology', 'Consensus Document for Management of Cancer', true],
  ]) {
    const source = {
      id,
      title,
      module: 'tann',
      kind: 'pdf_excerpt',
      bulk: true,
      hosted: false,
      excerpt: 'Synthetic fixture only.',
      hash: digest(id),
      embeddingHash: digest(id),
      approved,
    };
    db.prepare('INSERT INTO documents VALUES(?,?,?)').run(id, 'fixture', '{}');
    db.prepare('INSERT INTO passages VALUES(?,?,?,?,?,?)').run(
      id,
      id,
      'tann',
      0,
      JSON.stringify(source),
      source.hash,
    );
    db.prepare('INSERT INTO passage_search VALUES(?,?,?,?)').run(id, title, '', source.excerpt);
    db.prepare('INSERT INTO vectors VALUES(?,?,?,?,?)').run(
      'gemini-embedding-2',
      768,
      'passage',
      source.hash,
      vectorBlob(values),
    );
  }
  db.close();
  let requests = 0,
    offline = false,
    quota = false;
  retrieval = createPersistentRetrieval(path, {
    env,
    cacheSize: 1,
    evidencePolicy: (source) => source.approved,
    fetcher: async () => {
      requests++;
      if (offline) throw new Error('Synthetic offline');
      if (quota)
        return Response.json(
          {
            error: {
              details: [{ '@type': 'type.googleapis.com/google.rpc.RetryInfo', retryDelay: '60s' }],
            },
          },
          { status: 429 },
        );
      return Response.json({ embedding: { values } });
    },
  });
  assert.deepEqual(retrieval.search('tann', 'unrelated synthetic words'), []);
  assert.deepEqual(await retrieval.searchAsync('tann', 'unrelated synthetic words'), []);
  assert.equal(requests, 0, 'Consent is required before external embedding');
  const result = await retrieval.searchAsync('tann', 'unrelated synthetic words', {
    externalConsent: true,
  });
  assert.deepEqual(result, []);
  await retrieval.searchAsync('tann', 'unrelated synthetic words', { externalConsent: true });
  assert.equal(requests, 1);
  await retrieval.searchAsync('mann', 'unrelated synthetic words', { externalConsent: true });
  assert.equal(requests, 1);
  await retrieval.searchAsync('tann', 'My report has patient ID fixture-private', {
    externalConsent: true,
  });
  assert.equal(requests, 1);
  await retrieval.searchAsync('tann', 'second invented query', { externalConsent: true });
  assert.equal(requests, 2);
  await retrieval.searchAsync('tann', 'unrelated synthetic words', { externalConsent: true });
  assert.equal(requests, 3, 'LRU evicts oldest query');
  offline = true;
  assert.deepEqual(
    await retrieval.searchAsync('tann', 'offline invented query', { externalConsent: true }),
    [],
  );
  offline = false;
  quota = true;
  await retrieval.searchAsync('tann', 'quota invented query', { externalConsent: true });
  assert.equal(retrieval.embeddingStatus, 'provider_quota');
  const afterQuota = requests;
  await retrieval.searchAsync('tann', 'another invented query', { externalConsent: true });
  assert.equal(retrieval.embeddingStatus, 'quota_cooldown');
  assert.equal(requests, afterQuota);
  // Simulate a Node function with no executable lookup path: the read-only
  // retrieval import and keyword fallback must not invoke Python or an SDK.
  const child = spawnSync(
    process.execPath,
    [
      '--input-type=module',
      '-e',
      `import {createPersistentRetrieval} from ${JSON.stringify(new URL('../src/knowledge/medical-document-search.js', import.meta.url).href)};const r=createPersistentRetrieval(${JSON.stringify(path)},{env:{}});await r.searchAsync('tann','synthetic');r.close();console.log('ready');`,
    ],
    {
      encoding: 'utf8',
      env: { ...process.env, PATH: '', PYTHON: 'not-installed' },
      windowsHide: true,
    },
  );
  assert.equal(child.status, 0, child.stderr);
  assert.match(child.stdout, /ready/);
});

test('conversation manager awaits asynchronous evidence before constructing the provider prompt', async () => {
  const service = createConversations({
    store: { profile: async () => ({ id: 'profile', kind: 'self', details: { age: 30 } }) },
    retrieve: async () => {
      await new Promise((resolve) => setTimeout(resolve, 5));
      return {
        status: 'ready',
        sources: [
          { id: 'async-source', title: 'Synthetic source', excerpt: 'Synthetic evidence fixture.' },
        ],
      };
    },
    generate: async ({ messages, evidenceIds }) => {
      assert.deepEqual(evidenceIds, ['async-source']);
      assert.match(messages[0].content, /Synthetic evidence fixture/);
      return { text: 'Synthetic reply. [ref:async-source]', status: 'complete' };
    },
  });
  const session = await service.start('account', {
    module: 'tann',
    mode: 'temporary',
    profileId: 'profile',
  });
  const reply = await service.send(
    'account',
    session.id,
    { text: 'Explain the synthetic example.' },
    {},
  );
  assert.deepEqual(reply.evidence.citedIds, ['async-source']);
  await service.end('account', session.id);
});

test('clinical preparation links cached passage hashes and reruns without redundant embedding', async (t) => {
  const directory = mkdtempSync(join(tmpdir(), 'ayu-embed-'));
  t.after(() => rmSync(directory, { recursive: true }));
  const path = join(directory, 'index.sqlite'),
    db = initKnowledge(path);
  const root = new URL('../datasets/local-reference/', import.meta.url);
  const [note] = JSON.parse(readFileSync(new URL('inventory.json', root), 'utf8')).filter(
    (row) => row.module === 'tann' && row.permissions?.hostedGeneration === 'google-synthetic',
  );
  const excerpt = readFileSync(new URL(note.file, root), 'utf8').trim();
  const source = { ...note, excerpt, hosted: true, kind: 'author_note', hash: digest(excerpt) };
  db.prepare('INSERT INTO documents VALUES(?,?,?)').run(source.id, 'fixture', '{}');
  db.prepare('INSERT INTO passages VALUES(?,?,?,?,?,?)').run(
    source.id,
    source.id,
    'tann',
    1,
    JSON.stringify(source),
    source.hash,
  );
  db.close();
  let calls = 0;
  const client = {
    discover: async () => 'gemini-embedding-2',
    batch: async () => {
      calls++;
      return [vectorBlob(values)];
    },
  };
  assert.equal(
    (await embedClinicalPassages({ path, client, onProgress: () => {} })).coveredPassages,
    1,
  );
  assert.equal(
    (await embedClinicalPassages({ path, client, onProgress: () => {} })).coveredPassages,
    1,
  );
  assert.equal(calls, 1);
  const check = initKnowledge(path);
  assert.equal(
    JSON.parse(check.prepare('SELECT data FROM passages').get().data).embeddingHash,
    source.hash,
  );
  check.close();
});
