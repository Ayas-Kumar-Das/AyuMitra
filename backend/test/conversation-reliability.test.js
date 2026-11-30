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
    let calls = 0;
    const fallback = createGoogleFallback(async request => {
      calls++;
      if (calls === 2) assert.match(request.messages[0].content, /native Unicode/);
      return {text:calls === 1 ? 'I hear you.' : sample, model:request.modelConfig.model, status:'complete'};
    });
    assert.equal((await fallback.generate({module:'mann',messages})).text,sample);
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

test('Odia report answers cannot use Latin-only text even when other JSON fields use Odia', async () => {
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
    return { text: attempted.length < 3
      ? JSON.stringify({ answer: 'Jhadu tarji dardhana.', otherField: 'ଓଡ଼ିଆ' })
      : JSON.stringify({ answer: 'ଓଡ଼ିଆରେ ଉତ୍ତର।' }) };
  });
  assert.match((await fallback.generate({ module: 'tann', messages, onDelta: assert.fail })).text, /ଉତ୍ତର/u);
  assert.equal(attempted[0], attempted[1]);
  assert.notEqual(attempted[1], attempted[2]);
  const romanized = buildMessages({
    module: 'tann', language: 'od', text: 'Please use Romanized Odia', history: [], context: {}, maxBytes: 12000,
  });
  assert.doesNotMatch(romanized[0].content, /CRITICAL SCRIPT RULE/);
  assert.doesNotMatch(prepareHostedMessages('tann', romanized).at(-1).content, /Reply strictly in native Odia/);
});
