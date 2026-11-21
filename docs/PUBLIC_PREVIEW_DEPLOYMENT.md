# Public preview deployment

## Verified implementation and scope

This checkout is prepared for GitHub and Vercel; it has not been pushed or deployed. Import the repository into Vercel with the repository root as Root Directory. Use Node.js 24.x, `npm install --include=dev`, `npm run build:preview`, and output `frontend/dist`. Root workspaces and package-lock.json resolve both applications. `vercel.json` configures a Node catch-all function with a 60-second ceiling, API rewrites and SPA refreshes. The build script enables VITE_AYU_PREVIEW_DEMO for this build only. Ordinary `npm run build` preserves the non-preview build.

The separate `api/[...route].js` handler never starts server.js or weakens localhost-only routes. Enable AYU_PREVIEW_DEMO on the server explicitly. Public routes are /health, /api/medicines/search, /api/v1/emergency-guidance and /api/preview/ayu/*. Account, database mutation, development document and speech routes are unavailable.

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
| AYU_PREVIEW_ORIGIN | Optional exact HTTPS origin; omit to use the request host, including branch previews |
| AYU_PREVIEW_CATALOG_ENABLED | false by default; true opts into the existing read-only Indian catalog connection |

No DATABASE_URL, Neon Auth settings, raw PDFs, SQLite file, Python or Windows speech service is required. Do not activate billing or bypass provider restrictions. Set provider keys only on the server and redeploy after changing environment settings. Use synthetic examples; do not submit patient records. Status reports configuration readiness, not a successful live provider probe.

## Working features and limits

Landing pages, /profile, /medicines and both text assistants work without Neon Auth. Profiles, family entries, selected takeaways and JSON/FHIR PDF exports remain browser-local. Adult onboarding defaults health personalization on; the visible toggle can withdraw it. Minors and unknown ages cannot share adult health context. Server permission and explicit adult healthConsent are both required; identity fields are removed and Mann receives no clinical fields. Changing consent ends active chats. Sign out ends chats and hides the local identity while preserving saved data; Continue resumes it. Delete Data removes device data.

Public chat also requires a separate unchecked external-processing control. Speech is Coming Soon. The preview packages only the six reviewed local-reference notes and uses lexical retrieval; it does not deploy the full local clinical SQLite/vector library or local PDF viewer. Medicine guides use built-in/read-only guides plus official-source lookup; public requests do not write SQLite or Neon and do not use AI label rewriting. The optional catalog requires its existing read-only connection configuration.

Sessions are HMAC signed and bound to a signed HttpOnly anonymous browser cookie. The client submits the last six messages (three complete pairs), at most 2,000 characters each. A signed receipt authenticates the exact previous history, so cold starts can restore context without accepting fabricated assistant/system turns. Session lifetime is 20 minutes; cookies last one hour. History stays in client memory unless the user separately enables existing local archives. The server stores no public transcript/profile database. End forgets client state; stateless tokens cannot be durably revoked across instances before expiry. There is no distributed exactly-once guarantee.

Requests have a 45-second overall abort within the 60-second function budget. Local process controls allow 30 requests/minute/IP and two simultaneous model requests. These reset across instances and are not a distributed quota or spending cap. Use Vercel protection/WAF and provider quotas before broad public sharing. Provider unavailability and limits return errors rather than fabricated answers.

## Verification and handoff

Verified on 22 November 2026: 121 backend tests passed on both the local runtime and Node 24; all 50 frontend browser tests passed. After the final preview-only spacing adjustment, both public-preview browser tests passed again, and the TypeScript/Vite preview production build passed. The build retains a nonfatal large-chunk warning. Both ignore files passed 10 excluded-path and seven included-path checks using temporary Git metadata outside this checkout. File tracing found the required runtime dependencies and reviewed notes; vercel.json explicitly excludes the local SQLite/raw/processed corpus from the function bundle. Desktop and phone preview layouts were visually inspected. These checks used synthetic model fixtures, not live provider responses.

Run `npm test --prefix backend`, `npm test --prefix frontend -- --workers=2`, and `npm run build:preview`. Browser fixtures use explicitly synthetic replies and no external AI. Real Vercel routing and provider availability still require a deployed smoke test after the owner configures secrets. Check direct refreshes of /profile, /ayumann and /medicines, two text turns in both assistants, consent off/on, sign-out/resume, both exports and medicine lookup. No Git repository is initialized or remote published automatically.
