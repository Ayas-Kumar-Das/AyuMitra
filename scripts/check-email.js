// Checks the email settings in backend/.env.email.local without showing the passwords.
// It signs in for sending, emails one test message to the mailbox itself, then signs in for
// receiving. It does not open or change any email.

import { existsSync, readFileSync } from 'node:fs';
import { parseEnv } from 'node:util';
import { incomingEmail, outgoingEmail } from '../backend/src/email/email-settings.js';
import { createEmailSender } from '../backend/src/email/send-email.js';

const file = new URL('../backend/.env.email.local', import.meta.url);
const env = existsSync(file) ? parseEnv(readFileSync(file, 'utf8')) : {};

function reason(error) {
  if (error.code === 'EAUTH' || error.authenticationFailed)
    return 'The email or app password was refused. Create a new app password and paste it again.';
  if (
    ['ETIMEDOUT', 'ESOCKET', 'ECONNECTION', 'EDNS', 'ENOTFOUND', 'ECONNREFUSED'].includes(
      error.code,
    )
  )
    return 'Could not reach the mail server. Check the host, the port and your internet.';
  return error.message;
}
async function check(name, work) {
  try {
    console.log(`${name}: ${await work()}`);
  } catch (error) {
    console.log(`${name}: NOT WORKING. ${reason(error)}`);
    process.exitCode = 1;
  }
}

await check('Sending', async () => {
  const settings = outgoingEmail(env);
  if (!settings) return 'not filled in yet (SMTP_USER and SMTP_PASSWORD are empty).';
  await createEmailSender(env)({
    to: settings.user,
    subject: 'AyuMitra can send email',
    text: 'This test message shows that the sending settings work.',
  });
  return 'working. A test email is on its way to the same mailbox.';
});
await check('Receiving', async () => {
  const settings = incomingEmail(env);
  if (!settings) return 'not filled in yet (IMAP_USER and IMAP_PASSWORD are empty).';
  const { ImapFlow } = await import('imapflow');
  const mailbox = new ImapFlow({
    host: settings.host,
    port: settings.port,
    secure: settings.port === 993,
    doSTARTTLS: settings.port === 993 ? undefined : true,
    auth: { user: settings.user, pass: settings.password },
    logger: false,
    connectionTimeout: 10_000,
  });
  mailbox.on('error', () => {});
  await mailbox.connect();
  await mailbox.logout();
  return 'working. AyuMitra could sign in to the inbox.';
});
