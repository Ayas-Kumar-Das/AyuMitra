// The shared limit counts requests across every function instance, using the database.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { createSharedRateLimit } from '../src/preview/shared-rate-limit.js';
import { createPreviewApi } from '../src/preview/preview-api.js';

// A tiny stand-in for Neon that keeps counters in one shared object, like the real table.
function fakeDatabase() {
  const rows = new Map();
  return {
    async query(text, values = []) {
      if (text.includes('CREATE TABLE') || text.startsWith('DELETE')) return [];
      const key = values[0] + '@' + values[1];
      rows.set(key, (rows.get(key) ?? 0) + 1);
      return [{ count: rows.get(key) }];
    },
  };
}

test('the shared counter is off without a database and counts per bucket and minute', async () => {
  assert.equal(createSharedRateLimit({ env: {} }), null);
  let time = 0;
  const hit = createSharedRateLimit({ env: {}, sql: fakeDatabase(), now: () => time });
  assert.equal(await hit('a'), 1);
  assert.equal(await hit('a'), 2);
  assert.equal(await hit('b'), 1);
  time = 61_000;
  assert.equal(await hit('a'), 1);
});

test('fresh preview instances for every request still share one chat limit', async (t) => {
  const database = fakeDatabase();
  const env = { AYU_PREVIEW_DEMO: 'true', AYU_PREVIEW_SESSION_SECRET: 'a'.repeat(64) };
  // Like serverless cold starts: a brand-new API instance handles each request, so only the
  // shared counter can remember earlier requests.
  const server = createServer(async (request, response) => {
    const api = createPreviewApi({
      env,
      sharedLimit: createSharedRateLimit({ env, sql: database }),
      retrieval: { count: 0, search: () => [], close() {} },
    });
    try {
      await api.handle(request, response);
    } finally {
      api.close();
    }
  });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  t.after(() => server.close());
  const base = 'http://127.0.0.1:' + server.address().port;

  const statuses = [];
  for (let index = 0; index < 32; index++) {
    const response = await fetch(base + '/api/preview/ayu/sessions', {
      method: 'POST',
      headers: { 'X-Ayu-Preview': '1', 'Content-Type': 'application/json' },
      body: JSON.stringify({ module: 'tann' }),
    });
    statuses.push(response.status);
  }
  assert.ok(
    statuses.slice(0, 30).every((status) => status !== 429),
    statuses.join(','),
  );
  assert.ok(
    statuses.slice(30).every((status) => status === 429),
    statuses.join(','),
  );
});
