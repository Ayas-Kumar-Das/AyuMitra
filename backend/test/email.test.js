/** Checks the email settings and the message that is sent, without contacting a mail server. */
import test from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:net';
import { incomingEmail, outgoingEmail } from '../src/email/email-settings.js';
import { createEmailSender } from '../src/email/send-email.js';
import { codeEmail } from '../src/accounts/code-email.js';

const env = {
  SMTP_HOST: 'smtp.gmail.com',
  SMTP_USER: 'sender@example.com',
  SMTP_PASSWORD: 'abcd efgh ijkl mnop',
  IMAP_HOST: 'imap.gmail.com',
  IMAP_USER: 'sender@example.com',
  IMAP_PASSWORD: 'abcd efgh ijkl mnop',
};

test('email stays off until it is filled in, and half-filled settings are named', () => {
  assert.equal(outgoingEmail({ SMTP_HOST: 'smtp.gmail.com', SMTP_USER: '' }), null);
  assert.equal(incomingEmail({}), null);
  assert.equal(createEmailSender({}), null);
  assert.throws(() => outgoingEmail({ SMTP_USER: 'a@b.c' }), /SMTP_HOST, SMTP_PASSWORD/);
  assert.throws(() => outgoingEmail({ ...env, SMTP_PORT: 'x' }), /SMTP_PORT/);
});

test('Gmail settings get safe ports and a password without the spaces Google shows', () => {
  assert.equal(outgoingEmail(env).port, 465);
  assert.equal(outgoingEmail(env).password, 'abcdefghijklmnop');
  assert.equal(outgoingEmail(env).fromAddress, env.SMTP_USER);
  assert.equal(incomingEmail(env).port, 993);
  assert.equal(
    incomingEmail({ ...env, IMAP_HOST: 'mail.example.com' }).password,
    env.IMAP_PASSWORD,
  );
});

test('the code email goes to one person, and an address hiding extra people is refused', async () => {
  const send = createEmailSender(env, { jsonTransport: true });
  const email = codeEmail({ code: '482915', minutes: 10, kind: 'create' });
  const sent = await send({ to: 'asha@gmail.com', ...email });
  const message = JSON.parse(sent.message);
  assert.deepEqual(message.from, { address: env.SMTP_USER, name: 'AyuMitra' });
  assert.equal(message.subject, '482915 is your AyuMitra code');
  assert.match(message.html, /482915/);
  await assert.rejects(send({ to: 'asha@gmail.com\r\nBcc: spam@example.com', ...email }));
});

test('a mail server without encryption never receives the password', async (t) => {
  let heard = '';
  const server = createServer((socket) => {
    socket.on('error', () => {});
    socket.write('220 plain\r\n');
    socket.on('data', (data) => {
      heard += data;
      socket.write(/^EHLO/i.test(data) ? '250-plain\r\n250 AUTH PLAIN LOGIN\r\n' : '500 no\r\n');
    });
  });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  t.after(() => server.close());
  const send = createEmailSender({
    ...env,
    SMTP_HOST: '127.0.0.1',
    SMTP_PORT: String(server.address().port),
  });
  await assert.rejects(send({ to: 'asha@gmail.com', subject: 'x', text: 'x' }));
  assert.match(heard, /EHLO/i);
  assert.doesNotMatch(heard, /AUTH/);
});
