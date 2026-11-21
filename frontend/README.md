# AyuMitra frontend

AyuTann opens at `/`. AyuMann is at `/ayumann`. The medicine catalog and account tools are at `/medicines` and `/profile`.

## Run locally

For anonymous chat and voice testing, install both projects' dependencies and run `npm run dev:ayu` from `E:\AyuMitra`. Open [the local conversation site](http://localhost:5176/). The local API uses temporary memory and skips the sign-in screen for the normal landing Chat and Voice buttons. Model setup, available speech engines, and privacy details are in the [local testing guide](../docs/testing/LOCAL_CONVERSATION_TESTING.md).

Manual screenshot and layout checks live in [scripts](scripts). They expect the frontend at `http://localhost:5173` and should be run from the frontend directory. Screenshot output goes into `.reference/`.

### Account and catalog testing

Use Node 22.12+ on the Node 22 line or Node 24+ and npm. In the first PowerShell terminal, start the existing backend using its in-memory application database.

```powershell
Set-Location E:\AyuMitra\backend
npm ci
npm run start:local
```

In the second terminal, start the frontend.

```powershell
Set-Location E:\AyuMitra\frontend
npm ci
if (-not (Test-Path .env.local)) { Copy-Item .env.example .env.local }
npm run dev
```

Open [AyuMitra](http://localhost:5173/). The backend listens on [127.0.0.1:3001](http://127.0.0.1:3001/health). Leave an existing `.env.local` in place if it already contains your development settings.

| Setting | Use |
| --- | --- |
| `VITE_NEON_AUTH_URL` | Public HTTPS URL for the intended Neon Auth development branch. Match the backend’s `NEON_AUTH_BASE_URL` and corresponding JWKS settings. Leave blank for visitor features. |
| `AYU_BACKEND_URL` | Vite’s server-side API proxy target. Defaults to `http://127.0.0.1:3001`. |
| `AYU_LICENSED_WEBFONT` | Set to `true` for a build after confirming that the deployment domain is covered by your webfont license. |

For live account testing, use a development Auth branch with email/password enabled and the frontend origin on its trusted list. Browser cookie settings must allow the managed session. The in-memory application database resets on restart. Medicine search uses the existing backend catalog connection, including in local-data mode. Keep catalog connection settings on the backend and use an authorized read-only role where available. Model provider credentials and billing flags are unnecessary for the HTTP flows provided here.

The Seasons is loaded locally during development. The default production build uses Instrument Serif. [Asset and font details](ASSET_INVENTORY.md).

## Styling

Tailwind 4.3.5 is integrated with the existing Vite plugin. `src/styles/tailwind.css` is the only application CSS entry, defines theme tokens and scans `src/`. Use literal utilities for independent component styles and shared `@apply` recipes in the component layer for repeated controls and contextual variants. Keep cinematic artwork transforms, masks, native dialog effects and keyframes scoped. Runtime microphone amplitudes and keyboard viewport measurements remain in their existing browser code.

Preserve the current rendered UI when changing styling. The transparent header, current chatbox, buttons and existing animation timings are intentional. [Design conventions](DESIGN.md) · [Migration audit, backup and verification](TAILWIND_MIGRATION.md)

Fresh screenshot and computed-style checks are available through `node scripts/capture-style-baseline.mjs <capture-name>` and `node scripts/compare-style-captures.mjs`. They use synthetic data and write to `work/tailwind-migration/`, outside the Tailwind source scan. Set `AYU_CAPTURE_URL` for a different local development URL. Do not replace a baseline without first reviewing and authorizing the visual change.

## Build and test

```powershell
Set-Location E:\AyuMitra\frontend
npm run build
npx playwright install chromium
npm test
```

To use installed Chrome, set `$env:AYU_TEST_CHROME = 'chrome'` before `npm test`. Frontend browser tests start their own app and isolated API fixture. Keep the backend npm dependencies installed for the fixture.

```powershell
Set-Location E:\AyuMitra\backend
npm test
```

A production host needs a same-origin `/api/` reverse proxy and an SPA fallback to `index.html` for direct application routes. The existing backend is a loopback development service. See [integration status](INTEGRATION_STATUS.md) before planning public deployment.
