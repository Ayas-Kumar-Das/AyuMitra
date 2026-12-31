# Project folder map

```text
AyuMitra/
  .agents/
    plugins/
      mattpocock-skills/    Local Matt Pocock marketplace source and engineering skills
  frontend/
    src/
      app/                 Main application and preferences
      landing/             AyuTann and AyuMann landing scenes
      components/          Shared controls and dialog shell
      features/
        chat/              Conversation window and draft/session controls
        profile/           Profile, family and approved memory screens
        speech/            Recording/playback controls, split composer, local circular SVG stage and voice recovery boundary
      services/            Browser connections to backend APIs
      assets/              Website artwork and fonts
      styles/              Single Tailwind entry, base/theme foundation, component recipes and scoped scene effects
    source-assets/         Original supplied font archive
    scripts/               Manual browser layout and screenshot checks
    .reference/            Design reference material and screenshot output
    tests/                 Browser tests and local API fixture
  backend/
    src/
      ai/                  Provider connections, model selection and fallback
      accounts/            Sign-in verification, account records and Neon services
      conversations/       Assistant instructions, session history and safety checks
      development/         Anonymous development chat and model selection
      health-reference/    Medicine and ICD-11 lookup
      knowledge/           Hybrid semantic/keyword retrieval, embedding preparation, SQLite and native Node PDF reads
      routes/              Signed-in API routing, request checks and error responses
      speech/              Speech API and provider adapters
      scripts/             Dataset, model and conversation commands
    datasets/
      local-reference/     Reviewed source list and reference notes
      medical-knowledge/   Clinical sources and review catalogs
      mental-health/       AyuMann datasets and assessment tools
      physical-health/     AyuTann datasets and medicine sources
    migrations/            Database change history
    test/                  Backend test suite
  docs/
    backend/               API, architecture, privacy and safety guides
    testing/               Local conversation and speech guides
  scripts/                 Combined app launcher
```

Raw datasets preserve source files. Processed folders hold manifests, license notes, validation reports and other prepared records. Existing source paths are relative to the backend. The knowledge index lives in `backend/.ayu-knowledge.sqlite`. [Dataset guide](../backend/DATASETS_README.md)

Both assistants use the shared landing scene and chat controls. The selected assistant controls the scene artwork and which instructions and references the backend can use. AyuTann's medicine screen is separate.

Frontend styling enters through `src/styles/tailwind.css`. Ordinary UI uses React utility classes and shared Tailwind component recipes; `navigation.css` owns header/menu recipes and `landing-scene.css` preserves the cinematic composition. The removed `app.css` and `hero.css` are no longer imported. [Migration and fresh visual verification](../frontend/TAILWIND_MIGRATION.md)

[Project file guide](PROJECT_FILE_GUIDE.md) · [Start here](../README.md)

The chat presentation folder also contains `frontend/src/features/chat/ReplyText.tsx`, which owns the optional completed-response reveal.

`frontend/src/components/animate-ui/icons/AnimatedIcons.tsx` owns internal SVG path motion for upload, send, microphone, waveform, image, document and sidebar controls.


`frontend/src/features/info/AboutBook.tsx` presents the product story with page buttons, arrow-key navigation, swipe turns and reduced-motion support. The supplied logo is served from `frontend/public/ayumitra-logo.png` and framed using its transparent margins.

`backend/src/health-reference/medicine-information.js` is a legacy three-ingredient helper retained for compatibility; the active patient guide service is `backend/src/medicines/medicine-guides.js`.


The interactive About book uses scoped paper and spine styles in `frontend/src/styles/book.css`. The prior implementation is retained in `frontend/src/features/info/AboutBookClassic.tsx`. Voice mode uses silence detection in `frontend/src/features/speech/recording.ts` to send speech and resume listening after playback; compact dictation still returns text for review.

Current artwork mapping: `frontend/public/assets/rings-blue.png` and `rings-brown.png` hold the replacement ring artwork; `frontend/src/landing/sceneArtwork.ts` maps them to the existing masculine/feminine figures. `frontend/tests/startup.spec.ts` verifies delayed local readiness and recovery.

Official registry icon sources live under `frontend/src/components/animate-ui/icons/`; `frontend/components.json` records registry and aliases. These lowercase source names are required by the requested Animate UI registry imports.


Patient medicine guides (21 November 2026): `backend/src/medicines/household-guides.js` holds the offline ingredient/combination guides and exact aliases, extended by indian-household-guides.js. `backend/src/medicines/medicine-guides.js` owns cache storage, silent name resolution and local medication-context matching; `backend/src/scripts/prepare-medicine-guides.js` prepares caches and optional existing CSV aliases. `backend/migrations/002_medicine_guides.sql` defines the optional PostgreSQL cache. The existing `backend/src/health-reference/medicine-search.js` and `frontend/src/features/medicines/MedicinesPage.tsx` routes remain in place. Verification is in `backend/test/medicine-guides.test.js` and `frontend/tests/medicine-guides.spec.ts`. See [medicine guide architecture](../backend/MEDICINE_GUIDES.md) for completed work, deployment requirements and limitations.


Medicine expansion: `backend/src/medicines/indian-household-guides.js` extends exact Indian aliases and ingredient education; `backend/src/medicines/simplify-drug-label.js` performs gated public-label simplification through the existing gateway. `frontend/src/features/MedicineGuideCards.tsx` owns complete four-card reading and compact expandable sections. `frontend/src/hooks/usePopoverDismiss.ts` handles document-level outside/Escape dismissal; `frontend/src/styles/medicine-guides.css` contains the scoped no-scroll reader layout. The existing MedicinesPage path and public routes are preserved. See [medicine guide architecture](../backend/MEDICINE_GUIDES.md).


Full Indian medicine bridge: `backend/src/medicines/indian-medicine-catalog.js` owns read-only catalog SQL and the public brand-word dictionary; `medicine-formulation.js` explains label strengths/forms and conservative handling categories; `patient-medicine-search.js` joins catalog compositions to guides and supplies asynchronous Tann medication context. `frontend/src/features/MedicineExplore.tsx` owns the curated four-topic starting view; the existing MedicinesPage and MedicineGuideCards provide transitions, badges and official links. `backend/test/indian-medicine-catalog.test.js` exercises SQL, composition integrity and context privacy. No files/routes were moved. See [current medicine architecture](../backend/MEDICINE_GUIDES.md).


Medicine grouping: `backend/src/medicines/medicine-search-groups.js` owns punctuation search keys, exact composition/strength/form group keys and readable brand stems. The catalog service supplies ranked candidates and matching brand examples without changing Neon; the patient service returns at most six grouped guides. `frontend/src/features/MedicineGuideCards.tsx` now shows complete concise content without page controls; the existing MedicinesPage renders composition subtitles and brand pills. Paths/routes remain unchanged. [Current behavior and evidence](../backend/MEDICINE_GUIDES.md).


Medicine ingredient grouping refinement: `medicine-search-groups.js` now groups active ingredient sets across strengths, strips missing-strength tags and retains exact formulations as metadata. `patient-medicine-search.js` distinguishes ingredient prefixes from explicit brands and trailing-separator hints. `frontend/src/styles/medicine-guides.css` bounds the dropdown and insets the Medicines-only logo; Header supplies the existing route to those scoped rules. `frontend/tests/medicine-guides.spec.ts` verifies six-option scrolling, 5px scrollbar styling and logo bounds. Existing paths and routes are unchanged. [Final verification](../backend/MEDICINE_GUIDES.md).

## Local test profile additions

```text
backend/src/conversations/user-profile-context.js
backend/test/user-profile-context.test.js
frontend/src/features/profile/LocalProfile.tsx
frontend/src/features/profile/local-profile-store.ts
frontend/src/styles/local-profile.css
frontend/tests/local-profile.spec.ts
docs/LOCAL_PROFILE_TESTING.md
```

These extend the existing profile and temporary conversation folders; no existing files or database paths were moved.

Local profile workspace implementation: `frontend/src/features/profile/ProfileDashboard.tsx`, shared inputs in `HealthFields.tsx`, models/storage in `local-profile-store.ts`, exports in `health-export.ts`. `LocalProfile.tsx` retains sign-in and onboarding and re-exports the dashboard. `InfoDialogs.tsx` handles Terms, Privacy and FAQ views; footer actions in `Hero.tsx` open those views through `App.tsx`.

## Public preview boundary

`api/` contains the Vercel catch-all. `backend/src/preview/` contains signed stateless preview sessions and the public text-only API. Shared response validation lives in `backend/src/conversations/reply-validation.js`; localhost development routing remains in `backend/src/development/`. `scripts/build-preview.js` builds the existing frontend in explicit public preview mode. See [deployment instructions](PUBLIC_PREVIEW_DEPLOYMENT.md).

The preview folder also owns `preview-request-origin.js`, keeping production/branch origin validation together. Local workspace startup remains in `scripts/dev-ayu.js`; its hoisted-dependency regression fixture is in `backend/test/local-launcher.test.js`.

`.github/workflows/preview-smoke.yml` runs the public route verification script on manual dispatch; it does not deploy or receive provider credentials.

Browser speech adapters live in `frontend/src/services/browserSpeech.ts`; browser stage behavior lives beside the local adapter in `frontend/src/features/speech/BrowserConversationVoice.tsx`. No server speech provider is enabled by this client fallback.

`backend/src/knowledge/` now includes shared clinical search rules, offline sync/export helpers and the serverless Neon reader. The additive schema remains in `backend/migrations/`; the CLI remains in `backend/src/scripts/`. Raw data and the persistent SQLite path are unchanged. `scripts/verify-live-knowledge.js` checks the deployed citation path.

Transient attachment boundaries: `frontend/src/features/chat/chat-attachments.ts` handles browser extraction; `backend/src/ai/chat-attachments.js` handles validation; Gemini formatting remains under `backend/src/ai/providers/`. Preview continuity stays with the existing temporary chat client and signed preview API. `frontend/src/components/CleanTooltip.tsx` owns the reusable tooltip and top-layer renderer. Custom button artwork and the new favicon live in `frontend/public/`.


Sarvam's optional voice layer lives beside the existing adapters in `backend/src/speech/`: `sarvam-stt.js`, `sarvam-tts.js`, and `voice-provider.js`. Regression coverage is in `backend/test/sarvam-speech.test.js`; the existing frontend speech test covers cloud playback and browser recovery. No existing provider files were moved or removed.


Regional speech/language definitions live in `backend/src/conversations/regional-languages.js`; speech adapters and conversation validation share them. No provider files, routes or persistent datasets were moved.

- `backend/src/speech/recorded-audio.js`: checks bounded WAV/WebM/MP4/Ogg recordings before Sarvam transcription; legacy providers still require validated PCM WAV.

## Patient catalog additions

- `backend/src/medicines/plain-medicine-language.js`: shared patient wording and ingredient identity.
- `backend/src/medicines/medicine-import-data.js`: public dataset normalization and enrichment.
- `backend/migrations/006_patient_medicine_catalog.sql`: patient catalog replacement schema.
- `frontend/src/features/MedicineComparison.tsx`: up-to-three medicine ingredient comparison.
- `docs/MEDICINE_CATALOG_UPGRADE.md`: verified import provenance and safety limits.

## Code layout after the December 2026 clean-up

- `frontend/src/features/` holds one folder per area: `auth/` (sign-in dialog), `chat/` (chat screen, with `messages/` for each exchange, the greeting and the in-flight reply, and `hooks/` for scroll-following and the phone keyboard), `developer/` (local knowledge test tool), `info/` (About book, Terms, Privacy, FAQ and urgent help), `medicines/` (Medicines page), `profile/` (profile screens and `profile-names.ts`), `speech/` and `voice/`.
- `frontend/src/styles/mobile.css` holds every phone rule; `frontend/src/components/MobileTabBar.tsx` is the phone tab bar.
- `backend/src/conversations/prompts/` holds the AyuTann and AyuMann instructions and the shared rules, one sentence per line; `language-detection.js` decides each reply's language.
- `backend/src/routes/reply-stream.js` streams chat replies for both the preview server (`preview/preview-api.js`) and the local development server (`development/temporary-chat-api.js`).
- `backend/src/speech/google-voice.js` speaks with feeling, with Gemini 4 Live as its backup; `backend/src/conversations/voice-marks.js` holds the hidden sound marks; `frontend/src/features/speech/stream-playback.ts` plays the voice as it arrives.
- `backend/src/preview/shared-rate-limit.js` keeps the request limit in Neon so it holds across Vercel instances.
- `.github/workflows/tests.yml` runs the backend tests, the frontend build and the browser tests on every push.

