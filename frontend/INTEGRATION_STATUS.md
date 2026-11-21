# Integration status

## Connected contracts

| Backend route | Frontend use |
| --- | --- |
| `GET /api/medicines/search?q=...` | Public prefix search. Displays name, manufacturer, salt composition, pack size and catalog price when present. |
| `GET /api/v1/emergency-guidance?language=...` | Public urgent help, with a static emergency prompt available if the request fails. |
| `GET /api/v1/settings`, `PATCH /api/v1/settings` | Language, avatar appearance in the existing `voice` preference, and supported memory and profile permissions. |
| `GET /api/v1/profiles`, `POST /api/v1/profiles` | Profile list and family member creation. |
| `PATCH /api/v1/profiles/:id`, `DELETE /api/v1/profiles/:id` | Profile updates, family authorization attestations and family data deletion. |
| `POST /api/v1/sessions` | Start a scoped session for a selected module, profile and temporary or standard mode. |
| `POST /api/v1/sessions/:id/messages` | Send explicit text and optional saved-context consent. Render complete replies and structured safety messages. |
| `POST /api/v1/sessions/:id/end` | End existing sessions. A profile or module change closes the preceding session. |
| `GET /api/v1/memories`, `GET /api/v1/summaries` | List approved records for a permitted profile with cursor pagination. |
| `POST /api/v1/memories`, `PATCH /api/v1/{memories,summaries}/:id`, `DELETE /api/v1/{memories,summaries}/:id` | Approve a fact, correct approved text and sharing preferences, or delete an approved record. |
| `DELETE /api/v1/me` | Confirmed deletion of AyuMitra application data. Managed identity credentials remain on Neon Auth. |

The backend also exposes identity lookup, individual records and profile reads, session updates, integration status and an ICD-11 lookup. The frontend uses the contracts above for this release. It starts a separate conversation when the profile changes. No backend contract or migration changed.

## Release boundaries

- The HTTP service returns `503 generation_disabled` for ordinary model turns. Recognized safety cases can still get a real server response. The UI keeps a draft and offers Retry after a confirmed unavailable response. No provider or billing flag changed.
- Replies are complete JSON. A future streaming transport needs a real endpoint and event contract, including cancellation and deduplication behavior. The current UI never simulates streaming.
- Voice, dictation, attachment analysis, regeneration and server feedback have explanatory unavailable states. The frontend does not open the microphone or send attachments.
- The server has no retained transcript API. Chat History can reopen the current tab’s live session. Approved memory and summaries appear separately in Profile. Standard sessions use the same process lifetime as temporary sessions. This frontend ends sessions without collecting a retained summary.
- The interface is English. The other language choices configure preferred conversation language where the backend supports it. Account preferences use the real settings API, while guest preferences use this browser.
- Real managed signup, verification email delivery and session restoration require the intended development Auth branch and a test login. Browser account tests simulate the managed identity service and verify signed API calls against the existing verifier and an isolated PGlite database. No Auth tenant or configuration was changed.
- The Terms & Conditions surface contains preview usage information. Publication needs owner-approved terms, privacy information and the review called for by the backend’s safety documentation.

## Verification

- The browser coverage includes route refresh, latest module requests, both avatar appearances, reduced motion, small-screen controls, focus, emergency guidance, medicine API states and the account-to-chat lifecycle against isolated application data.
- The existing backend suite exercises consent enforcement, session expiry, safety handling and migrations in PGlite.
- A read-only catalog smoke check rendered two matches for the prefix `paracetamol` through the existing medicines API. No production schema or rows were changed.

The final run passed 8 Playwright tests in Chrome and 28 existing backend tests. TypeScript checks and the default production build passed. Chrome screenshots were reviewed at the original 1366 × 768 size, at laptop and wide desktop sizes, on a portrait tablet and phone, and in landscape. Layout checks also covered 200 percent root text size at 320 px. Axe checks covered four public pages.

## Chat workspace verification

The November 20 chat refinement passed 89 backend tests, 17 frontend browser tests with two workers, and the frontend production build. Desktop and phone chat renders were inspected with synthetic messages. The checks cover compact citations, history collapse, module boundaries, microphone capture cleanup and existing safety rules. Speech tests use synthetic recordings and mocked provider responses. Live speech service quality and live model tone remain unverified in this change.

The sidebar exposes one active in-memory conversation per local assistant. A retained or multiple-thread archive remains planned. Verification used zero external embedding requests and performed no re-embedding.

## Tailwind migration progress

Completed semantic Tailwind v4 theme tokens and shared structural utility migration across React views. Added internal SVG path animation components and immediate composer clearing with separately displayed submitted text. Tightened the CDC contradiction check so plain-language paraphrases do not need a prescribed negative sentence; empty citation sets are allowed while unknown citation checks remain active.

The full conversion of page-specific legacy selectors remains partial. Existing hero geometry and several application surface rules still live in custom CSS. Exact visual equivalence across every page has not been established. No embedding endpoints or embedding quota settings were used or changed.


## Cohesive interface refinement

The supplied logo, transparent navigation, updated Contact Us link, account icon, glass controls, About book, emergency directory and single-module chat sidebar are implemented. Medicines use a 200 ms lookup delay and a suggestion dropdown. Results scroll inside the page. Signed-out Profile omits preference controls. Chat confirmations stay within the workspace and make the background controls inert.

Medicine education is limited to three recognized single ingredients with NHS source links. Other catalog items display explicit missing-information copy. About describes the verified local index report of 98 records and 4,137 passages without making comparative clinical safety claims. The voice bars reflect recording samples and playback state; playback decoration is not an audio waveform analyzer. New clinical claims, dosage instructions and production schema changes are outside this interface change.

The cohesive interface verification passed 92 backend tests, 17 frontend browser tests and the production build. Desktop and phone landing pages, the supplied logo, the About book and chat renders were visually inspected. Medicine enrichment tests check exact ingredients and reject combinations. Emergency service details link to current NHM, MHA and DGHS sources.
