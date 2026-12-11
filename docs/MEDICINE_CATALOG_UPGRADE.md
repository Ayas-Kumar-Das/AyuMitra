# Patient-first medicine catalog

## Sources and verified import

The Extensive A–Z Medicines Dataset of India archive supplied by the owner is the
primary Indian brand catalog. Its publisher is the Kaggle dataset author; upstream
clinical review, licensing for redistribution and legal prescription schedules are
not independently verified. The supplied archive SHA-256 is
`e97b3c34732eebf9432033c18369289bea30cc9bc924a0cc63f54cef6664666c`.
The original archive remains unchanged outside the repository.

Hugging Face `dmedhi/indian-medicines`, published by `dmedhi`, supplements missing
uses/side effects and pack images only when both normalized brand and active
ingredient sets match. This is catalog lookup, not model training or clinical vector
embedding. On 30 November 2026, the complete 11,825-row public snapshot was fetched
and the replacement import verified 248,442 active medicines, excluding 8,034
discontinued rows. 11,023 imported rows have matched HTTPS image URLs. External
image availability and upstream clinical accuracy are not guaranteed.

## Import and rollback

Run `npm run import:medicines --prefix backend`, optionally followed by `-- <path>`.
Discovery checks Downloads and Downloads/Compressed for ZIP or CSV files with the
enriched headers. A legacy CSV is rejected before database replacement. The optional
Datasets Server download uses bounded requests and retries, with a seven-day public
data cache in the operating system temporary directory. Missing enrichment does not
prevent the local source import; partial enrichment is reported honestly.

The importer applies `backend/migrations/006_patient_medicine_catalog.sql` inside a
transaction protected by an advisory lock. It replaces only `public.indian_medicines`;
failure before commit preserves the old table. It then creates name/salt indexes and
vacuum-analyzes separately. The final measured table/index footprint was 179,232,768
bytes (171 MiB). Clinical documents, 768-dimensional vectors and user profiles are
not modified. Prices, suppliers and pack-size fields are deliberately excluded.

## Runtime responsibilities

- `plain-medicine-language.js` explains common label terms, maps ingredient spelling
  variants and gives form-specific administration context without doses.
- `medicine-import-data.js` validates and merges public source fields.
- `indian-medicine-catalog.js` reads the catalog; all query values are parameterized.
- `patient-medicine-search.js` prefers existing guides, permits up to four ingredient
  lookups on explicit public searches, and labels dataset fallbacks `catalog-summary`.
- `medicine-guides.js` retains exact RxNorm/openFDA identity checks and the existing
  SQLite/PostgreSQL public-guide cache. Chat does not send symptom text to those APIs.
- `MedicineComparison.tsx` compares up to three selected products using backend
  ingredient identities. It highlights duplicates and habit-forming warnings.

`prescriptionCategory`, `prescriptionStatus` and `strengthNote` retain their names.
Handling categories are educational, not verified Indian legal classifications.
Strength/form details remain available as metadata, while the main UI shows clean
ingredient names and available forms. `habitForming` comes from the source flag;
absence of a warning is not evidence that a product is risk-free.

Same-ingredient alternatives require matched ingredient sets. They are not certified
as equivalent in strength, release mechanism, route, absorption or clinical suitability.
A pharmacist must check these before switching. The comparison is not a full drug
interaction checker and never declares a combination safe.

## Measured verification

A read-only runtime check with external label lookups disabled returned Dolo, Combiflam
and Pan-D results from the replacement catalog. First assembled responses took
1,653 ms, 282 ms and 869 ms respectively; repeat in-process responses took 0.01–0.02 ms.
Network and cold-start requests are not claimed to take less than 10 ms. A separate
indexed SQL search round trip took about 120 ms. The existing clinical RAG vectors
were not regenerated. All 366 backend tests and the frontend production build passed. The medicine browser checks
cover desktop/mobile rendering. Backend regression tests and a desktop/mobile browser check
cover normalization, four-ingredient lookup, catalog fallback, substitution identity
and duplicate-ingredient warnings.

## Commonly used for

The source catalog labels uses brand by brand, and a few brands carry another medicine's uses. `backend/src/medicines/medicine-uses.js` shows a use only when at least 5% of a generic's brands list it, or most brands of one dosage form do. Brand results are limited to the same uses. `backend/src/scripts/repair-medicine-uses.js` applies the rule to an already loaded database and keeps the old values in `public.medicine_generics_uses_backup`. Generics with very few brands cannot be cross-checked this way and still need review.

## Display cleanup and spoken replies

`backend/src/medicines/medicine-cleanup.js` runs on generic records before the Medicines page and chat see them. It hides all pregnancy, children and similar verdicts until they are checked, drops tips for other product forms and pharmacy leftovers, refiles oral antibiotics and antifungals under Infections, and excludes grouped non-medicine entries. Stored rows are unchanged.
