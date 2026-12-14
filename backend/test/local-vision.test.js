// Checks the supplied model with synthetic pixels and verifies guarded chat attribution.
import test from 'node:test';
import assert from 'node:assert/strict';
import sharp from 'sharp';
import {
  getVisionClassifierStatus,
  classifyImageLocally,
  cleanVisionLabel,
} from '../src/vision/local-vision-classifier.js';
import { createConversations } from '../src/conversations/conversation-manager.js';
test('supplied vision model returns three stable softmax matches on RGB pixels', async () => {
  const image = await sharp({
    create: { width: 224, height: 224, channels: 3, background: '#aabbcc' },
  })
    .png()
    .toBuffer();
  const result = await classifyImageLocally(image);
  assert.equal(result.ok, true);
  assert.equal(result.classCount, 41);
  assert.ok(result.predictions.length >= 1 && result.predictions.length <= 3);
  assert.ok(Math.abs(result.probabilitySum - 1) < 1e-6);
  assert.ok(
    result.predictions.every((row) => row.confidence >= 0 && row.confidence <= 1 && row.condition),
  );
  assert.ok(result.predictions.reduce((sum, row) => sum + row.confidence, 0) <= 1.000001);
  assert.deepEqual(await classifyImageLocally(Buffer.from('invalid')), {
    ok: false,
    predictions: [],
  });
  assert.equal(cleanVisionLabel('Nail: 31. Clubbing - 123').condition, 'Clubbing');
  assert.equal(cleanVisionLabel('None: None of These').domain, 'None');
});
test('Tann uses visual matches as unverified possibilities and preserves the medicine firewall', async () => {
  let prompt;
  const service = createConversations({
    store: { profile: async () => ({ id: 'p', kind: 'self', details: { age: 30 } }) },
    classifyImage: async () => ({
      ok: true,
      classCount: 25,
      inferenceMs: 20,
      predictions: [{ domain: 'Nail', condition: 'Clubbing', confidence: 0.8 }],
    }),
    medicationLookup: async () => [],
    generate: async (request) => {
      if (request.task) return { text: '{"areas":["nail"]}', status: 'complete' };
      prompt = request.messages[0].content;
      return {
        text: request.messages[0].content.startsWith('Read only')
          ? '[]'
          : 'Synthetic educational reply.',
        status: 'complete',
      };
    },
  });
  const session = await service.start('a', {
    module: 'tann',
    mode: 'temporary',
    profileId: 'p',
  });
  const result = await service.send(
    'a',
    session.id,
    { text: 'Explain this nail photo' },
    {},
    {
      externalConsent: true,
      attachments: [{ kind: 'image', mimeType: 'image/jpeg', data: '/9j/' }],
    },
  );
  assert.equal(result.explainability.visionScreening.topPredictions[0].condition, 'Clubbing');
  assert.match(prompt, /Never prescribe topical steroids, antibiotics or eye drops/);
  assert.match(prompt, /never diagnoses or calibrated medical probabilities/);
});

test('health readiness initializes the WASM model and reports all classes', async () => {
  assert.deepEqual(await getVisionClassifierStatus(), {
    ready: true,
    classes: 41,
    model: 'AyuMitra-Vision-v3',
    runtime: 'onnxruntime-web-wasm',
  });
});

test('visual matches stay within the top body domain and keep their plain names', async () => {
  const { selectVisualMatches, everydayVisionLabel } =
    await import('../src/vision/local-vision-classifier.js');
  const rows = [
    { domain: 'Nail', confidence: 0.3 },
    { domain: 'Eye', confidence: 0.2 },
    { domain: 'Nail', confidence: 0.1 },
  ];
  assert.deepEqual(
    selectVisualMatches(rows).map((row) => row.domain),
    ['Nail', 'Nail'],
  );
  assert.equal(
    everydayVisionLabel('Mouth Fungal Infection (Thrush)'),
    'Mouth Fungal Infection (Thrush)',
  );
  assert.equal(
    everydayVisionLabel('White Patch (Needs Doctor)'),
    'White Patch, needs a doctor to check',
  );
});
