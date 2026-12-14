# AyuMitra’s medical data foundation

Runtime scope refinement, 21 November 2026: pediatric wasting/malnutrition guidance is now gated by child/malnutrition context for both bulk passages and curated excerpts. Adult fever queries exclude these PDFs while explicit pediatric malnutrition queries can still retrieve them. This changes query eligibility only; no source files, index paths, passage counts, embeddings or permissions were reprocessed. An isolated regression test and a read-only index search verified the behavior. [Chat and retrieval audit fixes](../frontend/CHAT_AUDIT_FIXES.md)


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


AyuMitra is a multilingual health-assistance project designed primarily for people in India. **AyuTann** is the physical-health segment, focused on understanding symptoms, finding medicine information, and researching how combinations of symptoms can inform assessments of urgency. **AyuMann** is the mental-health segment, focused on emotional well-being, supportive conversations, and research into language associated with serious distress. **Ayu** is the planned shared assistant.

The project aims to combine established AI models with selected medical references and use research datasets to evaluate specific tasks. Different sources answer different questions. An Indian medicine catalog helps people find product information, a WHO classification provides standard terminology, and annotated research examples give reviewers material for offline evaluation. Supporting Indian users also means accounting for local medicine names, languages, and care contexts. Evidence from one country, language, or research setting has limits when applied elsewhere.

## Source summary

The Medicines page in local development can query the existing Indian Medicine A–Z catalog over the server's read-only catalog connection. Results show the source and any available composition and pack information. The catalog still requires a reachable database.

Hosted development evaluation can receive reviewed project-authored notes and eligible, provenance-checked AyuTann clinical PDF passages. Review-required passages remain local. The [knowledge guide](RAG_IMPLEMENTATION.md) explains how AyuMitra checks which evidence may be supplied and which references a reply actually cites.

The local search library processes full documents where publisher terms permit it. Search results include the original PDF page. Pages that need layout, scan, or text review are listed in the [coverage inventory](KNOWLEDGE_INVENTORY.json). Bulk passages are searchable by keyword on the developer's computer.

Local chat can retrieve approved excerpts from ICMR's type 2 diabetes guideline and WHO publications on childhood wasting, complementary feeding, infertility definitions, postnatal care, and anxiety. Four project-authored factual notes are separately eligible for hosted synthetic tests. Each match carries its source, publisher, and page or section. The broader library includes offline reference collections, structured medicine lookups, and material for evaluating language or conversation quality. The [dataset inventory](KNOWLEDGE_INVENTORY.json) and [retrieval guide](RAG_IMPLEMENTATION.md) record current coverage and restrictions.

This table covers sources with a verified project role. The [dataset registry](datasets/registry.json) also tracks candidate sources for future review.

Raw source files stay in their publisher formats. Processed folders hold validation reports, license notes and other prepared records. The runtime searches eligible passages through the [knowledge code](src/knowledge). Document preparation and the metadata-only inventory audit live in [developer scripts](src/scripts). The [retrieval guide](RAG_IMPLEMENTATION.md) explains when to use each command.

| Dataset / Source | Category | Publisher | Information Provided | Integration Method |
| --- | --- | --- | --- | --- |
| Indian Medicine A–Z | AyuTann | Kaggle distribution, original publisher unverified | Names, prices, manufacturers, ingredients, and pack sizes | Active read-only catalog search plus cached sourced patient guides; exact product/formulation retained |
| SYNAPSE v4 | AyuTann | Figshare | Synthetic symptom and demographic profiles with expert annotations | Original CSV and validation metadata stored locally |
| FedMML ED Triage | AyuTann | Hugging Face | Synthetic emergency encounters with notes, vitals, lab values, and triage labels | Original CSV and validation metadata stored locally |
| CADECv2 v4 | AyuTann | CSIRO | Patient-reported medicine experiences and annotated mentions | Original archive and document index stored locally |
| Synthea latest sample and November 2021 sample | AyuTann | Synthea project, The MITRE Corporation | General synthetic patient histories in CSV and FHIR R4 | Four original ZIPs and local validation reports |
| Synthea Synthetic Denver | AyuTann | Synthea project, The MITRE Corporation | Simulated pediatric records for testing identity matching | Original FHIR JSON archive and a local validation report |
| Synthea COVID-19 10K | AyuTann | Synthea project, The MITRE Corporation | Synthetic encounters from the Synthea COVID-19 simulation collection | Original CSV archive and a local validation report |
| WHO mhGAP guideline, third edition | AyuMann | World Health Organization | Guidance on mental, neurological, and substance use disorders | Original PDF and page-linked JSON stored locally |
| WHO mhGAP Intervention Guide, Version 2.0 | AyuMann | World Health Organization | A practical guide to assessment, follow-up, and service implementation | Original PDF and page-linked JSON stored locally for private reference |
| Reddit C-SSRS Suicide Dataset v1 | AyuMann | Zenodo | Labeled Reddit user records and supporting terminology lists | Original files stored privately, with use subject to review |
| Official Columbia C-SSRS documents | AyuMann | Columbia Lighthouse Project | Screeners, full scales, SAFE-T forms, and supporting materials | Original PDFs and page-level catalog stored locally |
| WHO ICD-11 MMS | Shared medical knowledge | World Health Organization | Standard terms and codes for diseases and other health conditions | Authenticated WHO REST API client, verified with a live lookup |
| ICMR Standard Treatment Workflows | Shared medical knowledge | ICMR and Department of Health Research | Specialty workflows for physical and mental-health conditions | Original archive and local reference indexes |
| ICMR Clinical Guidelines | Shared medical knowledge | ICMR and named publication partners | Clinical and clinical-service guidance across 12 specialty tags | Original archive and local document manifest |
| Sexual, Reproductive and Maternal Health Clinical References | AyuTann and AyuMann reference collection | MoHFW, WHO, Johns Hopkins, NICE, CDC, EAU, Monash | Maternal care, menstruation, sexual health, fertility and safeguarding | Original ZIP and local page-linked catalog |
| Child Health and Nutrition Clinical References | AyuTann reference collection | MoHFW, PIB and WHO | Newborn care, common childhood illness, feeding and nutrition | Original ZIP and local page-linked catalog |

## Physical health — AyuTann

### Indian Medicine A–Z catalog

The catalog describes Indian pharmaceutical products by name, manufacturer, ingredient composition, pack size, and listed price. It gives AyuTann a reference for looking up familiar brands and their recorded ingredients. AyuMitra stores **246,068 medicine records** in Neon PostgreSQL after excluding entries the source marked discontinued. The backend exposes a case-insensitive, indexed medicine-name prefix search.

The project records identify the Kaggle-distributed input as `A_Z_medicines_dataset_of_India.csv`. The exact listing for the imported file, original authorship, release year, and license remain unverified. A matching catalog title is listed on Kaggle. [Kaggle catalog listing](https://www.kaggle.com/datasets/shudhanshusingh/az-medicine-dataset-of-india)

### Generic medicine library (1 December 2026)

**Status: imported into Neon production and used by the Medicines page and AyuTann chat.** `backend/src/scripts/import-medicine-generics.js` groups every brand by its active-ingredient combination (`medicine-generic-key.js`) and writes two tables in one transaction: `public.medicine_generics` (5,320 generics) and `public.medicine_search_lookup` (265,782 brand and generic names). `public.indian_medicines` is read for images but never modified.

| Input | Publisher / source | Used for | Verified status |
|---|---|---|---|
| Extensive A–Z Medicines Dataset of India (`Extensive_A_Z_medicines_dataset_of_India.csv`, 256,476 rows; 248,442 not discontinued) | Kaggle-distributed scrape of an Indian pharmacy catalog; licence unverified | Brands, ingredients and strengths, uses, side effects, therapeutic class, habit-forming flag, brand popularity order | Imported |
| Medicine Dataset (`medicines.csv`, 23,939 products, 6,378 generic names) | Scrape of Netmeds product pages; licence unverified | Directions without doses, food timing, warnings with verdicts (pregnancy, breastfeeding, driving, alcohol, kidney, liver, heart, children, older adults), how it works, serious-sign sentence | Imported for 1,624 generics; Netmeds image links are blocked off-site and not stored |
| dmedhi/indian-medicines (Hugging Face, 11,825 rows) | Image links on the 1mg image host; no licence stated | Product images, already present as `indian_medicines.image_url` | 1,368 generics show a working image |

Build rules: dose amounts, counts, schedules and maximum doses are removed from directions; food timing is stored only when product directions state it and at least 60% of that generic's products agree (341 generics); the Netmeds "Rx required" flag is not used because it is set on almost every product, including common over-the-counter medicines. No model was trained on these datasets. The raw CSV files stay outside Git; re-run the importer with `--az` and `--netmeds` paths and `--write` to rebuild.

### SYNAPSE v4

*SYNAPSE: An Expert-Annotated Dataset of Symptoms and Demographics for Triage Recommendations* contains **130,637 synthetic profiles**. Each describes symptoms, demographic information, symptom duration, and source severity and triage labels. The original CSV and its validation report are stored locally. The profiles can help evaluate how AyuTann handles several symptoms at once and where urgency assessments need further review. The metadata records a discrepancy between the CSV and publisher description at the three-day duration boundary.

**Citation and rights** — Md. Jobayer Rahman, Marzia Zaman, Tabia Tanzin Prama, Tamanna Hossain Chowdhury, Farhana Sarker, and Khondaker A. Mamun (2025), Figshare, version 4. **CC BY 4.0**. Credit the authors, link to the source and license, and identify changes when adapting the material. [DOI: 10.6084/m9.figshare.28547042.v4](https://doi.org/10.6084/m9.figshare.28547042.v4) · [Figshare release metadata](https://api.figshare.com/v2/articles/28547042/versions/4)

### FedMML Emergency Department Triage Dataset

The FedMML dataset contains **87,234 synthetic emergency department encounters** across six sites in Denmark, Turkey, and Latvia. The fields include chief complaints, notes, vital signs, laboratory results, and an Emergency Severity Index label. AyuMitra keeps the original CSV and a local quality report. This is material for comparing how an evaluation handles multiple kinds of clinical input. The publisher generated some values using the target label, and the project flagged missing values, implausible measurements, and repeated patient identifiers. Those limits matter when designing an evaluation or interpreting its results.

**Citation and rights** — Gustav Olaf Yunus Laitinen-Fredriksson Imanov and Sila Burde Dulger (2026), *fedmml-ed-triage*, revision `6d02ed5`, Hugging Face. The public card declares **CC BY 4.0**. Credit the authors, link to the source and license, and identify changes when adapting the material. File access is gated, and the full signed-in terms have yet to be verified in the project records. [Dataset card](https://huggingface.co/datasets/olaflaitinen/fedmml-ed-triage) · [DOI: 10.57967/hf/7825](https://doi.org/10.57967/hf/7825)

### CADECv2 v4

CADECv2 is an annotated collection of patient-reported medicine experiences. The local archive contains **3,548 documents**, **32,613 text annotations**, and **66 annotator notes**. The annotations mark mentions such as medicines, reported adverse reactions, symptoms, and diseases. This gives AyuTann examples for evaluating whether reported experiences are described accurately. The original archive and annotation guide remain local. A metadata-only index preserves document and annotation references and flags issues for review. Individual reports cannot establish that a medicine caused a symptom.

**Citation and rights** — Dai, Xiang (2024): *CADECv2*. v4. CSIRO. Data Collection. **CC BY 4.0**. Credit the author and CSIRO, link to the source and license, and identify changes when adapting the material. This is a separate collection from legacy CADEC. [DOI: 10.25919/3v5b-k950](https://doi.org/10.25919/3v5b-k950) · [CSIRO collection metadata](https://researchdata.edu.au/cadecv2/3378660/)

### Synthea synthetic patient collections

Synthea, from The MITRE Corporation, generates fictional patient histories with visits, conditions, observations, medications, allergies, and other health information. The collections give AyuTann’s developers realistic structures for testing whether software can read a patient history and connect related records. CSV presents the data as tables. FHIR, short for Fast Healthcare Interoperability Resources, represents health records as structured bundles for exchanging data between systems.

- **100 Sample Synthetic Patient Records, latest sample** — The supplied files contain **111 CSV patient IDs** and **112 FHIR R4 Patient IDs**, with 111 shared.
- **1K Sample Synthetic Patient Records, November 2021** — The supplied files contain **1,163 CSV patient IDs** and **555 FHIR R4 Patient IDs**, with 555 shared.
- **Synthetic Denver** — Pediatric FHIR records developed for the Childhood Obesity Data Initiative to test whether records at different sites can be linked. The supplied archive contains **6,354 Patient resources**, corresponding to **5,478 linked individuals** using the collection's documented linkage field.
- **COVID-19 10K** — A specialized CSV collection intended for research and software testing with simulated COVID-era care pathways. The supplied archive contains **12,352 unique patient IDs**.

AyuMitra keeps the original ZIPs and validation reports locally. The reports distinguish actual archive counts from release names, record the incomplete CSV/FHIR overlap, and flag unresolved Denver references. These synthetic records support software testing and carry no evidence of clinical accuracy for Indian patients. [Synthea collections and usage guidance](https://synthetichealth.github.io/downloads.html) · [Dataset maintenance guide](DATASETS.md#local-synthea-testing-collections)

**Citation and rights** — Walonoski et al. (2018), *Synthea: An approach, method, and software mechanism for generating synthetic patients and the synthetic electronic health care record*. For the COVID-19 collection, cite Walonoski et al. (2020), *Synthea Novel coronavirus (COVID-19) model and synthetic data set*. Attribute the Synthea project and The MITRE Corporation. MITRE publishes secondary-use guidance and an Apache 2.0 license for the generator. Archive-specific license identifiers remain unverified. [General Synthea DOI](https://doi.org/10.1093/jamia/ocx079) · [COVID-19 DOI](https://doi.org/10.1016/j.ibmed.2020.100007) · [Generator license](https://github.com/synthetichealth/synthea/blob/master/LICENSE)

## Mental health — AyuMann

### WHO mhGAP guideline, third edition

The *Mental Health Gap Action Programme (mhGAP) guideline for mental, neurological and substance use disorders* is a WHO clinical reference. It can help AyuMann’s reviewers compare wording and educational material with a published guideline. AyuMitra keeps the original **184-page** PDF and a local JSON catalog of **30 sections**, with readable text extracted from **180 pages**. Page references lead back to the original. Tables, a flowchart, and some recommendation layouts require visual review.

**Citation and rights** — World Health Organization (2023), third edition, ISBN **9789240084278**. **CC BY-NC-SA 3.0 IGO**. Preserve WHO attribution and follow the noncommercial and share-alike terms. Commercial reuse requires permission from WHO. [WHO publication and rights](https://www.who.int/publications/b/70678)

### WHO mhGAP Intervention Guide, Version 2.0

The *mhGAP Intervention Guide for mental, neurological and substance use disorders in non-specialized health settings* is a practical WHO guide for health workers and service planners. It describes how to navigate between condition modules and use assessment and follow-up guidance in non-specialized care. For AyuMann, it gives professional reviewers a reference for discussing care pathways and referral language.

AyuMitra keeps the **174-page** PDF and a local JSON catalog of **22 sections**, with original page references. The catalog flags tables and assessment diagrams for review against the PDF. This is a private reference collection, separate from the 2023 guideline.

**Citation and rights** — World Health Organization. *mhGAP intervention guide for mental, neurological and substance use disorders in non-specialized health settings: mental health Gap Action Programme (mhGAP), version 2.0.* Geneva: World Health Organization; 2016. ISBN **9789241549790**. The edition states **all rights reserved** and directs reproduction and translation requests to WHO. [WHO publication](https://www.who.int/publications/i/item/9789241549790) · [WHO permissions](https://www.who.int/about/policies/publishing/copyright)

### Reddit C-SSRS Suicide Dataset v1

This research dataset contains **500 labeled user records** and **four supporting terminology lists**. It can help researchers study how language associated with distress appears in a specific online community. The original files are kept privately with validation and checksum metadata. Offline evaluation is subject to permissions and privacy review. Source labels describe research annotations for those records.

**Citation and rights** — Manas Gaur, Amanuel Alambo, Joy Prakash Sain, Ugur Kursuncu, Krishnaprasad Thirunarayan, Ramakanth Kavuluru, Amit Sheth, Randon Welton, and Jyotishman Pathak (2019), *Reddit C-SSRS Suicide Dataset*, The World Wide Web Conference, archived on Zenodo. The license for reuse of the underlying Reddit content is **unverified**. Public redistribution requires permission verification. Training requires permission and ethical review. Production chatbot use is unapproved. [Zenodo record](https://zenodo.org/records/2667859) · [DOI: 10.5281/zenodo.2667859](https://doi.org/10.5281/zenodo.2667859)

### Official Columbia–Suicide Severity Rating Scale documents

The Columbia Lighthouse Project’s English collection provides assessment forms and supporting material for a range of settings. AyuMitra preserves **56 unique PDFs spanning 147 pages** with a catalog of titles, variants, and page references for private professional review. The collection includes screeners, full scales, SAFE-T forms, and training and evidence references. These documents provide context for professional review of AyuMann’s safety design. The original layout governs interpretation of tables, form order, and color cues.

**Source and rights** — The Columbia Lighthouse Project, English collection. The individual documents have their own version dates. The Research Foundation for Mental Hygiene, Inc. holds the instrument copyright. No collection-wide open license was verified. Confirm the applicable terms for automated administration, adaptation, translation, redistribution, and commercial reuse. [Official English collection](https://cssrs.columbia.edu/languages/english/) · [Columbia copyright and licensing guidance](https://cssrs.columbia.edu/pharmaceutical-funded-research/)

## Standardized Mental Health Screening and Well-Being References

AyuMann's private reference catalog preserves **13 PDFs** and links to official sources. It covers depressive symptoms (PHQ-2, PHQ-9 and PHQ-9 Modified for Teens), anxiety symptoms (GAD-2 and GAD-7), perceived stress (PSS-10), emotional well-being (WHO-5), alcohol use (AUDIT), and suicide-risk screening (ASQ). [PHQ Screeners](https://www.phqscreeners.com/) · [CMU PSS information](https://www.cmu.edu/dietrich/psychology/stress-immunity-disease-lab/scales/)

- **WHO AUDIT** is a ten-item alcohol-use screening instrument for primary care. The collection holds WHO's 2001 second-edition manual so reviewers can consult the intended setting, administration formats and professional follow-up guidance. Its copyright notice permits specified noncommercial reuse. [WHO AUDIT manual](https://www.who.int/publications/i/item/WHO-MSD-MSB-01.6a)
- **WHO-5** is a five-item self-report assessment of emotional well-being over the previous two weeks. The collection holds WHO's 2024 English publication as a reference for reviewing well-being measures and their suitability for AyuMann's intended users. It is licensed under CC BY-NC-SA 3.0 IGO. [WHO-5 publication](https://www.who.int/publications/m/item/WHO-UCN-MSD-MHE-2024.01)

The **NIMH ASQ** materials support suicide-risk screening and follow-up in medical settings. The local English and Hindi editions and their companion documents are held for professional review. ASQ and the separate Columbia C-SSRS collection remain clinician-directed references. Questionnaire results cannot establish a diagnosis or determine safety on their own. [NIMH ASQ toolkit](https://www.nimh.nih.gov/research/research-conducted-at-nimh/asq-toolkit-materials)

The PDFs stay in a local ZIP. The [assessment manifest](datasets/mental-health/processed/assessment-tools/manifest.json) tracks editions, sources, file integrity and page checks. The [licensing matrix](datasets/mental-health/processed/assessment-tools/licensing-matrix.json) records each edition's terms and permissions requirements. AyuMann uses the catalog for offline reference and professional review. Interactive assessments, automated scoring, clinical interpretations, conversational retrieval and hosted AI processing are disabled for this collection.

## Emotional Understanding and Supportive Conversation Resources

These sources support different kinds of offline AyuMann evaluation, from recognizing expressed emotions to reviewing how a response follows a conversation. Original files are kept privately with aggregate validation reports. The collections do not power live Ayu responses.

For conversational-quality review, the local EmpatheticDialogues archive and ESConv JSON were rechecked for turn structure, emotional situations and annotated response acts. GoEmotions' original card, existing aggregate metadata and five file hashes were checked. The current Python installations lack a Parquet reader, so that check did not repeat row decoding. Their structures inform the review criteria for tone, listening, turn-taking and conversational variety. The live evaluation uses 30 original synthetic scenarios in `src/scripts/conversation-quality-cases.js`. Publisher dialogue text stays local and is excluded from hosted prompts. The source license and privacy limitations below continue to govern reuse. Evaluation results are agent-reviewed and require independent human review before a quality claim or clinical use.

| Dataset and publisher | What the local release contains | AyuMann evaluation role and limitations |
| --- | --- | --- |
| GoEmotions, Google Research | **58,011 distinct English comments** with **211,225 human annotations**, plus predefined benchmark splits with **54,263 comments** from the same corpus. Original Parquet files are cataloged locally. | Test handling of everyday emotions and disagreement among labelers. Apache 2.0 is declared. Reddit source rights and privacy still need review. [Official source](https://huggingface.co/datasets/google-research-datasets/go_emotions) |
| EmpatheticDialogues, Meta AI Research | **23,149 English conversations**, **99,646 turns**, and 32 situation labels in the preserved publisher archive. | Review how listener replies acknowledge experiences, including positive news. The dataset is CC BY-NC 4.0. Personal situations and incomplete dialogue groups need review. [Official source](https://huggingface.co/datasets/facebook/empathetic_dialogues) |
| ESConv, Tsinghua University CoAI | **1,300 English conversations** and **38,365 turns** in canonical JSON and separate split files, with eight annotated support strategies. | Review questioning, paraphrasing, reflection, reassurance and other support acts in context. The dataset is CC BY-NC 4.0 and sensitive stories require private handling. [Official source](https://huggingface.co/datasets/thu-coai/esconv) |
| Student Mental Health Counseling Bilingual, Kush26 | **200,000 English and Hindi Q&A rows**, including **101,900 distinct exact pairs**, preserved as CSV. Hindi is predominantly Devanagari. | Explore bilingual response quality after reviewing translations, repetitive phrasing, advice and provenance. Apache 2.0 is declared. Source consent and clinical review are unverified. [Official source](https://huggingface.co/datasets/Kush26/student-mh-counseling-bilingual) |
| OpenAssistant Conversations (OASST1), OpenAssistant / LAION | **10,364 conversation trees and 88,838 messages** from the ready export. The local compressed JSONL preserves branches, reply rankings and annotation fields. Its 25 language tags include English and one Bengali-tagged message. | Test context continuity and alternative replies. Apache 2.0 is documented. Sensitive or unsuitable material can remain in a ready export. [Official source](https://huggingface.co/datasets/OpenAssistant/oasst1) |
| Mental Health Counseling Conversations, Amod Sahabandu | Publisher-described English counseling Q&A. The local catalog has public metadata only because access is pending. | Potential counseling Q&A research subject to approval, full RAIL-D terms and privacy review. Record counts remain unverified. [Official source](https://huggingface.co/datasets/Amod/mental_health_counseling_conversations) |

The English collections include material on relationships, work and academic pressures, and positive emotions. The evidence for culturally appropriate Indian-language support is narrower. Hindi Q&A needs bilingual review, and reliable coverage for Hinglish, Romanized Hindi, Bengali, and Odia is still missing or limited. The [evaluation summary](datasets/mental-health/processed/ayumann-conversation-foundation/summary.json) records the coverage and the limits of the checks.

## Shared medical knowledge

### WHO ICD-11 for Mortality and Morbidity Statistics

The *International Classification of Diseases, Eleventh Revision* (ICD-11) supplies standard names, codes, and references for health conditions. AyuMitra’s server-side client sends authenticated searches to **WHO ICD API v2**, pinned to MMS release **2026-01**. A live lookup verified the client. The backend exposes an authenticated endpoint for explicitly requested terminology lookups. Chat prompts do not use this service automatically.

The backend accepts **15 WHO-listed language options** for the pinned release, including German in prerelease and Latin for titles only. English is the default. WHO’s list for this release does not include Hindi or other Indian languages. [WHO API documentation](https://icd.who.int/docs/icd-api/APIDoc-Version2/) · [Supported releases and languages](https://icd.who.int/docs/icd-api/SupportedClassifications/)

**Citation and rights** — World Health Organization (2019), *International Classification of Diseases, Eleventh Revision (ICD-11)*. The classification content uses **CC BY-ND 3.0 IGO**. Preserve WHO attribution and the official code, title, and URI. WHO publishes separate API software terms and requires a written agreement for new translations and crosswalks. [ICD-11 browser](https://icd.who.int/browse/2026-01/mms/en) · [WHO terms of use](https://icd.who.int/en/docs/ICD11-license.pdf)

### ICMR Standard Treatment Workflows

The Indian Council of Medical Research and Department of Health Research issue these workflows as practical references for healthcare professionals. AyuMitra's local collection contains **four volumes and 28 specialty compilations**. The official titles associated with those compilations identify **158 topic groups**, including cardiovascular disease, infections, pediatrics, infertility, pregnancy, and depression. The count reflects the listed titles in represented sections. Individual workflow pages and editions still need completeness review. [ICMR workflow listing](https://www.icmr.gov.in/standard-treatment-workflows-stws)

For **AyuTann**, the catalog helps locate relevant references for topics such as diabetes, emergency presentations, heavy menstrual bleeding, male and female infertility, antenatal care, and postpartum hemorrhage. The original ZIP stays local. The index records documents and applies visual-review flags because diagrams and tables can carry clinical meaning that extracted text loses.

**Citation.** Indian Council of Medical Research and Department of Health Research. *Standard Treatment Workflows of India*, Volumes I–IV, editions dated 2019, 2022, 2022, and 2024. Cite the particular volume and edition used. [ICMR publication catalog](https://www.icmr.gov.in/downloadable-books) · [ICMR STW portal](https://stw.icmr.org.in/)

### ICMR Clinical Guidelines

The companion clinical index holds **41 distinct PDFs** across **12 specialty tags**, including documents published or issued by ICMR and selected ICMR-listed partner references. It covers topics such as cancer, diabetes, celiac disease, antimicrobial use, extrapulmonary tuberculosis, and resuscitation decisions. Journal versions, language editions, and guideline summaries retain their own file identities and citations. The manifest records the issuing body and rights notice for each document where available. [ICMR guidelines and regulations](https://www.icmr.gov.in/guidelines)

For **AyuTann**, the guidelines provide a second source to review alongside the workflows for selected physical-health topics. For **AyuMann**, the stronger ICMR mental-health coverage is in the STW psychiatry compilation, with dedicated depression and anxiety workflows. Suicide and self-harm, other substance use, psychiatric emergencies, and perinatal mental health have narrower coverage. The local [coverage report](datasets/medical-knowledge/processed/icmr/coverage-report.json) identifies supporting documents and pages, including reproductive and maternal references.

Both collections are cataloged locally for future offline review. Source dates, document-level reuse permissions, and clinical layout need review before applying the material. Copyright and permission notices vary across ICMR, journal, and partner publications. Ayu's live chatbot does not use this library.

### Sexual, Reproductive and Maternal Health Clinical References

This collection contains **40 distinct PDFs** from India's Ministry of Health and Family Welfare, WHO, a joint WHO and Johns Hopkins handbook, NICE, CDC, EAU and Monash University. Four folders cover pregnancy and newborn care, menstruation and fertility, sexual health, and reproductive safety. The archive includes English references and Hindi maternal and menstrual education materials. Each PDF was opened locally. The catalog preserves original paths, records page references and flags material that needs visual review.

For **AyuTann**, the documents provide reference points for antenatal and postnatal care, menstrual bleeding, PMOS and endometriosis, contraception, infertility, STIs, HIV prevention after exposure, and specific forms of sexual dysfunction. For **AyuMann**, the collection adds adolescent counselling resources, postnatal mental-health sections, and guidance on responding to sexual or partner violence. Broader reproductive distress and pregnancy-wide mental-health coverage remain partial. [WHO postnatal recommendations](https://www.who.int/publications/i/item/9789240045989) · [WHO STI operational handbook](https://www.who.int/publications/b/82282)

### Child Health and Nutrition Clinical References

The **eight distinct English PDFs** cover newborn care, common childhood illnesses and warning signs, breastfeeding and complementary feeding, wasting, nutritional oedema and anemia. Indian MoHFW publications document local care programmes and training. WHO publications add international nutrition guidance. A March 2026 PIB press note includes a national immunization table. It is a dated reference whose operational status requires confirmation against current MoHFW material. [NHM pediatric materials](https://www.nhm.gov.in/index4.php?lang=1&level=0&lid=830&linkid=526) · [WHO complementary feeding guideline](https://www.who.int/publications/i/item/9789240081864) · [PIB press note](https://www.pib.gov.in/PressNoteDetails.aspx?ModuleId=3&NoteId=157836&lang=2&reg=3)

Both collections are cataloged for offline reference review. Original PDFs stay in one local ZIP. Rights and publication dates are tracked by document, and permission for application use depends on the publisher's terms. Ayu does not use these documents in conversations. [NICE terms](https://www.nice.org.uk/terms-and-conditions) · [EAU terms](https://uroweb.org/guidelines/sexual-and-reproductive-health/chapter/copyright-and-terms-of-use)

## Indian languages

Indian-language support is a project goal for both AyuTann and AyuMann. Translation checks whether meaning carries across languages. Transliteration checks whether an expression can be represented in another script, such as switching between Roman and an Indian script. The resources below support offline evaluation and source selection.

| AI4Bharat source | What it provides | How AyuMitra handles it |
| --- | --- | --- |
| IndicXlit sentence-pair test release | Native-script and Roman versions of **55,821 sentences in 20 languages** | Original v1.0 JSON with local validation metadata |
| Aksharantar word-pair test members | **180,164** word-pair records in **21 languages** from the pinned Hub release | Original test members only, with one missing Roman-side value flagged |
| IN22-Conv | **1,503** conversational English source rows and **33,066** aligned English–Indic pairs across **22** Indian languages | Validated and kept in the original combined test ZIP with IN22-Gen |
| IN22-Gen | **1,024** general-domain English source rows and **22,528** aligned English–Indic pairs across **22** Indian languages | Shares the combined IN22 test ZIP, **3,343,265 bytes** total |
| BPCC-H-Daily | **138,911** human-sourced everyday translation pairs across **21** language/script files, with **37,033** distinct English strings | Original English-to-Indic TSVs and local validation metadata, **27,148,757 bytes** of source data |
| BPCC MASSIVE subset | **115,441** localized, task-oriented translation pairs across **7** languages, with **16,431** distinct English strings | Original independently listed English-to-Indic TSVs, **17,880,007 bytes** of source data |

IN22 covers Assamese, Bengali, Bodo, Dogri, Gujarati, Hindi, Kannada, Kashmiri, Konkani, Maithili, Malayalam, Manipuri, Marathi, Nepali, Odia, Punjabi, Sanskrit, Santali, Sindhi, Tamil, Telugu, and Urdu. The supplied Daily files cover the same set except Sindhi. The BPCC MASSIVE subset covers Bengali, Hindi, Kannada, Malayalam, Tamil, Telugu, and Urdu. The local metadata preserves the original language and script codes.

**Translation sources and rights** — AI4Bharat publishes IN22 and Bharat Parallel Corpus Collection (BPCC). AyuMitra preserves one authenticated IN22 ZIP and the independently downloadable Daily and MASSIVE files. Each download was checked against its publisher checksum. IN22 and Daily use **CC BY 4.0**. AI4Bharat lists **CC0** for its MASSIVE packaging. Amazon’s original MASSIVE data uses **CC BY 4.0** and should retain upstream attribution. Cite Gala et al. (2023), *IndicTrans2*, and FitzGerald et al. (2023), *MASSIVE*, for the original localized utterances. [IN22-Conv](https://huggingface.co/datasets/ai4bharat/IN22-Conv) · [IN22-Gen](https://huggingface.co/datasets/ai4bharat/IN22-Gen) · [BPCC licenses](https://huggingface.co/datasets/ai4bharat/BPCC#license) · [IndicTrans2 paper](https://arxiv.org/abs/2305.16307) · [Amazon MASSIVE paper](https://www.amazon.science/publications/massive-a-1m-example-multilingual-natural-language-understanding-dataset-with-51-typologically-diverse-languages) · [Amazon MASSIVE license notice](https://github.com/alexa/massive/blob/main/NOTICE.md)

**Transliteration sources and rights** — Cite Madhani et al. (2023), *Aksharantar*, Findings of EMNLP. The MIT license covers IndicXlit code and models. The local test files have source-specific or unverified reuse terms, documented in the maintenance guide. [IndicXlit sentence release](https://github.com/AI4Bharat/IndicXlit/releases/tag/v1.0) · [Aksharantar word-pair collection](https://huggingface.co/datasets/ai4bharat/Aksharantar) · [Aksharantar paper](https://aclanthology.org/2023.findings-emnlp.4/)

These general-language resources can help evaluate Romanized typing and everyday phrasing. Clinical language needs separate evaluation of local symptom expressions, code-mixing, medication names, negation, duration, numbers, severity, and meaning preservation. The translation benchmarks belong in held-out evaluation, separate from BPCC training examples. [Dataset maintenance guide](DATASETS.md#ai4bharat-language-resources)

### MEDIQ v0.6.0

*MEDIQ: A Bilingual Hindi-English Medical Question-Answering Dataset* records **30,587** interactions with a chatbot at an Indian medical university. The records include the original questions and chatbot answers, timestamps, and automated language, intent, topic, and answer-quality labels. The release includes English, Hindi, Romanized Hindi, and code-mixed questions. The largest source category groups cover university administration and hospital services. A small wording screen found symptom and mental-health mentions, with their context still requiring review.

AyuTann can use the local archive to evaluate question understanding and routing for topics such as appointments or hospital departments. AyuMann can use it to review the limits of language and intent detection, particularly where mental-health terms could refer to a service or academic topic. The project keeps the original ZIP and aggregate validation metadata locally. The source labels and chatbot answers require independent review, and the privacy scan flagged possible identifiers.

**Citation and rights** — Yadav, A. (2026). MEDIQ: A Bilingual Hindi-English Medical Question-Answering Dataset (Version v0.6.0) [Computer software]. Zenodo. https://doi.org/10.5281/zenodo.23082299. The dataset is **CC BY 4.0**. Reuse requires attribution and consideration of privacy and third-party rights. [Zenodo release](https://zenodo.org/records/23082299) · [Versioned dataset terms](https://github.com/ProxyAyush/MEDIQ/blob/v0.6.0/DATASHEET.md)

### Eka-IndicMTEB

Eka Care publishes this benchmark to test whether a medical expression retrieves the expected terminology entry. Its test split has **2,532 queries**, **373,005 reference entries**, and **2,532 positive relevance judgments**. The query language labels are English (1,561), Marathi (231), Malayalam (229), Telugu (208), Hindi (168), Kannada (115), Tamil (17), and Bengali (3). Odia is absent. [Eka Care dataset card](https://huggingface.co/datasets/ekacare/Eka-IndicMTEB)

For **AyuTann**, the benchmark can help evaluate whether terms users enter retrieve the expected medical concepts across languages. For **AyuMann**, it offers a way to test terminology lookup where relevant terms are present. It has no validated coverage for mental-health conversations, crisis assessment, diagnosis, triage, or treatment guidance. AyuMitra preserves the original Parquet files and an aggregate validation report locally for future offline evaluation. Ayu's live chatbot does not use this dataset.

**Citation.** Eka Care. *Eka-IndicMTEB* [dataset]. Hugging Face. Revision `68f9c46144f28e9872917bd0946c13471437ea25`. Eka Care lists Dr Sanjana SN, Dr Anushree Rana, and Dr Rajshree Badami as contributors. [Pinned release](https://huggingface.co/datasets/ekacare/Eka-IndicMTEB/tree/68f9c46144f28e9872917bd0946c13471437ea25)

**Reuse.** Eka Care lists **CC BY-SA 4.0**. The reference descriptions come from SNOMED CT and are subject to separate terminology terms. Preserve applicable attribution and copyright notices. AyuMitra's rights to redistribute descriptions, use them commercially, or deploy them publicly remain unverified. [SNOMED International licensing](https://www.snomed.org/get-snomed) · [India National Release Centre](https://www.snomed.org/members/india)

## How the data is organized

| Layer | Role in AyuMitra |
| --- | --- |
| **Structured database** | Neon PostgreSQL serves the indexed Indian medicine catalog and the separately named approved clinical-document/passage tables. |
| **External reference API** | The backend contacts WHO for individual ICD-11 lookups. |
| **Clinical references** | Local guideline PDFs and page-linked catalogs support review against original publications. |
| **Offline research** | Local datasets and validation reports preserve source examples and research labels for controlled evaluation. Access depends on the applicable terms and privacy requirements. |
| **Future retrieval** | A future system could select relevant passages from approved references at the time of a request. That would require a separate integration, permissions review, and evaluation. |

Neon stores the medicine catalog and the verified, hosted-eligible clinical RAG corpus in separate tables. SQLite remains the complete local index. Only eligible AyuTann passages are exported; assessment questions and unrelated/private datasets are not enabled by this sync. No fine-tuning or clinically validated reasoning pipeline has been established.

## Medical responsibility

AyuMitra is intended to support health information and understanding. Decisions about diagnosis, treatment, or urgent care belong with qualified healthcare professionals. Research labels are inputs to evaluation and require independent validation for any clinical use. Catalog entries provide product information and confer no authority to prescribe, recommend substitutes, or change dosages. Clinical instruments and copyrighted guidance require a review of the intended use before automated administration. Sensitive mental-health material requires controlled access and privacy review.

## Maintainer note

### Educational discharge regression — 19 November 2026

Two original factual notes were added to the existing local-reference inventory: NHS, [Vaginal discharge](https://www.nhs.uk/symptoms/vaginal-discharge/) (normal variation and reasons for evaluation), and ASRM, [Optimizing natural fertility: a committee opinion (2022)](https://integration.asrm.org/practice-guidance/practice-committee-documents/optimizing-natural-fertility-a-committee-opinion-2021/) (estrogen and cervical mucus). Original paraphrases contain no patient data. Exact hashes permit development Google generation; hosted embedding is disabled for both. Notes-only ingestion added these passages to the existing index and left the four prior notes unchanged. Retrieval and source authorization are regression-tested. No raw dataset, prior permission, index path, existing vector or training status changed. See [educational acceptance](../docs/testing/EDUCATIONAL_CHAT_ACCEPTANCE.md) for verification.

Use the [dataset registry](datasets/registry.json) and local metadata reports as the source of truth. The [dataset maintenance guide](DATASETS.md) explains validation, storage, and setup. Update this README when a source is added or removed, a release changes, an API connection is verified, an integration method changes, counts or rights are corrected, or a source enters a verified live retrieval workflow.

The current read-only check reports 58 document records, 2,822 passages and six hosted-eligible passages. Retrieval can return three matches with source permissions enforced. The Candida auris advisory has page 1 indexed with four passages; its full bulk entry is absent and the manifest flags dense layouts for visual review. Unrepresented archive entries also include duplicates and material outside ingestion policy, so a blanket ingestion run is not established as necessary.


The chat refinement adds a psychiatry specialist scope check to local retrieval. Psychiatry documents need explicit mental-health query terms. This changes candidate filtering only. The existing source registry, indexing and embedding paths remain authoritative. Verification used isolated synthetic SQLite records with vector lookup disabled.

The medicine-search presentation adds sourced adult ingredient education for exact paracetamol, ibuprofen and amoxicillin matches. The small mapping lives in `src/health-reference/medicine-information.js` and cites NHS public medicine pages. It is general reference content, with no dosage or product-level recommendation. Unmatched ingredients and combinations remain unclassified. This enriches catalog responses without altering the raw catalog, clinical reference index or embedding artifacts.


## Patient-first medicine education

The active Medicines page now uses 52 original ingredient/combination summaries covering 127 exact normalized names, with official NHS/MedlinePlus references, rather than exposing prices, manufacturers or pack sizes. SQLite `medicine_guides` is prepared automatically without manual downloads; RxNorm/OpenFDA resolve uncached exact names silently, and unreviewed labels are explicitly marked as label excerpts. No medicine CSV was present in the inspected dataset folders. The old catalog importer and raw registry records remain preserved. AyuTann uses locally cached medicine mentions for educational side-effect cross-checking; these guides are not added to the clinical RAG passage index or used for model training. All 52 reference links returned HTTP 200; a live Tylenol bridge succeeded; SQLite integrity is `ok`. PostgreSQL cache support is implemented and tested locally, with its deployment migration pending and no production Neon changes. [Architecture, source permissions and verification](MEDICINE_GUIDES.md).


Medicine coverage expansion: the active starter store now contains **52 ingredient/combination guides covering 127 normalized Indian brand/generic names**, with separate `genericName` and `urgentSigns` fields. All requested expansion examples are covered offline. RxNorm/OpenFDA exact resolution remains active; a public-label-only Gemini simplifier uses existing Tann/Free/development gates and retains deterministic fallback and original warning text. AI-simplified label records are explicitly unreviewed and are not used as reviewed chat facts. All 52 official/manufacturer reference checks returned HTTP 200. SQLite integrity remains `ok` and the clinical index remains 4,137 passages. No manual downloads, model training, clinical passage re-indexing or production Neon writes were performed. [Current implementation and responsive reading behavior](MEDICINE_GUIDES.md).


## Active Indian catalog-to-guide integration

The supplied Extensive A–Z Medicines Dataset of India replaces the legacy Indian
catalog in `public.indian_medicines`. Verified on 30 November 2026: 248,442 active
rows, 8,034 discontinued rows excluded, and 11,023 pack image URLs matched against
the complete 11,825-row Hugging Face `dmedhi/indian-medicines` snapshot. The primary
publisher is the Kaggle dataset author; enrichment publisher is `dmedhi`. Licensing,
clinical review and legal prescription-schedule accuracy remain unverified. These
are public catalog lookups, not clinical vector re-embedding or model training.

The importer preserves the supplied raw archive, atomically replaces only the medicine
table and excludes prices, manufacturer and pack-size fields. Public searches use
bundled guides, gated exact RxNorm/openFDA references and an honestly labelled
`catalog-summary` fallback. Same-ingredient brands and duplicate checks do not imply
interchangeability or interaction safety. AyuTann receives recognized medicine names
and duplicate ingredient warnings; symptom messages are not forwarded to public label
APIs. [Import provenance, architecture and limits](../docs/MEDICINE_CATALOG_UPGRADE.md).

## Public serverless preview integration

The Vercel preview deliberately excludes raw/processed datasets and `.ayu-knowledge.sqlite`. The reviewed author-written notes remain packaged for AyuMann and for explicitly disabled Neon mode. AyuTann uses the configured Neon clinical tables when AYU_PREVIEW_RAG_ENABLED=true, with query embeddings and SQL full-text fallback. Raw files, source hashes and the local corpus path are preserved; eligible local embedding coverage is now complete. Public medicines use built-in patient guides and official read-only lookup; optional catalog SQL is explicitly gated. See [public preview deployment](../docs/PUBLIC_PREVIEW_DEPLOYMENT.md).

## Approved clinical Neon mirror

The ICMR STWs, verified ICMR/WHO/NHM/CDC references and authorized educational notes already eligible in the local corpus are mirrored as 83 human-readable source summaries and 3,420 searchable passages. The script validates the existing hosted-evidence policy before export, preserves source hashes and original IDs, and stores exact 768-D gemini-embedding-2 vectors. Raw PDFs and ZIPs remain local. The measured compacted clinical tables/indexes occupy 28.11 MB, with the whole configured database at 98.50 MB at verification; 10-15 MB was an estimate, not a measured total. Public runtime access is read-only. Live deployment verification passed: the preview returned Neon-backed citations for direct and turn-two clinical queries while deferring opening-triage citations. The measured result is recorded in knowledge-neon-sync.json. [Architecture and runbook](../docs/NEON_CLINICAL_KNOWLEDGE.md).

## AyuMann counseling support patterns

Amod/mental_health_counseling_conversations (Hugging Face) contains English counseling pairs. The optional import selects unchanged short responses, excludes crisis and clinical directives, and preserves the RAIL-D licence with stored records. It is intended only as quiet emotional-support inspiration, never diagnosis or crisis guidance. Import currently blocked by HTTP 500 ReadTimeout from the Dataset Server rows endpoint. No records or embeddings were imported in this run. Runtime retrieval remains off by default (AYU_MANN_HF_ENABLED). Commercial use has a donation/proof requirement in the source licence.

## Photo screening model, version 3 (14 December 2026)

`backend/models/ayumitra_vision_v3.onnx` (16 MB) and `labels_v3.json` replaced the owner-supplied 25-class model. `training/ayumitra_vision_v3.ipynb` lists every download and builds it on a free Colab GPU: a DermLIP teacher trains a small EfficientNet-B0 student with 41 answers across Skin, Eye, Oral, Nail and "None of These". Several source collections allow non-commercial use only, so the model must not be used in a commercial product. No training photos are stored in this repository.

| Check | Result |
| --- | --- |
| 3,438 held-out photos from the studied collections | 73% right first, 91% in the top three |
| 855 photos from three collections it never studied | 38% right first, 65% in the top three |
| Contest, 275 photos: Gemini alone / model alone | 176 / 191 right first |
| Contest, same photos: Gemini with the model's hint for sure nail and mouth photos only | 193 right first (19 fixed, 2 spoiled); 54 against 52 on the 70 unfamiliar photos |

The last row applies the app's rule to the recorded contest answers. The rule was chosen after seeing them and assumes the photo scan names the body part correctly, so expect a smaller gain in real use. On 30 unfamiliar skin photos the model got 7 right and Gemini 21, so skin hints are not passed on. Gemini was already right on 47 of 50 eye photos. Hints are used only when the photo scan sees the same body part, never to reassure, and never as a diagnosis. The model is not clinically validated.

### Romanized Indian languages (2 December 2026)

**Status: Aksharantar, IndicXlit, IndicCMix and the Hinglish dataset are all built into the language model (IndicCMix and Hinglish are gated on Hugging Face; access was granted to the project account).** `backend/scripts/build_romanized_languages.py` learns which Indian language a message typed in English letters is in, and writes `backend/src/conversations/data/romanized-languages.json` (about 385 KB). Only quantized character-pattern weights and, once IndicCMix is available, a few short example sentences are shipped; no dataset files are committed.

| Dataset | Publisher / licence | What it contains | How AyuMitra uses it | Status |
|---|---|---|---|---|
| [Aksharantar](https://huggingface.co/datasets/ai4bharat/Aksharantar) | AI4Bharat, CC licence | 26M word pairs, native script and English letters, 21 languages | Letter patterns of each language typed in English letters (60,000 sampled words per language plus all validation and test words) | Built in for 10 languages |
| [IndicXlit sentence pairs](https://github.com/AI4Bharat/IndicXlit/releases/tag/v1.0) | AI4Bharat | 55,821 Romanized sentences (Dakshina and collected) | Whole-word and sentence patterns | Built in |
| [IndicCMix](https://huggingface.co/datasets/ai4bharat/IndicCMix) | AI4Bharat, MIT, gated | 1.15M rows: English, code-mixed native, full native and WhatsApp-style Romanized versions in 11 languages | Casual chat patterns (all 104,8xx rows per language), and up to three short personal example sentences per language and assistant that show spelling and tone; examples using the informal "tu" are excluded | Built in for 10 languages |
| [Hinglish-Hindi Transliteration](https://huggingface.co/datasets/codebyam/Hinglish-Hindi-Transliteration-Dataset) | codebyam, CC BY 4.0, gated | Hinglish sentences with Devanagari versions | Hinglish chat patterns (2,000 sentences) | Built in |
| OpenAssistant oasst1 (already in `datasets/mental-health/raw`) | LAION, Apache 2.0 | English chat messages | English contrast class, 40,000 messages | Built in |

Held-out accuracy on random 2–6 word snippets (now including code-mixed IndicCMix snippets, many of which are only English words, so this understates chat accuracy): English 90%, Kannada 86%, Bengali 83%, Malayalam 83%, Marathi 81%, Tamil 79%, Odia 77%, Punjabi 76%, Hindi 74%, Gujarati 73%, Telugu 69%. On 34 hand-written chat sentences across all languages, 31 are recognised correctly (28 before IndicCMix). In chat, `languageFor()` keeps the reviewed Hindi and Odia cue words first and uses the model plus a few grammar words per language for Bengali, Tamil, Telugu, Marathi, Gujarati, Kannada, Malayalam and Punjabi. `backend/src/knowledge/romanized-symptom-terms.js` maps everyday symptom words in each language to English search terms for AyuTann's guideline search; 170 of 237 words were found in the Aksharantar or IndicXlit vocabularies (the rest are everyday chat words those datasets do not cover).

To rebuild after accepting the gated datasets: download `*.parquet` from IndicCMix and the Hinglish CSV, then run
`python backend/scripts/build_romanized_languages.py --aksharantar <zips> --indicxlit backend/datasets/languages/raw/indicxlit/transliteration-sentence-pairs.json --indiccmix <parquet dir> --hinglish <csv> --english backend/datasets/mental-health/raw/oasst1/2023-04-12_oasst_ready.trees.jsonl.gz --out backend/src/conversations/data/romanized-languages.json`.
