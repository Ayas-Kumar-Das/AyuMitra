import assert from 'node:assert/strict';
import test from 'node:test';
import { createServer } from 'node:http';
import { createRetrieval } from '../src/knowledge/reference-note-search.js';
import { createLocalApi } from '../src/development/temporary-chat-api.js';
import { createDevelopmentModel } from '../src/development/development-model.js';
import { ApiError } from '../src/routes/api-error.js';

test('local reference index returns traceable content, rejects cross-module and weak matches, and handles missing files', () => {
  const index = createRetrieval();
  try {
    assert.equal(index.count, 13);
    const sources = index.search('tann', 'Do antibiotics treat the common cold?');
    assert.equal(sources[0]?.id, 'cdc-common-cold-antibiotics');
    assert.match(sources[0].excerpt, /viral infection/);
    assert.match(sources[0].url, /^https:\/\/www\.cdc\.gov\//);
    assert.match(sources[0].section, /Page 1/);
    assert.deepEqual(index.search('mann', 'common cold antibiotics'), []);
    assert.deepEqual(index.search('tann', 'How does airport baggage work?'), []);
    assert.deepEqual(
      index.search('tann', 'common cold symptoms coughing sore throat').map((source) => source.id),
      ['cdc-common-cold-symptoms'],
    );
    const [acidity] = index.search('tann', 'heartburn relief after eating at bed time');
    assert.equal(acidity?.id, 'nhs-heartburn-self-care');
    assert.match(acidity.rights, /^Information from the NHS website as at \d{6}\./);
    assert.equal(
      index.search('mann', 'mental health stress sleep self care')[0]?.id,
      'nimh-mental-health-self-care',
    );
  } finally {
    index.close();
  }
  const missing = createRetrieval(new URL('./absent-reference/', import.meta.url));
  assert.equal(missing.count, 0);
  assert.deepEqual(missing.search('tann', 'common cold antibiotics'), []);
});

test('loopback API isolates identities and modules, streams real adapter fragments, and destroys expired or ended state', async (t) => {
  let now = 1;
  const packets = [];
  let interruptedFixture = false;
  const api = createLocalApi({
    now: () => now,
    env: {},
    retrieval: createRetrieval(),
    model: {
      provider: 'local',
      async status() {
        return { tann: true, mann: true, provider: 'local', remote: false };
      },
      async generate({ module, messages, onDelta }) {
        packets.push({ module, messages });
        if (messages.at(-1).content.includes('temporary outage fixture') && !interruptedFixture) {
          interruptedFixture = true;
          onDelta('Incomplete');
          throw new ApiError(502, 'stream_interrupted', 'Synthetic stream interruption.');
        }
        const text = messages.at(-1).content.includes('contradiction fixture')
          ? 'Yes, antibiotics can treat the common cold.'
          : messages.at(-1).content.includes('repetition fixture')
            ? 'କେତେ '.repeat(10).trim()
            : module === 'tann'
              ? 'Antibiotics do not treat the common cold. [ref:cdc-common-cold-antibiotics] [ref:invented]'
              : JSON.parse(messages.at(-1).content).language === 'od'
                ? 'ନମସ୍କାର!'
                : 'Fixture reply';
        onDelta('Fixture ');
        onDelta('reply');
        return { text, model: 'fixture', provider: 'local', status: 'complete', usage: null };
      },
    },
  });
  const server = createServer((req, res) => {
    res.setHeader('Content-Type', 'application/json');
    return api.handle(req, res);
  });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  t.after(() => {
    server.close();
    api.close();
  });
  const url = 'http://127.0.0.1:' + server.address().port + '/api/dev/ayu/';
  const standard = { 'X-Ayu-Development': '1' };
  const init = () => fetch(url + 'status', { headers: standard });
  const one = await init();
  const two = await init();
  assert.equal(one.status, 200);
  assert.equal(one.headers.get('cache-control'), 'no-store');
  const firstStatus = await one.json();
  assert.equal(firstStatus.persistent, false);
  assert.notEqual((await two.json()).profile.id, firstStatus.profile.id);
  assert.equal((await fetch(url + 'status')).status, 403);
  assert.equal(
    (await fetch(url + 'status', { headers: { ...standard, Origin: 'https://example.test' } }))
      .status,
    403,
  );
  const first = one.headers.get('set-cookie').split(';')[0];
  const second = two.headers.get('set-cookie').split(';')[0];
  const post = (path, value, key = first, accept = 'application/json') =>
    fetch(url + path, {
      method: 'POST',
      headers: { ...standard, Cookie: key, 'Content-Type': 'application/json', Accept: accept },
      body: JSON.stringify(value),
    });
  const start = async (module) =>
    (await post('sessions', { module, mode: 'normal', userId: 'untrusted' })).json();
  const tann = await start('tann');
  const mann = await start('mann');
  assert.equal(tann.mode, 'temporary');
  const turn = (session, text, key = first) =>
    post('sessions/' + session.id + '/messages', { text }, key, 'application/x-ndjson');
  assert.equal((await turn(tann, 'other identity', second)).status, 404);
  const answer = await turn(
    tann,
    'Do antibiotics treat the common cold? Example synthetic@invalid.test',
  );
  const lines = (await answer.text())
    .trim()
    .split('\n')
    .map((line) => JSON.parse(line));
  // Progress steps arrive first, in order; the reply is the final line.
  assert.deepEqual(
    lines.filter((line) => line.stage).map((line) => line.stage),
    ['understanding', 'searching', 'found', 'writing'],
  );
  assert.ok(lines.find((line) => line.stage === 'found').count >= 1);
  const rows = lines.filter((line) => line.reply);
  assert.equal(rows.length, 1);
  assert.equal(rows[0].reply.evidence.sources[0].id, 'cdc-common-cold-antibiotics');
  assert.deepEqual(rows[0].reply.evidence.citedIds, ['cdc-common-cold-antibiotics']);
  assert.doesNotMatch(rows[0].reply.text, /invented/);
  assert.match(JSON.stringify(packets[0]), /viral infection/);
  assert.doesNotMatch(JSON.stringify(packets[0]), /synthetic@invalid/);
  assert.equal((await turn(tann, 'Can you explain the previous point?')).status, 200);
  assert.equal(packets[1].messages.length, 4);
  const ordinary = await turn(mann, 'I lost a chess tournament.');
  assert.deepEqual((await ordinary.text()).trim().split('\n').slice(0, 2).map(JSON.parse), [
    { delta: 'Fixture ' },
    { delta: 'reply' },
  ]);
  assert.equal(packets[2].messages.length, 2);
  assert.equal(packets[2].module, 'mann');
  const invalidLanguage = await post('sessions/' + mann.id + '/messages', {
    text: 'Hello',
    language: 'invalid',
  });
  assert.equal(invalidLanguage.status, 400);
  const urgency = await turn(tann, "I can't breathe");
  const urgentText = await urgency.text();
  assert.match(urgentText, /safety_response/);
  // Emergencies always carry the red "Go now" marker.
  assert.match(urgentText, /"urgency":"now"/);
  assert.equal(packets.length, 3);
  // Progress steps open the stream first, so a later failure arrives as the stream's last line.
  const streamError = async (response) => {
    if (response.status !== 200) return (await response.json()).error.code;
    const last = (await response.text())
      .trim()
      .split(String.fromCharCode(10))
      .map((line) => JSON.parse(line))
      .at(-1);
    assert.equal(last.reply, undefined);
    return last.error.code;
  };
  assert.equal(
    await streamError(await turn(tann, 'common cold antibiotics contradiction fixture')),
    'evidence_conflict',
  );
  assert.equal(await streamError(await turn(tann, 'Odia repetition fixture')), 'response_blocked');
  // A speech tag selects the reply language for this turn; a plain 'od' preference would not.
  const sameTurn = {
    text: 'Hello',
    language: 'od-IN',
    turnId: '12345678-9abc-4def-9012-123456789abc',
  };
  const explicitLanguage = await (await post('sessions/' + mann.id + '/messages', sameTurn)).json();
  assert.equal(explicitLanguage.language, 'od');
  assert.equal(JSON.parse(packets.at(-1).messages.at(-1).content).language, 'od');
  const generated = packets.length;
  assert.deepEqual(
    await (await post('sessions/' + mann.id + '/messages', sameTurn)).json(),
    explicitLanguage,
  );
  assert.equal(packets.length, generated);
  assert.equal(
    (await post('sessions/' + mann.id + '/messages', { ...sameTurn, text: 'Changed' })).status,
    409,
  );
  const wrongScript = await post('sessions/' + mann.id + '/messages', {
    text: 'Check the requested script.',
    language: 'hi',
  });
  assert.equal(wrongScript.status, 200);
  assert.match((await wrongScript.json()).text, /[a-z]/i);
  const retry = {
    text: 'temporary outage fixture',
    turnId: '55555555-1234-4234-8123-123456789abc',
  };
  const interrupted = await post(
    'sessions/' + mann.id + '/messages',
    retry,
    first,
    'application/x-ndjson',
  );
  assert.match(await interrupted.text(), /stream_interrupted/);
  const messagesBeforeRetry = packets.at(-1).messages;
  assert.equal((await post('sessions/' + mann.id + '/messages', retry)).status, 200);
  assert.deepEqual(packets.at(-1).messages, messagesBeforeRetry);
  assert.equal((await post('sessions/' + tann.id + '/end', {})).status, 200);
  assert.equal((await turn(tann, 'test after end')).status, 404);
  now = 21 * 60_000;
  assert.equal((await turn(mann, 'test after expiry')).status, 404);
});

test('local model adapter emits upstream SSE and rejects interrupted streams', async () => {
  const message = 'data: {"choices":[{"delta":{"content":"Fixture"}}]}\n\n';
  let closed = false;
  const mock = async (url, options) => {
    assert.match(url, /^http:\/\/127\.0\.0\.1:8080\/v1\//);
    if (url.endsWith('/models')) return Response.json({ data: [{ id: 'fixture' }] });
    assert.equal(JSON.parse(options.body).stream, true);
    return new Response(
      message +
        (closed
          ? ''
          : 'data: {"choices":[{"finish_reason":"stop","delta":{}}]}\n\ndata: [DONE]\n\n'),
      { headers: { 'Content-Type': 'text/event-stream' } },
    );
  };
  const model = createDevelopmentModel(
    { AYU_DEV_LLM_PROVIDER: 'local', AYU_LOCAL_LLM_MODEL: 'fixture' },
    mock,
  );
  assert.equal((await model.status()).tann, true);
  const events = [];
  const request = { module: 'tann', messages: [], onDelta: (event) => events.push(event) };
  assert.equal((await model.generate(request)).text, 'Fixture');
  assert.deepEqual(events, ['Fixture']);
  closed = true;
  await assert.rejects(model.generate(request), { code: 'stream_interrupted' });
});
