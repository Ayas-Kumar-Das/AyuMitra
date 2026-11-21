# Working on AyuMitra

- Name files with simple, descriptive words and avoid unfamiliar abbreviations. Prefer kebab-case for new backend JavaScript files and PascalCase for React components.
- Keep related functionality together. Distinguish AyuTann, AyuMann, and genuinely shared behavior. Keep browser interaction in the frontend and credentials, authorization, data and provider access in the backend.
- Add plain-English file-level comments to new code. Explain important functions, their inputs and results, side effects, and the reasons for complex decisions.
- Preserve framework-required filenames, configuration, migrations, public routes and response fields, environment variable names, database columns, and model IDs. Find imports, dynamic references and scripts before moving files.
- Update the [folder map](docs/PROJECT_FOLDER_MAP.md) and all affected links when files move. Keep the [file guide](docs/PROJECT_FILE_GUIDE.md) current when meaningful files are added, removed, renamed, or change responsibility. Update the [glossary](docs/TECHNICAL_TERMS_EXPLAINED.md) when introducing concepts. Record why important architecture changes are made.
- Update the [dataset README](backend/DATASETS_README.md) when dataset status or integration changes. Document each dataset's name, publisher, purpose, integration method and verified status. Claim model training only after actual training and active RAG use only after retrieval verification.
- Preserve raw dataset names, hashes, permissions, registries, manifests and persistent index paths. Verify reprocessing or re-embedding separately when requested.
- Keep credentials and sensitive user data out of logs, comments, examples and documentation. Preserve privacy, consent and provider gates.
- Choose folders that explain responsibility. Avoid catch-all folders, duplicate code and unnecessary abstractions. Work in small batches and check tests, build, imports and paths after structural changes.
- Clearly distinguish completed, partial, planned and blocked work in guides and reports.
