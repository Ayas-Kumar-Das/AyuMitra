# Settings and keys

Every setting is optional for a first look: the site opens without any key, and tells you when a feature needs one. Add only what you want to switch on.

- Never put a secret in a name that starts with `VITE_`. Those values are visible to everyone who opens the site.
- Never commit a filled-in settings file. Keep real values in `backend/.env`, `backend/.env.email.local` or the hosting dashboard.
- AI providers stay off until their key is set and the matching "confirmed free" and "allow input" settings are `true`.

| Group | Purpose | Variables |
| --- | --- | --- |
| Core AI / LLM Keys | Gemini and Groq credentials | `GEMINI_API_KEY`, `GEMINI_API_KEY_MANN`, `GEMINI_API_KEY_TANN`, `GROQ_API_KEY`, `GROQ_API_KEY_MANN`, `GROQ_API_KEY_TANN` |
| Core AI / LLM Keys | Model selection and provider gates | `AYUMANN_LLM_MODEL`, `AYUMANN_LLM_PROVIDER`, `AYUTANN_LLM_MODEL`, `AYUTANN_LLM_PROVIDER`, `AYU_DEV_LLM_PROVIDER`, `AYU_DEV_GOOGLE_SYNTHETIC`, `AYU_DEV_REMOTE_USE_CONFIRMED`, `AYU_LOCAL_LLM_MODEL`, `AYU_LOCAL_LLM_PORT`, `GEMINI_FREE_TIER_CONFIRMED`, `GEMINI_MODEL`, `GROQ_FREE_TIER_CONFIRMED` |
| Voice / Speech Keys | Sarvam credentials, models and provider selection | `VOICE_PROVIDER`, `SARVAM_API_KEY`, `GEMINI_VOICE_API_KEY`, `GOOGLE_VOICE_ENABLED`, `GOOGLE_VOICE_DAILY_REPLIES`, `SARVAM_STT_MODEL`, `SARVAM_TTS_MODEL`, `STT_PROVIDER`, `STT_MODEL`, `TTS_PROVIDER` |
| Voice / Speech Keys | Live voice, local speech and voice testing | `AYU_DEV_ENABLE_VOICE`, `AYU_DEV_GEMINI_LIVE`, `AYU_DEV_STT_PROVIDER`, `AYU_LOCAL_TTS_MODULE`, `EDGE_TTS_PERMISSION_CONFIRMED`, `EDGE_TTS_PYTHON`, `GEMINI_LIVE_MODEL`, `SPEECH_TEST_MODE`, `SPEECH_TEST_TOKEN` |
| Database / RAG & Catalog | Database connections and account authentication | `DATABASE_URL`, `DATABASE_URL_UNPOOLED`, `AYU_LOCAL_MEDICINE_DATABASE_URL`, `NEON_AUTH_AUDIENCE`, `NEON_AUTH_ISSUER` |
| Database / RAG & Catalog | Retrieval, embeddings and catalog access | `AYU_DEV_KNOWLEDGE_VECTORS`, `AYU_EMBED_BATCH_DELAY_MS`, `AYU_EMBED_DAILY_CHARS`, `AYU_EMBED_RPD`, `AYU_MANN_HF_ENABLED`, `AYU_PREVIEW_CATALOG_ENABLED`, `AYU_PREVIEW_RAG_ENABLED`, `HF_TOKEN`, `ICD11_CLIENT_ID`, `ICD11_CLIENT_SECRET` |
| Runtime / Limits | Requests, model budgets and deadlines | `AYU_MAX_CONTEXT_BYTES`, `AYU_MAX_OUTPUT_TOKENS`, `AYU_MODEL_RETRIES`, `AYU_MODEL_RPD`, `AYU_MODEL_RPM`, `AYU_MODEL_TIMEOUT_MS` |
| Runtime / Limits | Server, preview and feature settings | `AYU_ALLOW_HOSTED_PROFILE_CONTEXT`, `AYU_ALLOW_HOSTED_USER_INPUT`, `AYU_LOCAL_CONVERSATION`, `AYU_PREVIEW_DEMO`, `AYU_PREVIEW_ORIGIN`, `AYU_PREVIEW_SESSION_SECRET`, `MENTAL_HEALTH_ASSESSMENTS_ENABLED`, `NODE_ENV`, `PORT`, `VERCEL` |
| Runtime / Limits | Development and verification tooling | `AYU_ACCEPTANCE_URL`, `AYU_CAPTURE_URL`, `AYU_PYTHON`, `AYU_TEST_CHROME`, `AYU_VERIFY_PORT` |
| Frontend Build Flags | Browser modes, auth, proxy and fonts | `VITE_AYU_CONTAINER_DEMO`, `VITE_AYU_LOCAL_CONVERSATION`, `VITE_AYU_PREVIEW_DEMO`, `VITE_NEON_AUTH_URL`, `AYU_BACKEND_URL`, `AYU_LICENSED_WEBFONT` |
| Accounts | Sign-up, saved chats and notes | `AYU_ACCOUNTS_ENABLED`, `AYU_ACCOUNT_SECRET`, `DATABASE_URL`, `VITE_AYU_ACCOUNTS` (build flag, not a secret) |
| Accounts | Sign in with Google | `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` |
| Accounts | Emails with sign-up codes | `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASSWORD`, `EMAIL_FROM_NAME`, `EMAIL_FROM_ADDRESS` (optional) |

## More help

[Model choice](../backend/MODEL_CONFIGURATION.md) · [Voice](VOICE_SETUP.md) · [Emails](EMAIL_SETUP.md) · [Google sign-in](GOOGLE_SIGN_IN_SETUP.md) · [Putting it online](PUBLIC_PREVIEW_DEPLOYMENT.md)
