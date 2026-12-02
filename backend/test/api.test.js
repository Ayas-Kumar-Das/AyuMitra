import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { generateKeyPair, SignJWT } from 'jose';
import { PGlite } from '@electric-sql/pglite';
import test from 'node:test';
import assert from 'node:assert/strict';
import { createAyuApi } from '../src/routes/account-and-chat-api.js';
import { createAuth } from '../src/accounts/verify-identity.js';
import { createStore } from '../src/accounts/account-store.js';

const issuer = 'https://auth.example.net/branch/auth';
const alice = '57e32312-7207-4556-a43e-bd81cb37dac1';
const bob = 'fc7e39de-d0d0-4799-b5f9-21bceef3958b';

test('authenticated HTTP routes over PostgreSQL enforce privacy and migrate in both directions', async (t) => {
  const db = new PGlite();
  t.after(() => db.close());
  const migration = (name) =>
    readFile(new URL('../migrations/001_ayu' + name + '.sql', import.meta.url), 'utf8');
  await db.exec(await migration(''));
  const store = createStore(async (...args) => (await db.query(...args)).rows);
  const { publicKey, privateKey } = await generateKeyPair('EdDSA');
  const authenticate = createAuth(
    { baseUrl: issuer, jwksUrl: issuer + '/jwks' },
    async () => publicKey,
  );
  const token = (id, audience = issuer) =>
    new SignJWT({})
      .setProtectedHeader({ alg: 'EdDSA' })
      .setSubject(id)
      .setIssuer(issuer)
      .setAudience(audience)
      .setIssuedAt()
      .setExpirationTime('15m')
      .sign(privateKey);
  const messages = [];
  const log = t.mock.method(console, 'log');
  const logError = t.mock.method(console, 'error');
  const api = createAyuApi({
    store,
    authenticate,
    refs: { icd11: async (term) => ({ term }) },
    generate: async (request) => {
      messages.push(request);
      return {
        text: 'Synthetic test reply',
        provider: 'mock',
        model: 'fixture',
        status: 'complete',
        usage: null,
      };
    },
  });
  const server = createServer((req, res) => api.handle(req, res));
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  t.after(() => {
    api.close();
    server.close();
  });
  const origin = 'http://127.0.0.1:' + server.address().port + '/api/v1/';
  const auth = await token(alice);
  const other = await token(bob);
  async function call(method, path, body, { bearer = auth, status = 200 } = {}) {
    const headers = { 'content-type': 'application/json' };
    if (bearer) headers.authorization = 'Bearer ' + bearer;
    const response = await fetch(origin + path, {
      method,
      headers,
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    const result = await response.json();
    assert.equal(response.status, status, JSON.stringify(result));
    assert.equal(response.headers.get('cache-control'), 'no-store');
    return result;
  }
  await call('GET', 'me', undefined, { bearer: null, status: 401 });
  await call('GET', 'me', undefined, { bearer: await token(alice, 'other-audience'), status: 401 });
  assert.match(
    (await call('GET', 'emergency-guidance', undefined, { bearer: null })).text,
    /emergency services/,
  );
  await call('GET', 'references/icd11?q=migraine', undefined, { status: 400 });
  assert.equal(
    (await call('GET', 'references/icd11?q=migraine&confirmExternal=true')).data.term,
    'migraine',
  );
  const {
    profiles: [self],
  } = await call('GET', 'profiles');
  await call('POST', 'reports/' + self.id, undefined, { status: 501 });
  assert.equal((await call('GET', 'integrations')).assessments.status, 'disabled');
  await call('GET', 'profiles/' + self.id, undefined, { bearer: other, status: 404 });
  await call('PATCH', 'profiles/' + self.id, {
    details: { age: 'unknown', conditions: [{ value: 'Asthma' }] },
  });
  await call(
    'POST',
    'profiles',
    { kind: 'adult', details: { name: 'Relative', relationship: 'sibling', age: 20 } },
    { status: 403 },
  );
  const child = await call('POST', 'profiles', {
    kind: 'minor',
    details: {
      name: 'Child',
      relationship: 'ward',
      age: 11,
      medications: [{ value: 'Synthetic child medicine' }],
    },
    authorization: { granted: true, basis: 'legal_guardian' },
  });
  await call('POST', 'sessions', { module: 'mann', profileId: child.id }, { status: 403 });

  const memory = {
    profileId: self.id,
    module: 'mann',
    content: 'Running is a valued routine',
    approved: true,
    share: true,
  };
  await call('POST', 'memories', memory, { status: 403 });
  await call('PATCH', 'settings', { memoryEnabled: true, tannProfileEnabled: true });
  await call('POST', 'memories', { ...memory, approved: false }, { status: 400 });
  const fact = await call('POST', 'memories', memory);
  await call('GET', 'memories/' + fact.id, undefined, { bearer: other, status: 404 });
  const corrected = await call('PATCH', 'memories/' + fact.id, {
    content: 'Running helps with stress',
    approved: true,
    share: true,
  });
  assert.equal(corrected.corrections[0].content, memory.content);

  const start = (module = 'tann', mode = 'temporary') =>
    call('POST', 'sessions', { module, profileId: self.id, mode });
  const send = (session, text, options) =>
    call('POST', 'sessions/' + session.id + '/messages', { text, useSavedContext: true }, options);
  const end = (session, body = {}, options) =>
    call('POST', 'sessions/' + session.id + '/end', body, options);
  const temp = await start();
  await send(temp, 'Can we discuss running now?', { bearer: other, status: 404 });
  await send(temp, 'Can we discuss running now?');
  assert.match(JSON.stringify(messages.at(-1)), /Asthma/);
  assert.doesNotMatch(JSON.stringify(messages.at(-1)), /Running helps/);
  const priority = await send(temp, "I can't breathe");
  assert.equal(priority.status, 'safety_response');
  assert.equal(messages.length, 1);
  await send(temp, 'I have a different synthetic concern');
  assert.match(JSON.stringify(messages.at(-1)), /discuss running now/);
  await call('PATCH', 'sessions/' + temp.id, { profileId: child.id });
  await send(temp, 'A fictional child has a cough');
  const packet = JSON.stringify(messages.at(-1));
  assert.match(packet, /Synthetic child medicine/);
  assert.equal(JSON.parse(messages.at(-1).messages.at(-1).content).context.profile.age, 11);
  assert.doesNotMatch(packet, /Asthma|discuss running/);
  await end(temp, { summary: { content: 'Must not persist', approved: true } }, { status: 400 });
  await end(temp);
  assert.deepEqual((await call('GET', 'summaries?profileId=' + child.id)).items, []);

  await call('PATCH', 'settings', { crossModuleContextEnabled: true });
  const normal = await start('tann', 'normal');
  await send(normal, 'Can we discuss running now?');
  assert.match(JSON.stringify(messages.at(-1)), /Running helps/);
  assert.doesNotMatch(JSON.stringify(messages.at(-1)), /different synthetic concern/);
  const saved = await end(normal, {
    summary: { content: 'Approved follow-up summary', approved: true },
  });
  await call('GET', 'summaries/' + saved.summary.id);
  await call('GET', 'memories/' + saved.summary.id, undefined, { status: 404 });
  await call('DELETE', 'summaries/' + saved.summary.id);
  await call('GET', 'summaries/' + saved.summary.id, undefined, { status: 404 });
  await call('PATCH', 'profiles/' + child.id, {
    authorization: { granted: false, basis: 'legal_guardian' },
  });
  assert.equal((await call('GET', 'profiles/' + child.id)).details.medications, undefined);
  await call('POST', 'sessions', { module: 'tann', profileId: child.id }, { status: 403 });
  await call('DELETE', 'me');
  assert.equal((await db.query('SELECT count(*)::int AS n FROM ayu.memory')).rows[0].n, 0);
  await db.exec(await migration('.down'));
  assert.equal(
    (await db.query("SELECT count(*)::int AS n FROM pg_namespace WHERE nspname='ayu'")).rows[0].n,
    0,
  );
  assert.equal(log.mock.callCount(), 0);
  assert.equal(logError.mock.callCount(), 0);
});
