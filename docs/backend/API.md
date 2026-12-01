# Backend API

The base URL for local development is `http://127.0.0.1:3001`. Send a current Neon Auth JWT as `Authorization: Bearer <token>` to protected routes. The existing managed Auth service owns registration, login and logout. Obtain the JWT using the Neon Auth client's `token()` method after sign-in. The first protected data request initializes an empty self profile. Protected JSON responses use `Cache-Control: no-store`. JSON request bodies are limited to 16 KiB. Unknown fields are rejected.

## Routes

| Method and path | Request | Successful response |
| --- | --- | --- |
| GET `/health` | None | `{"status":"ok"}` |
| GET `/api/medicines/search?q=paracetamol` | One prefix, up to 100 characters | `{"results":[...]}`, up to ten catalog records with id, name, price, manufacturer, salt composition and pack size |
| GET `/api/v1/emergency-guidance?language=en` | Optional locale | Public static `{text}` guidance |
| GET `/api/v1/me` | None | `{id}` from Neon Auth |
| DELETE `/api/v1/me` | None | `{"status":"deleted"}` for Ayu app data |
| GET or PATCH `/api/v1/settings` | PATCH a subset of settings | Complete settings |
| GET or POST `/api/v1/profiles` | POST `{kind,details,authorization?}` | `{profiles:[...]}` or created family profile |
| GET, PATCH or DELETE `/api/v1/profiles/:id` | PATCH `{details?,authorization?}` | Profile, or deletion status for a family profile |
| POST `/api/v1/sessions` | `{module,profileId,mode?,language?}` | Session envelope |
| PATCH `/api/v1/sessions/:id` | `{profileId?,language?}` | Updated session envelope |
| POST `/api/v1/sessions/:id/messages` | `{text,useSavedContext?}` | Reply envelope when handled locally |
| POST `/api/v1/sessions/:id/end` | `{}` or `{summary:{content,approved:true,share?}}` | `{status:"ended",summary?}` |
| GET `/api/v1/memories?profileId=:id&after=:cursor` | Optional cursor | `{items,next}` with up to 50 items |
| POST `/api/v1/memories` | `{profileId,module,content,approved:true,share?}` | Approved fact |
| GET, PATCH or DELETE `/api/v1/memories/:id` | PATCH `{content,approved:true,share?}` | Fact or deletion status |
| GET `/api/v1/summaries?profileId=:id&after=:cursor` | Optional cursor | `{items,next}` with up to 50 items |
| GET, PATCH or DELETE `/api/v1/summaries/:id` | PATCH `{content,approved:true,share?}` | Summary or deletion status |
| GET `/api/v1/references/icd11?q=migraine&confirmExternal=true` | A generic lookup term, up to 100 characters | `{source,data}` containing the WHO response |
| GET `/api/v1/integrations` | None | Report, assessment and voice status |
| POST `/api/v1/reports/:profileId` | Reserved | HTTP 501 `not_implemented` for permitted profiles |

Session IDs, profile IDs and record IDs are UUIDs. Module is `tann` or `mann`. Mode is `normal` or `temporary` (default). Text holds 1–2,000 characters. Context opt-in and `share` default to false. A session lives for up to 30 minutes. Switching patients drops pending conversational context. Ending a temporary session discards it immediately. A temporary session cannot save a summary.

Profile responses have `id`, `kind`, `details`, `authorization`, `updated_at` and `source`. Kinds are `self`, `adult` and `minor`. Family creation requires a name and relationship. Authorization uses `{granted:boolean,basis:"adult_permission"|"legal_guardian"}` and the server stamps the attestation date and source. Authorization must match the profile kind. A household profile can participate in AyuTann after authorization. AyuMann sessions are available for the self profile.

Details can include `name`, `relationship`, `genderIdentity`, `sexRelatedInfo` (strings up to 120 characters), `age` (integer 0–125), `dateOfBirth` (ISO date), `height` in cm and `weight` in kg (each `{value,date?}`), and `conditions`, `surgeries`, `medications`, `allergies`, `history` (up to 20 `{value,date?}` items each). Dates may be today or earlier. Any field also accepts null or `unknown`, `not_applicable`, `prefer_not_to_say`. PATCH replaces only supplied fields. Use dated entries to record when facts or measurements changed.

Settings include `language` (auto/en/hi/hinglish/hi-Latn/od; kept for compatibility, replies follow each message instead), `voice` (presentation ID such as masculine or feminine, or null), `formOfAddress`, `selfExpression` (strings up to 120 characters or null), and four Boolean settings `memoryEnabled`, `crossModuleContextEnabled`, `tannProfileEnabled`, `mannProfileEnabled`. All Booleans default to false. Changing privacy settings ends active sessions.

Approved records have `id`, `module`, `kind`, `content` (1–1,000 characters), `share`, `created_at`, `confirmed_at` and correction history on read. Facts represent user-approved notes. Summaries are explicitly submitted by the caller when ending a normal session. Summaries expire after 30 days. Use the returned `next` value as the `after` cursor.

## Example

```http
POST /api/v1/sessions
Authorization: Bearer <token>
Content-Type: application/json

{"module":"tann","profileId":"ada8a0cd-774c-45ab-ade1-9060af2ed139","mode":"temporary"}
```

```json
{"id":"22a567cc-1121-4318-91b8-cdd0fb151c22","module":"tann","mode":"temporary","profileId":"ada8a0cd-774c-45ab-ade1-9060af2ed139","expiresAt":"2026-11-17T09:30:00.000Z"}
```

A turn with `{"text":"I can't breathe"}` can return:

```json
{"text":"Call your local emergency services now. If it is safe, ask someone nearby to stay with you and help you make the call.","provider":null,"model":null,"status":"safety_response","usage":null,"language":"en","safety":{"level":"immediate","flags":["medical_emergency"],"reason":"medical_emergency"}}
```

Versioned API errors use `{"error":{"code":"unauthenticated","message":"A Neon Auth bearer token is required."}}`. Common statuses are 400 invalid input, 401 invalid identity, 403 missing consent, 404 missing or non-owned resource, 405 methods, 409 concurrent operation, 413 size limit, 415 content type, 429 limits, 501 unavailable integration and 503 disabled or unavailable service. Ordinary HTTP model turns currently return 503 `generation_disabled`. The local synthetic tools exercise the provider response envelope `{text,provider,model,status,usage,language,safety}` with status `complete` or `truncated`.

Local development also exposes `GET /api/dev/ayu/model-diagnostics` after the loopback status handshake. It returns content-free provider attempts and classifications. Errors can include `google_gate`, `educational_scope_required`, `private_data_restricted`, `consent_required`, `evidence_conflict`, `provider_access`, `provider_quota`, `provider_safety`, `stream_interrupted`, or `llm_unavailable`. Requests return `X-Ayu-Request-Id`; error payloads include the same `requestId`. See [model settings](../../backend/MODEL_CONFIGURATION.md) and [educational acceptance](../testing/EDUCATIONAL_CHAT_ACCEPTANCE.md).

The loopback knowledge panel uses `GET /api/dev/ayu/knowledge-fixtures` and `POST /api/dev/ayu/knowledge-search`. Send JSON with `module` and `text` to search. The response has `sources` for offline inspection, `eligibleSources` for the active model, the ranking `method` and an `eligible` benchmark flag. Conversation replies distinguish retrieved sources from validated `evidence.citedIds`. These endpoints use the same local identity and development header as status. [Retrieval implementation](../../backend/RAG_IMPLEMENTATION.md)
For loopback chat, `POST /api/dev/ayu/sessions/:id/messages` also accepts an optional `turnId` UUID and reply `language`, including `od-Latn` for Romanized Odia. Retry the last turn with the same ID, text, language, and consent to recover a completed reply without adding it twice. Reusing that ID with different input returns HTTP 409. Interrupted generation is not saved as a completed turn.

With the optional local engine configured, the authenticated loopback `POST /api/dev/ayu/speech/synthesize` accepts `engine: "local"`, `locale: "hi-IN"` or `"or-IN"`, up to 600 characters, and an optional `rate` from 120 to 220 words per minute. It returns `audio/wav`. The existing synthetic request marker and local session requirements still apply.


## Development-only local PDF references

`GET /api/dev/ayu/documents/:documentId/pdf` opens an indexed original PDF inline. It requires a valid loopback development identity cookie and same-origin access. Browser navigation may omit `X-Ayu-Development`; other development routes retain that header requirement. The handler uses only manifest-resolved paths under `backend/datasets`, bounds native Node PDF reads to 40 MB and 15 seconds, verifies the indexed SHA-256, and never writes extracted PDFs. The reader uses filesystem random access and zlib rather than a Python worker; encrypted, multipart and ZIP64 archives fail closed. Requests are limited to 18 downloads per identity per minute and two simultaneous reads. Missing originals return 404; changed fingerprints return 409; unreadable PDFs return 503.

Temporary chat JSON and final streamed replies include `citations`, containing only cited evidence records. A record includes `documentId` when a matching local original is available; otherwise its official `url` remains the fallback. Existing `evidence.sources` and `evidence.citedIds` remain compatible. The browser opens `/api/dev/ayu/documents/<documentId>/pdf#page=<page>` in a new tab. PDF viewer page fragments are interpreted by the browser; no production PDF-serving route was added.
