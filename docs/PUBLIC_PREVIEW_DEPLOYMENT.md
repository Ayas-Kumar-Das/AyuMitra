# Public preview deployment

## Verified implementation and scope

This checkout was pushed to the private repository https://github.com/Ayas-Kumar-Das/AyuMitra and deployed at https://ayumitra-care.vercel.app on 22 November 2026. Vercel rejected the requested ayumitra.vercel.app alias as already in use; it is not assigned to this project in the accessible account. Import the repository into Vercel with the repository root as Root Directory. Use Node.js 24.x, `npm install --include=dev`, `npm run build:preview`, and output `frontend/dist`. Root workspaces and package-lock.json resolve both applications. `vercel.json` configures a Node catch-all function with a 60-second ceiling, API rewrites and SPA refreshes. It runs the function in Singapore (`sin1`), next to the Neon database (`ap-southeast-1`), so each database request stays short. The build script enables VITE_AYU_PREVIEW_DEMO for this build only. Ordinary `npm run build` preserves the non-preview build.

The separate `api/[...route].js` handler never starts server.js or weakens localhost-only routes. Enable AYU_PREVIEW_DEMO on the server explicitly. Public routes are /health, /api/medicines/search, /api/medicines/suggest, /api/medicines/generic, /api/medicines/everyday, /api/v1/emergency-guidance /api/preview/ayu/*, and /api/voice/live-*. Account, database mutation, development document and speech routes are unavailable.

## Vercel environment settings

Add secrets through Vercel Project Settings, never through source control or VITE-prefixed variables:

| Variable | Required setting |
|---|---|
| AYU_PREVIEW_DEMO | true |
| AYU_PREVIEW_SESSION_SECRET | A stable, independently generated secret of at least 32 characters, shared across function instances |
| GEMINI_API_KEY_TANN | Your confirmed Free-plan Tann key |
| GEMINI_API_KEY_MANN | Your confirmed Free-plan Mann key; GEMINI_API_KEY is the existing shared-key alternative |
| GEMINI_FREE_TIER_CONFIRMED | true only after confirming Free and disabled billing |
| AYU_DEV_GOOGLE_SYNTHETIC | true to permit the existing hosted test provider |
| AYU_ALLOW_HOSTED_USER_INPUT | true only when you intend to allow consented user input and adult health profiles |
| AYU_PREVIEW_RAG_ENABLED | true after the clinical Neon sync is complete |
| DATABASE_URL | Sensitive Neon connection for the clinical tables; existing AYU_LOCAL_MEDICINE_DATABASE_URL is an alternative |
| AYU_PREVIEW_ORIGIN | Optional exact HTTPS origin; omit to use the request host, including branch previews |
| AYU_PREVIEW_CATALOG_ENABLED | false by default; true opts into the existing read-only Indian catalog connection |

Neon RAG requires a configured server-side database connection. With that feature explicitly disabled, the reviewed-note fallback needs no database. Neon Auth, raw PDFs, a deployed SQLite file, Python and Windows speech services are not required. Do not activate billing or bypass provider restrictions. Set provider keys only on the server and redeploy after changing environment settings. Use synthetic examples; do not submit patient records. Status reports configuration readiness, not a successful live provider probe.

## Working features and limits

Landing pages, /profile, /medicines and both text assistants work without Neon Auth. Profiles, family entries, selected takeaways and downloads (one-person PDF summary, JSON copy with saved chats) remain browser-local. On the profile page health personalization stays off until the person turns it on, and the visible toggle can withdraw it. Minors and unknown ages cannot share adult health context. Server permission and explicit adult healthConsent are both required; identity fields are removed and Mann receives no clinical fields. Changing consent ends active chats. The local profile has no sign-out; Delete my profile removes device data.

Preview/local demo mode initializes externalConsent to true at the owner's explicit request; the preview-only chat checkbox and welcome banner are removed. The server still requires the externalConsent field, and the separate adult health-profile consent gates remain in force. The preview excludes the raw clinical files and SQLite index. With AYU_PREVIEW_RAG_ENABLED=true, AyuTann uses the verified Neon clinical mirror for semantic and full-text retrieval; AyuMann remains restricted to the packaged reviewed notes. The local PDF viewer is not deployed. Medicine guides use built-in/read-only guides plus official-source lookup; public requests do not write SQLite or Neon and do not use AI label rewriting. The optional catalog requires its existing read-only connection configuration.

Sessions are HMAC signed and bound to a signed HttpOnly anonymous browser cookie. The client submits the last six messages (three complete pairs), at most 2,000 characters each. A signed receipt authenticates the exact previous history, so cold starts can restore context without accepting fabricated assistant/system turns. Session lifetime is 20 minutes; cookies last one hour. History stays in client memory unless the user separately enables existing local archives. The server stores no public transcript/profile database. End forgets client state; stateless tokens cannot be durably revoked across instances before expiry. There is no distributed exactly-once guarantee.

Requests have a 45-second overall abort within the 60-second function budget. Local process controls allow 30 requests/minute/IP and two simultaneous model requests. These reset across instances and are not a distributed quota or spending cap. Use Vercel protection/WAF and provider quotas before broad public sharing. Provider unavailability and limits return errors rather than fabricated answers.

## Verification and handoff

Verified on 22 November 2026: 121 backend tests passed on both the local runtime and Node 24; all 50 frontend browser tests passed. After the final preview-only spacing adjustment, both public-preview browser tests passed again, and the TypeScript/Vite preview production build passed. The build retains a nonfatal large-chunk warning. Both ignore files passed 10 excluded-path and seven included-path checks using temporary Git metadata outside this checkout. File tracing found the required runtime dependencies and reviewed notes; vercel.json explicitly excludes the local SQLite/raw/processed corpus from the function bundle. Desktop and phone preview layouts were visually inspected. These checks used synthetic model fixtures, not live provider responses.

Run `npm test --prefix backend`, `npm test --prefix frontend -- --workers=2`, and `npm run build:preview`. Browser fixtures use explicitly synthetic replies and no external AI. Real Vercel routing and provider availability still require a deployed smoke test after the owner configures secrets. Check direct refreshes of /profile, /ayumann and /medicines, two text turns in both assistants, consent off/on, sign-out/resume, both exports and medicine lookup. Git initialization, repository creation and publication were explicitly authorized for this deployment.


## Published deployment verification ' 22 November 2026

The production project is `ayas-kumar-das-projects/ayumitra`, linked to the private GitHub repository above, production branch `main`. Node 24.x, the root workspace install/build commands and `frontend/dist` output are configured. The root lockfile was regenerated without an existing node_modules tree to include Linux TypeScript, Rolldown and Tailwind platform packages; the initial Windows-derived lockfile could not build on Vercel. The backend accepts X-Ayu-Development: 1 as well as X-Ayu-Preview: 1 on the separate public preview API.

Separate local Tann/Mann keys, a freshly generated 64-character session secret and the configured optional read-only medicine catalog URL were transferred through stdin to Vercel, not through command arguments or committed files. All credentials are marked sensitive for Production and Preview. The optional catalog is enabled because backend/.env.local supplies a connection. No database migrations or embedding writes were run. AYU_PREVIEW_ORIGIN is aligned with the assigned ayumitra-care.vercel.app production domain. Changing the production domain requires updating that environment setting and redeploying. Vercel branch hosts accept their own exact HTTPS origin even when it differs from the production setting; requests from a different Vercel app to this host remain blocked.

Live read-only HTTP checks passed on the assigned production URL: `/`, `/profile`, `/ayumann`, `/medicines` returned 200 HTML; `/health` returned 200 with status ok; `/api/preview/ayu/status` with X-Ayu-Development: 1 returned 200 with llm.tann and llm.mann true. These readiness flags establish configuration, not a live model completion. No real patient data or model-generation request was sent in these smoke checks. Backend tests: 121 passed. Frontend browser tests: 50 passed. Local and hosted production builds succeeded. Secret/path checks passed for all 264 indexed files before the documentation update; secrets, diagnostics, browser traces and prepared datasets remain ignored.


## Local workspace and branch-origin repair ' 22 November 2026

`npm install --include=dev` at the repository root installs all workspace dependencies. npm can hoist Vite to root node_modules, leaving no frontend/node_modules/vite entry. The local launcher now resolves Vite through frontend/package.json using Node module resolution, rather than a fixed path. A regression test starts a fixture with only a root-hoisted Vite package and a project path containing spaces. The existing backend/frontend port selection and backend-only credentials remain unchanged.

The public preview origin helper permits the exact request origin on Vercel production and *.vercel.app branch hosts. It never permits cross-origin calls from an arbitrary Vercel app; cross-site browser requests remain blocked. AYU_PREVIEW_ORIGIN is the actual production URL, https://ayumitra-care.vercel.app. AYU_LICENSED_WEBFONT=true is set for Production and Preview at the owner's explicit request so the supplied heading font is included at build time. No fallback origin in application code points to the unavailable original alias.

Run `npm run verify:preview` for public HTTP checks, or set AYU_SMOKE_CHAT=true to add one synthetic greeting per assistant. The manual Public preview smoke GitHub workflow runs the same script from a separate network. It prints statuses and elapsed times, never model replies, cookies, signed session IDs or credentials. This separates client-network TLS failures from application HTTP/provider failures. No API keys are added to GitHub Actions.

Verification after the repair: 123 backend tests and all 50 frontend browser tests passed; the production build includes the supplied Seasons WOFF2 font. Required public flags were checked against their expected values and secret-variable presence was confirmed without printing values. The independent GitHub smoke run 44997113929 passed all six public HTTP checks and received complete replies to one synthetic greeting from each assistant. In contrast, this Windows network path and the embedded browser returned ECONNRESET/ERR_CONNECTION_RESET before HTTP on Vercel deployment domains; no application response was received on those failed connections. The application changes do not claim to repair that client/network transport issue. The manual smoke workflow accepts a deployment origin to verify branch hosts independently.

## Local and production visual parity

The supplied Seasons font is selected by default in development and production (AYU_LICENSED_WEBFONT is anything except false); explicitly setting false selects the existing fallback. Built CSS references a hashed WOFF2 file beside it in frontend/dist/assets. Preview-only consent-bar styles and the extra welcome warning have been removed. When a local/preview capability reports voice.enabled=false, unavailable microphone and empty-composer voice buttons are hidden; typing still displays Send and an active response still displays Stop. Local speech controls remain available when their capability is enabled. No speech provider is enabled on Vercel by this visual change.

## Browser voice fallback

The public preview now offers browser dictation and voice chat when the browser supports them. The backend voice status remains false for server adapters; the frontend detects recognition and synthesis independently. Local Windows STT/Edge TTS retain priority when enabled. Vercel permits same-origin microphone access and still blocks camera access. See [browser speech usage and restrictions](BROWSER_SPEECH.md).

## Gemini Live on production

Gemini Live is enabled on the canonical production origin when the preview and Gemini free-tier gates are on and the persona key is available. The browser sends microphone audio directly to Google after opening voice mode. The preview API uses signed voice capabilities that survive function cold starts and uses the Neon clinical mirror or reviewed reference notes for AyuTann.

Token issuance is limited to 10 attempts per IP per hour per warm function instance. This is a lightweight limit, so cold starts and horizontal scaling do not share counters. Short-lived signed capabilities remain valid until expiry across instances. Closing the call closes the Gemini WebSocket and the browser applies its existing transcript history preferences.

## Shared request limit

Every Vercel instance keeps its own memory, so the per-minute limit is also counted in Neon (`ayumitra_rate_limits`, created by `backend/migrations/007_rate_limits.sql`). Chat replies and new sessions allow 30 requests a minute per anonymous client, and speech (paid Sarvam calls) allows 20. The client key is a SHA-256 hash of the address, never the address itself. If `DATABASE_URL` is missing or the database does not answer within 800 ms, the in-memory limit still applies. See `backend/src/preview/shared-rate-limit.js`.
