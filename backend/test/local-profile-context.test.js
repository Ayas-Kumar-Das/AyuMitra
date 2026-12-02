/** Exercises request-scoped private context and remote-provider rejection through HTTP. */
import test from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { createLocalApi } from '../src/development/temporary-chat-api.js';
for (const provider of ['local', 'gemini'])
  test('profile context remains scoped to the local adapter: ' + provider, async (t) => {
    const packets = [];
    const api = createLocalApi({
      env: {},
      logger: () => {},
      retrieval: { count: 0, search: () => [], close() {} },
      model: {
        provider,
        status: async () => ({ tann: true, mann: true, provider }),
        generate: async (request) => {
          packets.push(request.messages);
          return { text: 'General information.', provider, status: 'complete' };
        },
      },
    });
    const server = createServer((req, res) => api.handle(req, res));
    await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
    t.after(() => {
      server.close();
      api.close();
    });
    const root = 'http://127.0.0.1:' + server.address().port + '/api/dev/ayu/';
    let cookie = '';
    const call = async (path, body) => {
      const response = await fetch(root + path, {
        method: body ? 'POST' : 'GET',
        headers: {
          'X-Ayu-Development': '1',
          Cookie: cookie,
          ...(body ? { 'Content-Type': 'application/json' } : {}),
        },
        ...(body ? { body: JSON.stringify(body) } : {}),
      });
      cookie = response.headers.get('set-cookie')?.split(';')[0] ?? cookie;
      return { status: response.status, data: await response.json() };
    };
    await call('status');
    const session = (await call('sessions', { module: 'tann' })).data;
    const send = (profileContext) =>
      call('sessions/' + session.id + '/messages', {
        text: 'What is asthma?',
        externalConsent: true,
        ...(profileContext ? { profileContext } : {}),
      });
    const result = await send({ age: 30, conditions: ['asthma'] });
    if (provider === 'gemini') {
      assert.equal(result.data.error.code, 'private_data_restricted');
      assert.equal(packets.length, 0);
      return;
    }
    assert.equal(result.status, 200);
    assert.match(packets[0][0].content, /User Health Context[\s\S]*asthma/);
    assert.equal((await send({ name: 'Private name' })).data.error.code, 'invalid_profile_context');
    assert.equal((await send()).status, 200);
    assert.doesNotMatch(packets.at(-1)[0].content, /User Health Context/);
    const path = 'sessions/' + session.id + '/messages';
    const body = {
      text: 'What is asthma?',
      externalConsent: true,
      turnId: '11111111-1111-4111-8111-111111111111',
      profileContext: { age: 30 },
    };
    assert.equal((await call(path, body)).status, 200);
    assert.equal(
      (await call(path, { ...body, profileContext: { age: 40 } })).data.error.code,
      'turn_conflict',
    );
  });
