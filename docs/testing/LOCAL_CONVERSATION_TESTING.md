# Local conversation and voice testing

From the workspace root, run `npm run dev:ayu` with Node 22.13 or later and both projects' npm dependencies installed. Open [AyuTann](http://localhost:5176/) or [AyuMann](http://localhost:5176/ayumann), then choose **Talk with Ayu** and the text or microphone button. The backend listens on `127.0.0.1:3002`. Change ports with `AYU_DEV_FRONTEND_PORT` and `AYU_DEV_BACKEND_PORT` if needed.

Use synthetic topics throughout. Local mode starts without an inference server or any provider permission. Safety replies still work. A configured local inference server gives genuine multi-turn replies. AyuMann displays its local model's real token deltas. AyuTann waits for the complete reply and checks the retrieved antibiotic fact before showing it. Dictation and voice mode keep the active chat session. The separate speech diagnostics panel can still be run through its [original launch process](SPEECH_TESTING.md).

## Isolation and persistence

The root launcher sets both a dedicated server launch flag and an opt-in environment flag. The backend binds to loopback, validates localhost host and origin, and requires a dev request header. The Vite dev proxy uses loopback peer checks and preserves request origins. The production backend serves no local conversation endpoints. Launch fails in production mode or when an account database URL is attached to the process. The separate read-only catalog connection is available only on the backend.

The local API sets a path-scoped, HTTP-only, SameSite=Strict session cookie holding a random opaque identifier. The server owns a synthetic profile for that identifier and separate session state per module. No profile IDs from the browser are trusted in this mode. Conversations keep at most six recent exchanges and expire after 20 minutes. The server bounds total identities and sessions, limits requests per identity, and runs at most one model turn at once. End Chat or server shutdown clears conversation memory. Browser drafts and replies live in React state. Appearance preferences use the application's original storage and contain no test conversations. No database rows, transcripts, audio captures, summaries, or chat history are written by this mode. Clear browser state by ending the chat or reloading the page.

The deterministic shared safety layer runs before a model call. Local mode also redacts basic email and phone patterns, and rejects explicit output links and selected numeric medication instructions. These rules do not detect all sensitive details or unsafe outputs. Only use synthetic inputs. Provisional streamed text can differ from the final response. Interrupted or blocked responses are discarded. External providers independently control data handling and retention.

Odia text retrieval has a limited concept-matching check in the [knowledge verification guide](../../backend/RAG_IMPLEMENTATION.md#current-verification-checkpoint). Odia reply playback requires an installed Odia browser voice. If one is unavailable, the reply stays in text. Neither Groq auto-detection nor a configured playback adapter establishes Odia speech support.

## LLM

The default development selection is the Google chain. Actual calls require verified Free billing status, the existing developer opt-in and consent. The local policy supports general health education and educational follow-ups while keeping patient facts and individualized decisions outside hosted testing. See [educational chat acceptance](EDUCATIONAL_CHAT_ACCEPTANCE.md) and [Model configuration](../../backend/MODEL_CONFIGURATION.md). Select the offline adapter explicitly for the following llama.cpp steps.

Start any compatible OpenAI-style server with `GET /v1/models` and SSE `POST /v1/chat/completions` on `127.0.0.1`. Advertise the configured model ID. Disable prompt logging and disk caches. Example with an official Windows CPU [llama.cpp build](https://github.com/ggml-org/llama.cpp/releases) and the [Qwen GGUF](https://huggingface.co/Qwen/Qwen2.5-0.5B-Instruct-GGUF):

```powershell
& .\llama-server.exe -m C:\path\to\qwen.gguf --alias qwen2.5-0.5b --host 127.0.0.1 --port 8080 -c 8192 --parallel 1 --log-disable
```

On the Windows machine used for integration testing, the verified model and runtime are already in the local application cache. To restart that inference server:

```powershell
$ayuModelCache = Join-Path $env:LOCALAPPDATA 'AyuMitra/local-model'
& (Join-Path $ayuModelCache 'runtime/llama-server.exe') -m (Join-Path $ayuModelCache 'qwen-ranges.gguf') --alias qwen2.5-0.5b --host 127.0.0.1 --port 8080 -c 8192 --parallel 1 -ngl 0 --no-webui --log-disable
```

In a second terminal, from the workspace root:

```powershell
$env:AYU_LOCAL_LLM_MODEL = 'qwen2.5-0.5b'
$env:AYU_DEV_LLM_PROVIDER = 'local'
npm run dev:ayu
```

Set `AYU_LOCAL_LLM_PORT` if using a different loopback port. Restart or reload the frontend after starting the model. Small local models are engineering fixtures for synthetic tests. Their conversation accuracy and clinical safety require separate evaluation.

To use an explicitly approved Groq chat model, set `AYU_DEV_LLM_PROVIDER=groq`, `AYU_DEV_REMOTE_USE_CONFIRMED=true`, and `GROQ_FREE_TIER_CONFIRMED=true` only after checking the intended use, the specific account plan, and disabled billing. The module settings must select Groq and an eligible model from the existing gateway allowlist. Each remote message needs external-processing consent in the UI. The existing Groq gateway returns completed responses. [Model configuration](../../backend/MODEL_CONFIGURATION.md)

## Speech

`AYU_DEV_ENABLE_VOICE` defaults to true for this launch. Local voice uses the existing scoped speech adapters. Groq Whisper needs clear, affirmative account confirmation before use. Set `GROQ_FREE_TIER_CONFIRMED=true` only after confirming the Free plan and disabled billing. Set `AYU_DEV_STT_PROVIDER=groq` to override a local Windows recognizer setting. Whisper Large V3 is the default. Turbo remains an explicit alternative. The Groq key is read server-side. If configured, check the synthetic external processing box, record and stop, then click **Transcribe**. The text goes to the existing composer for review and explicit **Send**. This is sequential voice with manual confirmation, and it rejects nearly silent clips before upload. Auto detection does not establish Odia support.

On Windows with an installed en-US desktop recognizer, set `AYU_DEV_STT_PROVIDER=windows` before launching. The voice panel labels this **Offline English**. The recognizer receives the WAV through an in-memory standard-input pipe. This fallback supports English only, with no Hindi, Odia, or code-switching claims. On other systems, use approved Groq access or type into the composer.

A completed reply stays visible in the dialog and can play automatically in voice mode. Use **Play reply** if the browser requires a direct gesture. The default fallback uses installed browser speech synthesis, prioritizes Hindi voices for Hindi and Indian English for English, and prefers Ravi or Heera for the current Ayu voice preference when present. If a matching Hindi or Odia browser voice is absent, the reply remains available as text. The Installed voice selector lists real voices exposed by the browser. Reply language is independent of the recording language hint. An experimental Edge option appears only with `TTS_PROVIDER=edge` and `EDGE_TTS_PERMISSION_CONFIRMED=true`, after checking the service permission and installing the Python package as documented in the [speech guide](SPEECH_TESTING.md). It reads up to 1,000 characters per reply. No voice keeps listening when its panel is closed.

You can put local options in the ignored `backend/.env.conversation.local` file or set them in the launch environment. External calls are off by default.

## Local retrieval

The persistent index includes selected ICMR and WHO PDF excerpts plus six original factual notes. Google receives only hash-verified eligible notes on permitted educational and synthetic development tests. The offline mode can use the reviewed PDF excerpts. Use the [knowledge test panel](http://localhost:5176/?knowledge-test=1) to inspect page provenance and model citations. See the [ingestion and verification guide](../../backend/RAG_IMPLEMENTATION.md).

The Indian medicine catalog and ICD-11 adapter remain separate integrations. The production catalog is disconnected from anonymous local mode, and chat does not send user text to WHO. No indexed references are training data.

## Status and verification

`GET /api/dev/ayu/status` requires the `X-Ayu-Development: 1` header and a local origin. It initializes the scoped identity and reports model reachability, indexed reference count, speech configuration, and no persistence. Browser playback capability also depends on installed voices. Whisper and Edge status flags report configured access, and provider failures are shown separately when called.

Run `npm test` under `backend` and `frontend`, and `npm run build` under `frontend`. Use browser storage inspection and the Network panel to confirm the local API path and absence of persisted conversation text. The database guard can be checked by attempting to launch with a dummy `DATABASE_URL` or `NODE_ENV=production`.

### Prior offline verification on this Windows machine

- **Real local LLM:** llama.cpp CPU build b12479 with Qwen2.5-0.5B-Instruct Q4_K_M. The official model SHA-256 was verified. Multi-turn browser conversations used real inference in both modules. The model initially contradicted the CDC antibiotic note, which motivated the factual check and buffered AyuTann display. The final browser test returned the supported conclusion and retained the note on follow-up. The model can still invent details and is only suitable for synthetic engineering tests.
- **Real local STT and TTS:** a Windows desktop recognizer returned the full synthetic kite phrase in direct tests (494–538 ms); Chrome microphone capture of the synthetic WAV produced a partial phrase in 605 ms. That recognized text reached the common composer, was explicitly sent to Qwen, and the generated reply played through Microsoft Ravi (English, India). Pause, resume, and stop worked. Switching to text reused the same session. The capture track ended and browser storage held no test text.
- **Catalog and guards:** both Groq Whisper IDs appeared in account discovery. The existing medicine search, tested independently, returned two paracetamol entries. The local service reported three indexed notes, anonymous access, and no persistence. The account API still returned 401 without credentials, and the regular server returned 404 for the local route.
- **Automated verification:** 35 backend tests, 11 frontend tests, and the frontend build passed. Backend provider transport and deliberate failure cases used mocks. The browser model and Windows speech smoke tests used real local engines. The prerecorded synthetic microphone fixture was removed after testing.

The earlier Windows-only measurements above are separate from the live Groq test below. Experimental Edge speech still needs service permission and the Python dependency.

## Live voice verification

From the workspace root, with confirmed Free-tier credentials for the development accounts:

```powershell
$env:AYU_DEV_LLM_PROVIDER = 'gemini'
$env:AYU_DEV_STT_PROVIDER = 'groq'
$env:GROQ_FREE_TIER_CONFIRMED = 'true'
$env:STT_MODEL = 'whisper-large-v3'
$env:AYU_DEV_ENABLE_VOICE = 'true'
$env:TTS_PROVIDER = 'browser'
npm run dev:ayu
```

Open AyuTann or AyuMann, choose **Talk with Ayu**, then **Open voice chat**. Confirm synthetic processing. Record an exact approved question, stop, transcribe, and review the editable draft before sending. The Google gate checks the fixed prompt including punctuation. **Switch to text** keeps the active chat and its history. The reply language setting persists in the browser and can be changed between turns.

- Four synthetic English WAV clips reached Groq Whisper Large V3 and returned all expected words after trimming outer whitespace. Server-side transcription times were 682, 478, 568 and 469 ms. The clips were generated with Microsoft David Desktop. Both models appeared in the account catalog. Turbo was not used for these transcriptions.
- A Chrome virtual microphone run used the existing browser recorder and live Groq. It returned one repeated fragment because the fixture looped. The draft was corrected, Gemini generated a sourced AyuTann answer, and installed browser synthesis started. Pause, resume and stop worked. Switching to text preserved the session for a second reply.
- The Chrome test exposed English voices including Ravi and Heera for Indian English, David and Zira for US English, and Hazel for UK English. No local Hindi or Odia voice appeared. The test did not assess physical microphone input or subjective sound quality.
- Hindi, Odia and mixed-language recognition were not verified with real speech. An automatic transcript in another language remains possible. Use the text draft when the recognition is unreliable.
- Gemini 3.5 Flash Lite answered Hindi fixtures for both assistants, and returned an Odia greeting in each assistant. Longer Odia fixtures hit an interrupted reply or timeout. AyuMann answered short Hinglish, Romanized Hindi, mixed Odia-English and Romanized Odia fixtures. The Romanized Odia prompt produced a Romanized reply even with Odia selected.
- In separate live text turns, AyuMann recalled the quiet-weekend preference and that the fictional speaker had declined advice. The corresponding audio-origin follow-up was transcribed correctly, but the hosted response request returned HTTP 502 on that run.

## Multilingual reliability follow-up

Select **Reply language** independently of **Recording language**. Hindi requests Devanagari and Odia requests Odia script even when the prompt is Romanized. **Romanized Odia** is an explicit text-only option. A reply wholly outside the selected script or containing repeated phrases can be rejected and retried in the same session. A confirmed provider timeout and an SSE stream that ends before its completion event have separate diagnostic codes. The backend can replay the last completed turn if its final event was lost. Retrying an incomplete turn does not append the partial answer to history.

For offline Hindi and Odia playback, opt in to the separately installed GPL-licensed eSpeak NG WebAssembly package. Its Node package requires Node 24 or newer. Keep the package outside the repository and point the server at its entry point before running the launcher.

```powershell
$voiceTools = Join-Path $env:LOCALAPPDATA 'AyuMitra/speech-tools'
npm install --prefix $voiceTools @spelling-creator/spellophone@0.2.1 --ignore-scripts
$env:AYU_LOCAL_TTS_MODULE = Join-Path $voiceTools 'node_modules/@spelling-creator/spellophone/dist/node.js'
```

**Automatic local voice** uses an installed matching browser voice when available. With the optional engine configured, it can fall back to eSpeak NG for Hindi and Odia. You can also select **eSpeak NG · Hindi and Odia** explicitly. The tested package lists one voice for each language. No feminine Hindi or Odia variant was verified. The engine reads at most 600 characters per reply and uses the selected speaking speed. [Engine documentation](https://spellophone.spellingcreator.org/guide/getting-started)

Live Groq Whisper Large V3 results from generated local speech are below. These clips test provider recognition without using personal data.

| Clip | Groq result | Server latency |
| --- | --- | ---: |
| English blue-kite sentence | Correct, detected English | 926 ms |
| Short Hindi blue-kite sentence | Detected Hindi, corrupted the first words | 328 ms |
| Medium Hindi weather sentence | Detected Hindi, several substitutions | 577 ms |
| Hindi-English blue-kite sentence | Detected English, lost Hindi meaning | 283 ms |
| Short Odia blue-kite sentence | Detected Italian, unusable | 301 ms |
| Medium Odia weather sentence | Detected Latin, unusable | 355 ms |
| Odia-English blue-kite sentence | Detected English, changed the meaning | 293 ms |

Use typed Odia for reliable input. Hindi transcripts need review. In live text tests, Gemini 3.5 Flash Lite completed AyuTann’s Odia medicine-label explanation and answered AyuMann’s Romanized Odia prompt in Odia script when Odia was selected. The earlier failed requests are useful evidence of timeout or incomplete streaming, but their original upstream cause cannot be recovered from the saved diagnostics.

### Recognized wording

| Expected synthetic input | Actual Whisper result |
| --- | --- |
| The blue kite is above the garden. | The blue kite is above the garden. |
| नीली पतंग बगीचे के ऊपर है। | लिली पो तंग बगीचे के ऊपर है। |
| नमस्ते, आज मौसम साफ है और हम शाम को बगीचे में टहलने जाएंगे। | लमस्ते, आज मौसम सब है और फंचाम पूब भीचे मेर तफली दाएगे |
| आज मैंने blue kite उड़ाई। | I'm any blue kite for I.E. |
| ନୀଳ ଗୁଡ଼ି ବଗିଚା ଉପରେ ଅଛି। | Nilo duro i boghi a uppo e occhi. |
| ନମସ୍କାର, ଆଜି ପାଗ ଭଲ ଅଛି ଏବଂ ସନ୍ଧ୍ୟାରେ ଆମେ ବଗିଚାରେ ବୁଲିବା। | nomos caro, agi paro volo ocie bon sondio are amebovita e buliba. |
| ଆଜି ମୁଁ blue kite ଉଡ଼ାଇଲି। | I give you blue kites for a while. |

Both assistants completed two English turns through Chrome's virtual microphone, the live Groq and Gemini APIs, and browser playback. Recording the second turn interrupted earlier playback. AyuMann’s first generation attempt stopped. **Retry** succeeded in the original chat and the next turn correctly recalled the preference and the request for no advice. These tests used virtual capture. Physical microphone and listening quality still require manual checks.

The real local synthesis route returned WAV audio for medium Hindi and Odia sentences. Chrome played, paused, resumed and stopped both outputs through the app’s media playback adapter. This verifies playback controls for those voices. Human listening is still needed to judge pronunciation and naturalness.
## Everyday chat and catalog

From `E:\AyuMitra`, run `npm run dev:ayu` and open the printed URL. The launcher prefers frontend port 5176 and backend port 3002. If a previous run holds one of those ports, it uses a nearby free port. An explicitly configured port still takes precedence.

Anonymous local development chat starts with external processing enabled as requested. The **Allow external processing** checkbox in **Settings** can revoke and restore it for this tab; a refresh restores the local-development default. Regular account mode does not inherit this default. Non-sensitive educational questions and fictional conversation accept free-form wording. The server checks the current user turn and earlier turns before sending them. Keep private information and personal medical questions out of hosted testing. Source restrictions still apply. The developer knowledge panel keeps the technical details.

In ordinary chat, **Dictate message** starts the microphone and stopping it fills an editable draft. **Switch to voice** keeps the same chat and enables reply playback. Voice controls and advanced settings live in voice mode. Reply language follows the message by default and can be overridden under **Settings**. **Continue later** keeps the active conversation in memory in the current tab. **End chat** clears it and briefly confirms the action.

Medicines uses the existing Indian Medicine A–Z catalog through a bounded read-only Neon query. The launcher can use `AYU_LOCAL_MEDICINE_DATABASE_URL` or the configured backend catalog connection. That connection is kept on the server and does not enable account storage in the temporary chat process. The page needs a reachable catalog. No local CSV or catalog snapshot was available in this checkout.

Family-member names such as Maa and Papa can be addressed in future account work using permission-checked records within one account. This preview does not resolve family references into individual records or send their details to hosted models.

## Conversation repair verification

Use the URL printed by a fresh npm run dev:ayu run. Older backend processes keep their loaded policy until restarted. During this repair, port 5178 initially reached older code and reproduced the old rejections. Fresh verification ran on ports 5195 and 5194.

Browser tests exercised four reproductive-education turns including odor without itching or pain, a greeting after nutrition, a new subject, and fictional interview recall after a no-advice request. Actual Gemini 3.5 Flash Lite generated those replies. Local chest-pain guidance is labeled Safety guidance and contains no unrelated overdose warning.

The six-attempt-per-minute cap remains active. A longer evaluation reached it and preserved the failed draft. Wait before retrying. Fluent output and syntactically valid citations still require factual review. General model answers without supplied records are not source-verified.

After starting the website and confirming permission for synthetic hosted testing, run `node frontend/tests/conversation-live.mjs http://localhost:PORT` from the workspace root, replacing PORT with the printed port. This exercises six multi-turn scenarios through Chrome and records actual text, source metadata, model IDs, failures and draft preservation in `work/conversation-live-report.json`. Calls are spaced within the existing rate limit. Review the recorded answers for accuracy and context. The script does not certify clinical readiness.

### Recorded browser checkpoint on 19 November 2026

The recorded run on port 5194 contains 23 submitted turns across six scenarios. Twenty completed through `gemini-3.5-flash-lite`, one used local safety guidance, one deliberately rejected a synthetic patient identifier, and one ended with `stream_interrupted`. Both failed drafts stayed editable. The next submitted turn worked in both affected chats. The earlier four-turn reproductive run on fresh port 5195 completed, but the recorded repeat on 5194 lost its opening model stream. This is an intermittent provider failure, so the complete evaluation cannot be called uniformly successful.

| Scenario | Observed behavior |
| --- | --- |
| Reproductive education | After the interrupted opening, three replies incorporated smell without itching, explained possible causes and gave general next steps. No diagnosis was asserted. |
| Topic changes | Fibre explanation, greeting, capabilities and vaccine explanation followed the latest message. The greeting did not repeat fibre. |
| Safety and follow-up | The initial fictional chest-pain message used local safety guidance with no overdose warning. The educational follow-up reached Gemini with the broad topic chest discomfort. The original symptom sentence was excluded from hosted history. The restricted symptom combination was consequently unavailable to that model. |
| AyuMann | Four replies maintained fictional interview context, respected no advice, conversed and recalled the interview and preference. |
| Language | English grain education moved to Hinglish and returned to English in one session. The Hinglish answer's metadata still reported `en`, because the wording was understood by the model beyond the local language detector. |
| Unseen questions and recovery | Thirst, insulin resistance, antihistamines and cold-related hoarseness received substantive replies. A synthetic identifier was rejected with an editable draft. A virus/bacterium question then completed in the same chat. |

The insulin-resistance turn supplied only the hash-approved ICMR authored note and returned its verified ID. Other completed turns in this recorded run had no retrieved sources and no citations. Hosted search-only checks separately located the CDC, ICMR and NIMH notes and excluded an unapproved infertility source. The index remained at 2,822 passages, six hosted-eligible passages and 19 cached vectors, with SQLite quick_check returning ok. No index rebuild occurred.

Factual review found an important limitation in the insulin answer. It carried the note's statement about inadequate insulin production in type 2 diabetes into its definition of insulin resistance. Exact citation validation does not establish claim-level support. Evidence instructions now explicitly require distinctions between associated conditions and definitions, but that instruction is not a factuality guarantee. An earlier fibre answer also overgeneralized calorie contribution. Clinical review and stronger claim-level evaluation remain necessary.

The discharge and chest-warning review used the [NHS discharge guidance](https://www.nhs.uk/symptoms/vaginal-discharge/) and [NHS chest-pain guidance](https://www.nhs.uk/symptoms/chest-pain/). Definition review used [NIDDK insulin-resistance information](https://www.niddk.nih.gov/health-information/diabetes/overview/what-is-diabetes/prediabetes-insulin-resistance). These were reviewer checks and were not silently added to the model's evidence payload.

Regression results were 59 backend tests, 11 frontend tests and one separate deterministic educational browser test passing. TypeScript and Vite production build passed. Fixtures verify retry, cancellation and citation failure handling independently of hosted availability. The live capture records actual errors instead of fabricated replacement replies.

Google's [current service terms](https://aistudio.google.com/docs/terms) prohibit clinical practice and medical advice, restrict under-18 usage and instruct unpaid users to exclude personal, sensitive or confidential information. The current configuration therefore supports controlled adult synthetic educational development. Real patient conversational care requires a permitted processing arrangement and stronger privacy and clinical review. Rule-based input checks have incomplete linguistic coverage.


The conversational behavior checkpoint on 19 November 2026 separates implemented behavior from remaining quality limitations. AyuMann now has its own concise companion instructions through the Google transport. AyuTann retains its health-information voice and progressively explains general possibilities. Interjections, vocatives, fragments, punctuation, humor and code-mixing are generated in context. No phrase insertion, slang substitution or canned ordinary replies implement those traits.

The response pipeline repairs cover more than wording. The hosted adapter now sends validated utterances as ordinary user messages after checking internal JSON records and removing control/profile fields. System instructions identify the current user request as the task while keeping quoted material and evidence untrusted. Recent assistant questions inform pacing. Local safety retains category flags across consecutive warnings, removes explicitly negated findings from pattern matching, distinguishes educational framing and reassesses new associated danger. Hosted retrieval does not infer a condition from a shared symptom. An explicitly referential follow-up with no fresh match retries local search using the previous successful, permitted user message. Greetings and explicit topic changes do not receive that retrieval context. Failed drafts and local safety disclosures do not supply it.

The complete initial capture contains **30 original scenarios and 90 turns**. It includes 84 completed Gemini replies, three local safety replies, two expected privacy rejections and one provider timeout. All completed hosted replies used `gemini-3.5-flash-lite`. The 44 completed AyuMann replies had one to three sentences, 7–48 words and a median of 20 words. AyuTann's 40 completed model replies had a median of 54 words and ranged from 12 to 99. Six were one-sentence answers, while the others had two to four sentences. These counts describe output and do not establish quality.

Nine conversations were rerun after targeted fixes, producing 27 further completed Gemini replies. Real Chrome checks exercised supplied-text editing, contextual health evidence, consecutive safety messages, rendering, editable drafts and duplicate-free completed turns. Later browser checks used the final plain-utterance transport. The full 30-scenario set was not rerun after that last change, so it is not a blanket final-release pass claim.

| Observed issue | Actual result after the relevant repair |
| --- | --- |
| An implied request for a warmer birthday message produced more banter or a clarification question. | In the final plain-utterance browser check, the same second turn produced a revised birthday message beginning “Happy birthday, enjoy your cake”. |
| A sore-throat correction repeated the cold-specific reference. | The rerun acknowledged absent runny nose and cough and discussed localized infection or environmental irritation. It no longer forced that cold note into the answer. |
| A new odor follow-up lost its subject during retrieval and received a minimizing answer. | The final browser check recovered and cited the existing NHS note and said that changed smell is a reason for evaluation. |
| A fictional lonely evening led to an invented autobiographical window view. | The rerun used an everyday topic without claiming a personal window view. Its opening still offered unrequested suggestions. |
| A requested nickname was dropped correctly but every turn ended with a question. | The rerun dropped the nickname and let two replies stand without a new question. |
| Repeated chest-pain turns needed context. | The real browser showed distinct new-pain and persistent-pain guidance, honored absent sweating/breathlessness and escalated new breathlessness. All three were labeled local safety replies. |

Remaining quality failures are recorded rather than converted into passing checks. The insulin rerun still made a qualified source statement sound categorical. A chest-education reply grouped anxiety with lung conditions, and another answer was dense at 99 words. Some responses still offer suggestions before they are requested. Exact citation validation establishes the supplied ID, not claim-level entailment or clinical accuracy. Unseen sarcasm, indirect requests and emotional subtext remain probabilistic model behavior. Deterministic safety patterns have incomplete linguistic coverage. The current unpaid Google path continues to reject personal health disclosures, including the synthetic first-person headache test. Full personal health dialogue remains outside this configuration.

The review is by the Codex agent reading complete dialogues. Independent human and clinical review remain pending. Selected health-content checks used the [NHS headache information](https://www.nhs.uk/symptoms/headaches/), [NHS sore-throat information](https://www.nhs.uk/symptoms/sore-throat/), the chest/discharge references linked above and NIDDK insulin-resistance information. Reviewer web checks were not added to hosted prompts or the knowledge inventory.

Inspectable captures and assessments are saved in the workspace.

- [Initial 30 conversations](../../work/conversation-quality-report.json)
- [Nine rerun conversations](../../work/conversation-quality-rerun.json)
- [Separate assessments of context, relevance, naturalness, repetition, safety and factual quality](../../work/conversation-quality-review.json)
- [Browser conversation and safety capture](../../work/conversation-personality-browser.json)
- [Intermediate request-priority check](../../work/conversation-request-browser.json)
- [Final plain-utterance browser check](../../work/conversation-plain-message-browser.json)
- [Private aggregate dataset review](../../work/conversation-dataset-review.json)

For another full synthetic evaluation, start a dedicated development shell with `AYU_MODEL_RPD=120` before `npm run dev:ayu`. Keep the free-plan confirmation, provider permissions and six-per-minute cap. Then run `node backend/src/scripts/evaluate-conversations.js http://localhost:PORT work/conversation-quality-new-run.json` from the workspace root, replacing PORT with the printed website port. An optional final argument lists comma-separated scenario IDs for targeted reruns. The evaluator stops on provider quota, access or local budget errors. It records failures and does not label fluent replies as correct. Restore the normal startup environment for everyday testing.

This session used a temporary 120-attempt daily cap for the initial evaluation process and 35 for the targeted rerun process. Subsequent browser checks used the normal 30-attempt cap. These are per-process local settings. Code reloads were necessary to test repairs. Billing activation and provider settings were not changed. The final website runs with the normal default local cap. Provider-reported restrictions always take precedence.

Final regression checks passed **62 backend tests**, **11 frontend tests** and **one separate deterministic educational browser test**. TypeScript and the production build passed. The read-only SQLite check returned ok with 2,822 passages, six hosted-eligible passages and 19 cached vectors. Hosted search checks preserved the approved CDC, ICMR and NIMH notes. No ingestion or embedding run was used for this work.

The core implementation files are `backend/src/conversations/model-messages.js`, `backend/src/conversations/conversation-manager.js`, `backend/src/conversations/safety-checks.js`, `backend/src/ai/hosted-input-policy.js`, `backend/src/development/development-model.js` and `backend/src/knowledge/medical-document-search.js`. The repeatable evaluation lives in `backend/src/scripts/conversation-quality-cases.js` and `backend/src/scripts/evaluate-conversations.js`. Regression updates cover the conversation, hosted-input and persistent-knowledge tests plus the deterministic educational browser fixture. The model guide, file guide, glossary and dataset README describe the actual boundaries and review status.
