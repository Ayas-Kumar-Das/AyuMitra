import test from 'node:test';
import assert from 'node:assert/strict';
import { createGateway } from '../src/ai/chat-gateway.js';
import { createDevelopmentModel } from '../src/development/development-model.js';

const env = {
  GEMINI_API_KEY: 'test',
  GROQ_API_KEY: 'test',
  GEMINI_FREE_TIER_CONFIRMED: 'true',
  GROQ_FREE_TIER_CONFIRMED: 'true',
  AYUTANN_LLM_PROVIDER: 'gemini',
  AYUTANN_LLM_MODEL: 'gemini-3.1-flash-lite',
  AYUMANN_LLM_PROVIDER: 'groq',
  AYUMANN_LLM_MODEL: 'openai/gpt-oss-20b',
};
const messages = [
  { role: 'system', content: 'Instructions' },
  { role: 'user', content: 'Synthetic' },
];
const geminiModels = {
  models: [
    { name: 'models/gemini-3.1-flash-lite', supportedGenerationMethods: ['generateContent'] },
  ],
};
const groqModels = { data: [{ id: 'openai/gpt-oss-20b', active: true }] };

test('catalog stays cached for thirty minutes and Groq receives plain conversation turns', async () => {
  let time = 0,
    discoveries = 0;
  const gateway = createGateway({
    env,
    now: () => time,
    fetcher: async (url) => {
      if (url.endsWith('/models')) {
        discoveries++;
        return Response.json(groqModels);
      }
      return Response.json({
        choices: [{ finish_reason: 'stop', message: { content: 'Synthetic reply.' } }],
      });
    },
  });
  for (time of [0, 300_001, 1_799_999]) await gateway({ module: 'mann', messages });
  assert.equal(discoveries, 1);
  time = 1_800_001;
  await gateway({ module: 'mann', messages });
  assert.equal(discoveries, 2);
  let payload;
  const model = createDevelopmentModel(
    { ...env, AYU_DEV_LLM_PROVIDER: 'groq', AYU_DEV_REMOTE_USE_CONFIRMED: 'true' },
    async (url, options) => {
      if (url.endsWith('/models')) return Response.json(groqModels);
      payload = JSON.parse(options.body);
      return Response.json({
        choices: [{ finish_reason: 'stop', message: { content: 'Synthetic reply.' } }],
      });
    },
  );
  await model.generate({
    module: 'mann',
    messages: [
      messages[0],
      {
        role: 'user',
        content: JSON.stringify({
          language: 'en',
          message: 'Hello there.',
          context: { internal: 'not provider text' },
        }),
      },
    ],
  });
  assert.deepEqual(payload.messages.at(-1), { role: 'user', content: 'Hello there.' });
  assert.doesNotMatch(JSON.stringify(payload), /not provider text/);
});

test('module config selects both transports and normalizes responses', async () => {
  const calls = [];
  const gateway = createGateway({
    env,
    fetcher: async (url, config) => {
      calls.push({ url, config });
      if (url.endsWith('pageSize=100')) return Response.json(geminiModels);
      if (url.endsWith('/models')) return Response.json(groqModels);
      if (url.includes('googleapis'))
        return Response.json({
          candidates: [
            {
              finishReason: 'STOP',
              content: { parts: [{ text: 'hidden', thought: true }, { text: 'Gemini answer' }] },
            },
          ],
          usageMetadata: { promptTokenCount: 10, candidatesTokenCount: 5, totalTokenCount: 15 },
        });
      return Response.json({
        choices: [{ finish_reason: 'stop', message: { content: 'Groq answer' } }],
        usage: { prompt_tokens: 10, completion_tokens: 5, total_tokens: 15 },
      });
    },
  });
  for (const [module, provider, answer] of [
    ['tann', 'gemini', 'Gemini answer'],
    ['mann', 'groq', 'Groq answer'],
  ]) {
    const result = await gateway({ module, messages });
    assert.equal(result.provider, provider);
    assert.equal(result.text, answer);
    assert.equal(result.status, 'complete');
    assert.deepEqual(result.usage, { input: 10, output: 5, total: 15 });
  }
  assert.equal(JSON.parse(calls[1].config.body).systemInstruction.parts[0].text, 'Instructions');
  assert.equal(JSON.parse(calls[3].config.body).messages[0].role, 'system');
});

test('invalid models and accounts without free-tier confirmation make no network calls', async () => {
  const gateway = createGateway({
    env: { ...env, GROQ_FREE_TIER_CONFIRMED: 'false' },
    fetcher: () => assert.fail('Unexpected request'),
  });
  await assert.rejects(gateway({ module: 'mann', messages }), { code: 'configuration' });
  await assert.rejects(
    gateway({ module: 'tann', modelConfig: { provider: 'gemini', model: 'unexpected' }, messages }),
    { code: 'configuration' },
  );
});

test('a model absent from the authenticated catalog does not generate', async () => {
  let requests = 0;
  const gateway = createGateway({
    env,
    fetcher: () => {
      requests++;
      return Response.json({ models: [] });
    },
  });
  await assert.rejects(gateway({ module: 'tann', messages }), { code: 'configuration' });
  assert.equal(requests, 1);
});

test('optional overload retry consumes the existing request budget', async () => {
  let generations = 0;
  const gateway = createGateway({
    env: { ...env, AYU_MODEL_RETRIES: '1', AYU_MODEL_RPM: '2' },
    now: () => 0,
    fetcher: (url) => {
      if (url.endsWith('/models')) return Response.json(groqModels);
      generations++;
      return generations === 1
        ? new Response('', { status: 503 })
        : Response.json({
            choices: [{ finish_reason: 'stop', message: { content: 'Synthetic reply' } }],
          });
    },
  });
  assert.equal((await gateway({ module: 'mann', messages })).text, 'Synthetic reply');
  await assert.rejects(gateway({ module: 'mann', messages }), { code: 'request_limit' });
  assert.equal(generations, 2);
});

for (const [name, providerCall, error] of [
  ['quota', () => new Response('', { status: 429 }), 'provider_quota'],
  ['invalid payload', () => Response.json({ choices: [] }), 'provider_payload'],
  [
    'timeout',
    (_, options) =>
      new Promise((_, reject) => {
        const keepAlive = setTimeout(() => reject(new Error('signal did not fire')), 100);
        options.signal.addEventListener(
          'abort',
          () => {
            clearTimeout(keepAlive);
            reject(options.signal.reason);
          },
          { once: true },
        );
      }),
    'provider_timeout',
  ],
]) {
  test(name + ' returns a controlled error with no fallback', async () => {
    let calls = 0;
    const gateway = createGateway({
      env: { ...env, AYU_MODEL_TIMEOUT_MS: '10' },
      fetcher: (...args) => {
        calls++;
        assert.match(args[0], /^https:\/\/api\.groq\.com/);
        return args[0].endsWith('/models') ? Response.json(groqModels) : providerCall(...args);
      },
    });
    await assert.rejects(gateway({ module: 'mann', messages }), { code: error });
    assert.equal(calls, 2);
  });
}
