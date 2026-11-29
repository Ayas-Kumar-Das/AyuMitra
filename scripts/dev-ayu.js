// Starts the local backend and Vite together with a loopback connection between them.

import { spawn } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { parseEnv } from 'node:util';
import { createServer } from 'node:net';
import { createRequire } from 'node:module';

const backend = new URL('../backend/', import.meta.url);
const frontend = new URL('../frontend/', import.meta.url);
// npm workspaces may hoist Vite to the root. Resolve from the frontend's
// package context instead of assuming a particular node_modules directory.
const requireFrontend = createRequire(new URL('package.json', frontend));
let viteEntry;
try {
  viteEntry = fileURLToPath(
    new URL('./bin/vite.js', pathToFileURL(requireFrontend.resolve('vite/package.json'))),
  );
} catch {
  throw new Error(
    'Vite is missing. Run npm install --include=dev from the project root, then npm run dev:ayu.',
  );
}
function settings(file) {
  try {
    return parseEnv(readFileSync(new URL(file, backend), 'utf8'));
  } catch (error) {
    if (error.code === 'ENOENT') return {};
    throw error;
  }
}

if (
  process.env.NODE_ENV === 'production' ||
  process.env.DATABASE_URL ||
  process.env.DATABASE_URL_UNPOOLED
) {
  throw new Error(
    'Use a development shell without a database URL to start anonymous local mode.',
  );
}
// Only import credential and model settings from ordinary backend files. Local
// provider permission must be set explicitly in the conversation file or shell.
const credentialFiles = { ...settings('.env'), ...settings('.env.local') };
const imported = Object.fromEntries(
  Object.entries(credentialFiles).filter(([key]) =>
    /^(?:(?:GEMINI|GROQ)_API_KEY(?:_TANN|_MANN)?|SARVAM_(?:API_KEY|STT_MODEL|TTS_MODEL)|VOICE_PROVIDER|AYU(?:TANN|MANN)_LLM_(?:MODEL|PROVIDER))$/.test(
      key,
    ),
  ),
);
const localSettings = Object.fromEntries(
  Object.entries(settings('.env.conversation.local')).filter(([key]) =>
    /^(AYU_(?:DEV|LOCAL|MODEL|MAX|ALLOW)_\w+|(?:GEMINI|GROQ)_FREE_TIER_CONFIRMED|GEMINI_API_KEY_(?:TANN|MANN)|GROQ_API_KEY(?:_TANN|_MANN)?|GEMINI_LIVE_MODEL|STT_\w+|TTS_PROVIDER|EDGE_TTS_\w+)$/.test(
      key,
    ),
  ),
);
const env = { ...imported, ...localSettings, ...process.env };
// Catalogue access is separate from the account store. Only the backend gets this connection.
env.AYU_LOCAL_MEDICINE_DATABASE_URL ??=
  credentialFiles.AYU_LOCAL_MEDICINE_DATABASE_URL ?? credentialFiles.DATABASE_URL;
// Keep the usual ports when available. An existing local run should not be interrupted.
async function openPort(start, host) {
  for (let port = start; port < start + 12; port++) {
    const free = await new Promise((resolve, reject) => {
      const probe = createServer();
      probe.once('error', (error) =>
        error.code === 'EADDRINUSE' ? resolve(false) : reject(error),
      );
      probe.listen(port, host, () => probe.close(() => resolve(true)));
    });
    if (free) return String(port);
  }
  throw new Error(
    'No free local development port near ' +
      start +
      '. Close a previous run or choose an explicit port.',
  );
}
const backendPort = env.AYU_DEV_BACKEND_PORT || (await openPort(3002, '127.0.0.1'));
const frontendPort = env.AYU_DEV_FRONTEND_PORT || (await openPort(5176, 'localhost'));
for (const port of [backendPort, frontendPort]) {
  if (!/^\d{4,5}$/.test(port) || Number(port) < 1024 || Number(port) > 65535)
    throw new Error('Use valid development port numbers.');
}
if (backendPort === frontendPort)
  throw new Error('Use separate frontend and backend ports.');
console.log('AyuMitra website: http://localhost:' + frontendPort);

const jobs = [
  spawn(process.execPath, ['src/server.js', '--local-conversation'], {
    cwd: fileURLToPath(backend),
    stdio: 'inherit',
    env: {
      ...env,
      PORT: backendPort,
      AYU_LOCAL_CONVERSATION: 'true',
      AYU_DEV_ENABLE_VOICE: env.AYU_DEV_ENABLE_VOICE ?? 'true',
    },
  }),
  spawn(process.execPath, [viteEntry, '--host', 'localhost', '--port', frontendPort], {
    cwd: fileURLToPath(frontend),
    stdio: 'inherit',
    env: {
      ...process.env,
      AYU_BACKEND_URL: 'http://127.0.0.1:' + backendPort,
      VITE_AYU_LOCAL_CONVERSATION: 'true',
    },
  }),
];
let stopping = false;
function stop(code) {
  if (stopping) return;
  stopping = true;
  for (const job of jobs) if (job.exitCode === null) job.kill();
  process.exitCode = code;
}
for (const job of jobs) {
  job.once('exit', (code) => stop(code || 1));
  job.once('error', () => stop(1));
}
process.once('SIGINT', () => stop(0));
process.once('SIGTERM', () => stop(0));
