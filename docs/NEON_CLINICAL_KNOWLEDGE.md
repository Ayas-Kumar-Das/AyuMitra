# Clinical knowledge in Neon

## Verified local preparation and cloud sync

The local index remains backend/.ayu-knowledge.sqlite: 98 indexed records and 4,137 passages. All 3,420 hosted-eligible AyuTann passages have 768-D gemini-embedding-2 vectors, sharing 3,168 distinct cached hashes. The final run generated 193 unique vectors in eight 25-input paced batches (last batch smaller), respecting the existing 13-second delay and Free-tier safeguards. Integrity is ok. The approval gate still rejects unverified publishers, homepage-only provenance, unreadable review pages and non-Tann content.

The additive migration is backend/migrations/003_clinical_knowledge.sql. public.ayumitra_clinical_documents contains 83 actual source-file summaries with readable slugs, original basenames, titles, publisher, URL, original IDs, source hash and passage count. public.ayumitra_clinical_passages contains 3,420 passages with the requested readable columns, section/page metadata, real[768] arrays, model, original/clean-text hashes, source rights notes and hosted approval. The rights note preserves original source metadata; current hosted eligibility is separately validated during sync. Source files and datasets are not uploaded. The generated English tsvector has its GIN index; document_slug has its own index. A fixed SQL cosine function computes similarity without requiring pgvector or exporting the entire vector library to application memory.

Measured compacted table/index storage is 28.11 MB; the configured database totals 98.50 MB at verification. These totals include text, TOAST storage and indexes, not just float values. The initial migration/import was validated in isolated PGlite before the configured Neon tables were written. Import-update bloat was compacted only in the two new clinical tables before enabling the public reader. Existing account, profile and medicine tables were not changed.

## Commands and environment

- npm --prefix backend run knowledge:embed -- --confirm-free
- npm --prefix backend run knowledge:sync-neon
- npm test --prefix backend
- npm run build:preview

Embedding defaults to all eligible clinical passages; --all-clinical remains accepted, and --notes-only selects the legacy small-note job. Both CLIs load backend/.env, .env.local and .env.conversation.local in order, with shell values taking precedence. Credentials are never printed. Sync uses DATABASE_URL or AYU_LOCAL_MEDICINE_DATABASE_URL and requires a configured Neon target. It reads the canonical local approval policy and verifies each vector before writing 200-row batches. Upserts retain passage IDs and hashes; unchanged arrays are not rewritten. Stale approvals are withdrawn and obsolete empty summary aliases removed without deleting passages or source files. Re-running is resumable and does not duplicate active documents/passages.

Vercel Production and Preview require AYU_PREVIEW_DEMO=true, AYU_PREVIEW_RAG_ENABLED=true, the same sensitive database connection, and the existing separately configured Tann key/Free-provider gates. No connection string is exposed in browser code. The preview API uses a read-only Neon reader; imports and schema work are offline CLI operations.

## Live retrieval and citation path

medical-document-search.js retains local SQLite search. When the local index is absent and preview Neon mode is enabled, it exposes the asynchronous Neon reader. The public serverless API imports that reader directly, avoiding raw-manifest dependencies in the deployment bundle. Missing local manifests fail closed for local PDF permissions.

Only AyuTann searches the clinical mirror. AyuMann keeps the existing reviewed-note path. Query embedding uses native fetch with a 2,500 ms timeout, the existing consent/input gates, model matching, a bounded hashed LRU cache and quota cooldown. Timeout/429/offline embedding falls back to parameterized PostgreSQL plainto_tsquery plus shared clinical concept terms. SQL computes cosine and ts_rank over eligible rows and returns a bounded text shortlist, never the full vector corpus. Semantic matches can qualify at cosine >=0.62 without exact words; lexical-only matches require meaningful terms/topics. Shared specialist rules prevent unrelated oncology/abortion, pediatric or vaginal-reference cards on other topics. Retrieved text must match its saved clean-text hash, and publisher URLs are rechecked.

Up to four deduplicated passages enter the unchanged conversation-manager prompt and citation pipeline. Opening personal triage still omits citations; direct factual lookups and appropriate later turns can cite supplied records. Page references link to official publisher URLs because raw/local PDFs are not deployed. Evidence remains untrusted reference data, and readable flowchart pages retain reviewRequired warnings so the model must not infer layout relationships or doses. The public rag status identifies Neon readiness and document/passage/vector counts; outages yield unavailable/no-match status rather than invented sources.

## Actual verification status

Local Neon searches succeeded for dengue, insulin resistance, common-cold antibiotics, Hinglish urinary burning, and frequent urination/thirst. A genuine synthetic direct question through the full local preview API returned a completed Gemini answer citing the ICMR Standard Treatment Workflows of India, Volume I, page 49, from Neon in 6.656 seconds. Query-only checks took roughly 1.4-2.2 seconds on this run. These are measured samples, not latency guarantees. Tests cover SQL schema, dimensions, batching/idempotence, no-keyword semantic matches, 429/consent FTS fallback, tamper rejection, specialist scope, Mann isolation, and opening-triage versus later/direct citations. Live Vercel verification passed on ayumitra-care.vercel.app: public HTTP/readiness checks, exact Neon counts, direct clinical citations, first-turn triage deferral and turn-two clinical citations. backend/knowledge-neon-sync.json records the run.

## Live-check recovery

The first deployed synthetic citation check reached the complete Neon library but Google closed an undisclosed stream before its completion event. The existing approved Google fallback chain now treats stream_interrupted as retryable only before any text is disclosed. Safety/access errors, explicit noFallback/account quota signals, cancellation and already-disclosed partial replies remain terminal. Existing per-attempt and overall preview deadlines still bound retries; no provider, project, plan or billing restriction was changed. Regression tests cover both undisclosed recovery and disclosed-stop behavior. The local launcher fixture also uses process-tree cleanup on Windows so its test-only child processes cannot lock a temporary directory.

Final verification: all 131 backend tests passed and the production preview build succeeded. The live manual smoke workflow run 45007460129 passed both its public checks and genuine synthetic Neon-backed clinical reply checks. Restart any long-lived local development reader after offline embedding preparation so its in-memory vector scan picks up the completed cache. No raw dataset, SQLite file, key, connection string or environment file was committed.

## Added 29 December 2026: NHS heartburn page

The [NHS heartburn and acid reflux page](https://www.nhs.uk/conditions/heartburn-and-acid-reflux/) is stored as an unchanged copy, split at its own headings into seven passages (`nhs-heartburn-*`, one document row each). Files are in `backend/datasets/local-reference/`. This brings the hosted totals to 90 document rows and 3,427 passages, and the local index to 105 records and 4,144 passages.

- Reuse terms: Open Government Licence v3.0. The app shows the copied text with "Information from the NHS website as at 291226", a link to the page and the licence. Replies are reworded by the model, so the "Based on ... guidelines" badge leaves the NHS out.
- The page was last reviewed on 20 November 2023 and its next review was due on 20 November 2026. Recheck it, then replace the text, `textSha256` and copy date together.
- Add single passages with `node src/scripts/sync-knowledge-to-neon.js --only=id,id`. It leaves all other records untouched. Without `--only`, the command withdraws approval from passages missing in the local index.
