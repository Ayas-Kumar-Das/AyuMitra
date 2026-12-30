// Starts the private test copy of AyuMitra with real sign-up and sign-in.
//
// Accounts are kept in a small database inside work/accounts-test on this computer. The live
// site's database is never opened. Emails appear in a test inbox page, and are also really sent
// once backend/.env.email.local is filled in.

import { spawn } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { createRequire } from 'node:module';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { parseEnv } from 'node:util';
import { localQuery } from '../backend/src/accounts/account-database.js';
import { createAccounts } from '../backend/src/accounts/account-service.js';
import { createEmailSender } from '../backend/src/email/send-email.js';
import { createPreviewApi } from '../backend/src/preview/preview-api.js';

const backendPort = Number(process.env.AYU_ACCOUNTS_BACKEND_PORT || 3012);
const sitePort = Number(process.env.AYU_ACCOUNTS_PORT || 5186);
const folder = fileURLToPath(new URL('../work/accounts-test/', import.meta.url));
const frontend = new URL('../frontend/', import.meta.url);

function settings(name) {
  const file = new URL('../backend/' + name, import.meta.url);
  return existsSync(file) ? parseEnv(readFileSync(file, 'utf8')) : {};
}
// Only AI and Google sign-in settings are read. A database address is deliberately ignored.
const allowed =
  /^(?:(?:GEMINI|GROQ)_API_KEY(?:_TANN|_MANN)?|SARVAM_\w+|VOICE_PROVIDER|AYU_(?:DEV|MODEL|MAX|ALLOW)_\w+|(?:GEMINI|GROQ)_FREE_TIER_CONFIRMED|GOOGLE_CLIENT_(?:ID|SECRET)|SMTP_\w+|EMAIL_FROM_\w+)$/;
const found = Object.fromEntries(
  Object.entries({
    ...settings('.env'),
    ...settings('.env.local'),
    ...settings('.env.conversation.local'),
    ...settings('.env.email.local'),
  }).filter(([name]) => allowed.test(name)),
);

mkdirSync(folder, { recursive: true });
const secretFile = folder + 'secret.txt';
if (!existsSync(secretFile)) writeFileSync(secretFile, randomBytes(32).toString('hex'));
const secret = readFileSync(secretFile, 'utf8').trim();

const env = {
  ...found,
  AYU_PREVIEW_DEMO: 'true',
  AYU_PREVIEW_SESSION_SECRET: secret,
  AYU_ACCOUNTS_ENABLED: 'true',
  AYU_ACCOUNT_SECRET: secret,
};
const { query, close } = await localQuery(folder + 'database');
const inbox = [];
const realEmail = createEmailSender(env);
const accounts = createAccounts({
  env,
  query,
  sendEmail: async (message) => {
    inbox.unshift({ ...message, at: new Date() });
    await realEmail?.(message);
  },
});
const api = createPreviewApi({ env, accounts });

const escape = (text) => text.replace(/[&<>"]/g, (letter) => `&#${letter.charCodeAt(0)};`);
const inboxPage = () => `<!doctype html><html lang="en"><meta charset="utf-8">
<meta name="viewport" content="width=device-width"><meta http-equiv="refresh" content="4">
<title>Test inbox</title><body style="margin:0;padding:24px;font:16px/1.5 system-ui;background:#e9eef0">
<h1 style="font-size:22px">Test inbox</h1>
<p>Emails from the test copy land here so you can read them without real email. Newest first.</p>
${
  inbox
    .slice(0, 10)
    .map(
      (mail) => `<section style="margin:20px 0;background:#fff;border-radius:12px;overflow:hidden">
<p style="margin:0;padding:12px 16px"><b>${escape(mail.subject)}</b><br>To ${escape(mail.to)}, ${mail.at.toLocaleTimeString()}</p>
<iframe title="Email" sandbox srcdoc="${escape(mail.html)}" style="width:100%;height:700px;border:0"></iframe></section>`,
    )
    .join('') || '<p>No emails yet.</p>'
}</body></html>`;

const server = createServer(async (request, response) => {
  if (request.url === '/api/test-inbox') {
    response.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' }).end(inboxPage());
    return;
  }
  await api.handle(request, response);
});
server.listen(backendPort, '127.0.0.1');

const vite = fileURLToPath(
  new URL(
    './bin/vite.js',
    pathToFileURL(createRequire(new URL('package.json', frontend)).resolve('vite/package.json')),
  ),
);
const site = spawn(process.execPath, [vite, '--host', 'localhost', '--port', String(sitePort)], {
  cwd: fileURLToPath(frontend),
  stdio: 'inherit',
  env: {
    ...process.env,
    AYU_BACKEND_URL: 'http://127.0.0.1:' + backendPort,
    VITE_AYU_PREVIEW_DEMO: 'true',
    VITE_AYU_ACCOUNTS: 'true',
  },
});
console.log('AyuMitra test copy: http://localhost:' + sitePort);
console.log(
  'Real emails:        ' + (realEmail ? 'on' : 'off, showing them in the test inbox only'),
);
console.log('Test inbox:         http://localhost:' + sitePort + '/api/test-inbox');

let stopping = false;
async function stop(code) {
  if (stopping) return;
  stopping = true;
  site.kill();
  server.close();
  server.closeAllConnections();
  await close();
  process.exit(code);
}
site.once('exit', (code) => void stop(code ?? 1));
process.once('SIGINT', () => void stop(0));
process.once('SIGTERM', () => void stop(0));
