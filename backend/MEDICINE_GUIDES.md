> Current catalog replacement and patient UI: see [Medicine catalog upgrade](../docs/MEDICINE_CATALOG_UPGRADE.md). Earlier measurements below describe the legacy catalog and are historical.

# Patient-first medicine guides

## Active ingredient grouping and bounded dropdown — final verification

The current search groups normalized **active ingredient sets**, ignoring strength differences and removing missing-strength markers such as (NA). This supersedes the earlier dated exact-strength grouping description below. All individual compositions/forms remain in the formulations metadata; a grouped suggestion is not a substitution or dosing recommendation. availableStrengths and availableForms describe observed catalog variants. Unknown strengths are omitted, never guessed.

A specific recognized brand retains its title. A trailing separator hint such as pan- resolves through the existing alias dictionary to Pan-D; pan-, pan d, pan-d and pand all return the same Pan-D top result. Ingredient prefixes use ingredient titles: pan -> Pantoprazole; parac -> Paracetamol; azith -> Azithromycin. Repeated strength rows collapse to one ingredient group; brand examples are deduplicated by brand family and drawn only from actual catalog records. Verified Pantoprazole strengths are 20mg, 40mg and 80mg, with PAN 40, Panpure, Pantop and Pantocid examples. Different strengths/forms are retained as metadata rather than implied interchangeable products.

The dropdown has overflow-y:auto and a height ceiling of 56dvh, reduced further where needed to leave room below the search field. Chromium uses a 5px blended scrollbar; other browsers receive their thin-scrollbar fallback. The Medicines-only logo crop has a two-pixel inset around the supplied transparent artwork. Other route branding is unchanged.

Resume verification did not rewrite any completed implementation file. Git status and git diff --stat were run first but cannot inspect this workspace because it has no .git metadata. Syntax checks passed for all medicine JavaScript modules; no merge-conflict markers were found in inspected files. Fresh runs passed 108 backend tests, 38 frontend tests and TypeScript/production build. Live HTTP checks on port 3002 returned 200 for pan-, pan d, pan-d, pan, parac and azith. Settled screenshots of the running site were inspected at 1366×768 and 320×568. Dropdown measurements were 430px high / bottom 687px at the desktop viewport and 296px high / bottom 487px at the small-phone viewport, both with 5px scrollbar styling and Pan-D first.

Evidence: work/medicine-ingredient-verification.json, work/medicine-ingredient-layout-verification.json and the medicine-ingredient test/build logs. The website is running at http://localhost:5176/medicines. No production catalog migration or writes were performed.


## Current grouped, purpose-first reader — 21 November 2026

The current API uses punctuation-insensitive search keys: pan-d, pan d and pand have the same top Pan-D result and cached query. Up to 180 ranked catalog candidates are collapsed into **at most six formulation groups**, retaining exact ingredient quantities, route/form and modified/delayed-release differences. Component order and horizontal spacing do not create duplicate groups; different strengths, liquids, injections and release types are not collapsed into supposed substitutes. A read-only composition lookup supplies up to six actual catalog brand examples per group, prioritizing a small curated familiar-name list where those names genuinely exist with that composition. These are matching catalog entries, not an assertion of bioequivalence, current availability or a measured popularity ranking.

New response fields: compositionSubtitle, brandExamples, availableForms, catalogName and searchTerm. The primary title is the brand stem; catalogName/searchTerm retain the precise record for selection. The subtitle retains ingredient strengths. Strength/form variations remain separate results rather than an invented combined 30mg/10mg product. Offline guide search uses the same punctuation key. Both query and brand-example caches are bounded and expire after five minutes. The existing table and schema remain untouched.

The four cards now show all their content, with **no mini-pagination on desktop or mobile**. Card 1 puts plain-language uses first, then a brief strength/form line and one handling pill. The active composition and compact brand strip sit under the selected title. Duplicate prescription notices and “Strength describes the product…” text are removed. Cetirizine receives prescription handling guidance based on the CDSCO Schedule H entry; unknown legal categories remain unknown in metadata and receive no misleading OTC badge or alarming status pill. Medical information that is genuinely unavailable remains explicitly incomplete rather than being fabricated.

Pan-D's concise reflux/heartburn purpose is grounded in the manufacturer GERD indication; its 40mg pantoprazole + 30mg sustained-release domperidone capsule is documented by Alkem. The UI does not assert that any alternate strength is available unless represented in catalog results. Relevant safety warnings remain in the precautions/urgent cards. On normal desktop screens concise guides fit the 2×2 layout in one viewport. Compact screens keep expandable sections; unusually long source excerpts can extend the document instead of being clipped or paged. This supersedes earlier dated pagination/no-document-scroll descriptions below.

Live evidence: work/medicine-grouping-verification.json records service and HTTP checks. All three Pan-D query variants returned six groups and the identical first group (domperidone30mg+pantoprazole40mg, modified-release capsule). HTTP timings were 3,303 ms for the first full catalog/group lookup, then 6 ms and 4 ms for the punctuation variants. Cetirizine returned 200 with one prescription handling category. No mass model calls, raw dataset changes, clinical re-indexing, Neon writes or schema migrations were performed.

Tests cover reverse ingredient order, whitespace/hyphen variants, strength/release separation, genuine off-query brand examples, purpose-first content, complete warnings, absence of page controls, safe link handling, six-brand layout and compact-screen readability. Current logs: work/medicine-grouping-backend-tests.log, work/medicine-grouping-frontend-tests.log and work/medicine-grouping-build.log.

Sources: [Alkem Pan-D product information](https://www.alkemlabs.com/pdf/adverse/PAN%20D.pdf), [CDSCO Schedule H notification including Cetirizine Hydrochloride](https://cdsco.gov.in/opencms/resources/UploadCDSCOWeb/2022/drug_rules/DR_G.S.R.%20160%28E%29%20dt_16.03.2006_Schedule%20H%20inclusion%20of%20drugs%20sr.%20no%201%20to%20536.pdf), [CDSCO consolidated rules, September 2024](https://cdsco.mohfw.gov.in/opencms/resources/UploadCDSCOWeb/2022/drug_rules/Drugs%20Rules%201945_2024%2009.pdf).


## Active full-catalog bridge — 21 November 2026

Search now combines cached patient guides with the existing **public.indian_medicines** catalog, audited at **246,068 non-discontinued rows**. No catalog import, schema change, bulk update or production medicine-table write was performed. Suggestions expose the actual product name and exact salt/strength composition, never prices, manufacturer or pack size. The public route remains /api/medicines/search?q=.... Older dated preparation notes below describe earlier states; this section is the current wiring.

- src/medicines/indian-medicine-catalog.js performs parameterized read-only Neon transactions, up to 15 results, ordered by exact/prefix name match first. LIKE wildcards are literal. It uses AYU_LOCAL_MEDICINE_DATABASE_URL in anonymous local mode, otherwise DATABASE_URL or DATABASE_URL_UNPOOLED. A bounded cache avoids repeated queries; a 12-second deadline allows suspended Free compute to resume without blocking HTTP startup. Database failures preserve available offline guides.
- src/medicines/medicine-formulation.js removes strength annotations for ingredient identity while retaining the original composition. Only explicitly mapped salt-name synonyms are normalized; sodium/potassium or other counterions are not blindly discarded. Strength notes describe milligrams, liquids, SR/ER/XR/CR, DT and combination products without calculating doses or declaring substitutions safe.
- src/medicines/patient-medicine-search.js joins that exact composition to guides. A whole multi-ingredient product is never reduced to its first ingredient. Known combinations reuse sourced guides; other combinations show ingredient references and explicitly flag partial coverage. Missing official information produces guide-unavailable with honest explanation fields, not fabricated uses or side effects. Exact selected products can use the existing RxNorm/OpenFDA/public-label Gemini fallback and local cache. Generic summaries do not certify every route/formulation.
- Extra response fields: catalogComposition, catalogSource, guideCoverage, strengthNote, prescriptionStatus, prescriptionCategory, regulatoryNote, drugRegistryUrl. prescriptionCategory is prescription, common-otc or unverified. These are conservative educational handling labels, not an automated verified Schedule H/H1/X determination. The historical catalog has no legal schedule, approval or registration metadata. Unknowns are never labelled OTC; injections do not inherit an oral OTC label. Showing an ABDM link does not certify that a product is registered or currently marketed.
- The official registry link is https://drugregistry.abdm.gov.in. A Government of India PIB announcement confirms that portal; automated browsing received HTTP 403 during verification. The app provides the normal external link and does not scrape or bypass its access controls. CDSCO rules and telemedicine guidance inform the educational boundary. The 2022 OTC notification encountered during research is a draft, not evidence of universal OTC exemption.
- The shared conversation manager awaits the same service after safety/input-policy approval, only for Tann. A public first-word brand dictionary is retrieved from the catalog and matched locally; only recognized medicine terms are sent in subsequent database searches, never the full symptom message. At most three candidates are resolved. Exact pack details remain unverified user reports. A family with different ingredient variants causes a request for exact label details instead of a side-effect assertion. AI/unreviewed or missing guides are not promoted to reviewed causal facts. The brand dictionary is cached six hours; first lookup can be slower. Lowercase mentions without medication context, compact misspellings and non-Latin spellings are not universally recognized. This is educational cross-checking, not diagnosis, interaction certification or prescribing.
- The frontend keeps its existing file/route. MedicineExplore.tsx shows four curated topic cards and eight quick choices. Autocomplete springs into view; selected guides and Clear cross-fade through AnimatePresence mode=wait, respecting reduced motion. Selecting a medicine is explicit. Small/short screens retain compact reading sections and text pagination, with every warning accessible. Card 1 includes ingredient, strength/form and handling badge; card 4 links the clinical reference and ABDM.

### What is actually verified

work/indian-medicine-catalog-verification.json records live read-only lookups: Pacimol 14 matches (796 ms), Paracip 8 (523 ms), Pacimol 650 1 (226 ms), Dolo 650 4 (225 ms), Pan-D 15 (241 ms), Zerodol-SP 1 (227 ms), Azithral 14 (227 ms). These are measured warm service timings, not an SLA. The first brand-dictionary/context lookup took 2,477 ms; the subsequent Zerodol-SP context took 39 ms. Live HTTP checks on port 3002 returned 200 for Pacimol, Paracip, Pacimol 650 Tablet and Zerodol-SP, with patient guide fields and no pharmacy clutter. Tann synthetic context recognizes Pacimol 650 as paracetamol and Zerodol-SP as its full combination.

**Limitation:** all 246,068 catalog rows are searchable, but complete verified patient guides for all of them do not exist. In particular, Zerodol-SP has partial ingredient-reference coverage, with serratiopeptidase flagged as unverified here. This change does not claim universal verified drug guides, licensed-current-market status, automated legal compliance or reliable recognition of every possible spelling. No mass LLM generation was performed. The Kaggle listing/licence remains unverified for wider redistribution; raw names/hashes and the existing table are preserved.

Backend integration tests execute the actual SQL against PGlite fixtures and verify Pacimol/Paracip, combination integrity, literal wildcard escaping, unknown status, provider failure and Tann context/privacy. Final backend test count: 105 passed. Frontend tests: 36 passed, including explore/guide/Clear transitions, strength text paging, registry link and compact-screen bounds. TypeScript/production build passed. The earlier bundler size advisory remains non-fatal.

Sources: [Government registry announcement](https://www.pib.gov.in/PressReleasePage.aspx?PRID=2278991&lang=1&reg=3), [CDSCO prescription-sale explanation](https://www.pib.gov.in/newsite/PrintRelease.aspx?lang=2&reg=3&relid=137446), [Telemedicine guidance](https://www.mohfw.gov.in/pdf/Telemedicine.pdf).


The Medicines page explains uses, possible side effects, practical precautions and
official references. It does not sell medicines, choose treatment, give doses or
claim that a symptom is caused by a medicine. The 200 ms autocomplete is preserved. The selected guide uses a four-card desktop
grid, compact expandable sections on small/short screens and explicit text pages
for long labels; neither page nor guide panels require scrollbars. The existing `/api/medicines/search?q=...` route now returns
`id`, `name`, `uses`, `sideEffects`, `precautions`, `sourceUrl` and `status`.

## Completed locally

- Fifty-two starter guides cover 127 exact generic/brand names. This is a
  curated household starter set, not a measured ranking of India's top searches.
  Dolo 650, Pan-D, Pan-40, Augmentin 625 and Combiflam are distinct exact aliases;
  unknown suffixes/formulations are never assumed equivalent.
- NHS and MedlinePlus provide ingredient education. Their links describe the
  ingredient, not verification of a particular Indian package or authorization to
  use it. Brand mappings are limited and the product label remains authoritative.
  Combiflam's combination was checked against Sanofi's product information;
  Pan-D against Alkem's product information.
- `medicine_guides(key,data,updated_at)` in `.ayu-knowledge.sqlite` stores public
  educational JSON and aliases separately from clinical passages and vectors.
  Seeded guides load automatically; no dataset download is required. Read-only
  deployments retain bundled guides in memory. This is caching, not model training.
- Existing medicine-named CSVs under `backend/datasets/` are discovered and streamed
  automatically as exact name-to-ingredient bridges. No matching CSV was present
  during verification. Other patient/research CSVs are not scanned as medicines.
- Uncached exact names use RxNorm and OpenFDA on the backend, with timeouts,
  four concurrent lookup slots, duplicate-request coalescing and a short miss cache.
  RxNorm fuzzy matches are not used. FDA results must exactly match the requested
  brand or generic name. Prices, manufacturers and pack sizes never reach the UI.
- Known ingredients reuse the sourced summaries. Unknown ingredients with an
  official label receive an explicitly marked **unsimplified label excerpt**;
  this is a partial patient guide, not an invented plain-language interpretation.
  Missing/unavailable or ambiguous labels return no match. A source-grounded Gemini
  simplifier is now available through the existing Free-gated Tann gateway. It sends
  only public label sections, requires exact supporting spans and bounded output,
  excludes doses/start-stop instructions, and retains original warning text. It
  requires existing model configuration, Free confirmation and the hosted
  development gate; it never changes billing or overrides provider settings.
  Quota, access, malformed output and missing evidence keep the deterministic
  label excerpt. AI-simplified labels remain marked as unreviewed and are excluded
  from reviewed medication-context facts. No live Gemini call was needed for tests.
- AyuTann gets locally matched user-reported medicine names from the current and
  three previous user turns. The system note carries uses, side effects and
  precautions. Names are unverified mentions, not proof of use. AyuMann receives
  no such context. Symptom messages and profiles are never sent to public drug APIs.
  The existing consent, hosted-input and deterministic safety gates remain active.
- Tann considers medicines for stomach burning, nausea, dizziness, drowsiness,
  rash and loose stools, asks about use when relevant and not already known, and
  avoids causal diagnoses or abrupt prescription-stop advice. Educational testing
  keeps questions about the hypothetical person. This does not replace clinical
  medication review, interaction checking or emergency triage.

## PostgreSQL deployment status

`migrations/002_medicine_guides.sql` adds the public JSON cache. Apply it through the
normal deployment migration workflow against the intended development branch
before enabling the shared cache. No production Neon schema/data was changed in
this task. When `DATABASE_URL` is active, searches read the migrated table on a miss
and mirror new public guides; starter-guide mirroring runs in the background.
Missing tables or connection failures preserve local guides and mark the remote
cache `unavailable`. `npm run medicines:prepare --prefix backend` can explicitly
prewarm a migrated deployment. It imports existing CSV aliases and prints only
counts/status, never credentials. No live Neon write was exercised here; the SQL
migration and mirror queries were exercised against PGlite in tests.

## Verification, 21 November 2026

`work/medicine-guide-verification.json` records 40 official references returning
HTTP 200, a successful live Tylenol-to-paracetamol resolution, SQLite integrity
`ok`, and about 0.002 ms per warm lookup averaged over 10,000 calls. This measures
in-process cache access, not end-to-end HTTP/browser latency or a universal SLA.
The cache has 41 guide IDs / 92 name keys after that additional live lookup.

Backend tests cover patient fields, unavailable/mismatched providers, offline
aliases, the PostgreSQL migration/mirror and multi-turn Combiflam context. Frontend
tests cover guide fields, hidden catalog data, autocomplete, safe references,
desktop/mobile overflow and internal scrolling. No hosted LLM call was used.

## Changed and added source files

- `src/medicines/household-guides.js`: sourced offline summaries and exact aliases.
- `src/medicines/medicine-guides.js`: SQLite/memory/PostgreSQL caches and resolvers.
- `src/scripts/prepare-medicine-guides.js`: optional cache/CSV preparation.
- `migrations/002_medicine_guides.sql`: deployable public cache schema.
- `src/health-reference/medicine-search.js`: existing route's patient-guide service.
- `src/server.js`: guide response without requiring a catalog database.
- `src/conversations/conversation-manager.js`: local medication context across turns.
- `src/conversations/model-messages.js`: side-effect enquiry and uncertainty rules.
- `src/development/temporary-chat-api.js`: documents shared Tann wiring after gates.
- `package.json`: `medicines:prepare` command.
- `test/medicine-guides.test.js`: cache, identity, SQL and conversation regressions.
- `../frontend/src/features/medicines/MedicinesPage.tsx`: patient-guide presentation.
- `../frontend/src/services/api.ts`: patient-guide response type.
- `../frontend/tests/guest.spec.ts`, `../frontend/tests/medicine-guides.spec.ts`:
  UI regressions and responsive verification.

References: [NHS medicines](https://www.nhs.uk/medicines/),
[MedlinePlus](https://medlineplus.gov/druginformation.html),
[RxNorm APIs](https://www.lhncbc.nlm.nih.gov/RxNav/APIs/RxNormAPIs.html),
[OpenFDA labels](https://open.fda.gov/apis/drug/label/),
[Sanofi Combiflam](https://www.sanofi.com/assets/countries/india/docs/consumer-healthcare/for-healthcare-professionals/products-information/Combiflam-Tablets-API-Nov-2024.pdf),
[Alkem Pan-D](https://www.alkemlabs.com/pdf/adverse/PAN%20D.pdf).
External content remains subject to publisher terms; links and original short
summaries are not a blanket redistribution licence for labels or websites.

Final checks: `npm test --prefix backend` passed 98 tests; `npm test --prefix frontend -- --workers=2` passed 32 tests; `npm run build --prefix frontend` passed TypeScript and production compilation (the existing bundle-size advisory remains). A real loopback HTTP smoke test returned 200 for Combiflam with only patient-guide fields (`../work/medicine-api-smoke.json`). Desktop and mobile screenshots were inspected. Summaries are project-authored educational simplifications, not pharmacist-certified medication reviews.

## Startup diagnostic follow-up

The local launcher reproduced a long delay before `listen()`, not a medicine-table/import exception. SQLite selected vector-first joins for cached-vector counts and loading, repeatedly scanning/parsing passage JSON for each vector. `src/knowledge/medical-document-search.js` now uses passage-first `CROSS JOIN` probes into the existing full vector primary key. The current library initialized in 584 ms without changing the schema, RAG content or permissions. A 3,000-vector subprocess regression test enforces a five-second startup deadline. All 99 backend tests pass. The restarted backend listens on 127.0.0.1:3002; status returned 200 in 30 ms and medicine search returned 200 in 14 ms with uses/sideEffects. Status retains the required `x-ayu-development: 1` header; bare requests intentionally return 403. Evidence: `../work/medicine-startup-verification.json`.

## Coverage and layout expansion — 21 November 2026

The current starter data contains **52 ingredient/combination guide definitions / 127 normalized names**. All names explicitly requested in the expansion are covered by offline regression tests, including Zerodol/aceclofenac, levocetirizine, Zifi/cefixime, Shelcal, Becosules, Digene/Gelusil, Limcee, Cyclopam, Meftal-Spas, Avil, Atarax, Betadine and Candid. Generic names and urgent signs are separate public fields. Brand families such as Avil and Cyclopam can have differing formulations: guides explicitly require the label check and do not assert interchangeability. Approved manufacturer leaflets supplement NHS/MedlinePlus references where an ingredient is not covered by those services.

The Medicines page retains its existing route and file path. Search suggestions close on outside pointer, Escape, Enter or selection, and obscure the guide rather than overlapping readable text. A single selected guide replaces the old result list. The separate Search button and native duplicate clear control are removed. Desktop has a 2×2 grid; below 768 px or 700 px height, four expandable sections show one body at a time. Long sections have explicit previous/next text pages, preserving every word without clipped warnings or inner scrollbars. This is the necessary responsive alternative to four fully expanded text cards on a small phone.

`frontend/src/hooks/usePopoverDismiss.ts` shares document capture listeners and cleanup for Medicines suggestions, Talk actions, the appearance popover and the chat attachment menu. Escape consumes the child menu action before the dialog closes and restores an appropriate trigger; outside pointers retain their normal focus/action. Existing header menus keep their working outside/focus/keyboard handling.

Added files: `src/medicines/indian-household-guides.js`, `src/medicines/simplify-drug-label.js`, `../frontend/src/features/MedicineGuideCards.tsx`, `../frontend/src/hooks/usePopoverDismiss.ts`, `../frontend/src/styles/medicine-guides.css`. The backend/client guide schemas, seed preparation, active search page, Hero, ChatDialog, stylesheet entry and affected tests were updated. The JSON cache table requires no new column migration. Neon production data was not changed.

All 52 reference checks returned HTTP 200; cache coverage/integrity and latency are recorded in `../work/medicine-expansion-verification.json`. The clinical passage index remains at 4,137 passages. Current cached name count includes the separately tested Tylenol entry. Full test results are in `../work/medicine-expansion-backend-tests.log`, `../work/medicine-expansion-frontend-tests.log` and `../work/medicine-expansion-build.log`.

Final expansion verification: 102 backend tests, 35 frontend tests and TypeScript/production build passed. No test was skipped. Desktop (1366×768), phone (390×844), small phone (320×568) and short desktop (1024×600) checks verified no page or nested guide scrollbar; long-warning pagination preserves the final warning. Attachment Escape leaves the dialog open and restores its trigger. Eleven real HTTP brand/generic smoke checks returned 200 with both new fields. The site was restarted at http://localhost:5176 with backend port 3002.

Final grouped-reader verification: 107 backend tests and 37 frontend tests passed, with TypeScript/production build passing. SQLite integrity is `ok`; clinical passage count remains 4,137. The six-brand desktop fixture was visually inspected and fits at 1280×720 without pagination. Long-warning tests confirm the final warning remains present and unclipped. The running website remains http://localhost:5176/medicines.
