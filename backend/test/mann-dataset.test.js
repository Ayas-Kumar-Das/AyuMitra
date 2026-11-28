// Tests filtered counseling references with mocked Neon and model requests.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { cleanMannPairs } from '../src/knowledge/mann-dataset.js';
import { createMannSupportSearch } from '../src/knowledge/mann-support-search.js';
import { createConversations } from '../src/conversations/conversation-manager.js';
const pair = {
  Context: 'I feel overwhelmed by my work and want to talk about balancing my day.',
  Response:
    'It can help to notice what has been taking your energy lately. You might choose one small priority today and leave room to rest, if that feels useful to you.',
};
test('counseling subset preserves pairs, deduplicates and removes crisis material', () => {
  assert.deepEqual(cleanMannPairs([pair, pair]), [pair]);
  assert.deepEqual(
    cleanMannPairs([{ ...pair, Context: 'I want to kill myself and end my life.' }]),
    [],
  );
  assert.deepEqual(
    cleanMannPairs([
      { ...pair, Response: 'Please take antidepressant medication every day.' },
    ]),
    [],
  );
});
test('Mann Neon search uses module scope and validates passage hash', async () => {
  const excerpt = JSON.stringify(pair),
    calls = [];
  const search = createMannSupportSearch({
    env: { AYU_MANN_HF_ENABLED: 'true', GEMINI_API_KEY_MANN: 'fixture' },
    embeddings: { query: async () => Buffer.alloc(768 * 4) },
    run: async (sql) => {
      calls.push(sql);
      return calls.length === 1
        ? [{ embedding_model: 'fixture' }]
        : [
            {
              passage_id: 'fixture',
              passage_text: excerpt,
              clean_text_hash: createHash('sha256').update(excerpt).digest('hex'),
              similarity: 0.8,
            },
          ];
    },
  });
  const sources = await search('I am overwhelmed');
  assert.equal(sources[0].module, 'mann');
  assert.ok(calls.every((sql) => sql.includes("module='mann'")));
});
test('Mann gets quiet support inspiration and public attribution without citation obligations', async () => {
  let request;
  const service = createConversations({
    store: { profile: async () => ({ id: 'p', kind: 'self', details: { age: 30 } }) },
    retrieve: async () => ({
      status: 'ready',
      sources: [
        { id: 'pattern', kind: 'support_pattern', excerpt: JSON.stringify(pair) },
      ],
    }),
    generate: async (value) => {
      request = value;
      return { text: 'Synthetic warm reply.', status: 'complete' };
    },
  });
  const session = await service.start('a', {
    module: 'mann',
    mode: 'temporary',
    profileId: 'p',
  });
  const reply = await service.send(
    'a',
    session.id,
    { text: 'I am overwhelmed by work.' },
    {},
  );
  assert.match(request.messages[0].content, /Never quote verbatim/);
  assert.deepEqual(request.evidenceIds, []);
  assert.equal(reply.explainability.mode, 'support_grounded');
  assert.doesNotMatch(JSON.stringify(reply.explainability), /overwhelmed/);
  assert.equal(reply.evidence, undefined);
});
