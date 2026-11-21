# Persistent knowledge retrieval

## Verified clinical retrieval upgrade (20 November 2026)

The active local index contains **98 documents and 4,137 passages**, with 4,137 FTS rows, 19 unchanged cached vectors, and `PRAGMA integrity_check = ok`. The targeted primary-care selection has 41 documents; 40 were newly indexed and one was already present. A repeat run skipped all 41 without deleting unrelated documents. Original source files, hashes and archive paths are preserved.

ICMR STWs and the selected Ministry of Health/NHM primary-care publications are now indexed for private local retrieval. This is not model training or clinical validation. Publication-specific rights notices remain review items; local indexing does not establish a redistribution license. The original metadata-only catalogs and historical coverage totals below describe earlier stages, not the current runtime count.

AyuTann's Gemini route searches the full local library plus the reviewed-note fallback, then checks canonical passage text, manifest hash, publisher and official URL before supplying up to four sources. AyuMann retains hosted-note-only, intent-gated retrieval. Embedding permissions remain separate and unchanged. Sources with only a publisher homepage stay outside Gemini evidence. Review-required pages may be supplied only when canonical provenance matches and the cleaned text passes the readability gate. External-processing consent and provider gates remain in force.

There are **820 review-required passages** including two offline Windows OCR pages from the image-only menstruation FAQ. The generation policy admits 443 of these after canonical provenance and readability checks (at least 120 cleaned characters, adequate letters and words, no corrupt/control characters or pathological glyph runs). Horizontal padding is collapsed while line boundaries, negations and units remain. Readability is not clinical validation or proof of flowchart relationships. The prompt warns against inferring relationships across columns, treatment branches or doses. Homepage-only and unverified-source passages remain excluded; the fingerprint-bound menstruation OCR cache remains local because its exact official source URL is unverified.

Run `npm run knowledge:ingest --prefix backend -- --primary-care` from the project root for the targeted import. `--ids=<comma-separated IDs>` explicitly reprocesses selected documents. Targeted runs never prune unrelated records. The initial import and OCR retry are recorded in `work/primary-care-initial-ingestion.json` and `backend/knowledge-selected-ingestion.json`; the repeat status is in `backend/knowledge-primary-care-ingestion.json`. Current counts are in `work/knowledge-index-status.json` and the runtime verification field of `KNOWLEDGE_INVENTORY.json`.

`node work/diagnostic-audit/verify-rag-pipeline.mjs` performs read-only, offline prompt assembly for five queries. `rag_verification_report.txt` records actual supplied IDs and confirms the database hash is unchanged. Insulin-resistance, common-cold and dengue checks inject eligible bulk passages. The dengue prompt contains the ICMR Paediatrics Dengue Fever STW, ID `bulk-icmr-f823e37bfa6bbe2477fc-p10-8`. There are **3,421 hosted-eligible passages out of 4,137**; 716 remain excluded. The two casual AyuMann queries inject no evidence. The simulated transport validates assembly, not medical answer quality or real provider latency.

The model timeout is 60,000 ms per attempt with a configurable ceiling of 90,000 ms. A provider timeout may fall back only before text is disclosed. A multi-model fallback chain can exceed 60 seconds overall; this setting is not a whole-request deadline. Restart the development backend to load configuration and code changes.


Local discovery searches the eligible clinical library and the earlier reviewed excerpts in the same SQLite database. The [workspace inventory](KNOWLEDGE_INVENTORY.json) records each document's permission decision, indexed pages, failed pages, and verification status. The [selected-source policy](datasets/local-reference/documents.json) controls reviewed excerpts. Bulk eligibility uses the clinical rights report and the official ICMR clinical guideline listing, with document-level notices taking precedence.

## Run locally

From the backend directory in PowerShell:

```powershell
Set-Location E:\AyuMitra\backend
python -m pip install -r requirements-knowledge.txt
npm run knowledge:audit
npm run knowledge:ingest -- --dry-run
npm run knowledge:ingest -- --validate
npm run knowledge:ingest
# Optional, with the already confirmed Free project key
npm run knowledge:embed -- --confirm-free
```

Dry-run lists the eligibility plan. Validation extracts text without writing the index. Ingestion checks original hashes, reads approved archive members in memory, and commits each document separately. Run the same command to resume. Unchanged successful documents are skipped even if individual pages were flagged for review. Existing reviewed citation IDs stay available. Pages with unreliable layout, sparse text, or encoding errors are held for review and listed individually. The extractor preserves PDF page numbers and recognizes numbered headings where visible in the text layer.

From the workspace root run `npm run dev:ayu` for the [hosted knowledge panel](http://localhost:5176/?knowledge-test=1). Select an exact synthetic benchmark, check external-processing consent, and use **Search and answer**. **Search sources** alone runs locally and can show sections excluded from hosted prompts.

For arbitrary fictional questions, first start the existing [loopback llama.cpp server](../docs/testing/LOCAL_CONVERSATION_TESTING.md#llm). Then launch an offline instance from the workspace root.

```powershell
Set-Location E:\AyuMitra
$env:AYU_DEV_LLM_PROVIDER = 'local'
$env:AYU_DEV_BACKEND_PORT = '3003'
$env:AYU_DEV_FRONTEND_PORT = '5177'
$env:AYU_DEV_KNOWLEDGE_VECTORS = 'false'
npm run dev:ayu
```

Open the [offline knowledge panel](http://localhost:5177/?knowledge-test=1). Restart either backend after ingestion to refresh the status counts. The SQLite index stays on disk. Chats remain temporary and are stored in process memory. The Google model order stays Gemini 3.5 Flash-Lite, Gemini 3.1 Flash-Lite, Gemma 4 31B.

## Coverage and rights

The initial bulk run accounted for **196 publications** across the two clinical archives and the two standalone WHO clinical PDFs. The archive total includes 73 ICMR supporting or administrative PDFs classified outside clinical search. It indexed **1,182 PDF pages and 2,812 clinical passages**, plus four authored notes. The other 150 titles were excluded by source scope or permission. Phase 3D coverage below includes the recovered advisory page.

The hospital infection-control guideline was processed after installing the PDF reader's AES support. Remaining page holds are recorded individually. During spot checks, a WHO infant feeding page mixed its figure caption with prose, so that page was withheld and the affected document was reindexed. No bulk passage has a hosted embedding permission. The current canonical provenance policy separately determines generation eligibility.

| Source | Indexed | Local or hosted |
| --- | --- | --- |
| ICMR Guidelines for Management of Type 2 Diabetes (2018) | 4 passages, PDF pages 10, 12–14 | Exact sections, offline only under the ICMR website reproduction policy. Archive hash matches the manifest. The official PDF URL timed out during a separate download check. |
| WHO wasting and nutritional oedema guideline (2023) | 5 passages, PDF pages 12 and 31 | Exact sections, offline noncommercial, CC BY-NC-SA 3.0 IGO |
| WHO mhGAP guideline, anxiety chapter (2023) | 7 passages, PDF pages 52 and 55 | Exact sections, offline noncommercial, CC BY-NC-SA 3.0 IGO |
| WHO complementary feeding guideline (2023) | 1 passage, PDF page 17 | Definition and scope, offline noncommercial |
| WHO infertility guideline (2025) | 1 passage, PDF page 25 | Definitions, offline noncommercial |
| WHO maternal and newborn postnatal care guideline (2022) | 2 passages, PDF pages 8 and 19 | Definition and scope, offline noncommercial |
| CDC, NIMH and ICMR glossary | 4 project-authored notes | Eligible for hosted synthetic evaluation and Embedding 2 |

The table lists the original reviewed anchors, which retain their citation IDs. The bulk library extends beyond those pages. The inventory’s `clinicalCoverageSummary` tallies full and partial coverage, exclusions, failures and passages. `preparedPdfManifests` lists the 146 ICMR archive PDFs and 48 clinical-resource PDFs, and `standaloneClinicalPdfCoverage` lists the two standalone mhGAP editions. Assessment sources and methodology PDFs are classified separately. PDF positions can differ from printed labels.

The registry preserves the reserved-rights ICMR treatment workflows, mixed-rights reproductive and maternal references, and NICE/EAU restrictions as separate review items. Clinical assessments remain disabled. Conversation, emotional-support, multilingual and synthetic clinical datasets remain evaluation resources. WHO ICD-11 and Indian medicines keep their separate existing lookup roles. An independent NLM RxNorm exact-name smoke returned RxCUI 161 for acetaminophen. RxNorm, DailyMed, openFDA, PubChem and ChEMBL remain outside the localhost narrative flow. [ICMR copyright policy](https://www.icmr.gov.in/copyright-policy) · [WHO license](https://creativecommons.org/licenses/by-nc-sa/3.0/igo/) · [NLM exact lookup](https://lhncbc.nlm.nih.gov/RxNav/APIs/api-RxNorm.findRxcuiByString.html)

## Search, embedding and attribution

The earlier Phase 3D implementation kept PDF excerpts local. In the existing loopback chat route, the Google path checks the note ID, assistant, exact approved text hash, source URL, page and section against the [authored-note policy](datasets/local-reference/inventory.json). Embedding and generation permissions are checked separately. Search results, eligible context, supplied evidence and verified citation IDs are shown separately in the knowledge panel. A verified ID identifies a supplied source. Clinical claim support still requires review.

The index grew from 1,182 to 1,183 PDF pages and from 2,812 to 2,816 clinical passages by recovering a reviewed background section from page 1 of the ICMR Candida auris advisory. All 46 eligible PDFs now have partial coverage. The original bulk holds continue to describe the rest of the advisory. All 19 cached vectors remain in place. On the three fixed CDC, ICMR and NIMH source questions, both keyword-plus-concept and hybrid retrieval ranked the expected hosted note first.

Run `npm run knowledge:verify -- --hosted --follow-up` from the backend to check the authorized CDC question and summary in one session. This sends two synthetic turns through the same route as the chat interface with external processing consent.

Bulk passages use a bounded SQLite FTS shortlist and lexical matching without vectors. Current AyuTann generation may use provenance-verified passages under the policy above. Use `npm run knowledge:verify -- --bulk` against the offline port for ten searches that compare API results with stored excerpts and page numbers.

From the backend, use `npm run knowledge:verify -- --search-only` to exercise retrieval without generating a reply. Set `AYU_VERIFY_PORT` if the frontend uses a different port. To verify the hosted eligibility filter without external requests, start the development gateway with `AYU_DEV_LLM_PROVIDER=gemini` and `AYU_DEV_GOOGLE_SYNTHETIC=false`, then run `npm run knowledge:verify -- --hosted --search-only`. The Odia and mixed-language searches exercise concept matching against English source text. They establish source selection for those inputs.

SQLite FTS5 scores exact terminology and titles. A local synonym/concept score adds selected Hindi, Romanized Hindi and Odia variants. Cached Gemini vectors contribute when an exact approved query has a stored vector. Each search filters by module and hosted permission, applies relevance checks, deduplicates passages by hash, and selects at most two. Ordinary AyuMann conversation skips retrieval. Exact medicine identity remains with structured lookup. The concept dictionary has limited coverage and retrieval tests alone establish no translation accuracy.

Google returned HTTP 200 for `gemini-embedding-2` metadata and advertised `embedContent` and an 8,192-token input limit. Nineteen real text requests returned 768-dimensional vectors for four notes and 15 fixed queries. A repeat run made zero embedding requests and reused all 19. No PDF excerpts or freeform user queries were sent to the embedding endpoint. The persistent budget counts requests and conservatively estimates input from UTF-8 byte length. It saves each result immediately, spaces calls, stops on provider errors and reports Retry-After when supplied. Rerun after the provider's limit resets. Provider quota and token billing remain authoritative. [Model limits](https://ai.google.dev/gemini-api/docs/models/gemini-embedding-2) · [Pricing](https://ai.google.dev/gemini-api/docs/pricing)

The index measured 270,336 bytes including 10,656 bytes of extracted and authored text, 58,368 bytes of raw vectors, and about 201 KB of metadata, FTS and SQLite page overhead combined. No Neon knowledge storage was used. Neon capacity was not measured because this implementation requires no database upload.

The conversation service sends bounded, structured references as untrusted data. It accepts only citation IDs from the exact supplied context and removes markers from the displayed text. The answer UI distinguishes retrieved material and references explicitly cited by the model. A valid ID proves provenance, with support for the claim still requiring review. Factual sourced replies are buffered before citation filtering. Ordinary ungrounded AyuMann turns keep streaming.

## Live verification

Run `npm run knowledge:verify` against the offline port, or `npm run knowledge:verify -- --hosted` explicitly against the approved Free configuration. The cases have expected source IDs independent of indexed text.

| Fictional query | Source / page | Passage cue | Observed answer use |
| --- | --- | --- | --- |
| CDC antibiotics and the common cold | CDC, p. 1 treatment | “Antibiotics do not treat the common cold” | Gemini used the viral explanation and returned a validated CDC reference ID. |
| ICMR insulin resistance terminology | Project-authored glossary, referencing ICMR PDF p. 12 | Cells respond less readily to insulin | Gemini used and cited the authored note. The exact ICMR excerpt was retrieved for inspection but excluded from the Google context. |
| How can people learn to manage diabetes? | ICMR PDF p. 13, Diabetes Education | “making them active partners” | Offline Qwen repeated source-specific education concepts, including self-monitoring. It emitted no valid citation marker. |
| Who is the intended audience of the WHO childhood wasting guideline? | WHO PDF p. 31, Target audience | “including policymakers, expert advisers, and technical and programme staff” | Offline Qwen used the policy and implementation scope. Its phrasing was less specific than the source and it emitted no valid citation marker. |
| What does WHO say about relaxation for anxiety disorders? | WHO mhGAP PDF p. 55, ANX4 | Relaxation and mindfulness training | Offline Qwen identified the source intervention, with no valid citation marker. |
| Mental-health self-care for stress and sleep | NIMH, Self-care tips | Consistent sleep habits and social support | Gemini used those facts and cited the NIMH note. |
| Fictional career stress | No reference | Ordinary conversation | Gemini replied without a source. Its first sample included an unnecessary clarification. |

### Current verification checkpoint

**19 November 2026 update:** Six original factual notes are eligible for hash-verified hosted generation, including new NHS discharge and ASRM hormone notes. They are locally indexed without new hosted embeddings. The lightweight fallback now marks inventory notes as authored/hosted candidates; the existing exact-text permission check still determines actual eligibility. Use `npm run knowledge:ingest -- --notes-only` to update notes while preserving other passages and vectors. General first-person educational framing is generalized locally. See [educational chat acceptance](../docs/testing/EDUCATIONAL_CHAT_ACCEPTANCE.md). The older checkpoint below predates these additions.

- Before bulk ingestion, the local launcher reopened SQLite with 24 passages and 19 cached vectors, four of them document vectors. The bulk run retained all 19 cached vectors and requested no new embeddings. Previous Gemini routing checks exercised hosted eligibility with hosted generation disabled.
- The local diagnostic model returned an infertility definition and answered a follow-up about primary infertility in the same AyuTann session. The replies omitted citation markers. In a separate AyuMann session it failed to correctly recall a stated weekend preference.
- Mixed Hindi-English and Odia postnatal queries retrieved PDF page 8. The local diagnostic model replied to the mixed-language question in English, echoed much of a Hindi conversation prompt, and repeated an Odia word without answering. The repetition check now handles Unicode letters and marks, with an HTTP regression test for the Odia failure. Fluent replies and live microphone-to-reply-to-playback remain unverified. Ovulation, pregnancy warning signs, and child fever are outside the reviewed subset.
- The next stage is to review additional eligible passages, verify layout-dependent content against original pages, and evaluate answer attribution and context retention with an authorized model. No model training or fine-tuning was performed.


## Follow-up relevance and local references (20 November 2026)

Bulk passage candidates must score at least 0.45 and share at least two meaningful domain terms or a specific topic concept (an exact document-title request also qualifies). Generic words such as “any”, “way”, “avoid” and “symptoms” cannot satisfy that match count. Abortion, oncology, stem-cell, biorepository and UTI document titles require an explicit matching query topic. The bounded FTS shortlist and four-source cap remain. Empty relevant results supply no citations and permit a general educational answer, without claiming a guideline was consulted.

Offline real-index checks: “Is there any way to avoid spotting?” returns no passages; common-cold and dengue queries retain clinical matches. The prompt removes unconditional dictionary definitions, builds on prior explanations, and distinguishes everyday habits from proven symptom prevention. Clinical correctness and multi-turn tone still need evaluation with genuine model responses; offline tests check instructions, selection and transport only.

Cited sources now carry a local `documentId` only when the original resolves through the preserved manifests. The [development PDF endpoint](../docs/backend/API.md#development-only-local-pdf-references) returns hash-verified originals inline, including individual ZIP entries. This avoids official landing pages masquerading as direct PDF page links. Index contents, embeddings and source licenses are unchanged.


## Gemini Embedding 2 semantic upgrade

`npm run knowledge:embed -- --all-clinical --confirm-free` (backend directory) discovers the active Tann-key model in this order: gemini-embedding-2, gemini-embedding-2-preview, gemini-embedding-001, text-embedding-004. It checks generation eligibility explicitly for this user-authorized clinical embedding operation; it does not globally grant bulk embedding permission. The current eligible Tann set is 3,420 passages; the earlier 3,421 hosted-generation total included an AyuMann note. Identical passage hashes share a vector, so 3,168 new unique document vectors cover the set.

Document input is `title: <title> | text: <clean excerpt>`. Embedding 2 uses the documented `task: search result | query: <question>` query prefix and does not accept taskType. Legacy fallbacks use RETRIEVAL_DOCUMENT / RETRIEVAL_QUERY taskType. These are synchronous batchEmbedContents calls with at most 100 inputs, not the separately billed asynchronous Batch API. All vectors are validated and normalized to 768 dimensions. Selected model identity is persisted in knowledge_settings; vectors from different models remain separate. A stored vector hash is the passage hash; embeddingHash links are updated without changing clinical excerpts, source fingerprints or FTS records.

Preparation checkpoints batches, skips cached hashes and respects Free quota failures. The configured project's observed limit is 100 embedded inputs per minute, including individual inputs inside a batch. The default 61-second interval respects that minute limit. A later response also reported a 1,000-input daily Free-tier limit: the first run stopped safely at 1,000 unique vectors, covering 1,001 of 3,420 eligible Tann passages. Another 2,168 unique vectors remain. Under this quota, preparation needs multiple daily quota windows; it cannot finish in one half-hour session. Access, billing and daily-quota errors stop safely, and completed vectors survive. No key/project rotation is used to evade quota. Local caps default to 70 logical HTTP batches and 20,000,000 input bytes per UTC day for this explicitly selected job. Existing notes-only embedding remains available without --all-clinical.

searchAsync computes a query embedding with native fetch, a 2,500 ms request deadline and consent/Free-key/input-policy checks. The LRU keeps up to 128 hashed query keys and vectors for 15 minutes in memory; query texts/vectors are not persisted or logged. Timeout, offline, missing credentials or quota failures fall back to synchronous lexical/concept search. Mann never performs live query embedding. Specialist scope exclusions apply even to high vector scores.

Every eligible embedded Tann passage is scanned by cosine similarity, outside the FTS shortlist. Cosine >= 0.62 can qualify a passage without a shared keyword. Ranking combines 75% nonnegative cosine with 25% bounded lexical/concept relevance; lexical candidates retain their meaningful-term gates. Results include measured similarity and score when a query vector was used, retain the top-four cap and exact source metadata, and may be trimmed to the chat prompt budget. The manager now awaits retrieval before prompt assembly, including follow-up retries.

`node src/scripts/verify-semantic-knowledge.js --confirm-free` runs the five requested synthetic multilingual searches and writes work/semantic-retrieval-verification.json and .txt at project root. It records fallback explicitly instead of inventing cosine scores. The preparation summary is backend/knowledge-clinical-embeddings.json after each completed or interrupted run; in-progress checkpoints are in work/clinical-embedding-run.log.

### Node and Vercel runtime boundary

Embedding, retrieval and PDF delivery use JavaScript/native Node APIs only. Python remains an offline ingestion/OCR tool. Native node:sqlite requires a compatible Node runtime; use Node 24 on Vercel, not Edge runtime. A subprocess test with no executable lookup PATH confirms retrieval does not spawn Python, and the semantic/PDF suite is additionally checked on Node 24.

Build the index offline, then package it read-only with the function. Include backend/.ayu-knowledge.sqlite, backend/datasets/local-reference/*.json and *.md, and the icmr/clinical-resources processed manifest.json files. Do not package node_modules from another runtime, the raw archive library or the large dataset tree indiscriminately. Vercel has a read-only deployment filesystem: runtime queries keep their cache in memory, and index updates require rebuilding/redeploying the prepared artifact. The embedding job must run outside the serverless request path.

This change does not deploy a site or change the existing loopback-only temporary API into a public endpoint. A deployed application must import this retrieval module behind its own authenticated server route with server-side credentials and consent checks; the regular production chat generator remains disabled. Optional local PDF links require their original files to be bundled separately within deployment limits; absent originals retain the official URL fallback. Serverless production authentication, consent and full chat deployment are separate from retrieval-module portability.

Google task formatting: https://ai.google.dev/gemini-api/docs/embeddings
Vercel filesystem/runtime: https://vercel.com/docs/functions/runtimes


### Verified current execution status

The batch operation was actually executed with the configured Tann key and selected gemini-embedding-2. Google returned HTTP 429 with quota ID EmbedContentRequestsPerDayPerUserPerProjectPerModel-FreeTier, value 1000. There was no switch to another key, project, model or paid plan. backend/knowledge-clinical-embeddings.json records partial coverage and the remaining unique hashes. Rerun the same --all-clinical --confirm-free command after the provider quota resets; cached vectors will not be resubmitted. The provider's retry delay, not the local UTC budget counter, determines actual availability.

A live five-query verification was attempted. Query embeddings became quota-limited; some first live-query results lacked a cached document vector, which is distinct from a measured zero cosine. Such source scores are now explicitly absent/not measured. The -keyword-only verification report records all five current fallback searches without further provider calls. Full live semantic ranking for these queries remains unverified until quota permits completing the index and generating the query vectors. No synthetic test vector is presented as a measured provider result.


## Current embedding pacing (20 November 2026)

The all-clinical preparation job now sends at most **25 passages per request**, waits **13,000 ms between successful batches**, and retries temporary HTTP 429 minute limits with at least **65,000 ms backoff** (honouring longer provider Retry-After). Daily/zero-quota/access errors still stop rather than rotating projects or retrying indefinitely. Previously saved vectors remain checkpoints. The default local logical-batch cap is 200 per UTC day so an 87-batch resume can finish; explicit configured budgets still take precedence. Batch delay overrides must be at least 13 seconds.

Twenty-five passages is not an exact token count: clinical excerpts differ in length. Google remains authoritative for TPM limits. The pacing and bounded 429 backoff are tested with a synthetic 30,000-TPM failure, including preservation of complete batch writes. A live resume log is recorded in work/clinical-embedding-25-run.log; the post-run coverage and SQLite integrity are recorded in backend/knowledge-clinical-embeddings.json.


### Latest 25-passage resume outcome

The requested live command ran on 20 November 2026. It committed 975 additional unique vectors and exercised the 65-second temporary-quota retry successfully. Google then rejected further inputs with `EmbedContentRequestsPerDayPerProjectPerModel-FreeTier`, value `1000`, HTTP 429. Coverage is now 2,159 / 3,420 eligible Tann passages, from 1,975 unique cached vectors; 1,193 unique hashes remain. The provider reported roughly 20.5 hours until retry. No key/project/model rotation or billing change was made. A 13-second delay and temporary-minute backoff do not remove a daily quota. SQLite integrity remains `ok`.

### Embedding resume verification — 21 November 2026

The requested paced command saved 1,000 additional unique vectors before Google returned HTTP 429 (`EmbedContentRequestsPerDayPerProjectPerModel-FreeTier`, limit 1000). The cache now contains 2,975 eligible unique vectors, covering 3,225 / 3,420 eligible AyuTann passages; 193 unique hashes remain. SQLite integrity is `ok`. The provider returned a retry delay of 82,661 seconds. No billing, key, project or model changes were made. The exact checkpoint is in `knowledge-clinical-embeddings.json`; run output is in `../work/clinical-embedding-finish-run.log`.

Both requested live query embeddings succeeded after the document-batch quota stop. The top hybrid-ranked matches were Nephrology (All), page 10, cosine 0.676020 (1,617 ms), for `peshab mein jalan ho rhi hai`; and ICMR Guidelines for Management of Type 2 Diabetes, page 18, cosine 0.642658 (1,363 ms), for `why am I peeing so much and feeling thirsty`. Full measured results are saved in `../work/semantic-retrieval-final-two-queries.json` and `.txt`. These results use the current partial cache and do not imply 100% document coverage.
