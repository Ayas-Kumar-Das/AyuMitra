// Exercises report field validation and attribution without a remote model.
import test from 'node:test';
import assert from 'node:assert/strict';
import { validateLabMarkers } from '../src/conversations/lab-report.js';
import { createConversations } from '../src/conversations/conversation-manager.js';
const marker = {
  name: 'Hemoglobin',
  value: '9.8 g/dL',
  referenceRange: '12–15 g/dL',
  status: 'out_of_range',
  plainMeaning: 'Hemoglobin carries oxygen in the blood.',
};
test('lab fields reject unsafe descriptions and mark missing ranges as informational', () => {
  assert.deepEqual(validateLabMarkers([marker]), [marker]);
  for (const plainMeaning of ['Take 2 tablets.', '500 mg every 8 hours.'])
    assert.throws(() => validateLabMarkers([{ ...marker, plainMeaning }]), {
      code: 'response_blocked',
    });
  assert.equal(validateLabMarkers([{ ...marker, referenceRange: '' }])[0].status, 'info');
  assert.deepEqual(validateLabMarkers([{ ...marker, name: 'Patient Name' }]), []);
});
test('report markers enrich Tann explanation and remain empty outside report turns', async () => {
  for (const [module, text, expected] of [
    ['tann', 'Hemoglobin 9.8 g/dL', 1],
    ['tann', 'Explain hydration', 0],
    ['mann', 'Hemoglobin 9.8 g/dL', 0],
  ]) {
    const service = createConversations({
      store: { profile: async () => ({ id: 'p', kind: 'self', details: { age: 30 } }) },
      generate: async () => ({
        text: 'Synthetic education.',
        status: 'complete',
        labMarkers: [marker],
      }),
    });
    const session = await service.start('a', {
      module,
      mode: 'temporary',
      profileId: 'p',
    });
    const reply = await service.send('a', session.id, { text }, {});
    assert.equal(reply.labMarkers.length, expected);
    if (expected) {
      assert.ok(
        reply.explainability.safetyChecks.some(
          (row) => row.rule === 'Lab reference-range & non-diagnostic guardrail',
        ),
      );
      assert.match(reply.explainability.counterfactual, /critical lab flag/);
    }
  }
});

test('uncited report turns request Gemini JSON with answer, citations and lab markers', async () => {
  const { createDevelopmentModel } = await import('../src/development/development-model.js');
  let payload;
  const model = createDevelopmentModel(
    {
      AYU_DEV_LLM_PROVIDER: 'gemini',
      GEMINI_API_KEY_TANN: 'fixture',
      GEMINI_FREE_TIER_CONFIRMED: 'true',
      AYU_DEV_GOOGLE_SYNTHETIC: 'true',
    },
    async (_url, options) => {
      if (!options.method)
        return Response.json({
          models: [
            {
              name: 'models/gemini-3.5-flash-lite',
              supportedGenerationMethods: ['generateContent'],
            },
          ],
        });
      payload = JSON.parse(options.body);
      return new Response(
        'data: ' +
          JSON.stringify({
            candidates: [
              {
                finishReason: 'STOP',
                content: {
                  parts: [
                    {
                      text: JSON.stringify({
                        answer: 'Synthetic report explanation.',
                        citations: [],
                        labMarkers: [marker],
                      }),
                    },
                  ],
                },
              },
            ],
          }) +
          '\n\n',
        { headers: { 'Content-Type': 'text/event-stream' } },
      );
    },
  );
  const result = await model.generate({
    module: 'tann',
    messages: [
      { role: 'system', content: 'Explain printed results without diagnosing.' },
      {
        role: 'user',
        content: JSON.stringify({
          message: 'Hemoglobin 9.8 g/dL',
          context: {},
          language: 'en',
        }),
      },
    ],
  });
  assert.ok(payload.generationConfig.responseJsonSchema.properties.labMarkers);
  assert.deepEqual(result.labMarkers, [marker]);
});

test('PDF report explanations accept omitted optional evidence metadata', async () => {
  const { createDevelopmentModel } = await import('../src/development/development-model.js');
  let payload;
  const model = createDevelopmentModel(
    {
      AYU_DEV_LLM_PROVIDER: 'gemini',
      GEMINI_API_KEY_TANN: 'fixture',
      GEMINI_FREE_TIER_CONFIRMED: 'true',
      AYU_DEV_GOOGLE_SYNTHETIC: 'true',
    },
    async (_url, options) => {
      if (!options.method)
        return Response.json({
          models: [
            {
              name: 'models/gemini-3.5-flash-lite',
              supportedGenerationMethods: ['generateContent'],
            },
          ],
        });
      payload = JSON.parse(options.body);
      return new Response(
        'data: ' +
          JSON.stringify({
            candidates: [
              {
                finishReason: 'STOP',
                content: {
                  parts: [
                    {
                      text: JSON.stringify({
                        answer: 'Synthetic report explanation.',
                      }),
                    },
                  ],
                },
              },
            ],
          }) +
          '\n\n',
        { headers: { 'Content-Type': 'text/event-stream' } },
      );
    },
  );
  const result = await model.generate({
    module: 'tann',
    attachments: [{ kind: 'text', text: 'Hemoglobin 9.8 g/dL' }],
    messages: [
      { role: 'system', content: 'Explain printed results without diagnosing.' },
      {
        role: 'user',
        content: JSON.stringify({
          message: 'Hemoglobin 9.8 g/dL',
          context: {},
          language: 'en',
        }),
      },
    ],
  });
  assert.ok(payload.generationConfig.responseJsonSchema.properties.labMarkers);
  assert.deepEqual(result.labMarkers, []);
  assert.match(result.text, /Synthetic report explanation/);
});

test('Indian clinical panel names and doctor review guidance pass validation', () => {
  for (const name of [
    'SGOT',
    'SGPT',
    'Total Bilirubin',
    'PCV',
    'Uric Acid',
    'Vitamin B12',
    'A/G Ratio',
    '25-OH Vitamin D',
  ])
    assert.equal(
      validateLabMarkers([{ ...marker, name, plainMeaning: 'Review with your doctor.' }])[0].name,
      name,
    );
  assert.doesNotThrow(() =>
    validateLabMarkers([{ ...marker, plainMeaning: 'Consult a doctor for review.' }]),
  );
  for (const plainMeaning of ['Patient name: Example', 'Dr. Example', 'UHID: 123456', '9876543210'])
    assert.deepEqual(validateLabMarkers([marker, { ...marker, plainMeaning }]), [marker]);
});

test('wordy lab explanations and reference ranges are bounded before validation', () => {
  const plainMeaning = 'This marker describes the printed laboratory reading. '.repeat(12);
  const referenceRange = 'See the printed lab reference interval. '.repeat(5);
  const original = { ...marker, plainMeaning, referenceRange };
  const [result] = validateLabMarkers([original]);
  assert.equal(result.plainMeaning, plainMeaning.slice(0, 400));
  assert.equal(result.referenceRange, referenceRange.slice(0, 100));
  assert.equal(original.plainMeaning, plainMeaning);
  assert.throws(() => validateLabMarkers([{ ...marker, plainMeaning: 123 }]), {
    code: 'response_blocked',
  });
});

test('an identifying row does not discard clean HCT, MCHC or PDW results', () => {
  const rows = ['HCT*', 'MCHC:', 'PDW#'].map((name) => ({ ...marker, name }));
  rows.push({ ...marker, plainMeaning: 'Measurement. ' + ' '.repeat(420) + 'https://example.com' });
  rows.push({ ...marker, name: 'Patient ID:', value: '9876543210' });
  assert.deepEqual(
    validateLabMarkers(rows).map(({ name }) => name),
    ['HCT', 'MCHC', 'PDW'],
  );
});

test('report follow-ups receive validated lab values through stored assistant history', async () => {
  let messages;
  const service = createConversations({
    store: { profile: async () => ({ id: 'p', kind: 'self', details: { age: 30 } }) },
    generate: async (request) => {
      messages = request.messages;
      return { text: 'Synthetic education.', status: 'complete', labMarkers: [marker] };
    },
  });
  const session = await service.start('a', { module: 'tann', mode: 'temporary', profileId: 'p' });
  const first = await service.send('a', session.id, { text: 'Explain hemoglobin 9.8 g/dL' }, {});
  assert.doesNotMatch(first.text, /Reviewed lab values/);
  await service.send('a', session.id, { text: 'How to improve the ones not in normal range?' }, {});
  assert.match(
    messages.find((message) => message.role === 'assistant').content,
    /Reviewed lab values: Hemoglobin 9\.8 g\/dL \(out of range, ref 12–15 g\/dL\)/,
  );
});
