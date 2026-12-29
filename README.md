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
- The public preview uses Neon PostgreSQL hybrid vector and full-text search over 3,427 embedded clinical passages across 90 document records from WHO, ICMR, NHM, CDC and NHS, verified through live status. Local offline development can also use the SQLite knowledge index. [Dataset guide](backend/DATASETS_README.md) · [Knowledge search](backend/RAG_IMPLEMENTATION.md)
- Local development and the public preview support Sarvam regional voice and microphone dictation, with selectable Gemini Live and gated Groq/Gemini fallback when configured. Interactive clinical assessments remain incomplete. [Voice and dictation walkthrough](docs/JUDGE_WALKTHROUGH.md#6-how-do-gemini-live-voice-and-dictation-work)

Neon provides the configured PostgreSQL and identity connections for the signed-in application. Anonymous development uses temporary sessions and a separate local SQLite knowledge index.

## Find files and run checks

- Start with [the shared chat files](frontend/src/features/chat) for browser conversation controls, [conversation handling](backend/src/conversations) for assistant behavior, and [knowledge search](backend/src/knowledge) for local document retrieval. [Account services](backend/src/accounts) contain sign-in verification, profile storage and Neon connections.
- [Folder map](docs/PROJECT_FOLDER_MAP.md) · [File guide](docs/PROJECT_FILE_GUIDE.md) · [Glossary](docs/TECHNICAL_TERMS_EXPLAINED.md)
- [How a conversation works](docs/HOW_AYUMITRA_WORKS.md) · [Frontend guide](frontend/README.md) · [Backend guide](backend/README.md) · [Development standards](AGENTS.md)

From the root, run `npm --prefix backend test`, `npm --prefix frontend run build`, and `npm --prefix frontend test`. The browser tests use a local fixture. With Chrome installed, set `$env:AYU_TEST_CHROME = 'chrome'` before the browser tests if Playwright's bundled browser is unavailable.

## Public Vercel preview

The public preview uses signed recent chat history and keeps its local profile in the browser. Run `npm install --include=dev` then `npm run build:preview`. Configure server secrets and provider permissions before deployment. The preview can use Neon clinical search, Gemini Live and cloud dictation when configured, and ships without the local clinical SQLite file. [Deployment instructions](docs/PUBLIC_PREVIEW_DEPLOYMENT.md)

## Run with Docker Compose

On a Linux machine with Docker Compose v2, run `docker compose up --build` from the repository root, then open http://localhost:3000. A plain `docker compose up` also builds images on the first run. The frontend forwards API requests to the backend over the Compose network. No .env file, database, or API key is required to render the landing screen. Browser voice requires microphone permission and browser support.

The keyless screen shows “API key not set — running in local demo mode”. External answers require provider keys and explicit free-tier/processing gates; the app never fabricates a medical response in their absence. Existing browser dictation, editable transcripts, send controls and supported spoken playback remain available according to browser/provider capabilities.

Optional setup: copy .env.example to .env, fill module-specific Gemini/Groq keys, and enable only the relevant confirmed-free and hosted-input gates in docker-compose.yml's forwarded list. Do not place backend secrets in VITE_ variables. `docker compose down` stops the containers. The generated container session secret lasts for the lifetime of the backend process; restarts invalidate temporary sessions.

The container entrypoint is backend/src/container-server.js. Existing Vercel routes and build/start scripts are preserved. Container syntax and keyless startup were checked locally without Docker; an actual Linux image build remains an evaluator-side check.


## Environment Variables & API Keys

All keys are optional for a cold start with `docker compose up`. The landing screen works without a `.env` file. Set credentials only for the integrations you enable, and keep secrets out of `VITE_` variables. Compose forwards the variables declared in `docker-compose.yml`.

| Group | Purpose | Variables |
| --- | --- | --- |
| Core AI / LLM Keys | Gemini and Groq credentials | `GEMINI_API_KEY`, `GEMINI_API_KEY_MANN`, `GEMINI_API_KEY_TANN`, `GROQ_API_KEY`, `GROQ_API_KEY_MANN`, `GROQ_API_KEY_TANN` |
| Core AI / LLM Keys | Model selection and provider gates | `AYUMANN_LLM_MODEL`, `AYUMANN_LLM_PROVIDER`, `AYUTANN_LLM_MODEL`, `AYUTANN_LLM_PROVIDER`, `AYU_DEV_LLM_PROVIDER`, `AYU_DEV_GOOGLE_SYNTHETIC`, `AYU_DEV_REMOTE_USE_CONFIRMED`, `AYU_LOCAL_LLM_MODEL`, `AYU_LOCAL_LLM_PORT`, `GEMINI_FREE_TIER_CONFIRMED`, `GEMINI_MODEL`, `GROQ_FREE_TIER_CONFIRMED` |
| Voice / Speech Keys | Sarvam credentials, models and provider selection | `VOICE_PROVIDER`, `SARVAM_API_KEY`, `SARVAM_STT_MODEL`, `SARVAM_TTS_MODEL`, `STT_PROVIDER`, `STT_MODEL`, `TTS_PROVIDER` |
| Voice / Speech Keys | Live voice, local speech and voice testing | `AYU_DEV_ENABLE_VOICE`, `AYU_DEV_GEMINI_LIVE`, `AYU_DEV_STT_PROVIDER`, `AYU_LOCAL_TTS_MODULE`, `EDGE_TTS_PERMISSION_CONFIRMED`, `EDGE_TTS_PYTHON`, `GEMINI_LIVE_MODEL`, `SPEECH_TEST_MODE`, `SPEECH_TEST_TOKEN` |
| Database / RAG & Catalog | Database connections and account authentication | `DATABASE_URL`, `DATABASE_URL_UNPOOLED`, `AYU_LOCAL_MEDICINE_DATABASE_URL`, `NEON_AUTH_AUDIENCE`, `NEON_AUTH_ISSUER` |
| Database / RAG & Catalog | Retrieval, embeddings and catalog access | `AYU_DEV_KNOWLEDGE_VECTORS`, `AYU_EMBED_BATCH_DELAY_MS`, `AYU_EMBED_DAILY_CHARS`, `AYU_EMBED_RPD`, `AYU_MANN_HF_ENABLED`, `AYU_PREVIEW_CATALOG_ENABLED`, `AYU_PREVIEW_RAG_ENABLED`, `HF_TOKEN`, `ICD11_CLIENT_ID`, `ICD11_CLIENT_SECRET` |
| Runtime / Limits | Requests, model budgets and deadlines | `AYU_MAX_CONTEXT_BYTES`, `AYU_MAX_OUTPUT_TOKENS`, `AYU_MODEL_RETRIES`, `AYU_MODEL_RPD`, `AYU_MODEL_RPM`, `AYU_MODEL_TIMEOUT_MS` |
| Runtime / Limits | Server, preview and feature settings | `AYU_ALLOW_HOSTED_PROFILE_CONTEXT`, `AYU_ALLOW_HOSTED_USER_INPUT`, `AYU_LOCAL_CONVERSATION`, `AYU_PREVIEW_DEMO`, `AYU_PREVIEW_ORIGIN`, `AYU_PREVIEW_SESSION_SECRET`, `MENTAL_HEALTH_ASSESSMENTS_ENABLED`, `NODE_ENV`, `PORT`, `VERCEL` |
| Runtime / Limits | Development and verification tooling | `AYU_ACCEPTANCE_URL`, `AYU_CAPTURE_URL`, `AYU_PYTHON`, `AYU_TEST_CHROME`, `AYU_VERIFY_PORT` |
| Frontend Build Flags | Browser modes, auth, proxy and fonts | `VITE_AYU_CONTAINER_DEMO`, `VITE_AYU_LOCAL_CONVERSATION`, `VITE_AYU_PREVIEW_DEMO`, `VITE_NEON_AUTH_URL`, `AYU_BACKEND_URL`, `AYU_LICENSED_WEBFONT` |

## Select the speech provider

Set server-side `VOICE_PROVIDER=sarvam` and `SARVAM_API_KEY` to use Saaras v4 dictation and Bulbul v4 Flash playback for both assistants. The default model IDs are `saaras:v4` and `bulbul:v4-flash`; the four template variables appear in both environment examples. No browser bundle receives the subscription key. This uses native Node fetch, so no Sarvam SDK or Python installation is required.

- `sarvam`: use Sarvam when its key is set; without it, use the existing gated Groq/Gemini transcription adapters. Recoverable Sarvam transcription outages can also use those adapters.
- `groq`: select Groq dictation with the existing per-assistant keys and free-tier confirmation. Existing Gemini error recovery remains gated.
- `gemini`: select Gemini dictation and permit existing Gemini Live sessions under their original configuration gates.
- `auto` (also the behavior when unset): prefer Sarvam when configured; otherwise retain the existing Groq/Gemini language-aware routing. With no keys, cloud dictation is unavailable and the UI offers browser speech where supported. Explicit Groq/Gemini choices never silently select Sarvam.

Preview routes are `POST /api/preview/ayu/speech/transcribe?module=tann|mann&language=auto|en|hi|od|bn|ta|te` (bounded WAV/WebM/MP4/Ogg; compressed input uses Sarvam) and `POST /api/preview/ayu/speech/synthesize` (JSON with `module`, `text`, `locale`, `voice`). Both require the existing preview and external-speech consent headers and use existing request limits. Playback keeps the full text card but sends at most 600 cleaned characters, ending at the last complete sentence when available; unpunctuated long text ends at a word boundary with an ellipsis. Sarvam playback returns MP3 (audio/mpeg). Odia and Malayalam explicitly route to bulbul:v3 with priya/shubh voices, while Hindi uses bulbul:v4-flash. Other v4 languages may retry a rejected persona once on the same model; quota/auth failures do not trigger compatibility retries. Browser playback remains the fallback when cloud playback fails.

Local development also retains `AYU_DEV_ENABLE_VOICE=true` and the loopback speech authorization checks. Set the four Sarvam variables in Vercel's server environment to activate it there; copying the template does not configure a live account. Compose remains keyless by default and unchanged: to opt into Sarvam in a container, explicitly forward those variables using a Compose override or `docker compose run --service-ports -e SARVAM_API_KEY -e VOICE_PROVIDER backend` with the variables already set in the host environment.

Sarvam tests use mocked requests and browser audio; no real speaker quality, accent accuracy or latency is claimed. Credits are account-dependent: a 600-character cap reduces usage but does not guarantee 85–100 exchanges, free service or a fixed cost. No billing or plan settings are changed.

Official request and speaker references: [Saaras STT](https://docs.sarvam.ai/api-reference/speech-to-text/transcribe), [Bulbul TTS](https://docs.sarvam.ai/api-reference/text-to-speech/convert), and [documentation index](https://docs.sarvam.ai/llms.txt).


### Regional speech and conversational replies

Sarvam transcription accepts English, Hindi, Odia, Bengali, Tamil, Telugu, Marathi, Gujarati, Kannada, Malayalam and Punjabi speech tags. Responses retain the existing `text`/`language` fields and also expose `transcript`/`languageCode`. Voice calls carry the detected tag into the next chat turn when language is automatic; an explicit language choice wins. Gemini receives the native-script-normalized transcript when conversion succeeds, plus the validated speech tag. AyuTann adds recognized English clinical concepts to the retrieval query while the existing gated rewriter and multilingual vectors continue to support search. This does not add new MedlinePlus/NHS/ICD-11 documents or fabricate evidence; citations still depend on the indexed library and its existing provenance rules. Unknown idioms and accent accuracy still need real-speaker evaluation.

Tap to Speak uses the turn-based Sarvam recording → existing Gemini/RAG text turn → Bulbul playback loop when Sarvam is selected. Gemini Live remains unchanged when selected. Dictate only fills the editable draft and never submits a chat turn or starts TTS; a validated language hint may accompany a later manual send, and editing the draft clears that hint. Full answers remain visible while Sarvam reads at most 600 characters.

Bulbul v4 personas distinguish AyuTann’s calm medical explanation (language-specific native persona, pace 0.94, pitch -0.02) from AyuMann’s conversational style (language-specific persona, pace 1.02, pitch 0.02). Gender preference still applies. Tone prompts require fresh, plain-language replies rather than repeating examples or catchphrases. These are prompt and routing safeguards, not a claim of clinically validated accent recognition or emotional understanding.

Sarvam playback requests MP3 with language-specific v4 catalog personas and can retry a rejected persona once for eligible v4 languages with `simran_en_customer`. Odia now tries Bulbul v4-flash first (Sarvam documents Odia support for any v4 persona) with a Hindi conversational persona, falling back to v3 priya/shubh if rejected; Malayalam stays on v3. Playback enables Sarvam preprocessing so numbers and dates are read naturally. Native-speaker listening checks are still needed. Unsupported output locales map to English. Speech-tagged replies request native Indic script while retaining English code-mixed words. Public clinical retrieval continues to use the existing verified library; this update adds no new external clinical datasets.

Browser capture continues to produce validated PCM WAV across providers. Sarvam routes also accept bounded, mono WebM/MP4/Ogg recordings with server-verified duration and matching multipart MIME/filename; compressed clips are not forwarded to legacy WAV-only adapters. The existing 600ms/speech-level guard prevents short or silent captures from reaching paid transcription. Tap to Speak unlocks a reusable playback element; blocked autoplay exposes Play Reply.

Romanized Indic speech is converted through Sarvam transliteration before synthesis when Latin letters predominate. That optional call has a 2.5-second cap and falls back to the original safe text on failure. Native-script text skips conversion; converted text is cleaned, bounded and safety-checked again. Detected Indic speech tags select native-script reply instructions for both assistants, while ordinary text-chat transliteration preferences remain available.

There is no reply-language setting. Each reply follows the message it answers: Hindi, Hinglish or Odia typed in English letters gets a reply in English letters (`hi-Latn`, `od-Latn`), native script gets native script, and clear English switches back to English. Voice turns carry a speech tag such as `od-IN`, so spoken replies and transcripts use the language’s own script, written to sound spoken. Saved profile or account language values are ignored for replies.
