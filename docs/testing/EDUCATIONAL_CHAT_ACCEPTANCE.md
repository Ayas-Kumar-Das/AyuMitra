# Educational chat acceptance

The screenshot failure came from `approvedGooglePrompt`: a fixed benchmark list and greeting patterns rejected a normal educational question before the provider request. Reproductive-health terminology is not a reason to reject education. The fixed benchmarks now serve as test examples, rather than the whole permitted conversation space.

## Scope and evidence

The hosted development route uses the local `education-1` rule policy. It distinguishes educational explanations, harmless conversation, reviewed synthetic benchmarks, individual medical decisions, patient facts and unsupported input. General questions do not have to match an exact example or a list of disease names. Short follow-ups inherit educational context only from successful prior educational turns. A denied turn never enters model history, so an ordinary question can follow it in the same chat.

The exact regression is:

> Why am I experiencing more white vaginal discharge than usual during my current ovulation phase? What could be causing this increase, and is it normal?

Locally, the request becomes: “Why can people experience more white vaginal discharge during the ovulation phase? What could be causing this increase, and is it normal?” The original wording remains in the browser's temporary display. Retrieval and hosted history use the generalized wording. This is an educational explanation, not an assessment of the speaker. Only recognized question framing is generalized. Patient histories, identifiers, measurements, onset details and individualized decisions are rejected, rather than summarized and uploaded. Every outgoing user turn is checked again at the Google adapter boundary; context fields are removed and saved profile/memory context is rejected.

[Google's API terms](https://ai.google.dev/gemini-api/terms) prohibit clinical practice/medical advice and submission of sensitive, confidential or personal information to unpaid services. They also restrict under-18 access. The educational/generalized route is the project's implementation of that distinction, not a provider certification or a claim that every first-person health disclosure is permissible. Existing account confirmation, developer opt-in, adult testing scope, external consent, quotas, loopback isolation and provider safety settings remain in place. No new provider, billing change, clinical mode or UI feature was added.

[Google's safety guidance](https://ai.google.dev/gemini-api/docs/safety-guidance) warns that static blocklists can have unintended effects and calls for application-specific evaluation. This rule policy is bounded and regression-tested; it is not a trained semantic classifier, exhaustive patient-data detector or clinical safety validation. Unknown personal narratives remain outside hosted testing. Speech controls are unchanged; this acceptance covers typed text only.

Two original factual notes provide relevant RAG context: [NHS discharge guidance](https://www.nhs.uk/symptoms/vaginal-discharge/) and [ASRM's fertility committee opinion](https://integration.asrm.org/practice-guidance/practice-committee-documents/optimizing-natural-fertility-a-committee-opinion-2021/). Their exact text hashes authorize hosted generation only; hosted embedding is disabled for the new notes. Existing dataset/source permissions are unchanged. Import only these inventory notes with `npm run knowledge:ingest -- --notes-only`; this preserves other indexed passages and vectors. No model training or re-embedding was performed.

Completed replies must cite supplied evidence when present. Grouped citation markers are accepted only if every ID belongs to the supplied sources. Unknown IDs and missing citations remain response-validation failures. Generalized questions ask for general possibilities, uncertainty and warning signs, never a declaration that the user's discharge is normal or a diagnosis.

For evidence-backed AyuTann replies, the existing Gemini models now use [structured output](https://ai.google.dev/gemini-api/docs/structured-output): a required answer plus a nonempty list of reference IDs constrained to the supplied records. The backend independently validates both fields and converts verified IDs to the existing citation format. This prevents omitted or combined citation text from blocking an otherwise useful explanation. The existing Gemma fallback retains its text format and strict citation checks. Model IDs, provider selection, safety settings and fallback stop conditions are unchanged. Hosted educational prompts omit the consultation instruction to collect onset, symptoms, pregnancy or reports. Structured metadata does not establish clinical truth; retrieved sources and output validation remain necessary.

## Repeatable checks

From `backend`, run `npm test`. The policy regression includes general health topics, the exact screenshot, Hindi/Hinglish variants, unfamiliar disease names, type 2 diabetes, reference grouping, personal reports, identifiers, age, added symptoms, treatment requests, prior-history leakage, consent and recovery after local safety replies. Transport tests inspect the actual Google request body and verify the original first-person framing and profile fields are absent. The lightweight and persistent indexes use the same exact-source permission checks.

From `frontend`, run:

On Windows, both browser configurations use installed Chrome by default. `AYU_TEST_CHROME` can override that selection. Other systems retain Playwright's default Chromium selection.

```powershell
$env:AYU_TEST_CHROME = 'chrome'
npx playwright test --config playwright.education.config.ts
```

This starts the real frontend and local API/classifier/RAG/gateway with deterministic Google SSE. It does not stub browser chat responses. To run the identical browser acceptance against authorized live Google access, start `npm run dev:ayu` from the workspace root with the existing provider gates, then:

```powershell
$env:AYU_ACCEPTANCE_URL = 'http://localhost:5178'
npx playwright test --config playwright.education.config.ts
```

Use the actual URL printed by the launcher. The test submits the exact question, a simpler explanation request, warning signs, estrogen's role, a synthetic private-data rejection and a recovery question in one chat. It verifies complete Gemini replies, relevant content, retrieved/cited sources, consent and revocation. Live success is a separate requirement from the deterministic suite. A provider quota, timeout, citation error or refusal fails acceptance; tests do not turn these into successes.

Browser results go under `work/education-browser-results`, outside Vite's watched frontend. A cloned response stream allows assertions after the app finishes its NDJSON reader. Successful runs attach the synthetic educational replies and a screenshot. Do not use real patient data in these tests.

## Verified checkpoint — 19 November 2026

The final running app at `http://localhost:5178` passed the live Chrome acceptance in 8.8 seconds using `gemini-3.5-flash-lite`. All five educational answers completed with retrieved, validated reference IDs. The synthetic patient-data turn was rejected, its draft remained editable, and the subsequent educational question worked in the same session. Consent and revocation passed. Backend tests: 56 passed. Existing browser tests: 11 passed. The separate deterministic educational browser scenario passed. TypeScript and the production build passed.

Earlier live runs found grouped citation and missing-metadata failures; the parser and structured-output changes address those regressions. One subsequent live run ended with an upstream stream missing its completion event. It remained a visible failure with its draft and request ID; the final complete rerun passed without relaxing stream checks or adding automatic retries. Hosted availability remains subject to provider/network failures and quotas. These are adult developer educational checks, not clinical validation or a test with real patient data. The live fallback models and physical microphone were not exercised by this acceptance.

## Error records

Every local request has `X-Ayu-Request-Id`; errors return the same `requestId`. Error logs contain only a fixed event, request ID, stage, error code, HTTP status and optional classification version/category/reason. Stages distinguish request/consent, classification, provider and response validation. They exclude prompts, answers, patient details, credentials, cookies, session IDs and raw provider errors. The existing scoped `/api/dev/ayu/model-diagnostics` endpoint keeps 50 content-free classifications with request IDs alongside the existing provider attempts. Both rings remain in memory. Ended/expired sessions and local safety disclosures do not reappear in outgoing hosted history.
