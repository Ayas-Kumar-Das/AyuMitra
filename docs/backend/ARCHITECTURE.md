# AyuMitra backend architecture

The backend is a single Node.js HTTP process bound to loopback. It uses ES modules, npm and the existing Neon serverless PostgreSQL client. The existing health and medicine routes keep their original response shapes.

| Component | Implementation |
| --- | --- |
| HTTP and validation | `src/server.js`, `src/routes/account-and-chat-api.js`, `src/routes/request-validation.js` |
| Managed identity | `src/accounts/verify-identity.js` verifies Neon JWT signature, issuer, audience, subject and time claims |
| Account and patient records | `src/accounts/account-store.js` and `migrations/001_ayu.sql` |
| Sessions and module behavior | `src/conversations/conversation-manager.js`, `src/conversations/model-messages.js` |
| Shared safety | `src/conversations/safety-checks.js` handles selected risks locally before generation |
| Text provider gateway | `src/ai/chat-gateway.js` and the Gemini/Groq adapters in `src/ai/providers/` |
| Reference interfaces | `src/health-reference/reference-lookups.js` reuses medicine search and WHO ICD-11 |
| Development harness | `src/scripts/ayu-dev.js` and fixed cases in `src/scripts/synthetic-cases.js` |

A session selects its module and patient explicitly. Both modules share session history, consent checks and safety. AyuTann prompts emphasize relevant follow-up questions, uncertainty and general education. AyuMann prompts emphasize conversational tone, consent and avoiding dependency. The synthetic CLI uses the same orchestration with an in-memory PostgreSQL instance and a configured gateway. The HTTP server answers recognized safety cases locally and returns `generation_disabled` for ordinary model turns. See [Model configuration](../../backend/MODEL_CONFIGURATION.md) for the scope of provider use.

Medicine lookup uses the indexed Indian catalog. The ICD-11 route forwards only an explicit lookup to WHO. Clinical references, report extraction, assessments and voice have status and integration contracts for later releases. Research datasets remain offline.

## Schema and migration

The additive migration creates the `ayu` schema. `accounts` stores settings keyed by the verified Neon subject. `profiles` uses an account-scoped composite key and a partial index for one self profile per account. `memory` stores small approved facts and summaries with a composite profile foreign key and an index for per-profile context selection. Deleting an account cascades to profiles and memory. Live sessions are process-local. PostgreSQL stores no turn or transcript tables.

The linked Neon project lists only its default `production` branch. Read-only schema inspection found managed `neon_auth` tables and `public.indian_medicines`. Migration and rollback were exercised in PGlite. Use `npm run start:local` to exercise the HTTP service against an in-memory application schema, with the same token verification and existing reference services. To apply the migration on Neon, first identify an explicitly intended development branch and confirm the database endpoint, existing schemas and recovery plan. Use that branch's direct connection and execute `migrations/001_ayu.sql` with a client that stops on errors. For example, in PowerShell with `psql` installed:

```powershell
psql $env:AYU_DEV_DATABASE_URL_UNPOOLED -v ON_ERROR_STOP=1 -f migrations/001_ayu.sql
```

The down script removes the three Ayu tables and their contents. Export any records you need before using it on the development database. Both scripts are transactional. They leave managed auth and the medicine catalog outside the migration.

See [API contracts](API.md), [Memory and privacy](MEMORY_AND_PRIVACY.md), and [Safety and limitations](SAFETY_AND_LIMITATIONS.md). The temporary development route uses the [selected-source policy](../../backend/datasets/local-reference/documents.json) and [local knowledge index](../../backend/RAG_IMPLEMENTATION.md). Hosted eligibility and offline retrieval are checked separately.
