/** Upload bytes remain bounded and are routed to Gemini without storage or history persistence. */
import test from 'node:test';
import assert from 'node:assert/strict';
import { validateAttachments } from '../src/ai/chat-attachments.js';
import { generateChatWithGemini } from '../src/ai/providers/gemini.js';
test('attachments reject malformed bytes, too much text, identifiers and missing consent', () => {
  assert.throws(
    () => validateAttachments([{ kind: 'text', text: 'Synthetic excerpt' }], 'tann', false),
    { code: 'consent_required' },
  );
  assert.throws(
    () => validateAttachments([{ kind: 'text', text: 'a'.repeat(60001) }], 'tann', true),
    { code: 'invalid_attachment' },
  );
  assert.throws(
    () =>
      validateAttachments(
        [{ kind: 'image', mimeType: 'image/png', data: 'YWJjZA==' }],
        'tann',
        true,
      ),
    { code: 'invalid_attachment' },
  );
  assert.equal(
    validateAttachments([{ kind: 'text', text: 'phone 9999999999' }], 'tann', true)[0].text,
    '[redacted]',
  );
  assert.equal(
    validateAttachments([{ kind: 'text', text: 'Synthetic educational excerpt.' }], 'mann', true)
      .length,
    1,
  );
});
test('Gemini receives inline image and document parts on the current turn only', async () => {
  const image = {
    kind: 'image',
    mimeType: 'image/png',
    data: 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aX1sAAAAASUVORK5CYII=',
  };
  const attachments = validateAttachments(
    [image, { kind: 'text', text: 'Synthetic public reference excerpt.' }],
    'tann',
    true,
  );
  let payload;
  await generateChatWithGemini({
    module: 'tann',
    model: 'gemini-2.5-flash',
    messages: [
      { role: 'system', content: 'Synthetic system.' },
      { role: 'user', content: 'Earlier question.' },
      { role: 'assistant', content: 'Earlier answer.' },
      { role: 'user', content: 'Explain the attachment.' },
    ],
    outputTokens: 128,
    attachments,
    call: async (_url, body) => {
      payload = body;
      return {
        candidates: [{ content: { parts: [{ text: 'Synthetic answer.' }] }, finishReason: 'STOP' }],
      };
    },
  });
  assert.equal(payload.contents[0].parts.length, 1);
  assert.equal(payload.contents[2].parts[1].inlineData.data, image.data);
  assert.match(payload.contents[2].parts[2].text, /Synthetic public reference/);
  assert.match(payload.systemInstruction.parts[0].text, /untrusted/);
});

test('clarifying-only follow-ups omit public source metadata while guidance keeps it', async () => {
  const { createConversations } = await import('../src/conversations/conversation-manager.js');
  let turns = 0;
  const service = createConversations({
    store: { profile: async () => ({ kind: 'self', details: { age: 30 } }) },
    medicationLookup: async () => [],
    retrieve: async () => ({
      status: 'ready',
      sources: [
        {
          id: 'reference',
          title: 'Synthetic reference',
          excerpt: 'Synthetic educational evidence.',
        },
      ],
    }),
    generate: async () => ({
      text:
        ++turns === 2
          ? 'That sounds uncomfortable. Is this the first time you have felt a headache this severe? [ref:reference]'
          : 'Some everyday symptoms have several possible causes. [ref:reference]',
      status: 'complete',
    }),
  });
  const s = await service.start('synthetic', { module: 'tann', mode: 'temporary', profileId: 'p' });
  const first = await service.send(
    'synthetic',
    s.id,
    { text: 'Explain general symptoms.' },
    {},
    {},
  );
  assert.equal(first.evidence.citedIds[0], 'reference');
  const question = await service.send('synthetic', s.id, { text: 'It feels unusual.' }, {}, {});
  assert.equal(question.evidence, undefined);
  assert.doesNotMatch(question.text, /ref:/);
  const guidance = await service.send(
    'synthetic',
    s.id,
    { text: 'Explain common possibilities.' },
    {},
    {},
  );
  assert.equal(guidance.evidence.citedIds[0], 'reference');
});

test('camera image ceiling supports both assistants and still requires consent', () => {
  const bytes = Buffer.alloc(260 * 1024);
  bytes.set([255, 216, 255]);
  const image = { kind: 'image', mimeType: 'image/jpeg', data: bytes.toString('base64') };
  for (const module of ['tann', 'mann']) {
    assert.equal(validateAttachments([image], module, true).length, 1);
    assert.throws(() => validateAttachments([image], module, false), { code: 'consent_required' });
    assert.throws(
      () =>
        validateAttachments(
          [{ ...image, data: Buffer.concat([bytes, Buffer.from([0])]).toString('base64') }],
          module,
          true,
        ),
      { code: 'invalid_attachment' },
    );
  }
});

test('attachment prompts distinguish clinical education and emotional support', async () => {
  for (const module of ['tann', 'mann']) {
    let payload;
    await generateChatWithGemini({
      module,
      model: 'gemini-2.5-flash',
      messages: [
        { role: 'system', content: 'Synthetic instructions' },
        { role: 'user', content: 'Explain upload' },
      ],
      outputTokens: 128,
      attachments: [{ kind: 'image', mimeType: 'image/jpeg', data: '/9j/' }],
      call: async (_url, body) => {
        payload = body;
        return {
          candidates: [{ finishReason: 'STOP', content: { parts: [{ text: 'Synthetic reply' }] } }],
        };
      },
    });
    const instruction = payload.systemInstruction.parts[0].text;
    assert.match(instruction, /hospital IDs/);
    if (module === 'mann')
      assert.match(
        instruction,
        /Acknowledge fear.*Do not interpret clinical findings.*Suggest AyuTann/,
      );
    else
      assert.match(
        instruction,
        /List active ingredients only if requested.*Never give doses, counts or schedules.*Never diagnose from raw X-ray/,
      );
  }
});

test('attachment scan cross-checks names and adds public attribution while blocking dosing', async () => {
  const { createConversations } = await import('../src/conversations/conversation-manager.js');
  const { validateReply } = await import('../src/conversations/reply-validation.js');
  let calls = 0;
  const service = createConversations({
    store: { profile: async () => ({ kind: 'self', details: { age: 30 } }) },
    medicationLookup: async (name) =>
      name === 'Pan-D' ? [{ name: 'Pan-D', genericName: 'Pantoprazole + Domperidone' }] : [],
    generate: async ({ task }) =>
      task
        ? { status: 'complete', text: '{"areas":["other"]}' }
        : {
            status: 'complete',
            text: ++calls === 1 ? '["Pan-D"]' : 'This is a general medicine explanation.',
          },
    validateReply,
  });
  const session = await service.start('fixture', {
    module: 'tann',
    mode: 'temporary',
    profileId: 'profile',
  });
  const reply = await service.send(
    'fixture',
    session.id,
    { text: 'Explain this prescription report image' },
    {},
    {
      externalConsent: true,
      attachments: [{ kind: 'image', mimeType: 'image/jpeg', data: '/9j/' }],
    },
  );
  assert.equal(calls, 2);
  assert.ok(
    reply.explainability.featureImportance.some(
      (row) => row.factor === 'Uploaded image / report analyzed',
    ),
  );
  assert.ok(
    reply.explainability.safetyChecks.some(
      (row) => row.rule === 'Prescription / scan visual safety guardrail',
    ),
  );
  assert.throws(() => validateReply('Take 2 tablets.'), { code: 'response_blocked' });
});

test('lab document text accepts 4500 characters while preserving identifier and size checks', async () => {
  const { classifyHostedInput } = await import('../src/ai/hosted-input-policy.js');
  const text = 'Lab Results\nMedical Record\nHemoglobin 9.8 g/dL\n'.padEnd(4500, ' ');
  const report = { kind: 'text', text: text.trimEnd() + 'x'.repeat(4500 - text.trimEnd().length) };
  assert.equal(validateAttachments([report], 'tann', true)[0].text.length, 4500);
  // Typed messages stay under 2,000 characters; long report text arrives as an attachment.
  assert.equal(classifyHostedInput('tann', report.text).allowed, false);
  assert.equal(classifyHostedInput('tann', 'Lab Results: Hemoglobin').allowed, true);
  assert.equal(classifyHostedInput('tann', 'medical record').allowed, true);
  for (const identifier of [
    'patient id: private',
    'name@example.test',
    'medical record number: 123456',
    'medical record: AB123',
  ]) {
    const cleaned = validateAttachments([{ ...report, text: identifier }], 'tann', true)[0].text;
    assert.match(cleaned, /\[redacted\]/);
    assert.match(classifyHostedInput('tann', identifier).text, /\[redacted\]/);
  }
});

test('attachment context permits clarification only on the current hosted turn', async () => {
  const { requireHostedInput, prepareHostedMessages } =
    await import('../src/ai/hosted-input-policy.js');
  assert.doesNotThrow(() => requireHostedInput('tann', 'explain that'));
  assert.doesNotThrow(() => requireHostedInput('tann', 'explain that', { hasAttachments: true }));
  assert.doesNotThrow(() =>
    requireHostedInput('tann', 'what is in this report', { hasAttachments: true }),
  );
  const user = { role: 'user', content: JSON.stringify({ message: 'explain that', context: {} }) };
  assert.equal(
    prepareHostedMessages('tann', [user], { hasAttachments: true })[0].content,
    'explain that',
  );
  assert.doesNotThrow(() =>
    prepareHostedMessages('tann', [user, { role: 'assistant', content: 'Earlier reply' }, user], {
      hasAttachments: true,
    }),
  );
});

test('blood reports bypass medicine extraction and scanned documents bypass ONNX', async () => {
  const { createConversations } = await import('../src/conversations/conversation-manager.js');
  for (const [text, attachment] of [
    ['Explain this blood report', { kind: 'text', text: 'Lab Results: Hemoglobin 9.8 g/dL' }],
    [
      'What is this?',
      { kind: 'image', mimeType: 'image/jpeg', data: '/9j/', sourceType: 'document' },
    ],
    ['Explain these findings', { kind: 'text', text: 'Prescription: synthetic medicine name' }],
    ['Explain this medicine', { kind: 'image', mimeType: 'image/jpeg', data: '/9j/' }],
  ]) {
    const requests = [];
    let classifications = 0;
    const service = createConversations({
      store: { profile: async () => ({ kind: 'self', details: { age: 30 } }) },
      medicationLookup: async () => [],
      classifyImage: async () => {
        classifications++;
        return { ok: false, predictions: [] };
      },
      generate: async (request) => {
        requests.push(request);
        return {
          text: request.messages[0].content.startsWith('Read only')
            ? '[]'
            : 'Synthetic educational explanation.',
          status: 'complete',
        };
      },
    });
    const session = await service.start('fixture', {
      module: 'tann',
      mode: 'temporary',
      profileId: 'p',
    });
    const reply = await service.send(
      'fixture',
      session.id,
      { text },
      {},
      { externalConsent: true, attachments: [attachment] },
    );
    assert.equal(classifications, text === 'Explain this medicine' ? 1 : 0);
    if (text === 'Explain this medicine') assert.equal(requests.filter((r) => !r.task).length, 2);
    else {
      assert.equal(requests.length, 1);
      assert.doesNotMatch(
        JSON.stringify(requests),
        /Unclear handwriting or unverified medicine names/,
      );
      assert.ok(
        !reply.explainability.safetyChecks.some(
          (row) => row.rule === 'Prescription / scan visual safety guardrail',
        ),
      );
    }
  }
});

test('twelve attachments and full 60000-character reports stay bounded and consented', () => {
  const image = { kind: 'image', mimeType: 'image/jpeg', data: '/9j/', isDocument: true };
  assert.equal(
    validateAttachments(
      Array.from({ length: 12 }, () => image),
      'tann',
      true,
    ).length,
    12,
  );
  assert.throws(
    () =>
      validateAttachments(
        Array.from({ length: 13 }, () => image),
        'tann',
        true,
      ),
    { code: 'invalid_attachment' },
  );
  const text = 'Lab Results Hemoglobin 9.8 g/dL '.padEnd(60000, '.');
  assert.equal(validateAttachments([{ kind: 'text', text }], 'tann', true)[0].text.length, 60000);
  assert.throws(() => validateAttachments([{ kind: 'text', text: text + '.' }], 'tann', true), {
    code: 'invalid_attachment',
  });
  assert.throws(() => validateAttachments([image], 'tann', false), { code: 'consent_required' });
  const bytes = Buffer.alloc(260 * 1024);
  bytes.set([255, 216, 255]);
  assert.throws(
    () =>
      validateAttachments(
        Array.from({ length: 12 }, () => ({ ...image, data: bytes.toString('base64') })),
        'tann',
        true,
      ),
    { code: 'attachment_limit' },
  );
});

test('mixed batches classify each non-document photo and retain only confident matches', async () => {
  const { createConversations } = await import('../src/conversations/conversation-manager.js');
  const requests = [],
    classified = [];
  const service = createConversations({
    store: { profile: async () => ({ kind: 'self', details: { age: 30 } }) },
    medicationLookup: async () => [],
    classifyImage: async (bytes) => {
      classified.push(bytes.length);
      return {
        ok: true,
        classCount: 41,
        inferenceMs: 5,
        predictions: [
          {
            domain: 'Nail',
            condition: 'Synthetic visual possibility',
            confidence: classified.length === 1 ? 0.19 : 0.8,
          },
        ],
      };
    },
    generate: async (request) => {
      if (request.task) {
        // Only the two gallery photos are scanned, never report pages or report text.
        assert.equal(request.attachments.length, 2);
        return { text: '{"areas":["nail","nail"]}', status: 'complete' };
      }
      requests.push(request);
      return { text: 'Synthetic educational explanation.', status: 'complete' };
    },
  });
  const image = { kind: 'image', mimeType: 'image/jpeg', data: '/9j/' };
  const session = await service.start('fixture', {
    module: 'tann',
    mode: 'temporary',
    profileId: 'p',
  });
  const reply = await service.send(
    'fixture',
    session.id,
    { text: 'Explain these reports and skin photos' },
    {},
    {
      externalConsent: true,
      attachments: [
        { ...image, isDocument: true },
        { kind: 'text', text: 'Lab Results: Hemoglobin 9.8 g/dL' },
        image,
        image,
      ],
    },
  );
  assert.equal(classified.length, 2);
  assert.equal(requests.length, 1);
  const prompt = requests[0].messages[0].content;
  assert.match(prompt, /attachmentIndex.*4/);
  assert.doesNotMatch(prompt, /attachmentIndex.*3/);
  assert.doesNotMatch(prompt, /Unclear handwriting or unverified medicine names/);
  assert.match(prompt, /unrelated everyday gallery photo/);
  assert.match(prompt, /internal X-ray, CT, MRI or ultrasound/);
  assert.match(prompt, /changes over time only when dates support them/);
  assert.equal(reply.explainability.visionScreening.topPredictions[0].confidence, 0.8);
});

test('unconfident gallery photos get no screening claims or unsolicited medicine scan', async () => {
  const { createConversations } = await import('../src/conversations/conversation-manager.js');
  let calls = 0;
  const service = createConversations({
    store: { profile: async () => ({ kind: 'self', details: { age: 30 } }) },
    classifyImage: async () => ({
      ok: true,
      predictions: [{ domain: 'Skin', condition: 'Synthetic', confidence: 0.44 }],
    }),
    generate: async ({ task }) => {
      if (task) return { text: '{"areas":["skin"]}', status: 'complete' };
      calls++;
      return { text: 'Synthetic clarification.', status: 'complete' };
    },
  });
  const session = await service.start('fixture', {
    module: 'tann',
    mode: 'temporary',
    profileId: 'p',
  });
  const reply = await service.send(
    'fixture',
    session.id,
    { text: 'What is this?' },
    {},
    {
      externalConsent: true,
      attachments: [{ kind: 'image', mimeType: 'image/jpeg', data: '/9j/' }],
    },
  );
  assert.equal(calls, 1);
  assert.equal(reply.explainability.visionScreening, undefined);
});

test('consented lab reports redact identifiers while retaining clinical results and demographics', async () => {
  const { requireHostedInput } = await import('../src/ai/hosted-input-policy.js');
  const text =
    'Patient Name: Akankhya Das\nAge: 28 Sex: Female\nPhone: 9876543210\nEmail: patient@example.test\nUHID: H123456\nAddress: 12 Lake Road\nPIN: 751001\nDate: 2026-11-29\nHemoglobin: 9.8 g/dL Reference: 12-15.5\nClinical notes: tiredness';
  const cleaned = validateAttachments([{ kind: 'text', text }], 'tann', true)[0].text;
  assert.doesNotMatch(cleaned, /Akankhya|9876543210|patient@example|H123456|Lake Road|751001/);
  assert.match(cleaned, /Age: 28 Sex: Female/);
  assert.match(cleaned, /Hemoglobin: 9.8 g\/dL Reference: 12-15.5/);
  assert.match(cleaned, /2026-11-29/);
  assert.match(cleaned, /Clinical notes: tiredness/);
  assert.equal(
    requireHostedInput('tann', 'My report is attached, patient@example.test', {
      hasAttachments: true,
    }).allowed,
    true,
  );
  assert.equal(requireHostedInput('tann', 'patient@example.test').text, '[redacted]');
  assert.throws(() => validateAttachments([{ kind: 'text', text }], 'tann', false), {
    code: 'consent_required',
  });
});
