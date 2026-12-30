/** Signs people up and in, then tries to reach one person's data as somebody else. */
import test from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { randomBytes } from 'node:crypto';
import { localQuery } from '../src/accounts/account-database.js';
import { createAccounts } from '../src/accounts/account-service.js';
import { brokenPasswordRules } from '../src/accounts/password-rules.js';
import { createPreviewApi } from '../src/preview/preview-api.js';

const strong = 'Mango#Tree77Rive';

async function site(t, extra = {}, sendEmail, { generate, now } = {}) {
  const { query, close } = await localQuery();
  const inbox = [];
  const env = {
    AYU_PREVIEW_DEMO: 'true',
    AYU_PREVIEW_SESSION_SECRET: randomBytes(32).toString('hex'),
    AYU_ACCOUNTS_ENABLED: 'true',
    AYU_ACCOUNT_SECRET: randomBytes(32).toString('hex'),
    AYU_ALLOW_HOSTED_USER_INPUT: 'true',
    AYU_DEV_GOOGLE_SYNTHETIC: 'true',
    GEMINI_FREE_TIER_CONFIRMED: 'true',
    GEMINI_API_KEY_TANN: 'synthetic-fixture',
    ...extra,
  };
  const accounts = createAccounts({
    env,
    query,
    ...(now && { now }),
    sendEmail: sendEmail === undefined ? async (message) => void inbox.push(message) : sendEmail,
  });
  const api = createPreviewApi({
    env,
    accounts,
    sharedLimit: null,
    ...(now && { now }),
    model: {
      generate:
        generate ??
        (async () => ({ text: 'Synthetic reply.', provider: 'gemini', status: 'complete' })),
    },
    retrieval: { count: 0, search: () => [], close() {} },
  });
  const server = createServer((request, response) => api.handle(request, response));
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  t.after(async () => {
    server.close();
    server.closeAllConnections();
    api.close();
    await close();
  });
  const base = 'http://127.0.0.1:' + server.address().port;

  /** A separate browser with its own cookies. */
  function browser() {
    const jar = new Map();
    async function call(path, body, headers = {}) {
      const response = await fetch(base + path, {
        method: body === undefined ? 'GET' : 'POST',
        redirect: 'manual',
        headers: {
          'X-Ayu-Preview': '1',
          Cookie: [...jar].map(([name, value]) => name + '=' + value).join('; '),
          ...(body === undefined ? {} : { 'Content-Type': 'application/json' }),
          ...headers,
        },
        ...(body === undefined ? {} : { body: JSON.stringify(body) }),
      });
      const cookies = response.headers.getSetCookie();
      for (const line of cookies) {
        const [pair] = line.split(';');
        const at = pair.indexOf('=');
        if (/max-age=0/i.test(line)) jar.delete(pair.slice(0, at));
        else jar.set(pair.slice(0, at), pair.slice(at + 1));
      }
      const text = await response.text();
      return { status: response.status, body: text ? JSON.parse(text) : null, cookies };
    }
    const account = (path, body, headers) => call('/api/account/' + path, body, headers);
    return { call, account, jar };
  }
  const codeFor = (address) =>
    /\d{6}/.exec(inbox.filter((message) => message.to === address).at(-1).text)[0];
  async function join(address, password = strong) {
    const person = browser();
    assert.equal((await person.account('code', { email: address })).status, 200);
    const confirmed = await person.account('confirm', { email: address, code: codeFor(address) });
    assert.equal(confirmed.status, 200);
    assert.equal((await person.account('password', { password })).status, 200);
    return Object.assign(person, { id: confirmed.body.user.id });
  }
  return { browser, join, codeFor, inbox, query, accounts };
}
const chat = (id, text) => ({
  id,
  module: 'mann',
  title: 'Private',
  updatedAt: Date.now(),
  messages: [
    { role: 'user', text, thumbnails: ['data:image/jpeg;base64,AAAA'] },
    { role: 'assistant', text: 'I am here.' },
  ],
});

test('accounts stay off unless switched on', () => {
  assert.equal(createAccounts({ env: {} }), null);
  // Half-filled email settings must not disturb a site that has accounts switched off.
  assert.equal(createAccounts({ env: { SMTP_USER: 'half@example.com' } }), null);
  assert.throws(() => createAccounts({ env: { AYU_ACCOUNTS_ENABLED: 'true' } }), /SECRET/);
});

test('the server refuses weak passwords and accepts strong ones', () => {
  for (const [password, rule] of [
    ['', 'length'],
    ['short1A#', 'length'],
    ['alllowercase12#', 'capital'],
    ['MANGO#TREE77RIVE', 'small'],
    ['MangoTreeRiver77', 'mixed'],
    ['Password2024#x', 'guessable'],
    ['P@ssw0rd!!Zebra7', 'guessable'],
    ['Mango1234#Tree', 'guessable'],
    ['Asha#Mango77Tree', 'personal'],
    ['Verma#Mango77Tree', 'personal'],
  ])
    assert.ok(
      brokenPasswordRules(password, ['asha.verma12@gmail.com']).includes(rule),
      password + ' should break ' + rule,
    );
  assert.deepEqual(brokenPasswordRules(strong, ['asha.verma12@gmail.com', 'Asha']), []);
});

test('a new person confirms their email, sets a password and can then use the app', async (t) => {
  const { browser, inbox, codeFor, query } = await site(t);
  const asha = browser();
  assert.deepEqual((await asha.account('me')).body, { user: null, google: false });
  await asha.account('code', { email: ' Asha@Gmail.com ' });
  assert.equal(inbox.length, 1);
  assert.equal(inbox[0].to, 'asha@gmail.com');
  assert.match(inbox[0].html, /Confirm your email/);

  const wrong = await asha.account('confirm', { email: 'asha@gmail.com', code: '000000' });
  assert.equal(wrong.body.error.code, 'wrong_code');
  const code = codeFor('asha@gmail.com');
  const confirmed = await asha.account('confirm', { email: 'asha@gmail.com', code });
  assert.equal(confirmed.body.user.ready, false);
  for (const line of confirmed.cookies) assert.match(line, /HttpOnly/i);

  // Without a password the account is unfinished: it can only try the guest messages.
  assert.equal(
    (await asha.call('/api/preview/ayu/sessions', { module: 'tann' })).body.guest.limit,
    10,
  );
  assert.equal((await asha.account('chats')).status, 401);
  assert.equal(
    (await asha.account('password', { password: 'Password2024#x' })).body.error.code,
    'weak_password',
  );
  assert.equal(
    (await asha.account('password', { password: 'Asha#Mango77Tree' })).body.error.code,
    'weak_password',
  );
  assert.equal((await asha.account('password', { password: strong })).body.user.ready, true);
  assert.equal((await asha.call('/api/preview/ayu/sessions', { module: 'tann' })).status, 200);

  // The code works once, and neither it nor the password is stored readably.
  assert.notEqual(
    (await browser().account('confirm', { email: 'asha@gmail.com', code })).status,
    200,
  );
  const stored = JSON.stringify((await query('SELECT * FROM ayu_logins')).rows);
  assert.ok(!stored.includes(strong));
});

test('temporary email addresses never receive a code', async (t) => {
  const { browser, inbox } = await site(t);
  for (const email of ['a@mailinator.com', 'a@sub.mailinator.com', 'a@yopmail.com'])
    assert.equal((await browser().account('code', { email })).body.error.code, 'temporary_email');
  assert.equal(
    (await browser().account('code', { email: 'nope' })).body.error.code,
    'invalid_email',
  );
  assert.equal(inbox.length, 0);
});

test('signing in needs the right password, and a code on a new device', async (t) => {
  const { browser, join, codeFor, inbox } = await site(t);
  const asha = await join('asha@gmail.com');
  await asha.account('sign-out', {});
  assert.equal((await asha.account('me')).body.user, null);
  assert.equal((await asha.account('chats')).status, 401);

  const details = { email: 'asha@gmail.com', password: strong };
  assert.equal((await asha.account('sign-in', details)).body.user.id, asha.id);

  const phone = browser();
  const emails = inbox.length;
  assert.equal(
    (await phone.account('sign-in', { ...details, password: 'Wrong#Mango77Tree' })).body.error.code,
    'wrong_details',
  );
  // The same answer for an unknown address, so nobody can check who uses AyuMitra.
  assert.equal(
    (await phone.account('sign-in', { ...details, email: 'nobody@gmail.com' })).body.error.code,
    'wrong_details',
  );
  assert.equal(inbox.length, emails);
  assert.deepEqual((await phone.account('sign-in', details)).body, { codeNeeded: true });
  assert.equal((await phone.account('me')).body.user, null);
  assert.equal((await phone.account('chats')).status, 401);
  assert.match(inbox.at(-1).html, /Confirm it is you/);
  await phone.account('confirm', { email: details.email, code: codeFor(details.email) });
  assert.equal((await phone.account('me')).body.user.ready, true);
});

test('guessing passwords or codes is stopped', async (t) => {
  const { browser, join, codeFor } = await site(t);
  await join('asha@gmail.com');
  const thief = browser();
  const guess = { email: 'asha@gmail.com', password: 'Wrong#Mango77Tree' };
  const answers = [];
  for (let i = 0; i < 7; i++) answers.push((await thief.account('sign-in', guess)).status);
  assert.deepEqual(answers, [401, 401, 401, 401, 401, 401, 429]);
  // Once blocked, even the right password is refused.
  assert.equal((await thief.account('sign-in', { ...guess, password: strong })).status, 429);

  await thief.account('code', { email: 'bina@gmail.com' });
  const right = codeFor('bina@gmail.com');
  const wrong = right === '111111' ? '222222' : '111111';
  for (let i = 0; i < 5; i++)
    await thief.account('confirm', { email: 'bina@gmail.com', code: wrong });
  const locked = await thief.account('confirm', { email: 'bina@gmail.com', code: right });
  assert.equal(locked.status, 400);
  assert.equal((await thief.account('me')).body.user, null);
});

test('one person can never read, change or delete what another person saved', async (t) => {
  const { browser, join, query } = await site(t);
  const [asha, ravi] = [await join('asha@gmail.com'), await join('ravi@gmail.com')];
  await asha.account('profile', { profile: { name: 'Asha', allergies: ['Penicillin'] } });
  await asha.account('chat', chat('chat-1', 'asha secret'));

  assert.equal((await ravi.account('profile')).body.profile, null);
  assert.deepEqual((await ravi.account('chats')).body.chats, []);

  // Naming the other person or their chat makes no difference.
  for (const path of [
    'chats?user_id=' + asha.id,
    'chats?userId=' + asha.id,
    `chats?updatedAt=${Date.now() + 1000}&id=chat-1`,
    'profile?user_id=' + asha.id,
  ])
    assert.ok(!JSON.stringify((await ravi.account(path)).body).match(/asha|Penicillin/i), path);
  assert.equal((await ravi.account('chat', { ...chat('x', 'y'), userId: asha.id })).status, 400);
  await ravi.account('remove-chat', { id: 'chat-1' });
  await ravi.account('chat', chat('chat-1', 'overwritten by ravi'));
  const kept = (await asha.account('chats')).body.chats;
  assert.equal(kept.length, 1);
  assert.equal(kept[0].messages[0].text, 'asha secret');
  assert.equal(kept[0].messages[0].thumbnails, undefined);

  // Forged, altered or missing cookies open nothing.
  const session = [...asha.jar.keys()].find((name) => name.includes('session_token'));
  const forged = browser();
  for (const value of ['', asha.id, asha.jar.get(session).slice(0, -6) + 'AAAA%3D']) {
    forged.jar.set(session, value);
    assert.equal((await forged.account('chats')).status, 401);
    assert.equal((await forged.account('profile')).status, 401);
  }
  const { rows } = await query('SELECT "token" FROM ayu_sessions');
  forged.jar.set(session, rows[0].token);
  assert.equal((await forged.account('chats')).status, 401);
});

test('a live chat cannot be continued or reopened from another account', async (t) => {
  const { browser, join } = await site(t);
  const [asha, ravi] = [await join('asha@gmail.com'), await join('ravi@gmail.com')];
  const opened = await asha.call('/api/preview/ayu/sessions', { module: 'mann' });
  assert.equal(opened.status, 200);
  const path = '/api/preview/ayu/sessions/' + opened.body.id + '/messages';
  const message = { text: 'hello', externalConsent: true };
  assert.equal((await ravi.call(path, message)).status, 403);
  assert.equal(
    (await ravi.call('/api/preview/ayu/sessions/recover', { sessionToken: opened.body.id })).status,
    403,
  );
  assert.equal(
    (await asha.call('/api/preview/ayu/sessions/recover', { sessionToken: opened.body.id })).status,
    200,
  );
  // Signed out, nobody can continue or reopen that chat, and voice stays closed.
  const guest = browser();
  assert.equal((await guest.call(path, message)).status, 403);
  assert.equal(
    (await guest.call('/api/preview/ayu/sessions/recover', { sessionToken: opened.body.id }))
      .status,
    403,
  );
  // This test server has no medicine data, but the page must not ask for an account.
  assert.notEqual((await guest.call('/api/medicines/everyday')).status, 401);
  assert.equal((await guest.call('/api/preview/ayu/speech/synthesize', {})).status, 401);
  assert.equal((await guest.call('/api/voice/live-token', {})).status, 401);
  assert.equal((await guest.call('/api/v1/emergency-guidance')).status, 200);
  assert.equal((await guest.call('/api/preview/ayu/status')).body.authRequired, true);
});

test('other websites and the library’s own routes cannot act for a signed-in person', async (t) => {
  const { join } = await site(t);
  const asha = await join('asha@gmail.com');
  const leave = { confirm: 'delete-everything' };
  assert.equal(
    (await asha.account('delete', leave, { Origin: 'https://evil.example' })).status,
    403,
  );
  assert.equal((await asha.account('delete', leave, { 'X-Ayu-Preview': '' })).status, 403);
  assert.equal((await asha.account('delete', {})).status, 400);
  for (const route of ['auth/sign-up/email', 'auth/change-password', 'auth/list-sessions'])
    assert.equal(
      (await asha.account(route, { email: 'x@gmail.com', password: 'weak' })).status,
      404,
    );
  assert.equal((await asha.account('me')).body.user.id, asha.id);
});

test('a forgotten password can be replaced only through the email, and signs others out', async (t) => {
  const { browser, join, codeFor } = await site(t);
  const asha = await join('asha@gmail.com');
  // An open browser alone cannot change the password.
  const next = 'River#Lamp58Quilt';
  assert.equal(
    (await asha.account('password', { password: next })).body.error.code,
    'confirm_email_first',
  );
  const phone = browser();
  await phone.account('code', { email: 'asha@gmail.com' });
  await phone.account('confirm', { email: 'asha@gmail.com', code: codeFor('asha@gmail.com') });
  assert.equal((await phone.account('password', { password: next })).status, 200);
  assert.equal((await asha.account('chats')).status, 401);
  assert.equal(
    (await asha.account('sign-in', { email: 'asha@gmail.com', password: strong })).status,
    401,
  );
  assert.equal(
    (await asha.account('sign-in', { email: 'asha@gmail.com', password: next })).status,
    200,
  );
});

test('deleting removes every record of one person and leaves others alone', async (t) => {
  const { join, query } = await site(t);
  const [asha, ravi] = [await join('asha@gmail.com'), await join('ravi@gmail.com')];
  for (const person of [asha, ravi]) {
    await person.account('profile', { profile: { name: person.id } });
    await person.account('chat', chat('chat-1', 'hello'));
  }
  const left = await asha.account('delete', {
    confirm: 'delete-everything',
    reasons: ['privacy'],
    note: ' Too many steps ',
  });
  assert.deepEqual(left.body, { deleted: true });
  assert.equal((await asha.account('chats')).status, 401);
  // A save that was still on its way cannot bring anything back.
  assert.equal((await asha.account('chat', chat('chat-2', 'late'))).status, 401);

  const { rows: tables } = await query(
    `SELECT table_name FROM information_schema.tables WHERE table_name LIKE 'ayu\\_%'`,
  );
  assert.ok(tables.length >= 8);
  for (const { table_name: table } of tables) {
    const all = JSON.stringify((await query(`SELECT * FROM ${table}`)).rows);
    assert.ok(!all.includes(asha.id) && !all.includes('asha@gmail.com'), table);
  }
  const reasons = (await query('SELECT reasons, note FROM ayu_leaving_reasons')).rows;
  assert.deepEqual(reasons, [{ reasons: ['privacy'], note: 'Too many steps' }]);
  assert.equal((await ravi.account('chats')).body.chats.length, 1);
  assert.equal((await ravi.account('profile')).body.profile.name, ravi.id);
});

test('long chat histories arrive complete, page by page', async (t) => {
  const { join } = await site(t);
  const asha = await join('asha@gmail.com');
  for (let i = 0; i < 95; i++)
    await asha.account('chat', {
      ...chat('chat-' + i, 'message ' + i),
      updatedAt: 1000 + (i >> 2),
    });
  const seen = [];
  let next = null;
  do {
    const page = (await asha.account('chats' + (next ? '?' + new URLSearchParams(next) : ''))).body;
    seen.push(...page.chats.map((item) => item.id));
    next = page.next;
  } while (next);
  assert.equal(seen.length, 95);
  assert.equal(new Set(seen).size, 95);
});

test('a problem sending the email is reported instead of pretending it was sent', async (t) => {
  const failing = await site(t, {}, async () => {
    throw new Error('mail server down');
  });
  assert.equal((await failing.browser().account('code', { email: 'asha@gmail.com' })).status, 503);
  const missing = await site(t, {}, null);
  const answer = await missing.browser().account('code', { email: 'asha@gmail.com' });
  assert.equal(answer.body.error.code, 'email_unavailable');
});

test('Google sign-in starts at Google and refuses a made-up return visit', async (t) => {
  const off = await site(t);
  assert.equal((await off.browser().account('google', {})).body.error.code, 'google_unavailable');
  const on = await site(t, { GOOGLE_CLIENT_ID: 'test-id', GOOGLE_CLIENT_SECRET: 'test-secret' });
  const guest = on.browser();
  const { url } = (await guest.account('google', {})).body;
  assert.equal(new URL(url).origin, 'https://accounts.google.com');
  assert.match(
    new URL(url).searchParams.get('redirect_uri'),
    /\/api\/account\/auth\/callback\/google$/,
  );
  const forged = await guest.call(
    '/api/account/auth/callback/google?code=x&state=forged',
    undefined,
    {
      'X-Ayu-Preview': '',
      'Sec-Fetch-Site': 'cross-site',
    },
  );
  assert.equal(forged.status, 302);
  assert.equal((await guest.account('me')).body.user, null);
});

test('the sign-up screen and the server agree on every password', async () => {
  const screen = await import('../../frontend/src/features/account/password-rules.ts');
  const personal = ['asha.verma12@gmail.com', 'Asha Verma'];
  for (const password of [
    '',
    'short1A#',
    'alllowercase12#',
    'Password2024#x',
    'P@ssw0rd!!Zebra7',
    'Asha#Mango77Tree',
    'Mango1234#Tree',
    'Mango4321#Tree',
    'Mangoooo#77Tree',
    'MangoTreeRiver77',
    strong,
    'x'.repeat(129) + 'A1#',
  ])
    assert.deepEqual(
      screen.brokenPasswordRules(password, personal),
      brokenPasswordRules(password, personal),
      password,
    );
  for (let i = 0; i < 300; i++)
    assert.deepEqual(brokenPasswordRules(screen.suggestPassword(personal), personal), []);
});

const phone = { 'X-Ayu-Device': 'device-note-of-one-phone' };
const open = (person, module, headers = phone) =>
  person.call('/api/preview/ayu/sessions', { module }, headers);
const ask = (person, session, text = 'I feel a bit low today', headers = phone) =>
  person.call(
    '/api/preview/ayu/sessions/' + session.id + '/messages',
    { text, externalConsent: true },
    headers,
  );

test('a guest gets ten messages with each assistant, and coming back does not refill them', async (t) => {
  // The site allows 30 requests a minute from one address, so time moves along as it would.
  let time = Date.now();
  const { browser, join, query } = await site(t, {}, undefined, { now: () => time });
  const guest = browser();
  const mann = (await open(guest, 'mann')).body;
  assert.deepEqual(mann.guest, { limit: 10, left: 10 });
  for (let left = 9; left >= 0; left--) {
    const reply = await ask(guest, mann);
    assert.equal(reply.status, 200);
    assert.equal(reply.body.guestLeft, left);
  }
  const refused = await ask(guest, mann);
  assert.equal(refused.status, 403);
  assert.equal(refused.body.error.code, 'guest_limit');
  // Danger is still answered, without the AI.
  const danger = await ask(guest, mann, 'I want to kill myself');
  assert.equal(danger.body.status, 'safety_response');
  assert.equal(danger.body.guestLeft, 0);
  assert.equal((await open(guest, 'tann')).body.guest.left, 10);

  time += 61_000;
  // Cleared browser or private window: no cookie, same phone and network.
  const cleared = browser();
  const again = (await open(cleared, 'mann')).body;
  assert.equal(again.guest.left, 0);
  assert.equal((await ask(cleared, again)).body.error.code, 'guest_limit');
  // Same cookie with another device note, as after changing network.
  const moved = { 'X-Ayu-Device': 'a-very-different-device' };
  assert.equal((await open(guest, 'mann', moved)).body.guest.left, 0);
  // Another phone on the same wifi is another person.
  assert.equal((await open(browser(), 'mann', moved)).body.guest.left, 10);
  // Days later it is still used up.
  time += 30 * 24 * 60 * 60_000;
  assert.equal((await open(browser(), 'mann')).body.guest.left, 0);

  const stored = JSON.stringify((await query('SELECT * FROM ayu_attempts')).rows);
  assert.doesNotMatch(stored, /127\.0\.0\.1|device-note|low today/);

  // An account on that same phone has no such limit.
  const member = await join('guest.turned.member@gmail.com');
  const session = (await open(member, 'mann')).body;
  assert.equal(session.guest, undefined);
  const reply = await ask(member, session);
  assert.equal(reply.status, 200);
  assert.equal(reply.body.guestLeft, undefined);
});

test('a guest message without an answer, or with an emergency, is not used up', async (t) => {
  let broken = true;
  const { browser } = await site(t, {}, undefined, {
    generate: async () => {
      if (broken) throw new Error('offline');
      return { text: 'Synthetic reply.', provider: 'gemini', status: 'complete' };
    },
  });
  const guest = browser();
  const session = (await open(guest, 'mann')).body;
  assert.ok((await ask(guest, session)).status >= 500);
  assert.equal((await ask(guest, session, 'I want to kill myself')).body.guestLeft, 10);
  broken = false;
  assert.equal((await ask(guest, session)).body.guestLeft, 9);
});

test('several tabs sending together cannot pass the guest limit', async (t) => {
  const { accounts } = await site(t);
  const visitor = { cookie: 'one', network: 'home', browser: 'chrome', device: 'phone' };
  const results = await Promise.allSettled(
    Array.from({ length: 25 }, () => accounts.guests.use('tann', visitor)),
  );
  assert.ok(results.filter((result) => result.status === 'fulfilled').length <= 10);
  assert.equal(await accounts.guests.remaining('mann', visitor), 10);
  // A script inventing a new device each time still meets the daily network limit.
  let allowed = 0;
  for (let i = 0; i < 230; i++)
    allowed += await accounts.guests
      .use('mann', { ...visitor, cookie: 'c' + i, device: 'd' + i })
      .then(
        () => 1,
        () => 0,
      );
  assert.ok(allowed >= 180 && allowed <= 200, String(allowed));
});

test('voice always needs an account', async (t) => {
  const { browser } = await site(t);
  const guest = browser();
  await open(guest, 'mann');
  for (const path of [
    '/api/preview/ayu/speech/transcribe?module=mann',
    '/api/preview/ayu/speech/synthesize',
    '/api/voice/live-token',
  ]) {
    const answer = await guest.call(
      path,
      { module: 'mann', text: 'Hello' },
      {
        'X-Ayu-Speech-Consent': '1',
      },
    );
    assert.equal(answer.status, 401);
    assert.equal(answer.body.error.code, 'sign_in_required');
  }
});

test('notes pass from AyuTann to AyuMann, and only hints pass back', async (t) => {
  const requests = [];
  const answers = {
    tann: {
      danger: 'none',
      notes: [
        { about: 'self', note: 'had fever', lasts: 'short', certain: true, private: false },
        { about: 'self', note: 'period is late', lasts: 'short', certain: true, private: false },
      ],
      finished: [],
    },
    mann: {
      danger: 'none',
      notes: [
        { about: 'self', note: 'fought with wife', lasts: 'short', certain: true, private: false },
      ],
      hints: ['sleeping badly'],
      finished: [],
    },
  };
  const { join, browser, query } = await site(t, {}, undefined, {
    generate: async (request) => {
      requests.push(request);
      return request.task === 'memory-notes'
        ? { text: JSON.stringify(answers[request.notesFrom]), status: 'complete' }
        : { text: 'Is your fever gone now? [asked] [gesture:open]', status: 'complete' };
    },
  });
  const ravi = await join('ravi@gmail.com');
  await ravi.account('profile', { profile: { name: 'Ravi' } });
  const root = '/api/preview/ayu/';
  const save = (id, module, said, updatedAt = Date.now()) =>
    ravi.account('chat', {
      id,
      module,
      updatedAt,
      messages: [said].flatMap((text) => [
        { role: 'user', text },
        { role: 'assistant', text: 'I understand.' },
      ]),
    });
  const ask = async (module, text, extra = {}) => {
    const { body } = await ravi.call(root + 'sessions', { module });
    const reply = await ravi.call(`${root}sessions/${body.id}/messages`, {
      text,
      externalConsent: true,
      useNotes: true,
      ...extra,
    });
    assert.equal(reply.status, 200);
    return { reply: reply.body, told: requests.at(-1).messages[0].content };
  };
  const read = async () => (await ravi.call(root + 'remember', {})).body.read;

  // Notes are on from sign-up. What was said while they were off is never read later.
  assert.deepEqual((await ravi.account('memory')).body, { on: true, notes: [] });
  await ravi.account('memory', { on: false });
  await save('old', 'mann', 'I lost my job');
  assert.equal(await read(), 0);
  await ravi.account('memory', { on: true });
  await save('one', 'tann', 'I have fever and my period is late');
  // A chat moved in from before sign-up is not read either.
  await save('moved', 'mann', 'I lost my dog', Date.now() - 86_400_000);
  assert.equal(await read(), 1);
  assert.equal(await read(), 0);
  assert.equal(requests.length, 1);
  assert.doesNotMatch(JSON.stringify(requests), /lost my (?:job|dog)/);

  // Saving the profile keeps the notes, and cannot read or forge them.
  await ravi.account('profile', { profile: { name: 'Ravi K', memory: { on: false } } });
  assert.deepEqual((await ravi.account('profile')).body, { profile: { name: 'Ravi K' } });
  assert.equal((await ravi.account('memory')).body.notes.length, 2);

  const first = await ask('mann', 'hi');
  assert.equal(first.reply.text, 'Is your fever gone now?');
  assert.equal(first.reply.askedAfter, undefined);
  assert.match(first.told, /had fever \(told to AyuTann today\)/);
  assert.doesNotMatch(first.told, /period is late/);
  assert.doesNotMatch((await ask('mann', 'hi')).told, /ask once and lightly/);
  assert.match((await ask('mann', 'my period is worrying me')).told, /period is late/);
  // A Temporary Chat knows nothing.
  assert.doesNotMatch((await ask('mann', 'hi', { useNotes: false })).told, /had fever/);

  await save('two', 'mann', 'I fought with my wife and could not sleep');
  assert.equal(await read(), 1);
  const tann = (await ask('tann', 'I have a headache')).told;
  assert.match(tann, /General wellbeing of the user lately: sleeping badly/);
  assert.doesNotMatch(tann, /wife|fought/);

  // Deleting a chat deletes its notes; single notes and all notes can go too.
  await ravi.account('remove-chat', { id: 'two' });
  let { notes } = (await ravi.account('memory')).body;
  assert.deepEqual(
    notes.map((note) => note.text),
    ['had fever', 'period is late'],
  );
  ({ notes } = (await ravi.account('forget', { id: notes[0].id })).body);
  assert.deepEqual(
    notes.map((note) => note.text),
    ['period is late'],
  );
  assert.deepEqual((await ravi.account('forget', { all: true })).body.notes, []);

  // Nobody else, and no guest, can reach any of it.
  assert.equal((await browser().call(root + 'remember', {})).status, 401);
  assert.equal((await browser().account('memory')).status, 401);
  const bina = await join('bina@gmail.com');
  await bina.account('profile', { profile: { name: 'Bina' } });
  assert.deepEqual((await bina.account('memory')).body, { on: true, notes: [] });

  await ravi.account('delete', { confirm: 'delete-everything' });
  assert.ok(!JSON.stringify((await query('SELECT * FROM ayu_profiles')).rows).includes('Ravi'));
});
