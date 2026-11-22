# AyuMitra datasets


## Current semantic-index status (20 November 2026)

The clinical source library remains **98 indexed records / 4,137 passages**. On 22 November 2026, the remaining **193 unique Gemini Embedding 2 vectors** were saved in eight paced batches. All **3,420 / 3,420 eligible AyuTann passages** now have 768-D embeddings (**3,168 unique passage vectors**), with **0 remaining** and SQLite integrity **ok**. The verified eligible corpus is also synced to Neon as **83 source documents / 3,420 passages / 3,420 vectors**. This is retrieval preparation, not model training or clinical validation.

Runtime metadata is in `knowledge-clinical-embeddings.json`; the exact run is logged in `../work/clinical-embedding-25-run.log`. Resume the same `--all-clinical --confirm-free` command only after the provider daily quota resets. Saved vectors are reused. This is retrieval preparation, not model training. The earlier 3,421 all-module hosted-eligible count included an AyuMann note.

Embedding, retrieval and local PDF reads use Node; offline ingestion/OCR can use Python. Source PDFs, fingerprints, registries and FTS passage counts remain preserved. See the [retrieval guide](RAG_IMPLEMENTATION.md) for current pacing, permission gates, fallback and deployment boundaries.

## Verified clinical retrieval upgrade (20 November 2026)

The active local index contains **98 documents and 4,137 passages**, with 4,137 FTS rows, 19 unchanged cached vectors, and `PRAGMA integrity_check = ok`. The targeted primary-care selection has 41 documents; 40 were newly indexed and one was already present. A repeat run skipped all 41 without deleting unrelated documents. Original source files, hashes and archive paths are preserved.

ICMR STWs and the selected Ministry of Health/NHM primary-care publications are now indexed for private local retrieval. This is not model training or clinical validation. Publication-specific rights notices remain review items; local indexing does not establish a redistribution license. The original metadata-only catalogs and historical coverage totals below describe earlier stages, not the current runtime count.

AyuTann's Gemini route searches the full local library plus the reviewed-note fallback, then checks canonical passage text, manifest hash, publisher and official URL before supplying up to four sources. AyuMann retains hosted-note-only, intent-gated retrieval. Embedding permissions remain separate and unchanged. Sources with only a publisher homepage stay outside Gemini evidence. Review-required pages may be supplied only when canonical provenance matches and the cleaned text passes the readability gate. External-processing consent and provider gates remain in force.

There are **820 review-required passages** including two offline Windows OCR pages from the image-only menstruation FAQ. The generation policy admits 443 of these after canonical provenance and readability checks (at least 120 cleaned characters, adequate letters and words, no corrupt/control characters or pathological glyph runs). Horizontal padding is collapsed while line boundaries, negations and units remain. Readability is not clinical validation or proof of flowchart relationships. The prompt warns against inferring relationships across columns, treatment branches or doses. Homepage-only and unverified-source passages remain excluded; the fingerprint-bound menstruation OCR cache remains local because its exact official source URL is unverified.

Run `npm run knowledge:ingest --prefix backend -- --primary-care` from the project root for the targeted import. `--ids=<comma-separated IDs>` explicitly reprocesses selected documents. Targeted runs never prune unrelated records. The initial import and OCR retry are recorded in `work/primary-care-initial-ingestion.json` and `backend/knowledge-selected-ingestion.json`; the repeat status is in `backend/knowledge-primary-care-ingestion.json`. Current counts are in `work/knowledge-index-status.json` and the runtime verification field of `KNOWLEDGE_INVENTORY.json`.

`node work/diagnostic-audit/verify-rag-pipeline.mjs` performs read-only, offline prompt assembly for five queries. `rag_verification_report.txt` records actual supplied IDs and confirms the database hash is unchanged. Insulin-resistance, common-cold and dengue checks inject eligible bulk passages. The dengue prompt contains the ICMR Paediatrics Dengue Fever STW, ID `bulk-icmr-f823e37bfa6bbe2477fc-p10-8`. There are **3,421 hosted-eligible passages out of 4,137**; 716 remain excluded. The two casual AyuMann queries inject no evidence. The simulated transport validates assembly, not medical answer quality or real provider latency.

The model timeout is 60,000 ms per attempt with a configurable ceiling of 90,000 ms. A provider timeout may fall back only before text is disclosed. A multi-model fallback chain can exceed 60 seconds overall; this setting is not a whole-request deadline. Restart the development backend to load configuration and code changes.


`datasets/registry.json` is the inventory of sources named in the AyuMitra Dataset & API Master Directory. It contains metadata only. An identifier can stand in for a URL when the directory gives a name or platform without a link. If the file format is unclear, `type` is `null` until the exact release can be checked.

## Local conversation reference index

Local conversation search indexes reviewed ICMR and WHO excerpts, plus four project-authored notes linked to their references. The persistent index keeps source pages and separates local excerpts from material eligible for hosted tests. See the [per-dataset inventory](KNOWLEDGE_INVENTORY.json) and [verified retrieval examples](RAG_IMPLEMENTATION.md).

The four project notes have separate [permissions for developer display, hosted generation, and embeddings](datasets/local-reference/inventory.json), pinned to exact text hashes. Indexed clinical PDF excerpts are eligible for offline reference and local search only.

The document audit tracks indexed pages and review blockers for all 194 PDFs across the two clinical archives and reports the standalone WHO clinical PDFs separately. Bulk ingestion applies publisher and publication-specific rules, verifies original hashes, and keeps newly indexed text local. See the [retrieval guide](RAG_IMPLEMENTATION.md) for the resume command and search checks.

## What is registered

| Category | Sources | How to use them |
| --- | --- | --- |
| Medicines | Indian Medicine Dataset / Kaggle A-Z, CADEC | The Kaggle catalog already powers the medicine search API through PostgreSQL. CADEC is a future offline download. |
| Medical knowledge | WHO mhGAP guideline (third edition, 2023), WHO ICD-11, PMC Patients, CoSHE-Eval, Displace M, N2c2, MediQ | The mhGAP files are available locally. The ICD-11 client has passed a live WHO lookup. Verify the other releases before obtaining files. |
| Mental health | WHO mhGAP Intervention Guide 2.0 (2016), official Columbia C-SSRS documents, Reddit C-SSRS Suicide Dataset, mental_health_counseling_conversations | The WHO guide and Columbia documents are prepared for private reference. The Reddit dataset requires permissions and privacy review before evaluation. |
| Physical health | SYNAPSE, CADECv2, fedmml-ed-triage, Synthea collections, MIMIC-III Clinical Database v1.4 | SYNAPSE, CADECv2, and FedMML are prepared for offline evaluation. Synthea provides local synthetic fixtures for record-handling tests. |
| Languages | IndicXlit sentence pairs, Aksharantar test members, IN22-Conv, IN22-Gen, BPCC-H-Daily, BPCC MASSIVE, MEDIQ v0.6.0, Indic-Parler-TTS, Naamapadam | Translation and transliteration resources are stored locally. MEDIQ provides a separate set of bilingual questions for offline evaluation. |
| Images | ISIC 2024, ODIR 5k | Keep image collections outside Neon. |
| External APIs | Groq Audio, Wispr Flow, Overpass, NHS Syndication, OpenFDA, DailyMed, PubChem, ChEMBL, RxNorm, DHS Program | Verify the URL, access requirements, and terms before connecting each API. These are listed for future live access. |

The Indian medicine catalog is the only source powering a live API endpoint. The WHO mhGAP guideline is prepared for offline review. For entries marked `unverified`, confirm the terms and exact release before obtaining or using the source. Record any required citation or attribution when you check a source.

## Add a source or update its status

1. Add an entry to the `datasets` array in `datasets/registry.json`. Copy an existing entry and fill in its `name`, `category`, `source`, `type`, `integrationMethod`, `integrationStatus`, and `licenseVerification`.
2. Use a source URL or a precise identifier such as a DOI, repository name, or release. Set `type` to the actual source format, such as `CSV`, `JSON`, `PDF`, `images`, `model`, `API`, or `BRAT standoff`. Use `null` and add a short note when the source format needs confirmation.
3. Keep original files under `datasets/<category>/raw/<source-name>/` and derived files under `datasets/<category>/processed/<source-name>/`. Git ignores both folders. Use approved private storage for restricted or sensitive source files. Keep API keys in the backend's local environment settings.
4. Verify the source's terms, access requirements, and citation. Add a source-specific script only when you are ready to process it. Update the registry status when you've verified the integration.

## Import helpers

`src/scripts/dataset-import-tools.js` can stream a CSV row by row and validate its headers, load a small JSON file with an optional validation check, and extract one named ZIP entry to a path you choose. Run temporary work inside `withTempDirectory()` to clean up after success or failure. Use `logImport()` for fixed events and counts without putting source rows or errors into logs. The ZIP helper loads the selected entry into memory, so use it for entries that fit in memory.

The helpers work with local files. Each future integration can choose its own validation rules and decide whether anything belongs in PostgreSQL. The existing medicine importer continues to run independently.

## AI4Bharat language resources

Translation preserves the meaning across languages. Transliteration represents the same words in a different script. Keep held-out evaluation files separate from translation training examples.

| Resource | Role | Prepared artifacts |
| --- | --- | --- |
| [IndicXlit v1.0 sentence pairs](https://github.com/AI4Bharat/IndicXlit/releases/tag/v1.0) | Transliteration evaluation | The unchanged `transliteration-sentence-pairs.json` contains 55,821 native-script/Roman pairs in 20 languages. See [sentence validation](datasets/languages/processed/indicxlit/sentences.json). |
| [Aksharantar word-pair tests](https://huggingface.co/datasets/ai4bharat/Aksharantar) | Transliteration evaluation | 21 unchanged test members contain 180,164 records. One Bengali record has an empty Roman-side field. See [test-member validation and source labels](datasets/languages/processed/indicxlit/aksharantar-test.json). |
| [IN22-Conv](https://huggingface.co/datasets/ai4bharat/IN22-Conv) | Held-out conversational translation evaluation | 1,503 English source rows, 1,497 distinct English strings, and 33,066 aligned English–Indic pairs across 22 target languages. |
| [IN22-Gen](https://huggingface.co/datasets/ai4bharat/IN22-Gen) | Held-out general translation evaluation | 1,024 English source rows, 1,024 distinct English strings, and 22,528 aligned English–Indic pairs across 22 target languages. |
| [BPCC-H-Daily](https://huggingface.co/datasets/ai4bharat/BPCC/tree/main/daily) | Human-sourced everyday translation training examples | 21 TSVs, 138,911 English source occurrences and parallel pairs, 37,033 distinct English strings, 27,148,757 bytes. |
| [BPCC MASSIVE](https://huggingface.co/datasets/ai4bharat/BPCC/tree/main/massive) | Human-localized, task-oriented translation training examples | Seven TSVs, 115,441 English source occurrences and parallel pairs, 16,431 distinct English strings, 17,880,007 bytes. |

The [IndicTrans2 validation report](datasets/languages/processed/indictrans2/metadata.json) records repository revisions, original file paths and hashes, licenses, language/script codes, validation details, and citations. The preserved sources total **48,372,029 bytes** and the metadata is **70,118 bytes**. All 29 SHA-256 values matched the publisher's LFS object IDs. AI4Bharat lists **CC BY 4.0** for Daily and both IN22 benchmarks. It lists **CC0 for its packaging** of MASSIVE. Preserve attribution for Amazon's original **CC BY 4.0** MASSIVE material and cite both the IndicTrans2 and MASSIVE papers when applicable. [AI4Bharat artifact licenses](https://huggingface.co/datasets/ai4bharat/BPCC#license) · [Amazon MASSIVE notice](https://github.com/alexa/massive/blob/main/NOTICE.md) · [MASSIVE paper](https://www.amazon.science/publications/massive-a-1m-example-multilingual-natural-language-understanding-dataset-with-51-typologically-diverse-languages)

Authenticated BPCC access was used to obtain the files at revision `5bde309374f21c39e7c3d505f28ae11f58f2a220`. Keep the single **3,343,265-byte** combined IN22 ZIP under `raw/indictrans2/evaluation/`. Separate copies of the two benchmarks are unnecessary. BPCC Daily and MASSIVE are stored separately under `raw/indictrans2/daily/` and `raw/indictrans2/massive/`. Both use `src_lang`, `tgt_lang`, `src` and `tgt` fields and preserve English-to-Indic row pairing. IN22 stores English and Indic columns as aligned text files with separate metadata. Counts use English as the pivot and count each aligned pair once.

Validation found no blank pairs or malformed rows. IN22-Conv has 41 repeated same-language pair occurrences beyond the first, and IN22-Gen has 512 blank URL metadata cells. Source records were retained unchanged. The exact English and same-language pair comparisons found no BPCC matches in IN22. This check does not measure paraphrases or semantic overlap. Keep held-out evaluation data separate from BPCC training examples.

The local transliteration files are stored under `datasets/languages/raw/indicxlit/`. The sentence asset is **40,632,209 bytes**. The test members total **22,224,663 bytes** and were read from public ZIP byte ranges. SHA-256 hashes in the reports refer to the original JSON assets and members. The file labels and pair fields were preserved. The Aksharantar paper describes a 103,000-pair benchmark across 19 languages. The counts above describe the pinned Hub test members. Keep these members out of any training set. [IndicXlit release](https://github.com/AI4Bharat/IndicXlit/releases/tag/v1.0) · [Aksharantar paper](https://aclanthology.org/2023.findings-emnlp.4/)

IndicXlit's MIT statement applies to code and models. A separate license for the sentence JSON was not verified. Aksharantar documents CC-BY for manual data and CC0 for mined packaging and existing sources, but its waiver wording and version information leave the exact conditions for the assembled test files unresolved. Both local releases include records labeled Dakshina. The original Dakshina dataset uses **CC BY-SA 4.0**. Confirm applicable terms before redistribution and preserve upstream attribution. Cite **Gala et al. (2023), IndicTrans2, arXiv:2305.16307** for IN22 and BPCC, and **Madhani et al. (2023), Aksharantar, Findings of EMNLP 2023, 40–57** for IndicXlit and Aksharantar. [IndicTrans2 paper](https://arxiv.org/abs/2305.16307) · [Aksharantar license](https://huggingface.co/datasets/ai4bharat/Aksharantar#licensing-information) · [Dakshina license](https://github.com/google-research-datasets/dakshina#license)

These are general language resources. Medical-language evaluation needs separate review of symptom descriptions, local expressions and code-mixing, medication names, negation, symptom duration, numbers, severity, and whether meaning survives translation.

## Local MEDIQ v0.6.0 reference

Yadav, A. (2026). MEDIQ: A Bilingual Hindi-English Medical Question-Answering Dataset (Version v0.6.0) [Computer software]. Zenodo. https://doi.org/10.5281/zenodo.23082299

The unchanged ZIP and [validation report](datasets/languages/processed/mediq-v0.6.0/metadata.json) occupy **31,920,300** and **12,699 bytes** respectively. The ZIP passed CRC and path checks, and its MD5 matches Zenodo. It contains 421 daily JSON files, combined JSON and CSV exports, a stats JSON file, a loader, and publication documentation. The daily and combined JSON records match. The CSV matches the IDs, questions, and answers, but all **30,587 CSV dates are blank**. Use the date-indexed JSON to recover source dates. The release contains **30,587 interactions** and **27,935 distinct exact questions**. There are no duplicate IDs or identical complete records. There are **106 repeated question–answer pairs** and **226 blank answers**. [Zenodo deposit](https://zenodo.org/records/23082299)

The original language detector labels 29,349 English, 826 Hindi, and 412 Hindi–English rows. The AI-enriched field labels 16,330 English, 2,921 Hindi, 5,990 Romanized Hindi, and 5,345 code-mixed rows across its four mixed labels, plus 1 `off_topic` label. Intent labels are led by information seeking (24,335), scheduling (4,023), and complaint (847). The most frequent AI topic tags include admission (7,067), department (4,985), and appointment (4,382). Tags can overlap. The report lists source field names, types, missing fields, and label distributions, including AI sentiment, medical relevance, answer-quality labels, and the source timestamps.

Grouped source categories contain **12,614 university or administrative rows**, **7,128 hospital service rows**, and **10,845 general rows**. The AI medical-relevance labels count **12,482 high**, **9,958 medium**, **6,903 low**, and **1,244 none**. These labels do not distinguish clinical questions from service questions. A limited, overlapping keyword screen found **200 symptom or condition wording matches** and **110 mental-health or emotional wording matches**, including possible academic or service mentions. It did not confirm patient cases. The corpus is suited to offline language, intent and routing evaluation. Chatbot answers and answer-quality labels provide no clinical verification.

A limited privacy scan flagged possible direct identifiers in **71 question fields** and **10,270 answer fields**. Institutional contacts and false positives may account for some matches. The original files stay private, with no candidate values in the report. CC BY 4.0 is documented for the dataset itself in the v0.6.0 datasheet and DOI metadata. This verifies the publisher's stated license; review privacy and third-party rights before redistribution or other reuse. [Versioned datasheet](https://github.com/ProxyAyush/MEDIQ/blob/v0.6.0/DATASHEET.md) · [DataCite rights metadata](https://api.datacite.org/dois/10.5281/zenodo.23082299)

## Local Eka-IndicMTEB retrieval benchmark

Eka Care's public release is pinned to revision `68f9c46144f28e9872917bd0946c13471437ea25`. The local copy under `datasets/languages/raw/eka-indicmteb/` contains 10 original Parquet files and three repository metadata files, totaling **8,842,035 bytes**. The pinned source checksums or Git blob IDs matched all files. The [validation metadata](datasets/languages/processed/eka-indicmteb/metadata.json) records SHA-256 checksums, schemas, and counts. The benchmark has one test split and is kept offline. [Pinned Eka Care release](https://huggingface.co/datasets/ekacare/Eka-IndicMTEB/tree/68f9c46144f28e9872917bd0946c13471437ea25)

The release contains **2,532 queries**, **373,005 corpus entries**, and **2,532 positive judgments**. The queries cover **1,183 SNOMED CT concepts** and all query-to-concept pairs match their judgments in both directions. All judgment targets resolve to corpus entries. Eleven query IDs each map the same expression to two concepts, so an evaluator must retain both links. Three unreferenced corpus entries have blank descriptions, and two query expressions contain a control or replacement character. There are no exact full-row duplicates. Odia is absent as a language and writing system despite one Marathi row's source script label.

Eka Care lists **CC BY-SA 4.0**. The corpus contains concept IDs and descriptions from the April 2025 SNOMED CT International Edition. Preserve applicable copyright and attribution notices and confirm the Affiliate or sublicense terms with India's National Release Centre. Redistribution, commercial reuse, and public deployment remain unverified for AyuMitra. [Eka Care dataset card](https://huggingface.co/datasets/ekacare/Eka-IndicMTEB) · [SNOMED International licensing](https://www.snomed.org/get-snomed) · [India National Release Centre](https://www.snomed.org/members/india)

## Local ICMR clinical document library

The unchanged `datasets/medical-knowledge/raw/icmr/ICMR.zip` occupies **799,307,649 bytes**. Its SHA-256 is `99df98a5c23102e708866be5b3d802a3fc9e5381f6c9c870d0a85676970db70b`. The archive contains **225 entries**, including **149 PDFs** and 76 directories. Three extra PDF entries are byte-for-byte duplicates, leaving **146 distinct PDFs**. The archive stays outside Git under the dataset ignore rules.

- **Standard Treatment Workflows.** Four volumes (I–IV, editions dated 2019, 2022, 2022, and 2024) and **28 specialty compilations** across **27 distinct specialty or section labels**. There are zero standalone workflow PDFs. The official listing for the represented sections supplies **160 distinct titles**, grouped into **158 topics** after combining multipart topics. This count uses titles and does not independently verify every workflow page or edition. The four volumes and listed compilations are present. [Official ICMR workflow listing](https://www.icmr.gov.in/standard-treatment-workflows-stws)
- **Clinical Guidelines.** **41 distinct PDFs** across **12 specialty tags**, including ICMR-issued clinical publications and ICMR-listed partner guidance. Different journal versions, summaries, and language editions count as distinct PDFs. The other **73 distinct PDFs** are cataloged separately and include research ethics, administrative documents, laboratory SOPs, and evidence supplements. Clinical publication years span 2010–2024 where verified, with five unknown. The official list includes a 2022 antimicrobial-use guideline absent from the archive. The file named for acute myeloid leukemia contains biosafety guidance. [Official ICMR guidelines listing](https://www.icmr.gov.in/guidelines)

All file CRCs passed and all PDFs opened, one with automatic repair. Three PDFs lack substantial extractable text and 45 have one or more sparse, image-heavy pages. A visual sample confirmed that workflow diagrams and tables carry meaning that plain text can lose. The catalog records **46 related pairs involving 60 PDFs** separately from hash-identical copies. Related pairs include volume-to-compilation links, different editions, and guidance with supporting annexes. The catalog preserves both archive paths when the same bytes appear twice.

The [manifest](datasets/medical-knowledge/processed/icmr/manifest.json) records file identity, source URLs where matched, document rights, and page-level review flags. Use the [STW index](datasets/medical-knowledge/processed/icmr/stw-index.json), [guidelines index](datasets/medical-knowledge/processed/icmr/guidelines-index.json), [specialty index](datasets/medical-knowledge/processed/icmr/specialty-index.json), and [coverage report](datasets/medical-knowledge/processed/icmr/coverage-report.json) to locate references. The [validation report](datasets/medical-knowledge/processed/icmr/validation-report.json) and [duplicates report](datasets/medical-knowledge/processed/icmr/duplicates-report.json) describe the checks. Processing used one temporary PDF at a time and retained metadata only.

The library supports offline reference selection for physical, reproductive, maternal, and mental-health topics. Currency, diagram interpretation, and reuse rights require document-level review. ICMR and partner copyright notices vary by publication. Public access does not establish permission for redistribution, adaptation, or commercial AI reuse. [ICMR workflow publications](https://www.icmr.gov.in/downloadable-books) · [ICMR guidelines and regulations](https://www.icmr.gov.in/guidelines)

## Local maternal, reproductive, and child-health references

The master archive `datasets/medical-knowledge/raw/clinical-resources/AyuMitra_Clinical_Resources.zip` is **243,050,937 bytes**. Its SHA-256 is `9b69e30637424d6e5a5ab51996c76bbb92209cc95ae9b3c010b37ff74556daf9`. Under a shared parent directory it holds the child-health collection and four sexual, reproductive, and maternal folders covering pregnancy and newborn care, menstruation and fertility, sexual health, and reproductive safety. All 57 entries are accounted for, including seven directories and 50 PDFs. No source-link lists or nested archives were present.

| Collection | PDF entries | Distinct PDFs | Pages after deduplication | Publishers or issuing bodies |
| --- | ---: | ---: | ---: | --- |
| Sexual, reproductive, and maternal health | 42 | 40 | 4,549 | MoHFW 24, WHO 10, NICE 2, WHO and Johns Hopkins 1, CDC 1, EAU 1, Monash 1 |
| Child health and nutrition | 8 | 8 | 856 | MoHFW 4, WHO 3, PIB 1 |

The 48 distinct copies total **5,405 pages**. Forty-six are English and two are Hindi. The archive includes guidelines, training manuals, programme notes, a chart booklet, fact sheets and a government press note. WHO HIV post-exposure prophylaxis and the 2023 Indian abortion-care provider manual each occur twice. The [duplicates report](datasets/medical-knowledge/processed/clinical-resources/duplicates-report.json) keeps both paths for each and records 24 related pairs separately. A hash comparison of the existing ICMR manifest found zero identical PDFs. The new collection adds dedicated material on PMOS, endometriosis, erectile dysfunction, HIV post-exposure prophylaxis, child feeding, wasting and clinical response to violence. It expands shared coverage of maternal care, fertility and childhood illness. India, WHO, UK, US and European references retain their jurisdictions and publication dates.

CRC, PDF opening and metadata checks passed. Page-level checks flagged image-only or sparse pages, legacy Hindi text and clinically important layout. Two WHO PDFs have fewer local pages than their public listings, so their full extent needs verification. The immunization file is the March 2026 PIB press note with a schedule table. Verify clinical schedules against current MoHFW/UIP sources before operational use. NHM also lists a 2026 Anemia Mukt Bharat edition alongside the older edition held locally. Twelve local publication dates remain unverified. [WHO antenatal coverage and updates](https://www.who.int/publications/i/item/9789241549912) · [WHO postpartum haemorrhage guideline](https://www.who.int/publications/i/item/9789240115637) · [PIB press note](https://www.pib.gov.in/PressNoteDetails.aspx?ModuleId=3&NoteId=157836&lang=2&reg=3) · [NHM anemia guidelines](https://nhm.gov.in/nhm_components/Empanelment_of_Independent_National_Monitors/index1.php?lang=1&level=4&lid=804&sublinkid=1455)

The ZIP stays under the dataset ignore rule. Seven JSON files occupy **231,348 bytes**. The [manifest](datasets/medical-knowledge/processed/clinical-resources/manifest.json) links each document to its ZIP paths, page flags, and publisher. The [coverage report](datasets/medical-knowledge/processed/clinical-resources/coverage-report.json) links 69 topic assessments to PDF pages and compares ICMR coverage. The [rights report](datasets/medical-knowledge/processed/clinical-resources/rights-report.json) records publication-specific notices and citations. NICE and EAU have AI-specific terms, and several WHO documents require permission for commercial use. The collections are prepared for offline reference review. Source text was not copied into metadata or stored in Neon. [NICE terms](https://www.nice.org.uk/terms-and-conditions) · [EAU terms](https://uroweb.org/guidelines/sexual-and-reproductive-health/chapter/copyright-and-terms-of-use)

## Local Synthea testing collections

The MITRE Corporation's Synthea project publishes synthetic health records for software development and testing. AyuMitra keeps four collections as six unchanged ZIPs under `datasets/physical-health/raw/synthea/`. Reports under `datasets/physical-health/processed/synthea/` record the formats, schemas, SHA-256 checksums, counts, and validation results. CSV is organized into tables. FHIR JSON groups records and their related clinical resources into bundles. Validation read directly from the ZIPs without leaving extracted copies.

| Collection report | Archive | Patients and records |
| --- | --- | --- |
| [Latest sample](datasets/physical-health/processed/synthea/synthea-100.json) | `synthea_sample_data_csv_latest.zip` | 111 unique patient IDs, 5,059 encounters, and 18 CSV tables |
| Latest sample | `synthea_sample_data_fhir_latest.zip` | 112 unique Patient IDs, 114 bundles, and 98,573 resource entries |
| [November 2021 sample](datasets/physical-health/processed/synthea/synthea-1000.json) | `synthea_sample_data_csv_nov2021.zip` | 1,163 unique patient IDs, 61,459 encounters, and 18 CSV tables |
| November 2021 sample | `synthea_sample_data_fhir_r4_nov2021.zip` | 555 unique Patient IDs, 557 bundles, and 409,973 resource entries |
| [Synthetic Denver](datasets/physical-health/processed/synthea/synthetic-denver.json) | `synthetic_denver.zip` | 6,354 Patient resources, 5,479 distinct FHIR Patient IDs, and 5,478 linked individuals under the bundled CODI identifier convention |
| [COVID-19 10K](datasets/physical-health/processed/synthea/synthea-covid19-10k.json) | `10k_synthea_covid19_csv.zip` | 12,352 unique patient IDs, 321,528 encounters, and 16 CSV tables |

The official “100,” “1K,” and “10K” names identify releases. The counts above describe the supplied files. For Denver, the publisher describes 6,357 simulated children, while the supplied archive contains 6,364 FHIR JSON bundles across five sites and yields the linked-person count above. Repeated Denver Patient IDs and linkage IDs are expected in a collection designed for testing identity matching. The supplied sample pairs are labeled FHIR R4 by the publisher. The bundle roots do not declare a FHIR version, and an exact release version for Denver was not confirmed. [Official collection descriptions](https://synthetichealth.github.io/downloads.html)

The [overlap report](datasets/physical-health/processed/synthea/overlap.json) compares exact patient IDs. The latest pair shares **111** IDs and has **one FHIR-only** ID. The November 2021 pair shares **555** IDs and has **608 CSV-only** IDs. No other archive pair shared an exact patient ID. There were no byte-identical archives or members repeated across different archives. Denver contains identical members within its archive, including Mac archive metadata. All entries were retained.

CSV tables include patients, encounters, conditions, observations, medications, allergies, procedures, immunizations, care plans, and supporting entities. The two general CSV samples include claims and claims transactions. The COVID-19 CSV includes an analysis HTML document alongside its tables. Every nonblank patient or encounter reference checked resolved within its CSV archive. Blank fields are counted separately. Repeated imaging study identifiers were recorded in the two general CSV samples.

FHIR bundles include Patient, Encounter, Condition, Observation, DiagnosticReport, MedicationRequest, AllergyIntolerance, and other resource types listed in the reports. The general FHIR samples had no unresolved explicit local references. Their transaction lookup references are reported separately. Denver had **14,177 unresolved local reference occurrences** and **42 repeated typed resource IDs within bundles**, also reflected as 42 repeated full URLs. A further 336 reference occurrences point to targets found in another bundle in the same archive. The checks cover structure and references without asserting full FHIR conformance.

The originals occupy **549,323,338 bytes** and the five reports occupy **629,770 bytes**. The files remain local and outside Git. They support software tests with fictional histories, medication and allergy context, and data relationships. Their contents provide no clinical validation or basis for treatment rules.

**General Synthea citation** — Walonoski, J., Kramer, M., Nichols, J., Quina, A., Moesel, C., Hall, D., Duffett, C., Dube, K., Gallagher, T., & McLachlan, S. (2018). Synthea: An approach, method, and software mechanism for generating synthetic patients and the synthetic electronic health care record. *Journal of the American Medical Informatics Association*, 25(3), 230–238. [DOI: 10.1093/jamia/ocx079](https://doi.org/10.1093/jamia/ocx079)

**COVID-19 citation** — Walonoski, J., Klaus, S., Granger, E., Hall, D., Gregorowicz, A., Neyarapally, G., Watson, A., & Eastman, J. (2020). Synthea Novel coronavirus (COVID-19) model and synthetic data set. *Intelligence-Based Medicine*, 1, 100007. [DOI: 10.1016/j.ibmed.2020.100007](https://doi.org/10.1016/j.ibmed.2020.100007)

**Use and attribution** — Credit the Synthea project and The MITRE Corporation, and cite the relevant paper. The downloads page describes unrestricted secondary use of SyntheticMass data and lists the sample, Denver, and COVID releases. A separate archive-specific license was not verified for these six files. Apache 2.0 applies to the generator software, and the project publishes separate notices for included terminology. [Synthea downloads](https://synthetichealth.github.io/downloads.html) · [Generator license](https://github.com/synthetichealth/synthea/blob/master/LICENSE) · [Terminology notices](https://github.com/synthetichealth/synthea/blob/master/NOTICE)

## Local WHO mhGAP reference

The registry links the original third-edition PDF and its extracted JSON. Use `pdfPage` for the page position in a PDF viewer and `printedPage` for the publication's pagination. Review the flagged pages in the original for table cells, flowchart order, recommendation ratings, and footnotes. The registry preserves the WHO citation and CC BY-NC-SA 3.0 IGO terms. Commercial reuse requires a separate permissions review and permission from WHO.

## Local WHO mhGAP Intervention Guide 2.0

The [2016 WHO guide](https://www.who.int/publications/i/item/9789241549790) is a separate publication from the 2023 guideline. For AyuMann, it provides local reference material for professional review of how the programme describes assessment, follow-up, and care in non-specialized settings.

The registry records the [unchanged PDF](datasets/mental-health/raw/who-mhgap-ig-2/mhGAP%20Intervention%20Guide.pdf), its SHA-256 checksum, and the [section JSON](datasets/mental-health/processed/who-mhgap-ig-2/sections.json). The two files use **3,997,673 bytes** locally. The JSON accounts for **174 pages and 22 sections**, including 11 module and chart sections. Use `pdfPage` for the viewer position and `printedPage` for the guide's page number. Text was extracted from 173 pages, including 4 heading-only dividers and 6 running-header-only pages. PDF page 173 is an illustration without text.

Review the Master Chart on PDF pages 24–26 and the clinical algorithms in the original PDF. The JSON flags 81 table or column-layout pages and 46 pages with embedded control characters removed. No explicit scoring text cue was identified in the automated scan. Review the original forms for any scoring, branching, arrows, color cues, and table cell relationships. The original PDF preserves these features.

World Health Organization. *mhGAP intervention guide for mental, neurological and substance use disorders in non-specialized health settings: mental health Gap Action Programme (mhGAP), version 2.0.* Geneva: World Health Organization; 2016. ISBN 9789241549790. This edition says **© World Health Organization 2016. All rights reserved.** Refer reproduction and translation requests, including noncommercial distribution, to WHO. [WHO publication record](https://www.who.int/publications/b/31377) · [WHO permissions](https://www.who.int/about/policies/publishing/copyright)

## WHO ICD-11 setup

The backend exposes an authenticated classification lookup at `GET /api/v1/references/icd11` with an explicit `confirmExternal=true` parameter. The conversation engine does not submit chat text to WHO. See the [API contract](../docs/backend/API.md).

Use the hosted ICD API v2 for on-demand lookups. The client is pinned to the WHO **2026-01** release of **Mortality and Morbidity Statistics (MMS)**, the release used to look up ICD-11 codes. WHO search results are JSON and entity responses are JSON-LD. The release browser also links ZIP downloads for the spreadsheet, print versions, and WHO-published ICD-10/ICD-11 mapping tables. WHO offers a locally deployable API for offline installations. AyuMitra uses the hosted API to keep this integration lightweight. [WHO API documentation](https://icd.who.int/docs/icd-api/APIDoc-Version2/) · [WHO release browser and downloads](https://icd.who.int/browse/2026-01/mms/en)

1. Open the [WHO ICD API portal](https://icd.who.int/icdapi/), select **Register**, and follow the instructions.
2. Sign in and select **View API access key(s)** to get your client ID and client secret.
3. Set `ICD11_CLIENT_ID` and `ICD11_CLIENT_SECRET` in the backend's local `.env` file or environment. Keep both out of shared files and logs. The client exchanges them for a short-lived OAuth token and keeps it in memory. [WHO authentication instructions](https://icd.who.int/docs/icd-api/API-Authentication/)
4. From the backend folder, run one small lookup. Expected output is a match count. Use a general classification term without patient details.

```powershell
node --env-file-if-exists=.env --env-file-if-exists=.env.local --input-type=module -e "import { searchIcd11 } from './src/health-reference/icd11-search.js'; const result = await searchIcd11('cholera'); console.log('WHO matches:', result.destinationEntities.length)"
```

English (`en`) is the default. You can pass a supported language, for example `{ language: 'fr' }`. WHO lists Arabic, Chinese, Czech, French, Kazakh, Portuguese, Russian, Slovak, Spanish, Swedish, Turkish, and Uzbek alongside English for this release. German is prerelease and Latin has titles only. Hindi and other Indian languages are absent from this release's listed MMS languages. [WHO language list](https://icd.who.int/docs/icd-api/SupportedClassifications/)

WHO licenses the classification content under **CC BY-ND 3.0 IGO** and publishes separate terms for the API software. For product use, keep WHO attribution and preserve the code, title, and URI. Creating a translation or a new mapping to another terminology requires a separate written agreement from WHO. [WHO terms of use](https://icd.who.int/en/docs/ICD11-license.pdf)

## Local SYNAPSE reference

SYNAPSE v4 contains **130,637 synthetic profiles**. The unchanged [original CSV](datasets/physical-health/raw/synapse/SYNAPSE_An%20Expert%20Annotated%20Dataset%20of%20Patient%20symptoms%20and%20Demographics.csv) is the canonical file. It is UTF-8 without a BOM, with comma-separated fields and Windows line endings. The columns are `Symptoms`, `Gender`, `Age`, `Duration`, `Severity`, and `Final Recommendation`. The symptom list is kept as one text field. [Figshare v4 deposit](https://api.figshare.com/v2/articles/28547042/versions/4)

The [local metadata](datasets/physical-health/processed/synapse/metadata.json) records the checksums and data-quality results from 2026-11-16. The original is **20,745,068 bytes** and the metadata is **4,699 bytes**. Every record parsed with all six fields, with zero missing values, malformed records, unexpected categorical values, or exact duplicates. The original SHA-256 is `3244475a5d2fbf0cd3290e9aaa6f50c8fc9d6abcd648480296ebd20871b18847`. Both files stay outside Git and Neon.

The file's `Less than 3 days` label appears in 65,333 records. Figshare describes that bucket as `<= 3 days`, so the exact three-day boundary needs clarification before any use that depends on it. The original spelling, labels, and whitespace are preserved, including 670 symptom fields with outer whitespace. When a future script needs a stable identifier, use `synapse:v4:<CSV SHA-256>:<one-based data record number>`, starting at the first record after the header. Use the labels for offline research and independent evaluation.

The authors' DataCite-style citation is recorded in the registry and local metadata. **CC BY 4.0** requires credit to the creators, a link to the source and the license, and an indication of any changes. [DataCite record](https://api.datacite.org/dois/10.6084/m9.figshare.28547042.v4) · [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/)

## Local CADECv2 reference

CADECv2 v4 is the 2024 collection by Xiang Dai. The older CADEC collection has its own DOI and registry entry. For CADECv2, cite: Dai, Xiang (2024): CADECv2. v4. CSIRO. Data Collection. https://doi.org/10.25919/3v5b-k950

The unchanged [data.zip](datasets/physical-health/raw/cadecv2/data.zip) is **3,103,851 bytes**. The unchanged [annotation guide](datasets/physical-health/raw/cadecv2/CADEC%202.0%20Annotation%20Guidelines.pdf) is **155,276 bytes**. The [document index](datasets/physical-health/processed/cadecv2/documents.jsonl) (**797,912 bytes**) points to the ZIP entries and records their original split and review flags. The [validation report](datasets/physical-health/processed/cadecv2/metadata.json) (**5,432 bytes**) records the SHA-256 checksums and exact issue locations. The JSONL contains no patient narratives. Both originals and both derived files stay local.

The archive contains **3,548 UTF-8 documents** and **3,548 matching BRAT annotation files**, of which **74 are empty**. It includes **32,613 text-bound annotations** (ADR 23,538, Drug 4,995, Symptom 2,142, Disease 1,577, Finding 361), **66 linked annotator notes**, and zero formal relationships. The supplied split has 2,485 train, 354 dev, and 709 test documents, with no overlap. Pair the text and annotation files by filename stem. Offsets start at zero and exclude the end character. [BRAT standoff specification](https://brat.nlplab.org/standoff.html)

Raw-text comparison found 248 span-text mismatches. Of those, 246 match when CRLF is read as LF for validation. Two ADR span-text mismatches and four unkeyed lines remain flagged across three documents. The 204 discontinuous annotations whose offsets are listed out of document order match their reference strings in the stored order. Preserve that order and review the flagged lines in their original context. No offsets are out of bounds and no annotation or split references are missing.

CSIRO lists **CC BY 4.0**. Credit the author and CSIRO, link to the source and license, and identify any changes if adapted. The reviewed collection metadata lists no additional dataset-specific restrictions. Use the reports for offline evaluation. A patient report alone does not establish that a medicine caused a symptom. [CSIRO collection record](https://researchdata.edu.au/cadecv2/3378660/) · [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/)

## Local FedMML ED Triage reference

The unchanged [canonical CSV](datasets/physical-health/raw/fedmml-ed-triage/fedmml_ed_triage_dataset.csv) contains **87,234 synthetic encounters** in 28 columns. It is **22,622,330 bytes**, encoded as UTF-8 without a BOM, and its SHA-256 is `94b159291b158728ef789e1ec2aef6b81f1fae19b2bd4970abdc2ab897835e0e`. The [metadata report](datasets/physical-health/processed/fedmml-ed-triage/metadata.json) is **10,670 bytes**. It contains the schema, per-column counts, validation results, and access notes. Both files stay local. The local hash matches the attachment. The pinned repository listing matches the filename and size, and its public metadata masks the remote hash. [Pinned Hugging Face file listing](https://huggingface.co/api/datasets/olaflaitinen/fedmml-ed-triage/tree/6d02ed5?expand=true)

There are 31,496 rows with missing values, zero exact duplicate or malformed records, and zero unexpected ESI labels. ESI levels 1–5 have 924, 16,789, 41,389, 23,199, and 4,933 records respectively. There are 2,017 rows with basic numeric range flags, including 1,557 oxygen saturation readings above 100 and some negative laboratory values. A separate check found 502 rows where systolic blood pressure is below diastolic. All source values were retained.

Use the unique `encounter_id` for record identity. Only 96 `patient_id` values appear, and many recur across sites and demographic combinations. Check what those values represent before grouping records by patient. The CSV has no split column or separate split file. The publisher describes one full file, which the Hub configuration exposes as `train`. No evaluation split was generated. The local screen found no matches for common contact or identifier patterns in free text. That limited screen does not establish that a file is anonymous. The publisher describes the records as synthetic and says some inputs were generated conditional on ESI. Keep the evaluation offline and interpret results within those limits. The dataset does not establish performance on Indian populations or clinical readiness. [Hugging Face dataset card](https://huggingface.co/datasets/olaflaitinen/fedmml-ed-triage) · [Pinned revision metadata](https://huggingface.co/api/datasets/olaflaitinen/fedmml-ed-triage/revision/6d02ed5)

The repository lists **CC BY 4.0**. Credit the authors, link to the source and license, and indicate changes if adapted. To obtain repository files, sign in and accept the automatic gate's conditions, including sharing account information with the publisher. The public card specifies no extra reuse conditions. Review the logged-in gate text before obtaining files through the Hub or redistributing them. [Hugging Face access page](https://huggingface.co/datasets/olaflaitinen/fedmml-ed-triage) · [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/)

The supplied dataset citation is reproduced below. DataCite agrees on the authors, DOI, year, and publisher, and lists the title without the revision suffix. The repository card gives a separate 2024 preprint citation and uses a longer form of the first author's name. [DataCite record](https://api.datacite.org/dois/10.57967/hf/7825) · [Repository citation](https://huggingface.co/datasets/olaflaitinen/fedmml-ed-triage#citation-information)

```bibtex
@misc{gustav_olaf_yunus_laitinen-fredriksson_imanov_2026,
    author       = { Gustav Olaf Yunus Laitinen-Fredriksson Imanov and Sila Burde Dulger },
    title        = { fedmml-ed-triage (Revision 6d02ed5) },
    year         = 2026,
    url          = { https://huggingface.co/datasets/olaflaitinen/fedmml-ed-triage },
    doi          = { 10.57967/hf/7825 },
    publisher    = { Hugging Face }
}
```

## Local AyuMann assessment references

The canonical archive is `datasets/medical-knowledge/raw/assessment-tools/AyuMann_Mental_Health_Assessment_Tools.zip` (**5,689,566 bytes**, SHA-256 `246c58491c65b95d4024fc12f870db9ad6d101e58c4df20cb8ec1e341fc04606`). Its 14 entries are one wrapper directory and **13 unique PDFs totaling 66 pages**. All ZIP CRC and PDF opening checks passed. NIMH supplies eight documents, OHSU / SBIRT Oregon distributes three, and WHO supplies two. Twelve PDFs are primarily English and one Hindi edition includes English prompts. The [manifest](datasets/mental-health/processed/assessment-tools/manifest.json) records member paths, per-PDF hashes, publisher metadata and page checks. The [validation report](datasets/mental-health/processed/assessment-tools/validation-report.json) records review scope and limitations.

| Reference | Purpose and availability |
| --- | --- |
| PHQ-2 and PHQ-9 | Brief and fuller depressive symptom screens. The PHQ-2 uses the first two PHQ-9 items. The adult PHQ-9 is in the ZIP. [PHQ Screeners](https://www.phqscreeners.com/) |
| GAD-2 and GAD-7 | Brief and fuller anxiety symptom screens. The GAD-2 uses the first two GAD-7 items. The local GAD-7 scoring table differs from the original publication's bands and needs edition-specific review. [Original GAD-7 study](https://pubmed.ncbi.nlm.nih.gov/16717171/) |
| PHQ-9 Modified for Teens | Adolescent symptom screen with supplemental questions. Source version and safety safeguards matter for future use. [SBIRT Oregon forms](https://www.sbirtoregon.org/screening-forms/) |
| PSS-10 | Past-month perceived stress. CMU publishes the form and scoring reference online. It specifies no diagnostic cutoffs and directs permission requests to ePROVIDE. [CMU scales and permissions](https://www.cmu.edu/dietrich/psychology/stress-immunity-disease-lab/scales/) |
| WHO-5 | Emotional well-being assessment. WHO's 2024 English publication (WHO/UCN/MSD/MHE/2024.1) is preserved locally (8 pages). It measures self-reported well-being over two weeks and gives scoring instructions on printed page 2. The publication sets no universal age range. Confirm evidence for the intended age, language and setting before any use. CC BY-NC-SA 3.0 IGO. [WHO-5 publication](https://www.who.int/publications/m/item/WHO-UCN-MSD-MHE-2024.01) |
| AUDIT | Alcohol-use screening instrument. WHO's English second-edition primary-care manual (2001, WHO/MSD/MSB/01.6a) is preserved locally (41 pages). It describes interview and self-report administration and gives scoring and contextual guidance on printed pages 19–20. The local reference is intended for professional review of adult primary-care screening. WHO's document-specific notice permits specified noncommercial reuse and excludes sale or use in conjunction with commercial purposes. [WHO AUDIT manual](https://www.who.int/publications/i/item/WHO-MSD-MSB-01.6a) |
| NIMH ASQ | Medical suicide-risk screener and clinically directed follow-up. The local archive includes English and Hindi forms, the summary, information sheet, two outpatient assessment guides, youth pathway, and patient resource list. The US list is unsuitable for India referrals. [NIMH toolkit](https://www.nimh.nih.gov/research/research-conducted-at-nimh/asq-toolkit-materials) |

The [instrument registry](datasets/mental-health/processed/assessment-tools/instrument-registry.json) records age, recall period, intended setting, and scoring references. Scores require clinical context. Any PHQ-9 item 9 response indicating thoughts of death or self-harm needs safety consideration independently of the total. A trained clinician assesses positive ASQ findings and determines follow-up. The [safety notes](datasets/mental-health/processed/assessment-tools/clinical-safety-notes.md) document privacy, voluntary use and clinical review requirements. Existing C-SSRS and mhGAP collections are linked without duplicating their files.

The [web reference registry](datasets/mental-health/processed/assessment-tools/web-reference-registry.json) records 36 verified links, one unreachable AUDIT PDF endpoint with an accessible official alternate, and one permissions portal with incomplete inspection. The [licensing matrix](datasets/mental-health/processed/assessment-tools/licensing-matrix.json) distinguishes display, translation, and commercial-use terms. Hindi ASQ is officially posted, with clinical equivalence for India still unverified. Indian research cites Hindi and Marathi PHQ-9 and GAD-7 forms. WHO lists Bangla and Urdu WHO-5 forms. The exact editions and suitability for a digital Indian application need review. Odia, Hinglish, and Romanized Hindi were not verified. The assessment collection has nine registered instruments, six with local PDFs and three with official links only. Its current role is offline reference. Interactive assessments, automated scoring, clinical interpretation, conversational RAG and hosted AI processing are disabled.

## Local AyuMann conversation evaluation sources

Five public releases are preserved under `datasets/mental-health/raw/`. Raw and processed data are covered by the dataset ignore rules. The [evaluation summary](datasets/mental-health/processed/ayumann-conversation-foundation/summary.json) links the original file inventory, SHA-256 hashes, exact field names, label and language distributions, and quality checks. The five local sources total **221,315,935 bytes**. Hugging Face authentication returned HTTP 200. The authenticated Amod file check returned HTTP 403, so Amod remains `pending_access`.

| Source | Pinned Hugging Face revision | Preserved format and validation scope |
| --- | --- | --- |
| GoEmotions | `add492243ff905527e67aeb8b80c082af02207c3` | Four publisher-hosted Parquet files. The raw view has 211,225 human annotation rows for 58,011 distinct comments. The simplified view has 54,263 comments in train (43,410), validation (5,426), and test (5,427). The two views overlap. Split fields are text, label IDs, and comment ID. |
| EmpatheticDialogues | `9e2bcd65bc66b458e226f0eda6808bf7d831b3e0` | Original Meta TAR.GZ referenced by the pinned loader. Its train, validation, and test CSVs have 76,673, 12,030, and 10,943 turns, respectively. Group by conversation ID, order by utterance index, and use the source speaker and situation fields. |
| ESConv | `32c54c15e7651cd68dfab18eee39f63ff0cc1e82` | Canonical JSON with 1,300 conversations and 38,365 turns. The published 910/195/195 train/validation/test files map to the same conversations using normalized turn and role signatures. |
| Student Mental Health Counseling Bilingual | `75d4743c6aff81be003580f54a3d49a9f651aee3` | Original two-column question/answer CSV with 200,000 rows and 101,900 distinct exact pairs. No thread, language, or translation pair ID. |
| OASST1 | `fdf72ae0827c1cda404aff25b6603abec9e3399b` | Official ready nested JSONL.GZ export with 10,364 trees and 88,838 messages. It contains message and parent IDs, roles, language tags, nested replies, ranking and annotation fields. The separate flat exports and unready trees were outside this analysis. |
| Amod Mental Health Counseling Conversations | `d7e86f0813c5690181b41f97403c3674aa55dcef` | Public card metadata only. The publisher describes English context/response pairs and a manual gate. No local count or content validation. |

Use the exact files and revisions in each dataset's metadata to reproduce the checks. Hub file sizes and source LFS SHA-256 or Git blob hashes were verified before local reads. Meta hosts its archive outside Hugging Face, so the publisher URL and locally measured SHA-256 are recorded. The loader was read as text. Parse each original as data using a safe format reader. Preserve the published split boundaries and OASST parent and branch relationships.

GoEmotions has 27 emotions plus neutral. The simplified view includes 8,817 multi-label examples. In the raw view, 50,095 comments have different rater label sets. EmpatheticDialogues covers 32 source situation labels. Its CSVs contain 10,959 rows with columns beyond the header and nine with missing trailing fields, while the core turns were parseable. The report tracks short, single-speaker and gapped conversations. ESConv's eight source strategies are question, restatement or paraphrasing, reflection of feelings, self-disclosure, affirmation and reassurance, providing suggestions, information, and others. Active listening, continuity, clarification and response quality require context review.

ESConv directly labels situations such as job crisis, problems with friends, breakups, academic pressure and conflicts with parents. Other everyday topics were screened using sampled word patterns, with denominators and limits recorded. Student Q&A shows 98,100 extra rows repeating exact pairs and recurring answer openings. The first 100,000 rows have Latin-script questions. Nearly all questions in the second 100,000 contain Devanagari, with 41 also containing multiple Latin words. Translation fluency, advice quality and provenance need bilingual and professional review. OASST1 contains 25 source language tags, including one Bengali-tagged message, and no Hindi or Odia tags. There is no verified standalone Hinglish or Romanized Hindi subset.

Private aggregate screening found potential identifiers, personal disclosures, and response-risk cues in some sources. Review context before interpreting hits. Source identifiers, original conversations, and candidate values stay out of the reports. The [licensing matrix](datasets/mental-health/processed/ayumann-conversation-foundation/licensing-matrix.json) separates the published terms from underlying consent and content rights. GoEmotions, student Q&A, and OASST1 declare Apache 2.0. EmpatheticDialogues and ESConv declare CC BY-NC 4.0. Amod's public card declares RAIL-D with special terms. The full gated license remains unverified. The data is prepared for permitted offline review, with student Q&A restricted to exploratory review. None of these sources is connected to Ayu.

## Local Reddit C-SSRS reference

Gaur, M., Alambo, A., Sain, J. P., Kursuncu, U., Thirunarayan, K., Kavuluru, R., Sheth, A., Welton, R., & Pathak, J. (2019, May 4). Reddit C-SSRS Suicide Dataset. The World Wide Web Conference. https://doi.org/10.5281/zenodo.2667859

The five unchanged UTF-8 CSVs are stored under `datasets/mental-health/raw/reddit-cssrs/`. All published MD5 checksums match. The [local metadata](datasets/mental-health/processed/reddit-cssrs/metadata.json) and registry record the sizes, SHA-256 checksums, and validation findings. The CSVs remain the only copy of the records in the project. [Zenodo v1 deposit](https://zenodo.org/records/2667859)

| File | Nonblank data rows | Structure |
| --- | ---: | --- |
| `500_Reddit_users_posts_labels.csv` | 500 | `User`, `Post`, `Label`. One row per distinct source user. |
| `suicidal_attempt.csv` | 1 | Headerless lexicon with 124 fields, 2 blank rows, and 1 repeated nonempty field. |
| `suicidal_behavior.csv` | 1 | Headerless lexicon with 146 fields and 1 repeated nonempty field. |
| `suicidal_ideation.csv` | 1 | Headerless lexicon with 472 fields, 1 blank row, and 63 repeated nonempty fields. |
| `suicidal_indicator.csv` | 1 | Headerless lexicon with 1,535 fields, 8 blank rows, 1 empty field, and 63 repeated nonempty fields. |

The labeled file contains **Attempt 45, Behavior 77, Ideation 171, Indicator 99, and Supportive 108**. It has zero missing values, malformed records, or exact duplicates. The lexicons have no user identifiers or row-level labels. Their names correspond to four source labels, with no per-record links. The `Post` field is kept intact. These counts are user rows and lexicon fields, so they cannot be used as counts of individual posts or distinct clinical concepts.

The privacy scan flagged possible contact information, Reddit references, and links in the labeled file. These matches are indicators for review and can include false positives. The originals remain private, outside Git and Neon. Use source labels as research annotations only.

**License: unverified.** The Zenodo page's visible Rights section does not identify a license. DataCite lists deposit-level rights, with applicability to the underlying Reddit material and proposed reuse still unverified. Public redistribution requires permission verification. AI training or fine-tuning requires permission and ethical review. Production chatbot use is not approved. Offline research or evaluation is subject to applicable permissions and privacy review. [Zenodo record](https://zenodo.org/records/2667859) · [DataCite metadata](https://api.datacite.org/dois/10.5281/zenodo.2667859)

## Local official Columbia C-SSRS document collection

The Columbia Lighthouse Project's English collection is cataloged for private reference and professional review. The supplied ZIP is preserved unchanged under `datasets/mental-health/raw/cssrs-official/`. The `pdfs/` subfolder preserves original filenames. The archive has 56 PDFs, all unique by SHA-256, and no other entries. [Columbia Lighthouse Project English collection](https://cssrs.columbia.edu/languages/english/)

The [metadata catalog](datasets/mental-health/processed/cssrs-official/metadata.json) records titles, page labels, SHA-256 checksums, page counts, and stated versions, audiences, and timeframes. A blank metadata value means the information was not confirmed. The collection contains 22 screeners, 14 community cards, 9 full scales, 3 SAFE-T protocols, 2 risk and protective factors checklists, 2 outreach brochures, a scoring and data analysis guide, an evidence reference, a support letter, and a training certificate.

Embedded text was extracted from all 147 pages for inspection. The catalog stores page references and content cues without duplicating the full document text. Check the original layout before relying on form fields, table cells, reading order, or color cues. The catalog flags the encoding issue on PDF page 6 of the education and communities brochure and four filename-versus-title or timeframe differences. The source documents and catalog occupy 28,468,486 bytes locally.

The Research Foundation for Mental Hygiene, Inc. holds the instrument copyright. The Project describes use in community and healthcare settings and embedding in electronic health records without special permission. It provides separate guidance for research and clinical-trial licensing. Confirm the applicable terms for automated administration, adaptation, translation, public redistribution, and commercial use before proceeding. The collection is kept separate from the Reddit research files. [Community and healthcare use](https://cssrs.columbia.edu/the-columbia-scale-c-ssrs/cssrs-for-communities-and-healthcare/) · [Research use](https://cssrs.columbia.edu/the-columbia-scale-c-ssrs/cssrs-for-research/) · [Copyright and licensing](https://cssrs.columbia.edu/pharmaceutical-funded-research/)



## Active Indian catalog-to-guide integration

The existing Indian Medicine A–Z/Kaggle catalog (`public.indian_medicines`, 246,068 non-discontinued records verified in the medicine audit) now powers the patient search alongside the SQLite/optional PostgreSQL guide cache. Neon access is read-only: no import or production catalog migration was performed. Exact salts/strengths are linked to ingredient education; unknown or incomplete combinations are explicitly flagged and never given invented medical claims. Tann awaits the same bridge for locally recognized user-reported names, sending only recognized medicine terms to catalog searches. This is lookup/retrieval, not model training or a clinical RAG re-index. Full verified patient guides and legal schedule metadata are not available for every row. The Kaggle licence remains unverified for wider use. Strength/formulation notes, conservative handling categories and the official ABDM portal link do not certify registration or legal OTC status. [Architecture, measured results and limits](MEDICINE_GUIDES.md); `work/indian-medicine-catalog-verification.json` records live checks.

## Approved clinical Neon mirror

The ICMR STWs, verified ICMR/WHO/NHM/CDC references and authorized educational notes already eligible in the local corpus are mirrored as 83 human-readable source summaries and 3,420 searchable passages. The script validates the existing hosted-evidence policy before export, preserves source hashes and original IDs, and stores exact 768-D gemini-embedding-2 vectors. Raw PDFs and ZIPs remain local. The measured compacted clinical tables/indexes occupy 28.11 MB, with the whole configured database at 98.50 MB at verification; 10-15 MB was an estimate, not a measured total. Public runtime access is read-only. The preview integration is implemented and awaits the live deployment verification recorded in knowledge-neon-sync.json. [Architecture and runbook](../docs/NEON_CLINICAL_KNOWLEDGE.md).
