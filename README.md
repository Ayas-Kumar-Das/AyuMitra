# AyuMitra

AyuMitra is a multilingual health-assistance project for people in India. **AyuTann** covers physical health, including symptoms and medicines. **AyuMann** focuses on emotional support, relationships and mental well-being.

The **frontend** is the React website you see. The **backend** is the Node.js program that handles accounts, sessions, safety checks, model connections and document searches.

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
- Development voice supports recording, transcription and playback when compatible engines are available. Full live voice and interactive clinical assessments remain incomplete. [Speech testing](docs/testing/SPEECH_TESTING.md)

Neon provides the configured PostgreSQL and identity connections for the signed-in application. Anonymous development uses temporary sessions and a separate local SQLite knowledge index.

## Find files and run checks

- Start with [the shared chat files](frontend/src/features/chat) for browser conversation controls, [conversation handling](backend/src/conversations) for assistant behavior, and [knowledge search](backend/src/knowledge) for local document retrieval. [Account services](backend/src/accounts) contain sign-in verification, profile storage and Neon connections.
- [Folder map](docs/PROJECT_FOLDER_MAP.md) · [File guide](docs/PROJECT_FILE_GUIDE.md) · [Glossary](docs/TECHNICAL_TERMS_EXPLAINED.md)
- [How a conversation works](docs/HOW_AYUMITRA_WORKS.md) · [Frontend guide](frontend/README.md) · [Backend guide](backend/README.md) · [Development standards](AGENTS.md)

From the root, run `npm --prefix backend test`, `npm --prefix frontend run build`, and `npm --prefix frontend test`. The browser tests use a local fixture. With Chrome installed, set `$env:AYU_TEST_CHROME = 'chrome'` before the browser tests if Playwright's bundled browser is unavailable.

## Public Vercel preview

The repository includes an explicit, text-only public preview boundary, signed cold-start chat continuity and a browser-local profile experience without Neon Auth. Run `npm install --include=dev` then `npm run build:preview`. Configure server secrets and Free-provider gates before deployment. See [deployment instructions and limitations](docs/PUBLIC_PREVIEW_DEPLOYMENT.md). The preview uses reviewed lexical notes; it excludes the local clinical SQLite corpus and speech services.
