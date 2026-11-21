# AyuMitra backend

Requires Node.js 22 or later. From this directory, run `npm start` or use `npm run dev` to restart the server when source files change.

`GET http://127.0.0.1:3001/health` returns `{"status":"ok"}`.

## Adding APIs

If `.env` is missing, copy `.env.example` to `.env` inside this directory. Add provider credentials to `.env` using provider-specific names. Keep placeholder names and safe defaults in `.env.example` for reference. The server loads `.env` and `.env.local` at startup, and `.gitignore` excludes local environment files.

When an integration is ready, read the provider configuration from `process.env` in the server-side integration code. The frontend can call an AyuMitra backend route for the integration and receive its result while credentials stay on the server.

## AI text generation

Use [Model configuration](MODEL_CONFIGURATION.md) for the AyuTann and AyuMann development gateway, account billing checks and synthetic smoke commands. The low-level text helper below remains available for existing callers.

Set `GROQ_MODEL` or `GEMINI_MODEL` in `backend/.env` to the exact model ID you pick for that provider. The API keys live in the same file. Restart the backend after editing it.

From server-side code in `src`, use the same function for either provider:

```js
import { generateText } from './ai/generate-text.js';

const text = await generateText({ provider: 'groq', prompt: 'Write a greeting.' });
```

Use `provider: 'gemini'` for Gemini. The main function is in `src/ai/generate-text.js`, and `src/ai/providers` holds each provider's request format.

## Neon

This backend is linked to the Neon `production` branch. The Ayu application migration was verified locally and should be applied only to an explicitly confirmed development branch. See [Architecture and migrations](../docs/backend/ARCHITECTURE.md).

Server-side code can import `getDatabase()` for pooled Postgres queries, `getAuthSettings()` for managed Auth endpoints, `getObjectStorage()` for S3 operations on the private `assets` bucket, and `getRealtime()` for sealing live queries after checking the user's session. These are in `src/accounts/neon-services.js`. Install dependencies with `npm ci` on a fresh checkout.

Run `npm test` for deterministic transport and HTTP tests backed by isolated local PostgreSQL. Use `npm run chat:dev` for the fixed synthetic conversation cases. The [API contracts](../docs/backend/API.md), [privacy controls](../docs/backend/MEMORY_AND_PRIVACY.md), and [safety limitations](../docs/backend/SAFETY_AND_LIMITATIONS.md) describe the scope of this release.

`npm run start:local` keeps account, profile and memory data in isolated in-memory PostgreSQL and still verifies Neon Auth tokens. App data disappears on restart in this mode. The existing medicine and WHO reference connections continue to use their configured services.

See [Local speech testing](../docs/testing/SPEECH_TESTING.md) for the development-only microphone, Whisper, and playback tools.

Run `npm run dev:ayu` from the workspace root for anonymous, temporary local chat and voice in the existing frontend. See [Local conversation testing](../docs/testing/LOCAL_CONVERSATION_TESTING.md).

See [Persistent knowledge retrieval](RAG_IMPLEMENTATION.md) for ingestion, source permissions, embeddings, and the developer panel.
