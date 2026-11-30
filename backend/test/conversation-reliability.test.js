// Checks script retries, recovered report answers and resolved physical events without provider calls.
import test from 'node:test';
import assert from 'node:assert/strict';
import { languageFor, buildMessages } from '../src/conversations/model-messages.js';
import { validateReply } from '../src/conversations/reply-validation.js';
import { createGoogleFallback } from '../src/ai/chat-gateway.js';
import { prepareHostedMessages } from '../src/ai/hosted-input-policy.js';
import { inspectSafety, safetyReply } from '../src/conversations/safety-checks.js';
import { createDevelopmentModel } from '../src/development/development-model.js';

test('resolved fainting is not a current emergency and physical emergencies omit mental-health contacts', () => {
  const past = inspectSafety('i did the test 2 days ago after i fainted', 30);
  assert.equal(past.level, 'ordinary');
  const current = inspectSafety('Someone just fainted right now', 30);
  assert.equal(current.level, 'immediate');
  assert.match(safetyReply(current, 'en'), /112/);
  assert.doesNotMatch(safetyReply(current, 'en'), /Tele-MANAS|Vandrevala|AASRA/);
});

test('hosted native-script directives survive transport and wrong-script output retries once', async () => {
  for (const [language, native, sample] of [['od', 'ଓଡ଼ିଆ', 'ଓଡ଼ିଆରେ କଥା ହେବା।'], ['hi', 'हिन्दी', 'हिन्दी में बात करें।']]) {
    const messages = prepareHostedMessages('mann', [
      { role:'system', content:'Support the user warmly.' },
      { role:'user', content:JSON.stringify({language, message:'I feel stressed', context:{}}) },
    ]);
    assert.ok(messages.at(-1).content.includes(native));
    messages.splice(1, 0,
      { role: 'user', content: 'An earlier English question.' },
      { role: 'assistant', content: 'An earlier English answer.' },
    );
    const structured = language === 'od';
    const original = { answer: 'I hear you.', citations: ['fixture'], labMarkers: [] };
    let calls = 0;
    const fallback = createGoogleFallback(async request => {
      calls++;
      if (calls === 2) {
        assert.equal(request.messages.length, 1);
        assert.equal(request.messages[0].role, 'user');
        assert.ok(request.messages[0].content.includes(native));
        assert.match(request.messages[0].content, /I hear you/);
        assert.doesNotMatch(request.messages[0].content, /earlier English/);
        assert.equal(request.stream, false);
        assert.equal(request.onDelta, undefined);
        assert.equal(request.responseSchema, undefined);
        assert.deepEqual(request.attachments, []);
      }
      const firstReply = structured ? JSON.stringify(original) : original.answer;
      const wrapped = '```json\n' + JSON.stringify({ answer: sample }) + '\n```';
      return {text:calls === 1 ? firstReply : wrapped, model:request.modelConfig.model, status:'complete'};
    });
    const result = await fallback.generate({
      module: 'mann', messages, attachments: [{ kind: 'text', text: 'Fixture document' }],
      responseSchema: structured ? { type: 'object' } : undefined,
    });
    if (structured) assert.deepEqual(JSON.parse(result.text), { ...original, answer: sample });
    else assert.equal(result.text, sample);
    assert.equal(calls,2);
  }
});

test('truncated report JSON retains a complete escaped answer without lab metadata', async () => {
  const answer = 'The printed result needs a doctor review.';
  const model = createDevelopmentModel({
    GEMINI_API_KEY_TANN:'fixture', GEMINI_FREE_TIER_CONFIRMED:'true', AYU_DEV_GOOGLE_SYNTHETIC:'true',
  }, async (_url, options) => {
    if (!options.method) return Response.json({models:[{name:'models/gemini-3.5-flash-lite', supportedGenerationMethods:['generateContent']}]});
    const text = '{"answer":' + JSON.stringify(answer) + ',"labMarkers":[{"name":';
    return new Response('data: ' + JSON.stringify({candidates:[{finishReason:'MAX_TOKENS',content:{parts:[{text}]}}]}) + '\n\n',
      {headers:{'Content-Type':'text/event-stream'}});
  });
  const result = await model.generate({module:'tann',attachments:[{kind:'text',text:'Hemoglobin 9.8 g/dL'}],
    messages:[{role:'system',content:'Explain printed lab results.'},{role:'user',content:JSON.stringify({language:'en',message:'Explain this blood report',context:{}})}]});
  assert.equal(result.text.trim(),answer);
  assert.deepEqual(result.labMarkers,[]);
});

test('current Odia and Hindi cues override an earlier English turn', () => {
  assert.equal(languageFor('kichi ghara nuskha bateiba ki sardi thik karibaku?', 'auto', 'en'), 'od');
  assert.equal(languageFor('tame hi kahila HCT MCHC au PDW normal range re nahi', 'auto', 'en'), 'od');
  assert.equal(languageFor('nahi unko fever ya nausea nahi hai', 'auto', 'en'), 'hi');
  assert.equal(languageFor('iske baare mai btao', 'auto', 'en'), 'hi');
  assert.equal(languageFor('ye jyada problematic nhi hai to? kuch jyada pain nhi hai wese', 'auto', 'en'), 'hi');
  assert.equal(languageFor('kuch gharelu nuskha batao, sardi thik nahi hai', 'auto', 'od'), 'hi');
  assert.equal(languageFor('No, that is fine', 'auto', 'en'), 'en');
});

test('Romanized Hindi self-harm wording produces a localized deterministic reply', () => {
  const text = 'khudko hi maar dena ek solution hoga';
  const safety = inspectSafety(text, 30);
  assert.ok(safety.flags.includes('self_harm'));
  const reply = safetyReply(safety, languageFor(text, 'auto', 'en'));
  assert.match(reply, /^क्या आप/u);
  assert.match(reply, /112/);
  assert.match(reply, /Tele-MANAS: 14416/);
  assert.match(safetyReply(safety, 'od'), /^ଆପଣ/u);
});

test('Odia script recovery checks the answer even when other JSON fields use Odia', async () => {
  const text = 'kichi ghara nuskha bateiba ki sardi thik karibaku?';
  const language = languageFor(text, 'auto');
  const built = buildMessages({ module: 'tann', language, text, history: [], context: {}, maxBytes: 12000 });
  assert.match(built[0].content, /CRITICAL SCRIPT RULE: .*native Odia Unicode/);
  assert.throws(() => validateReply('Jhadu tarji dardhana.', [], undefined, 'od'), { code: 'reply_script' });
  const messages = prepareHostedMessages('tann', built);
  const attempted = [];
  const fallback = createGoogleFallback(async (request) => {
    attempted.push(request.modelConfig.model);
    assert.equal(request.onDelta, undefined);
    return { text: attempted.length === 1
      ? JSON.stringify({ answer: 'Jhadu tarji dardhana.', otherField: 'ଓଡ଼ିଆ' })
      : JSON.stringify({ answer: 'ଓଡ଼ିଆରେ ଉତ୍ତର।' }) };
  });
  assert.match((await fallback.generate({ module: 'tann', messages, onDelta: assert.fail })).text, /ଉତ୍ତର/u);
  assert.equal(attempted[0], attempted[1]);
  assert.equal(attempted.length, 2);
  const romanized = buildMessages({
    module: 'tann', language: 'od', text: 'Please use Romanized Odia', history: [], context: {}, maxBytes: 12000,
  });
  assert.doesNotMatch(romanized[0].content, /CRITICAL SCRIPT RULE/);
  assert.doesNotMatch(prepareHostedMessages('tann', romanized).at(-1).content, /Reply strictly in native Odia/);
});

test('failed script recovery keeps the original answer and structured metadata', async () => {
  const original = { answer: 'Review the printed result.', citations: ['fixture'], labMarkers: [] };
  for (const recovery of [
    () => ({ text: 'Still in English.' }),
    () => { throw new Error('Translation request failed'); },
  ]) {
    const messages = prepareHostedMessages('tann', [
      { role: 'system', content: 'Explain the report.' },
      { role: 'user', content: JSON.stringify({ language: 'od', message: 'Explain this report', context: {} }) },
    ]);
    const fallback = createGoogleFallback(async ({ stream }) =>
      stream ? { text: JSON.stringify(original) } : recovery(),
    );
    const result = await fallback.generate({ module: 'tann', messages });
    assert.equal(result.scriptFallback, true);
    assert.deepEqual(JSON.parse(result.text), original);
  }
});


test('clear English follow-ups switch away from Odia and Hindi in automatic mode', () => {
  const odia = languageFor('ମୋର ଆଜି ବହୁତ ତଣ୍ଟି ପୋଡୁଛି', 'auto');
  assert.equal(odia, 'od');
  assert.equal(languageFor('no i havent taken any medicine', 'auto', odia), 'en');
  for (const previous of ['od', 'hi', 'hinglish']) {
    assert.equal(languageFor('not really, can you tell me how to improve the ones not in normal range?', 'auto', previous), 'en');
  }
  assert.equal(languageFor('Take care', 'auto', odia), 'od');
  assert.equal(languageFor('no i havent taken any medicine', 'od', odia), 'od');
});

test('Gemini transport sends the isolated translation and retains structured report data', async () => {
  const original = { answer: 'Review the printed value with a doctor.', citations: [], labMarkers: [] };
  const translation = 'छपे हुए नतीजे पर डॉक्टर से बात करें।';
  const payloads = [];
  const model = createDevelopmentModel({
    GEMINI_API_KEY_TANN: 'fixture', GEMINI_FREE_TIER_CONFIRMED: 'true', AYU_DEV_GOOGLE_SYNTHETIC: 'true',
  }, async (_url, options) => {
    if (!options.method) return Response.json({
      models: [{ name: 'models/gemini-3.5-flash-lite', supportedGenerationMethods: ['generateContent'] }],
    });
    payloads.push(JSON.parse(options.body));
    if (payloads.length === 2) {
      assert.match(_url, /:generateContent$/);
      return Response.json({
        candidates: [{ finishReason: 'STOP', content: { parts: [{ text: '```\n' + translation + '\n```' }] } }],
      });
    }
    assert.match(_url, /:streamGenerateContent/);
    const text = JSON.stringify(original);
    return new Response('data: ' + JSON.stringify({ candidates: [{ finishReason: 'STOP', content: { parts: [{ text }] } }] }) + '\n\n',
      { headers: { 'Content-Type': 'text/event-stream' } });
  });
  const result = await model.generate({
    module: 'tann',
    attachments: [{ kind: 'text', text: 'Hemoglobin 9.8 g/dL' }],
    messages: [
      { role: 'system', content: 'Explain printed results.' },
      { role: 'user', content: JSON.stringify({ language: 'hi', message: 'Explain this blood report', context: {} }) },
    ],
  });
  assert.equal(result.text.trim(), translation);
  assert.deepEqual(result.labMarkers, []);
  const recovery = payloads[1];
  assert.equal(payloads.length, 2);
  assert.equal(recovery.systemInstruction, undefined);
  assert.equal(recovery.generationConfig.responseJsonSchema, undefined);
  assert.equal(recovery.contents.length, 1);
  assert.equal(recovery.contents[0].parts.length, 1);
  assert.match(recovery.contents[0].parts[0].text, /Review the printed value with a doctor/);
});
