# Technical terms explained

| Term | What it means in AyuMitra |
|---|---|
| Agent skill | Instructions an AI coding agent can use for a particular task, such as reviewing code. |
| Plugin marketplace | A source of installable agent plugins. The Matt Pocock source lives in `.agents/plugins/mattpocock-skills/`. |
| Frontend | The website seen in the browser, including both assistant screens. |
| Backend | The program that checks requests, handles sessions and connects to data and models. |
| API | An agreed way for programs to request work. The website uses an API to start a chat. |
| LLM | A large language model that generates text, such as a development chat reply. |
| Gemini | Google's model family. The hosted development chain starts with Gemini. |
| Gemma | Google's model family used as an eligible fallback in development. |
| Model gateway | Code that selects approved providers and models and controls request limits. |
| Model fallback | Trying the next configured model after an eligible failure before answer text is sent. |
| RAG | Retrieval-augmented generation. The app can give an AI model selected passages for an eligible question. |
| Embedding | A numeric representation of text. Gemini Embedding 2 creates representations for eligible searches. |
| Vector | The list of numbers in an embedding. Comparing vectors helps match related meanings. |
| Indexing | Preparing material for lookup, such as adding passages to SQLite text search. |
| SQLite | A local database used for selected document passages and cached vectors. |
| Neon | The configured PostgreSQL and identity service for the signed-in app. |
| Database | Organized information that can be searched. Account profiles and document passages use separate storage. |
| Streaming | Sending reply fragments as they arrive so chat can display progress. |
| Session | A conversation with an identity, selected assistant and temporary history. |
| Token | A small unit of text counted by a model. An authentication token is a separate credential. |
| JSON | Structured text used in API messages and files such as the dataset registry. |
| Manifest | A catalog of what a collection contains, with details such as filename, source and file hash. |
| Authentication | Verifying who sent a request, such as checking a signed-in user's token. |
| Source citation | A reference to evidence used in a reply, such as a WHO document page. |
| Dataset | A collection of source material, such as PDFs kept for offline review. |
| Speech-to-text | Turning recorded audio into editable text. A transcript can fill the chat draft. |
| Text-to-speech | Reading text aloud using a browser voice or a configured speech adapter. |
| Environment variables | Startup settings such as the server port or local model selection. Private credentials also use server-side settings. |
| Route | The backend code that handles a particular API address, such as the request to start a session. |
| Adapter | Code that translates AyuMitra's request to the format another service expects. The Windows speech adapter and the Groq adapter use different speech engines. |
| Source fingerprint | A record of the source and extraction rules that tells the import tool whether a reviewed document needs to be processed again. |
| Local input classification | Checking a question on this computer before upload to distinguish general education from patient details and individualized medical decisions. |
| Structured output | A model response with required fields, such as an answer and reference IDs, that the backend can validate. |
| Request ID | A random identifier connecting a failed request to content-free error metadata without putting the conversation in logs. |
| Conversational pragmatics | Interpreting what someone intends in context, including indirect requests, corrections, humor and boundaries. |
| Vocative | A name or form of address used when speaking to someone. Ayu should use an established and welcome address. |
| Textual prosody | Using punctuation, pauses and sentence rhythm to express tone in writing. |
| Backchannel | A short acknowledgment that shows the speaker is being followed, without taking over the conversation. |


| Retrieval term | Plain-English meaning |
| --- | --- |
| Cosine similarity | Comparing vector directions, from -1 to 1. Related meanings can score highly; this does not prove clinical correctness. |
| Hybrid retrieval | Ranking references using both vector similarity and keyword/concept matches. |
| LRU query cache | A bounded memory cache that evicts the least recently used query vector first. Keys are hashed; entries expire after 15 minutes. |
| Embedding checkpoint | Committed vectors that a later run can reuse after a quota or network interruption. |


**Completed-response reveal** displays a reply in small word groups after the response has arrived. It is a visual effect. Streaming is the separate transport of text from the server while it is generated.

**Waveform** is the chat’s visual indication of microphone sample volume. Paused recording stops collecting audio samples, while Stop sends the recorded audio through the existing transcription path for review.

**Tailwind component recipe** is a reusable named style composed from Tailwind utilities with `@apply`. Contextual variants remain in the component layer so they share the same styling pipeline as utilities written in React.

**Visual baseline** is a fresh record of the current rendered application before a change, including screenshots and measured layout/styles. It protects current design choices during an implementation migration.

**Tab-only conversation thread** is an active conversation and draft held in the mounted browser application's memory. Switching threads restores that state without writing transcripts to browser storage. Expiry and privacy invalidation clear the retained state.

**Voice orb** is a visual indication of listening, thinking or playback state. Its microphone activity can reflect measured input volume; it does not itself perform speech recognition or generate replies.

**Playback cadence** is timing information from audio playback, such as measured sample amplitude or a browser voice's word-boundary events. The chat uses these local signals to animate voice bars without making another provider request.

**Silence detection** measures microphone volume locally. In voice-call mode a pause after speech finishes the recording, sends the recognized turn, and listening resumes after reply playback. Compact dictation still waits for Stop and returns an editable draft.

**Page flip** is a perspective rotation of a paper sheet, with separate front/back faces and spine shading. Reduced-motion mode changes pages immediately.

**Icon registry** supplies component source files directly into the project. Animate UI's icon source uses a shared animation core; wrapping a control with `AnimateIcon` lets its whole hit area trigger the animation.


**Medicine guide cache:** Public, sourced medicine education stored by normalized name so repeated searches avoid provider calls. A **brand-to-ingredient bridge** resolves a product name without displaying pharmacy catalog fields. It does not prove products are interchangeable. **Medication side-effect context** adds known possible effects to AyuTann after a user mentions a medicine; it does not diagnose the cause of a symptom.


**Source-grounded label simplification:** Rewriting public label facts while requiring matching source spans and retaining the original warning text. It is not clinical validation. **Responsive guide sections:** Four desktop cards become individually expandable sections on small screens; explicit text pages keep long warnings available without nested scrollbars.


**Catalog-to-guide bridge:** Matches an exact brand/strength composition to patient education without assuming different variants are interchangeable. **Brand dictionary:** Public medicine-name words matched locally in chat so symptom sentences are not sent as database search queries. **Prescription handling category:** Conservative reading guidance, not a verified legal schedule/market authorization. **Guide coverage:** Whether a source supports the ingredient guide, only some ingredients, an unreviewed label, or no verified guide.


**Formulation group:** Catalog records sharing normalized ingredient quantities, dosage form and release type. It removes duplicate search rows without declaring different medicines interchangeable. **Punctuation-insensitive medicine search:** A search key ignores spaces, hyphens and punctuation, while exact strength/form metadata remains intact. Complete medicine cards replace the previous text-page controls; long source content can extend the document.


**Ingredient-set suggestion:** One search result covering the same active ingredients across catalog strengths and forms. Its attached formulations describe the actual variants; grouping does not make them interchangeable. Missing-strength markers such as (NA) are omitted rather than interpreted as a dose.

## Local profile and consent

A **local test profile** is a simulated identity stored in this browser, not an authenticated cloud account. **Health personalization consent** allows an adult's optional snapshot to be stored on-device and used by local inference, or by the explicitly permitted hosted Gemini development adapter for consenting adults. **Temporary Chat** never writes a transcript to localStorage and discards its in-memory chat on dismissal. A **compact archive** stores at most 20 messages per thread and citation IDs, without PDF excerpts. These controls support testing; they do not constitute verified parental consent or a legal compliance certification.

**Hosted profile opt-in** (`AYU_ALLOW_HOSTED_USER_INPUT=true`) is a server-controlled permission for consented adult profile context in loopback Gemini development. It does not replace per-user health consent, external-processing consent, age restrictions or AyuMann clinical-data isolation.

**BMI (body mass index)** divides weight in kilograms by height in metres squared. It is an adult screening measure, not a diagnosis; the profile shows the entered-measurement calculation and category.

**FHIR R4 collection** organizes user-reported information into healthcare resource types such as Patient and Observation. A resource-organized export alone does not establish clinical validation, certification, or compatibility with every health system.

**Clinical takeaway** is an AyuTann reply the user explicitly chooses to keep. It is separate from temporary chat and optional transcript history, and is not a clinician-reviewed medical record.

## Serverless preview terms

**Stateless session:** a signed, expiring session that another function instance can validate without a shared session database. **History receipt:** an HMAC signature over a hash of bounded previous turns, preventing clients from inventing assistant history. **Lexical preview fallback:** searching only reviewed reference notes by words, without the excluded local SQLite/vector corpus. These are preview deployment features, not full authentication or production clinical retrieval.

**Dependency hoisting:** npm may install a shared package in root node_modules instead of inside each workspace. Launch scripts should resolve it from the workspace's package context. **Same-origin preview request:** the browser origin exactly matches the host serving that deployment; allowing branch deployments does not allow a different Vercel app to call this one.

**Web Speech API:** browser-provided recognition and speech synthesis. Recognition can use the browser vendor's service; it is not a guarantee of offline processing. **BCP-47 language tag:** a language/region label such as hi-IN or or-IN used to request recognition and an installed voice.

**Clinical mirror:** approved public reference text and vectors copied from the local index into separate Neon tables; this is retrieval, not model training. **Cosine similarity:** compares vector direction; here Postgres calculates it over 768-element real arrays. **GIN full-text index:** an index for matching words in the generated search_tsv column. **Readable document slug:** a stable title-based label instead of an opaque file hash; original hashes remain separate provenance fields.

**Transient attachment** is a file read in the current browser tab and sent with one model turn. It is not uploaded into an AyuMitra file store or copied into saved conversation history. Provider processing still applies.

**Signed recovery proof** is the previous anonymous session token plus a server-signed receipt for the exact recent turns. It lets a refreshed preview continue verified history without a database or re-running earlier model requests.

## Gemini Live voice

- **Ephemeral token**: A single-use, short-lived credential that lets the browser connect to Google Live without receiving a server API key.
- **AudioWorklet and PCM**: A browser audio processor turns microphone frames into raw 16-bit mono samples. Ayu sends them at 16 kHz and plays returned samples at 24 kHz.
- **Barge-in**: A Live interruption event stops the audio already scheduled to play when the user starts speaking again.


## Selectable Sarvam speech

- **Saaras v4**: Sarvam's transcription model, which turns a short recording into text in its original language.
- **Bulbul v4 Flash**: Sarvam's speech model, which turns a bounded portion of the displayed reply into audio. A speaker ID belongs to a particular model version.
- **Voice provider switch**: The server's `VOICE_PROVIDER` setting selects speech services without changing the chat model or sharing API keys with the browser.


- **Detected speech language**: A tag such as `od-IN` returned by transcription. It guides the next automatic-language reply without replacing the user’s words or overriding a forced language selection.
- **Clinical query enrichment**: Adding recognized English symptom concepts for document search while preserving the original regional transcript for the assistant. It does not establish a diagnosis or guarantee that a relevant document exists.

- **Recorded audio container**: WAV, WebM, MP4, or Ogg packages sound samples. Sarvam uploads preserve the declared format; the server checks mono channels, duration and size before provider access. MP3 is the compressed format used for returned Sarvam speech.

- **Transliteration** changes the writing script while preserving pronunciation. Before Sarvam playback, Romanized Indic replies can be converted to native script; this is separate from translating meaning into another language.

## Medicine catalog terms

**Catalog summary:** public dataset information presented as education, without claiming independent clinical review. **Normalized ingredient:** a common spelling used to match Indian/US ingredient names; it does not equate doses or release forms. **Duplicate-ingredient check:** identifies shared ingredients across selected products, but does not verify interaction safety. **Atomic replacement:** the database keeps the old table if ingestion fails before the import transaction commits.

## Generic medicine

A generic medicine here means one active-ingredient combination, whatever the brand. Dolo 650, Calpol and Crocin are brands of the generic Paracetamol. The **generic key** is the cleaned, sorted list of ingredient names (for example `domperidone+pantoprazole`) used to group brands and to search.
