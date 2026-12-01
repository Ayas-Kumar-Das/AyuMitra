import { getVisionClassifierStatus } from './vision/local-vision-classifier.js';
// Starts the web API and selects the request handlers for the configured server mode.
// This is the entry point for both AyuTann and AyuMann.

import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { searchMedicines } from './health-reference/medicine-search.js';
import { getDatabase } from './accounts/neon-services.js';
import { createAyuApi } from './routes/account-and-chat-api.js';
import { ApiError } from './routes/api-error.js';
import { createStore } from './accounts/account-store.js';
import { createVoiceLive } from './routes/voice-live.js';
import { medicineGenerics } from './medicines/medicine-generics.js';
import { handleMedicineGenericRoute, medicineGenericPaths } from './routes/medicine-generic-routes.js';
import { createSpeechApi } from './speech/speech-test-api.js';

const host = '127.0.0.1';
const port = Number(process.env.PORT ?? 3001);
const maxSearchLength = 100;
const localRequested =
  process.argv.includes('--local-conversation') ||
  process.env.AYU_LOCAL_CONVERSATION === 'true';
if (
  localRequested &&
  (!process.argv.includes('--local-conversation') ||
    process.env.AYU_LOCAL_CONVERSATION !== 'true' ||
    process.env.NODE_ENV === 'production' ||
    process.env.DATABASE_URL ||
    process.env.DATABASE_URL_UNPOOLED ||
    process.argv.includes('--local-data'))
) {
  throw new Error(
    'Local conversation requires its dedicated loopback launch and an environment without a database URL.',
  );
}
const local = localRequested
  ? (await import('./development/temporary-chat-api.js')).createLocalApi()
  : null;

if (!Number.isInteger(port) || port < 1 || port > 65535) {
  throw new Error('PORT must be an integer between 1 and 65535.');
}

let localDatabase;
if (process.argv.includes('--local-data')) {
  const { PGlite } = await import('@electric-sql/pglite');
  localDatabase = new PGlite();
  await localDatabase.exec(
    await readFile(new URL('../migrations/001_ayu.sql', import.meta.url), 'utf8'),
  );
}
const query = localDatabase
  ? async (statement, args) => (await localDatabase.query(statement, args)).rows
  : (statement, args) => getDatabase().query(statement, args);
const store = createStore(query);
const ayu = createAyuApi({
  store,
  generate: async () => {
    throw new ApiError(
      503,
      'generation_disabled',
      'Live conversation generation is unavailable. Use synthetic development cases for model testing.',
    );
  },
});
const voiceLive = local && createVoiceLive({ retrieve: local.liveEvidence });
const speech = createSpeechApi({ enabled: process.argv.includes('--speech-test') });
const server = createServer(
  { requestTimeout: 30_000, headersTimeout: 10_000 },
  async (request, response) => {
    const pathname = request.url?.split('?', 1)[0];

    response.setHeader('Content-Type', 'application/json; charset=utf-8');

    if (pathname?.startsWith('/api/voice/live-') && voiceLive) {
      await voiceLive.handle(request, response);
      return;
    }

    if (pathname?.startsWith('/api/dev/ayu/')) {
      if (local) await local.handle(request, response);
      else
        response
          .writeHead(404)
          .end(
            JSON.stringify({ error: { code: 'not_found', message: 'Route not found.' } }),
          );
      return;
    }

    if (pathname?.startsWith('/api/dev/speech/')) {
      await speech(request, response);
      return;
    }
    if (pathname?.startsWith('/api/v1/')) {
      if (local && pathname !== '/api/v1/emergency-guidance') {
        response.writeHead(401).end(
          JSON.stringify({
            error: {
              code: 'unauthenticated',
              message: 'Account data is unavailable in local conversation mode.',
            },
          }),
        );
        return;
      }
      await ayu.handle(request, response);
      return;
    }

    if (pathname === '/health') {
      if (request.method === 'GET') {
        response.end(
          JSON.stringify({ status: 'ok', vision: await getVisionClassifierStatus() }),
        );
        return;
      }

      response.writeHead(405, { Allow: 'GET' });
      response.end(JSON.stringify({ error: 'Method not allowed' }));
      return;
    }

    // Generic-first medicine search (suggestions, one medicine, home-screen list).
    if (medicineGenericPaths.includes(pathname)) {
      if (request.method !== 'GET') {
        response.writeHead(405, { Allow: 'GET' });
        response.end(JSON.stringify({ error: 'Method not allowed' }));
        return;
      }
      try {
        const body = await handleMedicineGenericRoute(
          new URL(request.url, 'http://localhost'),
          medicineGenerics(),
        );
        response.end(JSON.stringify(body));
      } catch (error) {
        response.writeHead(error.status ?? 503);
        response.end(
          JSON.stringify({
            error: error.status ? error.message : 'Medicine search is temporarily unavailable.',
          }),
        );
      }
      return;
    }

    if (pathname === '/api/medicines/search') {
      if (request.method !== 'GET') {
        response.writeHead(405, { Allow: 'GET' });
        response.end(JSON.stringify({ error: 'Method not allowed' }));
        return;
      }

      const terms = new URLSearchParams(request.url.slice(pathname.length + 1)).getAll(
        'q',
      );
      const prefix = terms[0]?.trim();
      if (
        terms.length !== 1 ||
        !prefix ||
        prefix.length > maxSearchLength ||
        /[\p{Cc}\uFFFD]/u.test(prefix)
      ) {
        response.writeHead(400);
        response.end(
          JSON.stringify({
            error: `Provide one search term (q) of 1 to ${maxSearchLength} characters.`,
          }),
        );
        return;
      }

      let results;
      try {
        results = await searchMedicines(prefix);
      } catch (error) {
        console.error(
          'Medicine search unavailable:',
          error.message === 'catalog_not_configured'
            ? 'missing_catalog_connection'
            : typeof error.code === 'string' && /^[A-Z0-9]{5}$/.test(error.code)
              ? error.code
              : 'connection_or_query_failed',
        );
        response.writeHead(503);
        response.end(
          JSON.stringify({ error: 'Medicine search is temporarily unavailable.' }),
        );
        return;
      }

      response.end(
        JSON.stringify({
          results,
          didYouMean: results.didYouMean,
          source: 'Patient medicine guides · NHS / MedlinePlus / official labels',
        }),
      );
      return;
    }

    response.writeHead(404);
    response.end(JSON.stringify({ error: 'Not found' }));
  },
);

server.listen(port, host, () => {
  console.log(`AyuMitra backend listening at http://${host}:${port}`);
});
server.on('close', () => {
  local?.close();
  ayu.close();
  localDatabase?.close().catch(() => {});
});
