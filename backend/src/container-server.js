// Starts a same-origin container preview without requiring a database or API keys.
// No-key mode offers a clear setup message, never fabricated medical answers.
import { createServer } from 'node:http';
import { randomBytes } from 'node:crypto';
import { createPreviewApi } from './preview/preview-api.js';
const env = {
  ...process.env,
  AYU_PREVIEW_DEMO: 'true',
  AYU_PREVIEW_SESSION_SECRET:
    process.env.AYU_PREVIEW_SESSION_SECRET || randomBytes(32).toString('hex'),
};
const api = createPreviewApi({ env });
const server = createServer(async (request, response) => {
  try {
    await api.handle(request, response);
  } catch {
    if (!response.headersSent)
      response.writeHead(500, { 'Content-Type': 'application/json' });
    response.end(
      JSON.stringify({
        error: { code: 'container_request', message: 'Please try again.' },
      }),
    );
  }
});
server.listen(Number(env.PORT || 3002), '0.0.0.0');
process.on('SIGTERM', () =>
  server.close(() => {
    api.close();
    process.exit(0);
  }),
);
