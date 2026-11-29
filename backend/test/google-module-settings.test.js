/** Checks module-specific credentials and sampling without contacting Google. */
import test from 'node:test';
import assert from 'node:assert/strict';
import { createDevelopmentModel } from '../src/development/development-model.js';
test('Google discovery and generation use each assistant key and sampling', async () => {
  const calls = [];
  const model = createDevelopmentModel(
    {
      AYU_DEV_LLM_PROVIDER: 'gemini',
      GEMINI_API_KEY_TANN: 'test-tann',
      GEMINI_API_KEY_MANN: 'test-mann',
      GEMINI_FREE_TIER_CONFIRMED: 'true',
      AYU_DEV_GOOGLE_SYNTHETIC: 'true',
    },
    async (url, options) => {
      calls.push({
        key: options.headers['x-goog-api-key'],
        body: options.body && JSON.parse(options.body),
      });
      if (!options.method)
        return Response.json({
          models: [
            {
              name: 'models/gemini-3.5-flash-lite',
              supportedGenerationMethods: ['generateContent'],
            },
          ],
        });
      return new Response(
        'data: ' +
          JSON.stringify({
            candidates: [
              { content: { parts: [{ text: 'Hello there.' }] }, finishReason: 'STOP' },
            ],
          }) +
          '\n\n',
        { headers: { 'Content-Type': 'text/event-stream' } },
      );
    },
  );
  const status = await model.status();
  assert.equal(status.tann, true);
  assert.equal(status.mann, true);
  for (const module of ['tann', 'mann'])
    await model.generate({
      module,
      messages: [
        { role: 'system', content: 'General development conversation.' },
        { role: 'user', content: JSON.stringify({ message: 'Hello!' }) },
      ],
    });
  const generations = calls.filter((row) => row.body);
  for (const { body } of generations) {
    assert.deepEqual(body.safetySettings, [
      { category: 'HARM_CATEGORY_SEXUALLY_EXPLICIT', threshold: 'BLOCK_ONLY_HIGH' },
    ]);
  }
  assert.deepEqual(
    generations.map((row) => row.key),
    ['test-tann', 'test-mann'],
  );
  assert.deepEqual(
    generations.map((row) => row.body.generationConfig.temperature),
    [0.35, 0.65],
  );
  assert.deepEqual(
    generations.map((row) => row.body.generationConfig.topP),
    [0.85, 0.95],
  );
  assert.deepEqual(
    generations.map((row) => row.body.generationConfig.maxOutputTokens),
    [1536, 360],
  );
  assert.ok(calls.some((row) => !row.body && row.key === 'test-tann'));
  assert.ok(calls.some((row) => !row.body && row.key === 'test-mann'));
});
