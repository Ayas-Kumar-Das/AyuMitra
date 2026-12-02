// Checks the public explanation record without sending information to a model service.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createConversations } from '../src/conversations/conversation-manager.js';
import { replyExplainability } from '../src/conversations/reply-explainability.js';
test('explanation reports categories without copying private profile values', () => {
  const info = replyExplainability({
    language: 'en',
    text: 'Explain fever',
    retrievalText: 'Earlier fever Explain fever',
    context: { medications: [{ name: 'Private Name', genericName: 'secret' }] },
    profileHints: {
      conditions: ['private condition'],
      allergies: ['private allergy'],
      ageGroup: 'older_adult',
    },
    sources: [],
    cited: new Set(),
  });
  assert.equal(info.mode, 'medicine_guide');
  assert.ok(info.featureImportance.length);
  assert.ok(info.safetyChecks.length);
  assert.deepEqual(info.evidence, []);
  assert.ok(info.counterfactual);
  assert.doesNotMatch(
    JSON.stringify(info),
    /Private Name|secret|private condition|private allergy/,
  );
});
test('only completed Tann turns include the explanation record', async () => {
  for (const module of ['tann', 'mann']) {
    const service = createConversations({
      store: {
        profile: async () => ({ id: 'fixture', kind: 'self', details: { age: 30 } }),
      },
      generate: async () => ({ text: 'Synthetic reply.', status: 'complete' }),
    });
    const session = await service.start('fixture', {
      module,
      mode: 'temporary',
      profileId: 'fixture',
    });
    const result = await service.send('fixture', session.id, { text: 'Explain hydration.' }, {});
    assert.equal(Boolean(result.explainability), module === 'tann');
    const crisis = await service.send('fixture', session.id, { text: 'I cannot breathe.' }, {});
    assert.equal(crisis.explainability, undefined);
  }
});

test('photo explanation lists actual uploads without handwriting or empty profile claims', () => {
  const info = replyExplainability({
    language: 'en',
    text: 'What is this rash?',
    retrievalText: 'What is this rash?',
    context: { uploadKind: 'photo' },
    profileHints: { conditions: [], allergies: [], medications: [] },
    sources: [],
    cited: new Set(),
  });
  assert.deepEqual(info.lookedAt, ['Your question', 'Your uploaded photo']);
  assert.doesNotMatch(
    JSON.stringify(info.featureImportance),
    /handwriting|Saved conditions|allergies factored/,
  );
});

test('explanation disclosure requires supporting evidence or clinical context', () => {
  const base = {
    language: 'en',
    text: 'How long?',
    retrievalText: 'How long?',
    context: {},
    sources: [],
    cited: new Set(),
  };
  assert.equal(replyExplainability(base).hasSupportingContext, false);
  assert.equal(
    replyExplainability({
      ...base,
      context: { labMarkers: [{ name: 'Hemoglobin', status: 'out_of_range' }] },
    }).hasSupportingContext,
    true,
  );
  assert.equal(
    replyExplainability({
      ...base,
      sources: [{ id: 'fever', title: 'Fever guideline', excerpt: 'Seek care for warning signs.' }],
    }).hasSupportingContext,
    true,
  );
});
