# Project file guide

Use VS Code search to find a filename here. Paths start at the project root. Shared files serve both assistants or the project as a whole.

## Agent engineering skills

The Matt Pocock collection is installed as `mattpocock-skills@mattpocock` version 1.3.2. Its local marketplace source is `.agents/plugins/mattpocock-skills/`, a Git checkout of [mattpocock/skills](https://github.com/mattpocock/skills) at revision `255351f0a1d3a3a1b6fcf87200c1110f5e8c5777`. This dedicated folder keeps upstream material together. Codex registers the marketplace and enables its installed copy at user scope, so it also applies to other projects.

| File or folder | What it does | Status |
|---|---|---|
| [Upstream README](../.agents/plugins/mattpocock-skills/README.md) | Describes the collection and its usage. | Installed |
| [Marketplace manifest](../.agents/plugins/mattpocock-skills/.claude-plugin/marketplace.json) | Names the marketplace and plugin for Codex installation. | Registered |
| [Skills](../.agents/plugins/mattpocock-skills/skills/) | Holds 39 skill instructions and supporting materials. | Installed |

The upstream per-repository `setup-matt-pocock-skills` questionnaire has not been run. It configures issue tracking, labels and document destinations when requested. Restart Codex or start a fresh session to load the installed plugin. To update this local source, run `git -C .agents/plugins/mattpocock-skills pull --ff-only`, then reinstall with `codex plugin add mattpocock-skills@mattpocock`.

For a live demo, see the [teacher and judge walkthrough](JUDGE_WALKTHROUGH.md) for spoken answers and the main functions to show.

## Frontend screens and shared controls

| File | What it does | Used by |
|---|---|---|
| [`frontend/src/main.tsx`](../frontend/src/main.tsx) | Mounts the React website. | Shared |
| [`frontend/src/vite-env.d.ts`](../frontend/src/vite-env.d.ts) | Declares development environment types. | Shared |
| [`frontend/src/app/App.tsx`](../frontend/src/app/App.tsx) | Connects assistant routes, preferences, chat, voice and profiles. | Shared |
| [`frontend/src/app/preferences.ts`](../frontend/src/app/preferences.ts) | Stores preferences and reads browser availability. | Shared |
| [`frontend/src/landing/Hero.tsx`](../frontend/src/landing/Hero.tsx) | Displays the two assistant landing scenes. | Shared |
| [`frontend/src/landing/useScene.ts`](../frontend/src/landing/useScene.ts) | Coordinates transitions between scenes. | Shared |
| [`frontend/src/landing/sceneArtwork.ts`](../frontend/src/landing/sceneArtwork.ts) | Specifies the artwork for each assistant. | Shared |
| [`frontend/src/components/Header.tsx`](../frontend/src/components/Header.tsx) | Shows shared navigation and account controls. | Shared |
| [`frontend/src/components/Modal.tsx`](../frontend/src/components/Modal.tsx) | Provides dialog structure and keyboard focus handling. | Shared |
| [`frontend/src/components/ActionFeedback.tsx`](../frontend/src/components/ActionFeedback.tsx) | Handles pending form work and displays success or error messages. | Shared |
| [`frontend/src/assets/mark.svg`](../frontend/src/assets/mark.svg) | Provides AyuMitra's site mark. | Shared |
| [`frontend/source-assets/fonts/The-Seasons-Font.zip`](../frontend/source-assets/fonts/The-Seasons-Font.zip) | Holds the original supplied archive for the heading font. | Shared |
| [`frontend/src/features/auth/AuthDialog.tsx`](../frontend/src/features/auth/AuthDialog.tsx) | Shows sign-in and sign-up controls. | Shared |
| [`frontend/src/features/chat/ChatDialog.tsx`](../frontend/src/features/chat/ChatDialog.tsx) | Shows messages, reply controls and sources. | Shared |
| [`frontend/src/features/chat/MessageSources.tsx`](../frontend/src/features/chat/MessageSources.tsx) | Accessible cited-only references inside AyuTann bubbles, with inline PDF page links. | AyuTann |
| [`frontend/src/features/chat/reply-references.ts`](../frontend/src/features/chat/reply-references.ts) | Selects cited IDs, removes internal markers before display/copy/playback, and validates reference links. | Shared |
| [`frontend/src/features/info/InfoDialogs.tsx`](../frontend/src/features/info/InfoDialogs.tsx) | Shows shared informational dialogs and settings. | Shared |
| [`frontend/src/features/developer/KnowledgeTest.tsx`](../frontend/src/features/developer/KnowledgeTest.tsx) | Shows local search and citation diagnostics. | Shared |
| [`frontend/src/features/medicines/MedicinesPage.tsx`](../frontend/src/features/medicines/MedicinesPage.tsx) | Shows medicine search and results. | AyuTann |
| [`frontend/src/features/chat/useConversation.ts`](../frontend/src/features/chat/useConversation.ts) | Tracks drafts, sessions and replies. It can open a saved device transcript immediately and use a fresh server session for new turns. | Shared |
| [`frontend/src/features/profile/ProfilePage.tsx`](../frontend/src/features/profile/ProfilePage.tsx) | Shows account and family settings. | Shared |
| [`frontend/src/features/profile/ProfileEditor.tsx`](../frontend/src/features/profile/ProfileEditor.tsx) | Collects profile and onboarding information. | Shared |
| [`frontend/src/features/profile/ApprovedMemory.tsx`](../frontend/src/features/profile/ApprovedMemory.tsx) | Displays and manages approved memory. | Shared |
| [`frontend/src/services/api.ts`](../frontend/src/services/api.ts) | Sends regular requests to the backend. | Shared |
| [`frontend/src/services/auth.ts`](../frontend/src/services/auth.ts) | Connects browser sign-in to managed identity. | Shared |
| [`frontend/src/services/temporaryChatClient.ts`](../frontend/src/services/temporaryChatClient.ts) | Connects anonymous chat to its local API. | Shared |
| [`frontend/src/styles/base.css`](../frontend/src/styles/base.css) | Defines overall website styles. | Shared |
| [`frontend/src/styles/tailwind.css`](../frontend/src/styles/tailwind.css) | Single Tailwind 4 entry, source scanning, theme and semantic tokens. | Shared |
| [`frontend/src/styles/components.css`](../frontend/src/styles/components.css) | Reusable Tailwind control recipes and contextual application layouts/states. | Shared |
| [`frontend/src/styles/navigation.css`](../frontend/src/styles/navigation.css) | Header and menu recipes; preserves the current transparent navigation. | Shared |
| [`frontend/src/styles/landing-scene.css`](../frontend/src/styles/landing-scene.css) | Original landing composition, scoped artwork effects and cinematic keyframes. | Shared |
| [`frontend/TAILWIND_MIGRATION.md`](../frontend/TAILWIND_MIGRATION.md) | Migration audit, recoverable checkpoint, visual comparisons and verification limits. | Shared |
| [`frontend/scripts/capture-style-baseline.mjs`](../frontend/scripts/capture-style-baseline.mjs) | Captures real components with synthetic data, screenshots and computed styles. | Shared |
| [`frontend/scripts/compare-style-captures.mjs`](../frontend/scripts/compare-style-captures.mjs) | Compares captured geometry and styles without relying on class names. | Shared |
| [`frontend/scripts/check-styling-runtime.mjs`](../frontend/scripts/check-styling-runtime.mjs) | Checks compiled production styles, assets, zoom equivalents and live motion. | Shared |
| [`frontend/tests/layout.spec.ts`](../frontend/tests/layout.spec.ts) | Protects transparent navigation, viewport bounds and compact menu keyboard access. | Shared |
| [`frontend/src/styles/supplied-font.css`](../frontend/src/styles/supplied-font.css) | Loads the supplied heading font. | Shared |
| [`frontend/src/styles/fallback-font.css`](../frontend/src/styles/fallback-font.css) | Defines fallback typography. | Shared |

## Voice

| File | What it does | Used by |
|---|---|---|
| [`frontend/src/features/speech/ConversationVoice.tsx`](../frontend/src/features/speech/ConversationVoice.tsx) | Connects recording and playback to the chat draft and reply. | Shared |
| [`frontend/src/features/speech/VoiceOrb.tsx`](../frontend/src/features/speech/VoiceOrb.tsx) | Passive orb-ui bars using the microphone level, conversation state and playback signal; also publishes activity and loudness to the AyuMann 3D figure. | Shared |
| [`frontend/src/features/avatar/avatar-signal.ts`](../frontend/src/features/avatar/avatar-signal.ts) | Small external store carrying voice activity, loudness and the reply gesture label from the chat to the landing figure. | AyuMann |
| [`frontend/src/features/avatar/AyuMannActor.tsx`](../frontend/src/features/avatar/AyuMannActor.tsx) | Lazy player for the AyuMann figure. Plays short silent videos from `frontend/public/models/figure/` (`male-*.mp4`, `female-*.mp4`, 1216×2000 at 20 fps). Each frame stacks the colour picture, its transparency and the same moment's open mouth; a small WebGL shader joins them, cross-fades clips and opens the mouth with `avatarSignal.volume()`. Idle/listen/think/calm loop; greet, explain, beat, open, reassure and nod play once and end in the resting pose. If WebGL or silent autoplay is unavailable the still picture stays. Lip movement follows loudness, not words. | AyuMann |
| [`frontend/src/features/avatar/figure-clips.json`](../frontend/src/features/avatar/figure-clips.json) | Where each clip's open-mouth strip belongs in the picture. Generated together with the videos by `work/3d-sources/clips/` (`plan2.py`, `set.sh`, `pack.py`, `encode.py`, `publish.py`); that folder is local and not in Git. The people were made in Humanoit; only rendered pictures are shipped, never the character models. | AyuMann |
| [`frontend/src/features/speech/microphone-level.ts`](../frontend/src/features/speech/microphone-level.ts) | Samples microphone amplitude for browser dictation and voice meters and releases the stream when disabled. | Shared |
| [`frontend/src/features/speech/VoiceStageBoundary.tsx`](../frontend/src/features/speech/VoiceStageBoundary.tsx) | Contains voice rendering/module failures and offers recovery without losing the conversation. | Shared |
| [`frontend/CHAT_AUDIT_FIXES.md`](../frontend/CHAT_AUDIT_FIXES.md) | Current audit fixes, browser evidence, frame sample, retrieval verification and practical limits. | Shared |
| [`frontend/tests/chat-polish.spec.ts`](../frontend/tests/chat-polish.spec.ts) | Tests morphing actions, tab-only thread restoration, split dictation/voice controls and stage state changes with synthetic data. | Shared |
| [`frontend/CHAT_POLISH.md`](../frontend/CHAT_POLISH.md) | Completed chat/PDF polish scope, verification results, screenshots and practical limits. | Shared |
| [`frontend/src/features/speech/SpeechTest.tsx`](../frontend/src/features/speech/SpeechTest.tsx) | Tests speech features independently. | Shared |
| [`frontend/src/features/speech/api.ts`](../frontend/src/features/speech/api.ts) | Makes development speech requests. | Shared |
| [`frontend/src/features/speech/recording.ts`](../frontend/src/features/speech/recording.ts) | Captures microphone audio and encodes WAV. | Shared |
| [`frontend/src/features/speech/playback.ts`](../frontend/src/features/speech/playback.ts) | Controls browser and audio-file playback. | Shared |
| [`frontend/src/features/speech/pcm-worklet.js`](../frontend/src/features/speech/pcm-worklet.js) | Supplies microphone samples to the recorder. | Shared |
| [`frontend/src/features/speech/speech.css`](../frontend/src/features/speech/speech.css) | Styles recording and playback feedback. | Shared |
| [`backend/src/speech/speech-test-api.js`](../backend/src/speech/speech-test-api.js) | Checks and routes development speech requests. | Shared |
| [`backend/src/speech/wav.js`](../backend/src/speech/wav.js) | Validates audio headers and measures duration. | Shared |
| [`backend/src/speech/groq-stt.js`](../backend/src/speech/groq-stt.js) | Transcribes approved test audio using Whisper. | Shared |
| [`backend/src/speech/edge-tts.js`](../backend/src/speech/edge-tts.js) | Starts the permission-gated speech worker. | Shared |
| [`backend/src/speech/local-language-tts.js`](../backend/src/speech/local-language-tts.js) | Runs an optional local eSpeak NG module for Hindi and Odia WAV output. | Shared |
| [`backend/src/speech/edge-speech-worker.py`](../backend/src/speech/edge-speech-worker.py) | Generates Edge test speech for the backend adapter. | Shared |
| [`backend/src/speech/windows-stt.js`](../backend/src/speech/windows-stt.js) | Connects to Windows speech recognition. | Shared |
| [`backend/src/speech/windows-speech.ps1`](../backend/src/speech/windows-speech.ps1) | Runs Windows speech recognition. | Shared |

## Backend requests, identity and models

| File | What it does | Used by |
|---|---|---|
| [`backend/src/server.js`](../backend/src/server.js) | Starts the API and selects the server mode. | Shared |
| [`backend/src/accounts/neon-services.js`](../backend/src/accounts/neon-services.js) | Creates server-side Neon service connections. | Shared |
| [`backend/src/health-reference/medicine-search.js`](../backend/src/health-reference/medicine-search.js) | Returns patient medicine guides through the existing search route. | AyuTann |
| [`backend/src/health-reference/icd11-search.js`](../backend/src/health-reference/icd11-search.js) | Handles WHO ICD-11 reference lookup. | Shared |
| [`backend/src/routes/account-and-chat-api.js`](../backend/src/routes/account-and-chat-api.js) | Handles authenticated API routes. | Shared |
| [`backend/src/accounts/verify-identity.js`](../backend/src/accounts/verify-identity.js) | Validates identity tokens. | Shared |
| [`backend/src/conversations/conversation-manager.js`](../backend/src/conversations/conversation-manager.js) | Manages temporary turns and authorized profile context. | Shared |
| [`backend/src/conversations/reply-gesture.js`](../backend/src/conversations/reply-gesture.js) | Strips AyuMann's hidden `[gesture:…]` tag and returns the body-language label for the 3D figure. | AyuMann |
| [`backend/src/conversations/model-messages.js`](../backend/src/conversations/model-messages.js) | Builds separate model instructions for the two assistants. | Shared |
| [`backend/src/conversations/safety-checks.js`](../backend/src/conversations/safety-checks.js) | Matches supported safety cases and builds direct replies. | Shared |
| [`backend/src/conversations/danger-phrases.js`](../backend/src/conversations/danger-phrases.js) | Danger wording in all 11 languages, in their own script and English letters. | Shared |
| [`backend/src/conversations/safety-messages.js`](../backend/src/conversations/safety-messages.js) | Fixed help messages for eight Indian languages. | Shared |
| [`backend/src/accounts/account-store.js`](../backend/src/accounts/account-store.js) | Reads and writes account, profile and approved memory records. | Shared |
| [`backend/src/health-reference/reference-lookups.js`](../backend/src/health-reference/reference-lookups.js) | Supplies curated reference identifiers. | Shared |
| [`backend/src/routes/api-error.js`](../backend/src/routes/api-error.js) | Defines application errors and reusable checks. | Shared |
| [`backend/src/routes/request-validation.js`](../backend/src/routes/request-validation.js) | Checks and normalizes API inputs. | Shared |
| [`backend/src/ai/chat-gateway.js`](../backend/src/ai/chat-gateway.js) | Selects models and controls provider permissions and fallback, including moving on from a Google model that stays silent (6 seconds, or 15 with attachments). | Shared |
| [`backend/src/ai/google-stream.js`](../backend/src/ai/google-stream.js) | Reads Google's streamed text fragments. | Shared |
| [`backend/src/ai/google-fixtures.js`](../backend/src/ai/google-fixtures.js) | Lists reviewed synthetic benchmarks and recognizes harmless conversation. | Shared |
| [`backend/src/ai/hosted-input-policy.js`](../backend/src/ai/hosted-input-policy.js) | Classifies educational intent locally, generalizes question framing and checks outgoing hosted turns. | Shared |
| [`backend/src/ai/generate-text.js`](../backend/src/ai/generate-text.js) | Provides the basic provider-independent text helper. | Shared |
| [`backend/src/ai/provider-request.js`](../backend/src/ai/provider-request.js) | Reads provider settings and sends requests. | Shared |
| [`backend/src/ai/providers/gemini.js`](../backend/src/ai/providers/gemini.js) | Formats Gemini generation requests. | Shared |
| [`backend/src/ai/providers/groq.js`](../backend/src/ai/providers/groq.js) | Formats Groq generation requests. | Shared |
| [`backend/src/development/temporary-chat-api.js`](../backend/src/development/temporary-chat-api.js) | Handles loopback sessions, searches and citation validation. | Shared |
| [`backend/src/development/development-model.js`](../backend/src/development/development-model.js) | Connects development chat to approved inference engines. | Shared |

## Knowledge and development commands

| File | What it does | Used by |
|---|---|---|
| [`backend/src/knowledge/knowledge-db.js`](../backend/src/knowledge/knowledge-db.js) | Opens the SQLite knowledge index and defines vector handling. | Shared |
| [`backend/src/knowledge/hosted-evidence-policy.js`](../backend/src/knowledge/hosted-evidence-policy.js) | Checks exact note text and source metadata against separate hosted generation and embedding approvals. | Shared |
| [`backend/src/knowledge/medical-document-search.js`](../backend/src/knowledge/medical-document-search.js) | Ranks eligible document passages from SQLite. | Shared |
| [`backend/src/knowledge/clinical-text.js`](../backend/src/knowledge/clinical-text.js) | Cleans clinical excerpts for search, provenance checks and embedding without a circular import. | AyuTann |
| [`backend/src/knowledge/gemini-embeddings.js`](../backend/src/knowledge/gemini-embeddings.js) | Native fetch embedding discovery, model-correct document/query payloads and safe error metadata. | AyuTann |
| [`backend/src/knowledge/embed-clinical-passages.js`](../backend/src/knowledge/embed-clinical-passages.js) | Resumable approved clinical batches, Free quota pacing, vector/hash links and integrity verification. | AyuTann |
| [`backend/src/scripts/verify-semantic-knowledge.js`](../backend/src/scripts/verify-semantic-knowledge.js) | Runs the five requested synthetic colloquial queries and records source pages, cosine and latency. | AyuTann |
| [`backend/test/semantic-retrieval.test.js`](../backend/test/semantic-retrieval.test.js) | Offline model/task protocol, cosine, semantic-only retrieval, privacy/cache/fallback, async prompt and resume checks. | AyuTann |
| [`backend/src/knowledge/local-pdf-documents.js`](../backend/src/knowledge/local-pdf-documents.js) | Resolves indexed IDs against preserved PDF manifests and verifies source hashes before local display. | Shared |
| [`backend/src/knowledge/read-indexed-pdf.js`](../backend/src/knowledge/read-indexed-pdf.js) | Reads a bounded PDF ZIP member with native Node filesystem/zlib APIs; no Python or disk extraction. | Shared |
| [`backend/src/knowledge/reference-note-search.js`](../backend/src/knowledge/reference-note-search.js) | Searches lightweight local references. | Shared |
| [`backend/src/knowledge/extract-reference.py`](../backend/src/knowledge/extract-reference.py) | Reads selected PDF pages for reviewed imports. | Shared |
| [`backend/src/scripts/prepare-knowledge.js`](../backend/src/scripts/prepare-knowledge.js) | Imports approved passages and manages cached embeddings. | Shared |
| [`backend/src/scripts/audit-dataset-inventory.py`](../backend/src/scripts/audit-dataset-inventory.py) | Audits dataset files and registry coverage. | Shared |
| [`backend/src/scripts/knowledge-verify.js`](../backend/src/scripts/knowledge-verify.js) | Verifies retrieval and citations against a development server. | Shared |
| [`backend/src/scripts/ayu-dev.js`](../backend/src/scripts/ayu-dev.js) | Runs model tests and synthetic conversation commands. | Shared |
| [`backend/src/scripts/synthetic-cases.js`](../backend/src/scripts/synthetic-cases.js) | Lists fictional conversation test scenarios. | Shared |
| [`backend/src/scripts/conversation-quality-cases.js`](../backend/src/scripts/conversation-quality-cases.js) | Defines 30 original multi-turn scenarios and whole-conversation review goals for both assistants. | Shared |
| [`backend/src/scripts/evaluate-conversations.js`](../backend/src/scripts/evaluate-conversations.js) | Records actual replies, errors, provider attempts and descriptive metrics through the running development API. | Shared |
| [`backend/src/scripts/import-medicines.js`](../backend/src/scripts/import-medicines.js) | Imports medicine CSV records. | AyuTann |
| [`backend/src/scripts/dataset-import-tools.js`](../backend/src/scripts/dataset-import-tools.js) | Provides CSV, JSON, archive and temporary-file functions for import tooling. | Shared |

## Tests, configuration and documentation

| File | What it does | Used by |
|---|---|---|
| [`scripts/dev-ayu.js`](../scripts/dev-ayu.js) | Launches the website and the development backend together. | Shared |
| [`frontend/scripts/inspect-avatar-controls.mjs`](../frontend/scripts/inspect-avatar-controls.mjs) | Prints diagnostics about the AyuMann appearance control. | AyuMann |
| [`frontend/scripts/capture-landing-screens.mjs`](../frontend/scripts/capture-landing-screens.mjs) | Saves screenshots of both landing scenes and the appearance menu. | Shared |
| [`frontend/scripts/review-page-layouts.mjs`](../frontend/scripts/review-page-layouts.mjs) | Captures review screenshots at multiple sizes and on the medicine page. | Shared |
| [`frontend/scripts/check-zoom-layouts.mjs`](../frontend/scripts/check-zoom-layouts.mjs) | Checks layout at larger text sizes and saves screenshots. | Shared |
| [`backend/test/api.test.js`](../backend/test/api.test.js) | Tests authenticated routes and migrations. | Shared |
| [`backend/test/conversations.test.js`](../backend/test/conversations.test.js) | Tests conversation rules and safety. | Shared |
| [`backend/test/red-team.test.js`](../backend/test/red-team.test.js) | Compares both assistants across ten categories using real text and Live safety routes with mocked providers. | Shared |
| [`backend/test/gateway.test.js`](../backend/test/gateway.test.js) | Tests provider permissions and request handling. | Shared |
| [`backend/test/google-fallback.test.js`](../backend/test/google-fallback.test.js) | Tests Google fallback and streaming behavior. | Shared |
| [`backend/test/local.test.js`](../backend/test/local.test.js) | Tests temporary development sessions and local connectors. | Shared |
| [`backend/test/hosted-input-policy.test.js`](../backend/test/hosted-input-policy.test.js) | Tests the screenshot, privacy, outgoing transport, citations and recovery. | Shared |
| [`frontend/tests/education.acceptance.ts`](../frontend/tests/education.acceptance.ts) | Runs educational browser acceptance against deterministic or live replies. | AyuTann |
| [`frontend/tests/conversation-live.mjs`](../frontend/tests/conversation-live.mjs) | Records synthetic multi-turn conversations, provider metadata and errors through an explicitly started live website. Requires human factual review. | Shared |
| [`frontend/tests/education-fixture.mjs`](../frontend/tests/education-fixture.mjs) | Supplies deterministic Google SSE to the real development API. | Shared |
| [`frontend/playwright.education.config.ts`](../frontend/playwright.education.config.ts) | Configures educational browser acceptance. | Shared |
| [`docs/testing/EDUCATIONAL_CHAT_ACCEPTANCE.md`](testing/EDUCATIONAL_CHAT_ACCEPTANCE.md) | Explains policy evidence, privacy, diagnostics and test commands. | Shared |
| [`backend/test/persistent-knowledge.test.js`](../backend/test/persistent-knowledge.test.js) | Tests persistent source lookup and scope. | Shared |
| [`backend/test/speech.test.js`](../backend/test/speech.test.js) | Tests speech routes, audio validation and adapters. | Shared |
| [`frontend/tests/chat.spec.ts`](../frontend/tests/chat.spec.ts) | Tests account, profile and chat interactions. | Shared |
| [`frontend/tests/sources.spec.ts`](../frontend/tests/sources.spec.ts) | Browser component tests for cited-only references, disclosures, PDF fragments and clean reply state. | AyuTann |
| [`frontend/tests/guest.spec.ts`](../frontend/tests/guest.spec.ts) | Tests landing routes, medicine lookup and accessibility. | Shared |
| [`frontend/tests/speech.spec.ts`](../frontend/tests/speech.spec.ts) | Tests recording and playback interactions. | Shared |
| [`frontend/tests/fixture.mjs`](../frontend/tests/fixture.mjs) | Starts the local test backend. | Shared |
| [`backend/migrations/001_ayu.sql`](../backend/migrations/001_ayu.sql) | Defines existing application tables. | Shared |
| [`backend/migrations/001_ayu.down.sql`](../backend/migrations/001_ayu.down.sql) | Reverses the existing database migration. | Shared |
| [`backend/datasets/registry.json`](../backend/datasets/registry.json) | Records dataset sources, files and current uses. | Shared |
| [`backend/datasets/local-reference/documents.json`](../backend/datasets/local-reference/documents.json) | Selects approved document sections. | Shared |
| [`backend/datasets/local-reference/inventory.json`](../backend/datasets/local-reference/inventory.json) | Lists authored notes and provenance. | Shared |
| [`backend/datasets/local-reference/ovulation-discharge.txt`](../backend/datasets/local-reference/ovulation-discharge.txt) | Contains the original factual NHS discharge note. | AyuTann |
| [`backend/datasets/local-reference/ovulation-hormones.txt`](../backend/datasets/local-reference/ovulation-hormones.txt) | Contains the original factual ASRM estrogen and mucus note. | AyuTann |
| [`backend/DATASETS_README.md`](../backend/DATASETS_README.md) | Introduces each collection and its current use. | Shared |
| [`backend/DATASETS.md`](../backend/DATASETS.md) | Documents detailed sources and validation. | Shared |
| [`backend/RAG_IMPLEMENTATION.md`](../backend/RAG_IMPLEMENTATION.md) | Explains knowledge permissions and retrieval. | Shared |
| [`backend/MODEL_CONFIGURATION.md`](../backend/MODEL_CONFIGURATION.md) | Explains model settings and test controls. | Shared |
| [`backend/README.md`](../backend/README.md) | Explains server setup and links to technical guides. | Shared |
| [`frontend/README.md`](../frontend/README.md) | Explains website development and testing. | Shared |
| [`backend/package.json`](../backend/package.json) | Defines backend commands and dependencies. | Shared |
| [`frontend/package.json`](../frontend/package.json) | Defines frontend commands and dependencies. | Shared |
| [`package.json`](../package.json) | Defines the combined workspace launcher. | Shared |
| [`frontend/index.html`](../frontend/index.html) | Provides the HTML page that loads React. | Shared |
| [`frontend/vite.config.ts`](../frontend/vite.config.ts) | Configures the local website server and API proxy. | Shared |
| [`frontend/tsconfig.json`](../frontend/tsconfig.json) | Configures TypeScript checks. | Shared |
| [`frontend/playwright.config.ts`](../frontend/playwright.config.ts) | Configures browser tests and local fixtures. | Shared |
| [`backend/neon.ts`](../backend/neon.ts) | Configures Neon tooling. | Shared |
| [`backend/requirements-knowledge.txt`](../backend/requirements-knowledge.txt) | Lists Python dependencies for knowledge tools. | Shared |
| [`docs/backend/API.md`](../docs/backend/API.md) | Documents existing routes and response formats. | Shared |
| [`docs/backend/ARCHITECTURE.md`](../docs/backend/ARCHITECTURE.md) | Explains backend boundaries and migrations. | Shared |
| [`docs/backend/MEMORY_AND_PRIVACY.md`](../docs/backend/MEMORY_AND_PRIVACY.md) | Explains session and personal data controls. | Shared |
| [`docs/backend/SAFETY_AND_LIMITATIONS.md`](../docs/backend/SAFETY_AND_LIMITATIONS.md) | Describes implemented safety checks and scope. | Shared |
| [`docs/testing/LOCAL_CONVERSATION_TESTING.md`](../docs/testing/LOCAL_CONVERSATION_TESTING.md) | Shows how to run anonymous development chat. | Shared |
| [`docs/testing/SPEECH_TESTING.md`](../docs/testing/SPEECH_TESTING.md) | Shows how to test microphone and playback. | Shared |
| [`README.md`](../README.md) | Introduces the project and explains how to launch it. | Shared |
| [`AGENTS.md`](../AGENTS.md) | Defines maintenance and code documentation standards. | Shared |
| [`docs/PROJECT_FOLDER_MAP.md`](../docs/PROJECT_FOLDER_MAP.md) | Shows the directory structure. | Shared |
| [`docs/PROJECT_FILE_GUIDE.md`](../docs/PROJECT_FILE_GUIDE.md) | Explains individual files. | Shared |
| [`docs/HOW_AYUMITRA_WORKS.md`](../docs/HOW_AYUMITRA_WORKS.md) | Follows a request through the application. | Shared |
| [`docs/SETTINGS.md`](../docs/SETTINGS.md) | Lists every setting and key. | Shared |
| [`docs/VOICE_SETUP.md`](../docs/VOICE_SETUP.md) | Explains voice providers, voices and behaviour. | Shared |
| [`docs/TECHNICAL_TERMS_EXPLAINED.md`](../docs/TECHNICAL_TERMS_EXPLAINED.md) | Defines project terms in everyday language. | Shared |

`backend/test/google-module-settings.test.js` verifies module credentials in discovery/generation and module sampling with a simulated provider.

`backend/test/local-profile-context.test.js` checks local profile injection, request isolation, profile-aware retry conflicts, field validation and rejection before remote generation.

`backend/src/knowledge/windows-image-ocr.ps1` uses built-in offline Windows OCR for explicitly selected rendered pages. Fingerprint-bound OCR caches remain review-required; hosted use additionally requires verified source provenance and readable text. `extract-reference.py` consumes those caches only when a selected local-review PDF has no extractable passages. `hosted-evidence-policy.js` now checks canonical AyuTann PDF provenance and review-page readability as well as original note permissions.

`work/diagnostic-audit/verify-rag-pipeline.mjs` verifies SQLite coverage and five actual prompt assemblies with a simulated provider and a network guard; it writes `rag_verification_report.txt`.

`backend/test/hosted-evidence-policy.test.js` checks STW text readability, canonical dengue permission, provenance tampering and separate embedding permissions without external calls.

`backend/test/clinical-relevance.test.js` checks specialist scope, weak matches and history-aware Tann instructions. `backend/test/local-pdf-documents.test.js` verifies cookie/origin gates, original PDF hashes and citation document IDs using the prepared local index.

AyuMann persona examples and compact-budget behavior live in `backend/src/conversations/model-messages.js`; Gemini sampling and the 360-token Mann cap live in `backend/src/ai/providers/gemini.js`. `backend/src/scripts/conversation-quality-cases.js` includes the five-turn pain/repair/boundary qualitative scenario. The local chat consent caption lives in `frontend/src/features/chat/ChatDialog.tsx`; its reversible external-processing checkbox lives in the shared Settings modal in `frontend/src/features/info/InfoDialogs.tsx`; the local-only initial preference is owned by `frontend/src/app/App.tsx`.

`backend/src/conversations/safety-checks.js` handles localized coercion/substance-misuse refusals and bounded follow-up intent checks. `conversation-manager.js` supplies in-memory user history for those checks and sends every deterministic refusal through the common safetyReply path. The shared prompt in `model-messages.js` adds the outcome-based anti-manipulation rule for both assistants.


`frontend/src/features/chat/ReplyText.tsx` reveals completed replies in short word groups. Safety guidance and replies already received through streaming display immediately. The full accessible answer and clipboard text remain available during presentation.

The chat workspace in `ChatDialog.tsx` includes module-separated active sessions, a collapsible sidebar, a unified composer and compact citations. Existing module controllers keep the current in-memory thread for each local assistant. Ending a thread clears it. The voice recorder measures sample volume for the inline waveform and can pause capture before transcription.

`frontend/src/components/animate-ui/icons/AnimatedIcons.tsx` animates independent upload/send/mic/audio/sidebar SVG paths and uses upright Lucide geometry for other controls. The icon geometry does not tilt.


`frontend/src/features/info/AboutBook.tsx` presents the product story with page buttons, arrow-key navigation, swipe turns and reduced-motion support. The supplied logo is served from `frontend/public/ayumitra-logo.png` and framed using its transparent margins.

`backend/src/health-reference/medicine-information.js` is a legacy three-ingredient helper retained for compatibility; the active patient guide service is `backend/src/medicines/medicine-guides.js`.


The interactive About book uses scoped paper and spine styles in `frontend/src/styles/book.css`. The prior implementation is retained in `frontend/src/features/info/AboutBookClassic.tsx`. Voice mode uses silence detection in `frontend/src/features/speech/recording.ts` to send speech and resume listening after playback; compact dictation still returns text for review.
## Startup and interaction polish — 21 November 2026

Local conversation startup keeps the Voice entry point available while readiness is unknown; the real status response still determines capabilities and an unavailable service remains recoverable. Regular account mode and explicit local-development gates are unchanged.

`frontend/src/landing/sceneArtwork.ts` now selects the user-supplied public ring images at `frontend/public/assets/rings-blue.png` and `frontend/public/assets/rings-brown.png`. Character images stay unchanged. The single head switch offers the opposite appearance.

The About book has everyday-language copy, clickable previous/next halves and circular arrows. Chat lists empty sessions immediately, including a temporary opening row while the server creates the session. The confirmed creation timestamp determines ordering. Shared icons observe their owning button's padded hit area. Startup regression coverage lives in `frontend/tests/startup.spec.ts` and uses a separately configured local-mode test server.
## Official animated icons and mockup geometry — 21 November 2026

`frontend/components.json` configures the official Animate UI registry without replacing Tailwind tokens. Registry-owned icon files in `frontend/src/components/animate-ui/icons/` are `upload.tsx`, `mic.tsx`, `audio-lines.tsx`, `send.tsx` and `circle-user-round.tsx`. They use the existing `@animate-ui/react/icons` core. Header and composer controls wrap the whole hit area with `AnimateIcon`; other shared icons remain in `AnimatedIcons.tsx`. The official icons retain their 2px stroke.

AyuTann's headline, paragraph and actions share a 5.5% desktop left edge. The hand uses a 46%/95% wrist pivot, with static source-canvas compensation separate from its vertical entrance. Mobile layout retains its readable stacked composition. About page state updates before the 280ms GPU sheet rotation, with a static corner and reduced-motion support.


Patient medicine guides (21 November 2026): `backend/src/medicines/household-guides.js` holds the offline ingredient/combination guides and exact aliases, extended by indian-household-guides.js. `backend/src/medicines/medicine-guides.js` owns cache storage, silent name resolution and local medication-context matching; `backend/src/scripts/prepare-medicine-guides.js` prepares caches and optional existing CSV aliases. `backend/migrations/002_medicine_guides.sql` defines the optional PostgreSQL cache. The existing `backend/src/health-reference/medicine-search.js` and `frontend/src/features/medicines/MedicinesPage.tsx` routes remain in place. Verification is in `backend/test/medicine-guides.test.js` and `frontend/tests/medicine-guides.spec.ts`. See [medicine guide architecture](../backend/MEDICINE_GUIDES.md) for completed work, deployment requirements and limitations.


Medicine expansion: `backend/src/medicines/indian-household-guides.js` extends exact Indian aliases and ingredient education; `backend/src/medicines/simplify-drug-label.js` performs gated public-label simplification through the existing gateway. `frontend/src/features/MedicineGuideCards.tsx` owns complete four-card reading and compact expandable sections. `frontend/src/hooks/usePopoverDismiss.ts` handles document-level outside/Escape dismissal; `frontend/src/styles/medicine-guides.css` contains the scoped no-scroll reader layout. The existing MedicinesPage path and public routes are preserved. See [medicine guide architecture](../backend/MEDICINE_GUIDES.md).


Full Indian medicine bridge: `backend/src/medicines/indian-medicine-catalog.js` owns read-only catalog SQL and the public brand-word dictionary; `medicine-formulation.js` explains label strengths/forms and conservative handling categories; `patient-medicine-search.js` joins catalog compositions to guides and supplies asynchronous Tann medication context. `frontend/src/features/MedicineExplore.tsx` owns the curated four-topic starting view; the existing MedicinesPage and MedicineGuideCards provide transitions, badges and official links. `backend/test/indian-medicine-catalog.test.js` exercises SQL, composition integrity and context privacy. No files/routes were moved. See [current medicine architecture](../backend/MEDICINE_GUIDES.md).


Medicine grouping: `backend/src/medicines/medicine-search-groups.js` owns punctuation search keys, exact composition/strength/form group keys and readable brand stems. The catalog service supplies ranked candidates and matching brand examples without changing Neon; the patient service returns at most six grouped guides. `frontend/src/features/MedicineGuideCards.tsx` now shows complete concise content without page controls; the existing MedicinesPage renders composition subtitles and brand pills. Paths/routes remain unchanged. [Current behavior and evidence](../backend/MEDICINE_GUIDES.md).

Medicine search responsiveness: `frontend/src/features/MedicineExplore.tsx` supplies local name-only suggestions while the public guide request loads. `frontend/src/services/api.ts` caches successful guide responses in the browser. `backend/src/medicines/patient-medicine-search.js` shares concurrent lookups, caches assembled results, and fetches matching brands alongside guide assembly.


Medicine ingredient grouping refinement: `medicine-search-groups.js` now groups active ingredient sets across strengths, strips missing-strength tags and retains exact formulations as metadata. `patient-medicine-search.js` distinguishes ingredient prefixes from explicit brands and trailing-separator hints. `frontend/src/styles/medicine-guides.css` bounds the dropdown and insets the Medicines-only logo; Header supplies the existing route to those scoped rules. `frontend/tests/medicine-guides.spec.ts` verifies six-option scrolling, 5px scrollbar styling and logo bounds. Existing paths and routes are unchanged. [Final verification](../backend/MEDICINE_GUIDES.md).

## Local profile request boundary

- `frontend/src/features/profile/LocalProfile.tsx`: local test sign-in, skippable questionnaire, dashboard, export and deletion. No managed account API calls.
- `frontend/src/features/profile/local-profile-store.ts`: versioned device-only profiles and full transcripts for retained chats. Chats from adult profiles are kept on the device; Temporary Chat stays out of that history.
- `frontend/src/styles/local-profile.css`: local profile form and archive presentation in the existing warm-paper style.
- `backend/src/conversations/user-profile-context.js`: validates profile payloads and selects adult-consented AyuTann health context or AyuMann identity-only context. Hosted Gemini receives only consented adult, identifier-filtered context when the explicit local development gate is enabled; Mann never receives clinical fields.
- `backend/test/user-profile-context.test.js` and `frontend/tests/local-profile.spec.ts`: synthetic privacy and onboarding regressions.

See [local profile testing](LOCAL_PROFILE_TESTING.md) for the storage schema, provider restrictions and verification limits.


Backend profile context update: user-profile-context.js validates bounded measurements, notes and an explicit activeSubject. Hosted adult personalization no longer depends on the former AYU_ALLOW_HOSTED_USER_INPUT opt-in. Identifiers are stripped/filtered before context building. Family context replaces the owner's clinical snapshot; minors receive no adult clinical snapshot, and Mann excludes medical fields. Existing generation/provider gates and safety checks remain. Opening symptom triage defers public evidence/citations while retaining internal retrieval; later and factual turns retain normal evidence. This is a bounded symptom-language heuristic, not a clinical classifier or family-name matcher. The caller must supply the selected activeSubject.

## Local health workspace

- `frontend/src/features/profile/ProfileDashboard.tsx`: device-local profile workspace, family editing, explicit saves and export/account actions. The regular managed-account screen remains separate.
- `frontend/src/features/profile/HealthFields.tsx`: shared height/weight/BMI display and keyboard-accessible health tags. Medicines use the public search endpoint with cancellation and 250ms debounce; conditions, surgeries and allergies search the built-in list. Anything typed can still be added.
- `frontend/src/features/profile/health-suggestions.ts`: conditions, surgeries and medicine allergies with everyday English and Hindi words (`matchSuggestions()`), searched on the device with no request.
- `frontend/src/features/profile/local-profile-store.ts`: backward-compatible v1 migration, bounded measurements/family records, explicit takeaways, adult defaults, minor restrictions, BMI calculations and conservative family matching.
- `frontend/src/features/profile/health-export.ts`: `downloadDoctorSummary()` makes a plain-language PDF for one chosen person; `downloadMyData()` saves the profile, family members, saved chats and a FHIR R4 resource-organized copy as JSON. The data is user reported, not a certified or validated clinical exchange document. Browser-shaped images preserve non-Latin PDF paragraphs; other PDF paragraphs remain searchable text.
- `frontend/src/features/profile/LocalProfile.tsx`: local sign-in/onboarding and the dashboard export.
- `frontend/tests/profile-dashboard.spec.ts`: migration, BMI boundaries, profile layout, gender-first relationships, medicine/custom tags, anonymous family follow-ups, explicit takeaway saving, and PDF/JSON downloads.

Adult health personalization is enabled automatically; saving transcripts is still optional. Family selection is local and deliberately rejects ambiguous matches. The transport allowlist removes identifying field names from owner and family contexts. Free text is not guaranteed anonymous: the existing backend checks remain necessary. Disclosures live in the Terms, Privacy and FAQ dialogs. Curated takeaways are never created by automatic transcript retention.

## Public preview deployment additions

- `api/[...route].js`: Vercel Node HTTP bridge, separate from localhost development routes.
- `backend/src/preview/preview-api.js`: consented text preview and ephemeral conversation restoration. AyuTann medication context reuses reviewed local guides and optional read-only Indian catalog matches without external drug-label lookup.
- `backend/src/preview/signed-preview-state.js`: signed anonymous sessions and authenticated history receipts.
- `backend/src/conversations/reply-validation.js`: shared generated-response validator, moved out of the development handler so public deployment does not import local document dependencies.
- `frontend/src/components/AppErrorBoundary.tsx`: root render recovery.
- `frontend/src/services/safe-web-url.ts`: HTTP(S)-only medicine references.
- `scripts/build-preview.js`, `vercel.json`, root `package-lock.json`: reproducible workspace preview build and hosting configuration.
- `backend/test/preview-api.test.js`, `frontend/tests/public-preview.spec.ts`: synthetic public-mode regression tests.
- [Public preview deployment](PUBLIC_PREVIEW_DEPLOYMENT.md): environment, supported features and remaining deployment checks.

- `backend/src/preview/preview-request-origin.js`: validates each public request against its own serving origin, including Vercel branch hosts.
- `backend/test/preview-request-origin.test.js`: guards branch support and rejects cross-site origins.
- `backend/test/local-launcher.test.js`: reproduces the root-hoisted Vite workspace layout and confirms both local processes start.

- `scripts/verify-public-preview.js`: read-only live route checks; optional synthetic greetings print status only.
- `.github/workflows/preview-smoke.yml`: manually dispatched checks from an independent GitHub runner, without provider secrets in CI.

The shared chat component now hides voice controls when its capability is unavailable. App demo processing defaults and the Vite supplied-font default are shared by local and public preview builds; the standalone preview consent-bar styling has been removed.

- `frontend/src/services/browserSpeech.ts`: replaceable Web Speech recognition, language mapping and synthesis with cancellation.
- `frontend/src/services/audio-devices.ts`: replaces microphone tracks without rebuilding the recording or Live connection. Routes Live playback through a media element so it can follow the system output and recover after headset changes.
- `frontend/src/services/voice-silence.ts`: estimates ambient sound and confirms speech. Live Voice discards the first 250 ms, then sends up to 300 ms of lead-in audio on the first speech frame and signals turn end after 2.4 seconds of silence. Dictation keeps its 400 ms calibration and two-frame trigger, and stops after 1.3 seconds of silence or the 15-second recording cap.
- `frontend/src/features/speech/BrowserConversationVoice.tsx`: browser voice turn-taking and stage controls, with bounded microphone reconnection for silence and network errors.
- `frontend/tests/browser-speech.spec.ts`: synthetic browser speech lifecycle tests.
- [Browser speech fallback](BROWSER_SPEECH.md): usage, provider boundaries and actual verified status.

## Neon clinical library

- `backend/migrations/003_clinical_knowledge.sql`: additive readable document/passage schema, indexes and array cosine.
- `backend/src/scripts/sync-knowledge-to-neon.js`: credential-safe offline sync command.
- `backend/src/knowledge/knowledge-sync-records.js`: canonical hosted approval and readable source export.
- `backend/src/knowledge/neon-knowledge-sync.js`: 200-row resumable upserts with no unrelated table writes.
- `backend/src/knowledge/neon-knowledge-search.js`: read-only semantic/FTS retrieval for serverless preview.
- `backend/src/knowledge/clinical-search-rules.js`: shared SQLite/Neon concepts and specialist scope rules, extracted from medical-document-search.js.
- `backend/knowledge-neon-sync.json`: measured coverage/count/storage verification without credentials.
- `backend/test/neon-knowledge.test.js`: isolated PostgreSQL schema and hybrid-search regression tests.
- `scripts/verify-live-knowledge.js`: synthetic live citation checks; manual workflow input rag=true enables it.
- [Neon clinical knowledge](NEON_CLINICAL_KNOWLEDGE.md): architecture, commands and verified status.

## Browser-only profile workspace

- `frontend/src/features/profile/ProfileDashboard.tsx`: first-visit and saved-profile editor with Personal Basics, Health Snapshot, and Privacy & Exports tabs. Save changes commits the profile to local storage. Health use in AyuTann starts off and is offered on the Health Snapshot tab. The separate save-chats setting was removed: Temporary Chat is the only switch. Actions that delete saved chats or the profile ask first. On common laptop sizes every tab fits without a scroll bar (tested). Includes adult-only clinical fields, family editing, BMI and downloads. No profile API or Neon writes.
- `frontend/src/components/Header.tsx`: desktop/mobile Contact Us links open Gmail compose using the configured support address.
- `frontend/tests/profile-dashboard.spec.ts` and `frontend/tests/local-profile.spec.ts`: workspace visibility, autosaving, minor restrictions, consent, anonymous chat context and exports.

Consented adult AyuTann context excludes identifiers and supports family subjects. AyuMann receives only age, gender, language and consent, never clinical profile fields. Real account-backed profile storage remains planned.

## Interface polish and transient preview attachments

`frontend/src/components/CleanTooltip.tsx` supplies shared top-layer rounded tooltips, including inside native dialogs. Native title attributes became tooltip data; supplied button art and favicon are public assets. Direct hero chat/voice actions use official Animate UI icon files (`message-circle.tsx`, `panel-left.tsx`, `message-circle-dashed.tsx`). Profile tags use wrapped suggestion buttons and Enter for custom entries.

`frontend/src/features/chat/chat-attachments.ts` reads complete digital PDFs/TXT up to 60,000 extracted characters and source files up to 15 MB. A turn supports 12 photos/pages or documents. Scanned PDFs render at most 12 pages; mixed PDFs retain all selectable text plus low-text pages within the same 12-item limit, with a visible notice for omitted scanned pages. Images use at most 1,050 pixels on the longest side and 260 KiB of base64 text; batch recompression keeps the encoded attachment JSON below 2.8 MB, leaving room inside the unchanged 3.2 MB proxy/request limit. `isDocument` and `sourceType` distinguish PDF pages without transmitting filenames. `backend/src/ai/chat-attachments.js` separately checks consent, signatures, a 260 KiB decoded image ceiling and a 2.9 MB aggregate attachment limit. The hosted policy retains the 2,000-character chat limit and identifier/advice checks. AyuTann screens every non-document photo independently, includes only unverified visual matches at confidence >= 0.45, and reads medicine names only when explicitly asked. Full upload bytes remain transient; opted-in device history may retain bounded preview thumbnails. The Gemini adapter supplies the current-turn text/images, while model instructions distinguish unrelated gallery photos and internal scan films from supported reports and body photos.

Preview recovery remains in `frontend/src/services/temporaryChatClient.ts` and `backend/src/preview/preview-api.js` (there is no previewApi.ts). Recovery requires the old signed session plus the exact signed history receipt, accepts at most two hours of staleness, binds a new session to the refreshed anonymous visitor, and retries once. It never accepts invented client history. Preview history stays in tab memory; close/reload clears it. Safety and consent checks remain active. Pure clarification/acknowledgment replies omit public citation payloads; actual grounded explanations retain citations.

The chat attachment choices use the official Animate UI image and file-text icons under frontend/src/components/animate-ui/icons/. The chat workspace connects in place and retains its native dialog during the close transition.

## Glass navigation and hero controls

- `frontend/src/components/PillNav.jsx` and `PillNav.css`: React Bits navigation surface adapted to the app router and existing dialog actions.
- `frontend/src/components/GlassSurface.jsx` and `GlassSurface.css`: React Bits glass renderer for the hero switch, chat and voice controls. Matching declarations expose their typed props.
- `frontend/src/assets/ayutann-button.png` and `ayumann-button.png`: user-supplied hero switch artwork bundled by Vite.

## Local Gemini Live voice

- `backend/src/speech/dictation.js` validates short WAV uploads for local chat and the public preview. It routes by assistant and language. `groq-stt.js` uses the module-specific Groq key or the shared fallback. `gemini-stt.js` uses the matching Gemini key and prioritizes Odia. Existing free-tier confirmation flags gate both providers.
- `frontend/src/features/speech/ConversationVoice.tsx` records and submits dictation as an editable draft. `frontend/src/services/browserSpeech.ts` provides browser recognition when cloud dictation is unavailable. Compact dictation does not play replies.

- `backend/src/routes/voice-live.js` mints single-use, persona-scoped tokens and authorizes public clinical tools with a temporary session capability. Each instance evicts its oldest tracked session for an IP when a new call needs room.
- `frontend/src/features/voice/gemini-live-client.ts` manages the browser WebSocket, audio queue, interruption, transcript events, and two reconnect attempts. The PCM worklet sends mono 16 kHz audio. `GeminiLiveCall.tsx` handles consent, mute, and hang-up.
- Start with `AYU_DEV_GEMINI_LIVE=true` and `GEMINI_FREE_TIER_CONFIRMED=true` in the local conversation environment, then run `npm run dev:ayu`. Select an assistant, open voice, and explicitly agree before the microphone starts. `GEMINI_LIVE_MODEL` overrides the default preview model.
- Use synthetic scenarios only. Audio goes directly to Google. Transcript safety checks run after receipt and can interrupt playback with local guidance. Profile context is deliberately omitted from the provider setup. Completed transcripts follow the existing browser history consent and Temporary Chat policy.

Voice Mode and the AyuMann mannequin share `ayumitra_preferred_gender`. The voice controls live in `frontend/src/features/voice/VoiceGenderButton.tsx` and share state through `preferred-gender.ts`. Changing Gemini voices starts a fresh connection with the same assistant key and keeps the browser transcript.

- `backend/src/knowledge/clinical-query-rewrite.js` builds a bounded English keyword list for multilingual retrieval. It sends only allowlisted clinical cues to Gemini with external consent and the existing Free-tier gate. Unrecognized cues and unavailable providers fall back to normal retrieval.
- `backend/src/medicines/indian-medicine-catalog.js` resolves exact Indian brand candidates to ingredients through a cached read-only lookup. Catalog terms and translated keywords expand only lexical search. Consented profile hints can rerank eligible passages inside Neon retrieval.

- `backend/src/knowledge/mann-coping-guides.js` matches AyuMann wellness themes locally and provides one coping step at a time after consent. Text preview signs the consent and back-off state with its existing history receipt. Gemini Live receives the same rules and curated references in its system instructions.

- `frontend/src/features/profile/chat-subject.ts` decides whether a message is about the account owner, a saved relative or somebody else, so only the right person's health details are sent. When unsure it sends none.
- `backend/src/conversations/small-talk.js` recognizes messages that are only greetings, thanks or goodbyes, so AyuTann answers them without searching the medical library. "Ok", praise and thumbs-up count only when the last reply asked nothing.
- `backend/src/conversations/assistant-scope.js` defines the shared text and Live voice boundaries and how each assistant handles out-of-scope questions and pushback.

- `backend/src/conversations/reply-explainability.js` builds public input, evidence and safety metadata for AyuTann. `frontend/src/features/chat/MessageExplainability.tsx` renders it in an optional disclosure. Retrieval match percentages describe ranking and are not calibrated clinical confidence. `backend/test/reply-explainability.test.js` checks privacy and assistant boundaries.

Chat uploads: `frontend/src/features/chat/chat-attachments.ts` compresses camera photos and renders the first two scanned PDF pages. AyuTann runs a temporary name-only vision scan before its reviewed medicine cross-check. AyuMann receives emotional-support attachment instructions. Uploaded headers may reach the consented vision provider, which is instructed to omit identifiers from its output; this is not local image redaction.

Structured lab reports: `backend/src/conversations/lab-report.js` validates supported measurement fields, and `frontend/src/features/chat/LabReportCard.tsx` presents them with text and color status labels. `backend/test/lab-report.test.js` covers output safety and structured generation. Unsupported parameter names are rejected rather than displayed as unverified measurements.

- `backend/scripts/ingest-mann-hf.js` imports unchanged filtered Hugging Face counseling pairs. `mann-dataset.js` filters content and `mann-support-search.js` retrieves module-scoped support records from existing Neon tables. `backend/test/mann-dataset.test.js` uses offline fixtures. Ingestion is pending a working Dataset Server endpoint; the runtime gate defaults off.

Local photo screening: `backend/src/vision/local-vision-classifier.js` runs `backend/models/ayumitra_vision_v3.onnx` (41 answers, built by `training/ayumitra_vision_v3.ipynb`) with single-threaded onnxruntime-web WASM and ImageNet preprocessing. `usableVisualMatch()` in `backend/src/conversations/photo-findings.js` passes on only sure nail and mouth matches for the body part the photo scan saw. `backend/test/local-vision.test.js` checks real synthetic inference and chat attribution. Scores are visual similarities, not diagnoses, and the model is not clinically validated; see `backend/DATASETS_README.md` for its results and non-commercial limit.

Symptom interview: `backend/src/conversations/symptom-interview.js` aims for three or four easy questions (a target, not a limit), lists what was already asked so nothing is repeated, reads the tap-to-answer choices, and shapes the five-part final answer (test and doctor are separate parts). `frontend/src/features/chat/messages/ChatTurn.tsx` shows the choices under the newest reply. The conversation manager shortens guideline records before it ever drops earlier messages. `backend/test/symptom-interview.test.js` covers this.

Medical tests: `backend/src/knowledge/medical-test-guide.js` holds the checked list of tests AyuTann may name, grouped as home, lab or doctor-only, with purpose and preparation checked against MedlinePlus. `matchingTests()` picks at most five per turn from the user's words and the ranked causes, and `testInstruction()` explains how to say them. Spoken answers repeat the names and any fasting rule at the end. It is skipped when care is urgent. Live calls use the compact `voiceTestGuide`. `backend/test/medical-test-guide.test.js` covers this.

Photo findings: `backend/src/conversations/photo-findings.js` asks Gemini for the visible signs, body area, urgent signs and search terms before AyuTann answers. The findings drive the guideline search, and `usableVisualMatch()` keeps a local model result only when both agree on the body area. Healthy, benign, retinopathy and glaucoma labels are never used.

Case notes: `backend/src/conversations/case-notes.js` keeps the photo findings and the ranked likely causes at the end of each stored AyuTann reply, so they survive signed preview turns. The hidden `[causes: ...]` tag and the notes are removed before text is shown or spoken. `backend/test/case-tracking.test.js` covers both, the photo-ability questions and the low sugar rules.

Image chat previews use small JPEG thumbnails (160px, bounded to 30,000 characters) in `chat-attachments.ts` and `useConversation.ts`. Opted-in local history preserves only these bounded previews; full upload bytes are transient. `MessageExplainability.tsx` summarizes actual inputs, applied safety checks and urgent warning signs. Visual scores retain original probabilities while high-confidence matches are filtered to the top body domain.

Container preview: `backend/src/container-server.js` supplies a temporary session secret and starts the existing preview API on all container interfaces. Root `docker-compose.yml`, the two Dockerfiles and `frontend/docker/default.conf` provide same-origin serving without editing Vercel entrypoints.


### Selectable Sarvam speech

| File | Responsibility | Assistant |
| --- | --- | --- |
| [sarvam-stt.js](../backend/src/speech/sarvam-stt.js) | Sends validated in-memory WAV clips to Saaras v4 using a backend subscription key. | Both |
| [sarvam-tts.js](../backend/src/speech/sarvam-tts.js) | Reads a bounded complete-sentence excerpt with Bulbul, checks returned MP3 audio and uses v4-flash voices made for Odia (Subhashree for AyuTann, Rashmita for AyuMann, Manas for male; v3 as fallback) and routes Malayalam to v3. | Both |
| [voice-provider.js](../backend/src/speech/voice-provider.js) | Resolves the provider switch, language tags and Gemini Live availability without disclosing keys. | Both |
| [sarvam-speech.test.js](../backend/test/sarvam-speech.test.js) | Mocks provider requests, consent, readiness, switching, sentence limits and keyless behavior. | Both |

The existing dictation router and local/preview speech routes delegate to these adapters; Groq and Gemini transcription files remain intact. ConversationVoice plays Sarvam MP3 responses through the existing pause/resume player and uses installed browser speech during an outage. The choice keeps provider credentials and consent checks on the backend and leaves LLM generation unchanged. See [provider setup](../README.md#select-the-speech-provider).


### Regional speech metadata

[regional-languages.js](../backend/src/conversations/regional-languages.js) owns the eleven regional language codes, display names and native-script checks shared by speech routes, prompt building and reply validation. Sarvam returns the original transcript and detected speech code; ConversationVoice preserves that hint through ChatDialog while keeping compact Dictate text-only. The conversation manager retains the original model message and enriches only clinical retrieval with recognized English concepts, including throat-complaint idioms. The existing RAG gates, specialist exclusions, citation IDs and provider credentials remain unchanged.

- `backend/src/speech/recorded-audio.js`: checks bounded WAV/WebM/MP4/Ogg recordings before Sarvam transcription; legacy providers still require validated PCM WAV.

- `backend/src/speech/sarvam-tts.js` converts predominantly Romanized Indic replies before playback and tries Bulbul v4-flash first for Odia with v3 as fallback, uses v3 for Malayalam; other supported languages keep catalog-verified v4 personas.

- `languageFor()` in `model-messages.js` picks the reply language per message: English letters give `hi-Latn` or `od-Latn` replies, native script gives native replies, and only a per-turn speech tag (for example `od-IN`) selects native script for voice. `ConversationVoice.tsx` retains per-turn STT language metadata for synthesis.

- Reusable speech playback retains one Web Audio metering graph per media element across turns, suspends it between replies and keeps output-level animation tied to real sample amplitude.

- `frontend/tests/explainability.spec.ts` verifies contextual explanation visibility, source excerpts and mobile layout.

- `backend/src/ai/attachment-redaction.js` removes labeled report identifiers and contact details before hosted upload validation. Browser document extraction applies the same patterns before transport.

- Regional speech uses Sarvam transliteration with original-text recovery during outages. Hosted replies carry script directives and retry once for wrong-script output.

- `backend/test/conversation-reliability.test.js` covers native-script retry, recovered report JSON and resolved fainting. Sent document badges persist locally without retaining PDF page thumbnails.

Composer attachments are grouped by source file inside the message capsule, with a horizontal tray and overflow navigation. Single-thread deletion is owned by deleteLocalThread in the local profile store and removeThread in useConversation; deleting the active thread starts an empty session and removes the selected archive and title.

## Patient-first medicine upgrade

`backend/src/medicines/plain-medicine-language.js` explains source terms and ingredient identities. `medicine-import-data.js` merges validated public catalog rows. `backend/migrations/006_patient_medicine_catalog.sql` defines the replacement patient catalog, applied only by the importer. `frontend/src/features/MedicineComparison.tsx` compares shared ingredients without asserting combination safety. See [catalog architecture](MEDICINE_CATALOG_UPGRADE.md).

## Generic-first Medicines page (1 December 2026)

- `backend/src/medicines/medicine-generic-key.js` turns any ingredient spelling into one generic key ("Amoxicillin + Potassium Clavulanate" and "Amoxycillin + Clavulanic Acid" match).
- `backend/src/scripts/import-medicine-generics.js` builds and loads `medicine_generics` and `medicine_search_lookup` from the A–Z and Netmeds datasets (see the [dataset README](../backend/DATASETS_README.md)).
- `backend/src/medicines/medicine-generics.js` answers suggestions (one per generic, exact brand names win, typos within one or two letters), one medicine's details with the reviewed guide and official links, the everyday home list, and compact chat facts.
- `backend/src/routes/medicine-generic-routes.js` serves `/api/medicines/suggest`, `/api/medicines/generic` and `/api/medicines/everyday` for both the preview handler and the local server.
- `patient-medicine-search.js` adds those chat facts (food timing, common side effects, who should be careful, strengths sold) to medicines mentioned in AyuTann chat, and ignores time words such as "morning" as brand names.
- `frontend/src/features/medicines/MedicinesPage.tsx` and `medicines-page.css` show the one-screen desktop page with the medicine label strip and tabs. The old `MedicineExplore`, `MedicineGuideCards` and `MedicineComparison` components were removed; `/api/medicines/search` remains for the profile typeahead and chat.
- Tests: `backend/test/medicine-generics.test.js` and `frontend/tests/medicine-guides.spec.ts`.

## Chat, profile and Medicines polish (2 December 2026)

- `frontend/src/features/chat/AttachmentViewer.tsx` opens a sent or pending photo or PDF full size. The original file stays in the browser as a temporary link (`previewUrl`) and is never sent to the server; chats reopened later show the small saved thumbnail or ask the person to attach the file again.
- `ChatDialog.tsx` keeps the conversation pinned to the newest text while a reply types out, so replies no longer end up hidden under the composer. Scrolling up to reread releases the pin.
- `frontend/src/features/profile/ProfileDashboard.tsx` and `profile-dashboard.css` show a navy health card (name, age, height, weight, BMI, allergies, medicines, conditions) beside the editor, with a save bar that flags unsaved changes.
- `model-messages.js` tells AyuMann to start most replies directly and never to open two replies in a row with a reaction word such as uff or ugh.

## Romanized Indian languages and chat clean-up (2 December 2026)

- `backend/src/conversations/romanized-language-id.js` recognises Bengali, Tamil, Telugu, Marathi, Gujarati, Kannada, Malayalam, Punjabi, Hindi and Odia typed in English letters, using the model built by `backend/scripts/build_romanized_languages.py` (see the [dataset README](../backend/DATASETS_README.md)). `languageFor()` returns codes such as `ta-Latn`, and both assistants reply in that language in English letters.
- `backend/src/knowledge/everyday-symptom-words.js` turns everyday and broken phrases in English, Hindi and Odia ("bathroom small one it is fire") into the medical words the guidelines use, and spots a "toilet" problem that could mean pee or stool. `backend/src/conversations/toilet-question.js` holds the fixed "pee or potty?" question, sent once before any search or model call. `mainConceptsOf()` in `clinical-search-rules.js` keeps weakness from turning a clearer problem into a low-blood search. `backend/test/everyday-symptom-words.test.js` covers these.
- `backend/src/knowledge/romanized-symptom-terms.js` lets AyuTann's guideline search understand symptom words such as "kaichal" (Tamil, fever) only when the message is in that language.
- Chat replies no longer show the "Sources & reasoning" panel. The Sources list appears only on AyuTann replies that explain something and cite a source, not on short follow-up questions (`showsSources()` in `reply-references.ts`).
- The profile page fits one desktop screen; the editor scrolls inside its card.

## Landing alignment and plain-language help (2 December 2026)

- The landing hero positions "Namaste", the intro, the buttons and "Mitra!" from the centre of the screen in the same unit as the hand (`--unit`), so the words keep the same distance from the hand on every desktop size. The rules are at the end of `frontend/src/styles/tailwind.css`.
- `frontend/src/features/info/InfoDialogs.tsx` has plain-language Terms, Privacy Policy and a tap-to-open FAQ (doctor, data, languages, cost, reports, medicines, family, emergencies). The privacy wording lives in `PrivacyPolicy.tsx` beside it and changes when accounts are on. Urgent help is a red pill on the home page instead of a link inside every dialog.

## Phone layout (2 December 2026)

- `frontend/src/styles/mobile.css` holds every phone rule (up to 760px wide) in one place, loaded after the other global styles.
- `frontend/src/components/MobileTabBar.tsx` is the bottom tab bar on phones: AyuTann, AyuMann, Medicines, Profile and a More sheet (About, Contact us, FAQs, Privacy Policy, Terms). The phone top bar is solid and shows the logo and an Urgent help button.
- On phones the home screen fits between the top bar and the tab bar, chat opens full screen with chat history as a slide-over drawer (tap the chat to close it), Medicines uses a sticky search with swipeable rows and tabs, and Profile keeps the Save bar just above the tab bar. The layout is app-shaped so a future app can reuse the same screens.

## AyuTann reply status (3 December 2026)

- While AyuTann prepares a reply, the server streams real progress steps (`understanding`, `searching`, `found` with a count and publishers, `writing`) as NDJSON lines before the text (`onStage` in `conversation-manager.js`, written by `preview-api.js` and `temporary-chat-api.js`). `frontend/src/features/chat/ReplyStatus.tsx` shows them as a ticking list instead of a plain "Thinking"; AyuMann shows "Typing…".
- AyuMann ends replies with a hidden `[gesture:greet|reassure|explain|open|calm|think|nod]` tag. The manager strips it from every module's text and returns `reply.gesture` only for AyuMann; AyuMann safety replies always return `gesture: 'calm'`. The frontend and TTS cleaners also remove the tag, so it is never shown or spoken. `backend/test/reply-gesture.test.js` checks that `avatar-signal.ts` lists exactly the labels `reply-gesture.js` accepts. Each label maps to a clip pool in `AyuMannActor.tsx` (think and calm switch the base loop; nod is a head-only nod while listening). During AyuMann voice chat the chat dialog becomes see-through (`avatar-stage-mode`) and the 3D figure on the landing page listens, thinks and gestures with each reply. The rigging and export scripts live outside Git in `work/3d-sources/rigged/` (Blender 5.3: `rig.py`, `fingers.py`, `reshape.py`, `fitpose.py`, `build_head.py`, `portrait_fill.py`, `fit_silhouette.py`, `build_bib.py`, `snap_outline.py`, `fit_hands.py`, `scale_hands.py`, `snap_hands.py`, `paint_hands.py`, `compare.py`, `silhouette_check.py`, `project_bake.py`, `gestures.py`, `mixamo_clips.py`, `clip_bake.py`, `export_web.py`, `pose_sheet.py`, with `rebuild.sh <male|female> [step]` running the steps after the head in order). The figures are copies of the 2D portraits, pixel for pixel at rest. Every step shares one front projection (the portrait's head width sets pixels per metre; the top of the head is portrait row 1). `build_head.py` replaces the head and neck with a smooth head traced from the portrait's outline and shows the portrait itself on it (`portrait_fill.py` grows the portrait's edge colours outward first); `fit_silhouette.py` moves each arm, the torso and the legs to the portrait's outline row by row; `build_bib.py` replaces the modelled shirt front, collar points and bow inside the jacket's V with a surface showing the portrait; `snap_outline.py` then pulls every clothing vertex still outside the portrait's outline back onto it (splitting long edges that cross a gap) and pushes short edges out to it; `fitpose.py` and `fit_hands.py` fit the resting arm, wrist and finger pose to the portrait (`_REST` and `hands_<model>.json`, loaded by `gestures.py`; the fitted hand size is applied by `scale_hands.py`), `snap_hands.py` shapes the resting hands to the 2D hands' outline, and `paint_hands.py` paints the portrait's hands onto them, with the 2D hands' outline as the texture alpha; `project_bake.py` projects the portrait onto the rest of the clothing and bakes it into the clothing texture (hidden surfaces continue the nearest portrait colour; sleeves and trousers never take the 2D hand pixels, except the sleeve right at the wrist, which takes the 2D cuff band so the resting cuff edge is smooth but never seeds that fill; shirt-cuff faces hidden at rest are plain shirt white), writes the portrait's outline into the clothing texture's alpha for front-facing surfaces seen at rest, and prints the portrait frame in metres (`ORTHO`); `silhouette_check.py` reports where the resting 3D outline is wider or narrower than the portrait's; `export_web.py` writes the GLB. Animation: `gestures.py` holds the hand-keyed key poses and clips (resting pose, listening lean, hand-to-chin thinking, hand-on-heart empathy, namaste greeting, counting on fingers, speech beats, open hands, calm) and the Mixamo clips chosen for each figure from `work/3d-sources/mixamo/` (talking, meeting, greeting/wave, thankful, happy hand gesture, head nods; duplicates and arguing, head-shake, bored and salute clips are left out). `mixamo_clips.py` retargets a Mixamo clip onto the rig (T-pose to A-pose reference per bone, hips translation and legs dropped); `clip_bake.py` applies Mixamo motion as a change on top of the fitted resting pose, softens it (full arm movement, three-quarter body movement), trims long clips to their calmest lively window of at most 4.5 s, slows clips whose arms move faster than 240°/s (at most 1.6×) and eases every clip in and out of rest. Its body guard tests elbow, forearm, wrist, palm and fingertip points against the torso's outline slice by slice (from the clean resting mesh, up to the chest) and turns the upper arm out wherever a point would sink deeper than at rest, spreading the correction over neighbouring frames; `rebuild.sh` prints each clip's correction and remaining depth. Clips are exported at 10 samples per second (linear in between), which keeps each GLB near 4.5–4.8 MB. `pose_sheet.py` renders key poses front and side for checking by eye. `AyuMannActor.tsx` draws head, hands and clothing unlit (their shading is the portrait's) and uses an orthographic camera that maps that frame onto the portrait image's on-page rectangle, so the resting 3D figure lands exactly on the 2D one. It renders at twice the device pixel ratio (at most 3) so edges blend like the browser's scaled-down image, alpha-tests the clothing and hand textures (so the resting figure stops at the 2D outline), draws the traced head and painted hands double-sided, and draws the hands last over a cleared depth buffer so sleeves and legs never cut them; there is no speaking glow. The fitting steps move vertices one by one to match the portrait at rest, which crumples arms and hands once they move, so `scale_hands.py` stores the clean shape and `export_web.py` exports a moving shape with the fitted shape as a `Fitted` morph target. The moving shape is clean on the arms and hands (blended by arm weight) and on clothing within 4.5 cm of an arm at rest seen from the front (the fitting stretched it out to the 2D arm outline, so it would hang as frills once the arm moves); head, torso and legs keep their fitted shape. Near the wrists it also relaxes the source model's spiky sleeve hems and cuff edges along the arm and tucks each inner layer just inside the one over it (hand inside cuff, cuff inside sleeve). The GLB's vertex colour carries the arm share (red) and the hand share (green). The `Fitted` morph applies only while the figure rests, and so does the outline cut (alpha test, with mipmaps off on the cut textures) on the arms; head, torso and legs keep the cut in every pose. When a gesture or another loop moves the figure, the morph and the arm cut fade out over 0.3 s, the painted hands fade out, and two lit silver copies of the hands fade in: one drawn over everything but clipped at the wrist by the hand share, so cuff and sleeve rims never notch the hand, and one depth-tested in full, which closes the wrist between hand and cuff. Everything returns when the figure settles.
- AyuTann ends symptom replies with a hidden `[urgency:home|soon|now]` tag. The manager strips it and returns `reply.urgency`; replies from the deterministic safety checks for emergencies always return `urgency: 'now'`. The chat shows a green "Okay to care for at home", amber "See a doctor in 1–2 days" or red "Get medical care now" marker above the answer.
- Explanatory replies that cite sources show "Based on ICMR and WHO guidelines" (publishers shortened from the cited sources) above the Sources list.

## Code style and checks (3 December 2026)

- Every source file starts with a short comment saying what it does; comments wrap at 100 characters.
- Prettier formats the code (`.prettierrc.json`): run `npm run format`, or `npm run format:check` to verify. `.gitattributes` keeps Unix line endings.
- `.github/workflows/tests.yml` runs the backend tests, the frontend type-check/build and the browser tests on every push and pull request. Tests that need local-only data (the processed ICMR manifest, the SQLite index) skip when it is missing.

## Sign-up and accounts (test copy only, December 2026)

Accounts are off unless the server has `AYU_ACCOUNTS_ENABLED=true` with `AYU_ACCOUNT_SECRET` (32 or more characters) and the site is built with `VITE_AYU_ACCOUNTS=true`. The live site has none of these, so it keeps its device-only profile. Run `npm run dev:accounts` for the private test copy: accounts go to `work/accounts-test/` and emails appear at `/api/test-inbox`.

- `backend/src/accounts/account-service.js`: the `/api/account/*` routes for emailed codes, passwords, Google, sign-out, deletion, and saved profile and chats. Better Auth handles passwords and sessions inside our server; its own routes are closed except the Google return address.
- `backend/src/accounts/account-records.js`: saved profile and chats, always looked up by the signed-in person's id. Chats are compressed.
- `backend/src/accounts/account-attempts.js`: limits on guessing passwords and codes.
- `backend/src/accounts/account-database.js`: Neon connection, and the local database used by tests and the test copy.
- `backend/src/accounts/password-rules.js` and `frontend/src/features/account/password-rules.ts`: the same password rules for server and screen; a test keeps them in step.
- `backend/src/accounts/code-email.js`: the code email.
- `backend/migrations/008_accounts.sql`: account tables. Added to the live Neon database, empty, on 30 December 2026.
- `frontend/src/features/account/AccountPage.tsx`: the `/sign-in` page. `account-effects.ts`: the shake for a wrong code or password and the green wave for a right one. `LeaveDialogs.tsx`: sign-out and hold-to-delete dialogs. `account-vault.ts`: keeps the signed-in person's data in memory only and sends changes to the server.
- `frontend/src/services/accountClient.ts`: calls the account routes. `frontend/src/components/TopToast.tsx`: the short message at the top.
- `scripts/dev-accounts.js`: starts the test copy. `design/signup/`: the approved screen and email designs.
- Tests: `backend/test/accounts.test.js`, `frontend/tests/accounts.spec.ts` with `accounts-fixture.mjs`.

Still needed to switch accounts on for the live site: the email, Google and account settings in Vercel, and Publish app in Google.

Email: see [email setup](EMAIL_SETUP.md). `backend/src/email/email-settings.js` reads the sending and receiving settings, `send-email.js` sends, and `scripts/check-email.js` (`npm run check:email`) tests both.

Signing in is asked only for chat, voice and Profile. The front pages, emergency help and Medicines are open. `frontend/src/features/account/ProfileInvite.tsx` is the signed-out Profile page. See [Google sign-in setup](GOOGLE_SIGN_IN_SETUP.md).
- `backend/src/conversations/memory-notes.js` holds the rules for the small notes kept between chats: what may be read from a finished chat, who may know each note, when it fades and how AyuMann asks about it once. AyuTann never receives AyuMann's notes, only hints from the fixed `wellbeingHints` list. After a chat closes, `POST /api/preview/ayu/remember` makes at most two model calls. Notes are stored under `memory` in the person's `ayu_profiles` row, which the browser's own profile saves cannot read or change. `/api/account/memory` and `/api/account/forget` switch notes on or off, list and delete them. `frontend/src/features/account/memory-notes.ts` and `MemoryNotes.tsx` show the switch and the list in Profile. Tests: `backend/test/memory-notes.test.js`.
- `frontend/src/features/chat/starter-questions.ts` holds the two example questions on an empty chat: one general, one about an earlier chat with the same assistant, matched by local word lists with no model call. Chats with private subjects are skipped. Tests: `frontend/tests/starter-questions.spec.ts`.
- `backend/src/accounts/guest-messages.js` gives people without an account ten typed messages with each assistant and recognises them when they return, by a private cookie or by network and device type together. `frontend/src/services/device-note.ts` makes the device code and `frontend/src/features/account/GuestNotes.tsx` shows the rules, the count and the sign-up card. Voice and dictation always need an account. Emergency guidance is never limited.
