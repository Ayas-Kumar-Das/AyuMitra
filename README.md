# AyuMitra

AyuMitra is a multilingual health-assistance project for people in India. **AyuTann** covers physical health, including symptoms and medicines. **AyuMann** focuses on emotional support, relationships and mental well-being.

The **frontend** is the React website you see. The **backend** is the Node.js program that handles accounts, sessions, safety checks, model connections and document searches.

**Presenting AyuMitra?** Start with the [Teacher & Judge Walkthrough](docs/JUDGE_WALKTHROUGH.md) for eight demo answers and the files and functions behind them.

## Start locally

Use Node.js 22.13 or later. On a fresh checkout, run `npm ci --prefix backend` and `npm ci --prefix frontend` to install the project's dependencies. Then, from the workspace root in PowerShell:

```powershell
npm run dev:ayu
```

Open the URL the launcher prints. It uses port 5176 when available. Development sessions are anonymous and temporary. With the existing confirmed Free configuration, allow external processing once to try harmless greetings, language switches, mock interview prompts, and the approved educational fixtures. [Local setup and testing](docs/testing/LOCAL_CONVERSATION_TESTING.md)

## What works today

- Both assistants have landing screens, chat controls and built-in safety checks. The website also has medicine search, account and profile screens.
- Local development can use a model on your computer. The hosted development chain uses Gemini 3.5 Flash Lite, Gemini 3.1 Flash Lite and Gemma 4 31B under its existing account, consent and synthetic-test gates. Ordinary signed-in model generation remains disabled. [Model configuration](backend/MODEL_CONFIGURATION.md)
- Document search uses SQLite to retrieve approved passages for eligible development turns. The local index includes selected excerpts on diabetes, child nutrition, infertility definitions, postnatal care, and anxiety, plus project-authored notes. Other collections support offline review, specific lookups or evaluation. [Dataset guide](backend/DATASETS_README.md) · [Knowledge search and verification](backend/RAG_IMPLEMENTATION.md)
- Local development and the public preview support Gemini Live voice and microphone dictation when the relevant providers are configured. Interactive clinical assessments remain incomplete. [Voice and dictation walkthrough](docs/JUDGE_WALKTHROUGH.md#6-how-do-gemini-live-voice-and-dictation-work)

Neon provides the configured PostgreSQL and identity connections for the signed-in application. Anonymous development uses temporary sessions and a separate local SQLite knowledge index.

## Find files and run checks

- Start with [the shared chat files](frontend/src/features/chat) for browser conversation controls, [conversation handling](backend/src/conversations) for assistant behavior, and [knowledge search](backend/src/knowledge) for local document retrieval. [Account services](backend/src/accounts) contain sign-in verification, profile storage and Neon connections.
- [Folder map](docs/PROJECT_FOLDER_MAP.md) · [File guide](docs/PROJECT_FILE_GUIDE.md) · [Glossary](docs/TECHNICAL_TERMS_EXPLAINED.md)
- [How a conversation works](docs/HOW_AYUMITRA_WORKS.md) · [Frontend guide](frontend/README.md) · [Backend guide](backend/README.md) · [Development standards](AGENTS.md)

From the root, run `npm --prefix backend test`, `npm --prefix frontend run build`, and `npm --prefix frontend test`. The browser tests use a local fixture. With Chrome installed, set `$env:AYU_TEST_CHROME = 'chrome'` before the browser tests if Playwright's bundled browser is unavailable.

## Public Vercel preview

The public preview uses signed recent chat history and keeps its local profile in the browser. Run `npm install --include=dev` then `npm run build:preview`. Configure server secrets and provider permissions before deployment. The preview can use Neon clinical search, Gemini Live and cloud dictation when configured, and ships without the local clinical SQLite file. [Deployment instructions](docs/PUBLIC_PREVIEW_DEPLOYMENT.md)

## Run with Docker Compose

On a Linux machine with Docker Compose v2, run `docker compose up --build` from the repository root, then open http://localhost:8080. A plain `docker compose up` also builds images on the first run. The frontend forwards API requests to the backend over the Compose network. No .env file, database, or API key is required to render the landing screen. Browser voice requires microphone permission and browser support.

The keyless screen shows “API key not set — running in local demo mode”. External answers require provider keys and explicit free-tier/processing gates; the app never fabricates a medical response in their absence. Existing browser dictation, editable transcripts, send controls and supported spoken playback remain available according to browser/provider capabilities.

Optional setup: copy .env.example to .env, fill module-specific Gemini/Groq keys, and enable only the relevant confirmed-free and hosted-input gates in docker-compose.yml's forwarded list. Do not place backend secrets in VITE_ variables. `docker compose down` stops the containers. The generated container session secret lasts for the lifetime of the backend process; restarts invalidate temporary sessions.

The container entrypoint is backend/src/container-server.js. Existing Vercel routes and build/start scripts are preserved. Container syntax and keyless startup were checked locally without Docker; an actual Linux image build remains an evaluator-side check.
