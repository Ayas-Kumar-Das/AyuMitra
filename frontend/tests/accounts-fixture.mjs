// A throwaway account server for browser tests: accounts live in memory, replies are made up and
// emails are readable at /api/test-inbox instead of being sent.
import { createServer } from 'node:http';
import { randomBytes } from 'node:crypto';
import { localQuery } from '../../backend/src/accounts/account-database.js';
import { createAccounts } from '../../backend/src/accounts/account-service.js';
import { createPreviewApi } from '../../backend/src/preview/preview-api.js';

const env = {
  AYU_PREVIEW_DEMO: 'true',
  AYU_PREVIEW_SESSION_SECRET: randomBytes(32).toString('hex'),
  AYU_ACCOUNTS_ENABLED: 'true',
  AYU_ACCOUNT_SECRET: randomBytes(32).toString('hex'),
  AYU_ALLOW_HOSTED_USER_INPUT: 'true',
  AYU_DEV_GOOGLE_SYNTHETIC: 'true',
  GEMINI_FREE_TIER_CONFIRMED: 'true',
  GEMINI_API_KEY_TANN: 'synthetic-fixture',
  GEMINI_API_KEY_MANN: 'synthetic-fixture',
};
const { query } = await localQuery();
const inbox = [];
const api = createPreviewApi({
  env,
  sharedLimit: null,
  accounts: createAccounts({
    env,
    query,
    sendEmail: async (message) => void inbox.unshift(message),
  }),
  model: {
    generate: async ({ task, notesFrom, messages }) => ({
      text:
        task === 'memory-notes'
          ? JSON.stringify({
              danger: 'none',
              notes: [
                {
                  about: 'self',
                  note: notesFrom === 'tann' ? 'had fever' : 'fought with sister',
                  lasts: 'short',
                  certain: true,
                  private: false,
                },
              ],
              hints: notesFrom === 'mann' ? ['sleeping badly'] : [],
              finished: [],
            })
          : messages[0].content.includes('the user: had fever') &&
              messages[0].content.includes('ask once and lightly')
            ? 'Hey! You told AyuTann you had a fever. Is it gone now? [asked] [gesture:open]'
            : 'That sounds tiring. What has been on your mind today?',
      provider: 'gemini',
      status: 'complete',
    }),
  },
  retrieval: { count: 0, search: () => [], close() {} },
});
createServer((request, response) => {
  if (request.url === '/api/test-inbox') {
    response.writeHead(200, { 'Content-Type': 'application/json' }).end(JSON.stringify(inbox));
    return;
  }
  // Signed-in people get a network each, or tests running together share one limit per minute.
  // Only the address changes: Node still needs the real connection behind it.
  const signedIn = /ayu\.session_token=([^;]+)/.exec(request.headers.cookie ?? '')?.[1];
  Object.defineProperty(request.socket, 'remoteAddress', {
    value: signedIn ?? '127.0.0.1',
    configurable: true,
  });
  void api.handle(request, response);
}).listen(3192, '127.0.0.1');
