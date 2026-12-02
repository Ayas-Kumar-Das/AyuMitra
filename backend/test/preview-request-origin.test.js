/** Covers production and branch origins without allowing other Vercel apps to call our API. */
import test from 'node:test';
import assert from 'node:assert/strict';
import { previewRequestOrigin } from '../src/preview/preview-request-origin.js';

test('production and Vercel preview requests use their own exact origin', () => {
  const env = { VERCEL: '1', AYU_PREVIEW_ORIGIN: 'https://ayumitra-care.vercel.app' };
  for (const host of ['ayumitra-care.vercel.app', 'ayumitra-branch-example.vercel.app']) {
    assert.equal(
      previewRequestOrigin({ headers: { host, origin: 'https://' + host } }, env),
      'https://' + host,
    );
    assert.equal(previewRequestOrigin({ headers: { host } }, env), 'https://' + host);
  }
  assert.throws(
    () =>
      previewRequestOrigin(
        { headers: { host: 'ayumitra-care.vercel.app', origin: 'https://other.vercel.app' } },
        env,
      ),
    /same-origin/,
  );
  assert.throws(
    () =>
      previewRequestOrigin(
        {
          headers: {
            host: 'ayumitra-care.vercel.app',
            origin: env.AYU_PREVIEW_ORIGIN,
            'sec-fetch-site': 'cross-site',
          },
        },
        env,
      ),
    /same-origin/,
  );
  assert.throws(
    () =>
      previewRequestOrigin(
        { headers: { host: 'attacker.example', origin: 'https://attacker.example' } },
        env,
      ),
    /same-origin/,
  );
  assert.throws(
    () => previewRequestOrigin({ headers: { host: 'invalid/host' } }, env),
    /same-origin/,
  );
  assert.equal(
    previewRequestOrigin(
      { headers: { host: 'localhost:5178', origin: 'http://localhost:5178' } },
      {},
    ),
    'http://localhost:5178',
  );
});
