# Local profile testing

## Start and scope

Run `npm run dev:ayu` from the project root and open the URL printed by Vite, then `/profile`. The local profile flow is enabled only by the existing development flag `VITE_AYU_LOCAL_CONVERSATION=true` on a loopback hostname. The regular managed sign-in path remains separate. Click **Sign in**, then **Continue as Test User** or enter a synthetic name and email. No password, OAuth configuration, Neon migration or Neon write is required.

The questionnaire can be skipped, revisited or edited. Adult health personalization defaults on; history storage defaults off. Both remain editable. Unknown age and under-18 profiles cannot persist health snapshots or saved transcripts; no parental consent verification is implemented. This conservative test restriction is not a DPDP compliance certification. Gender is a self-reported identity preference, not evidence of anatomy, pregnancy or clinical sex.

## Storage schema and privacy

- `ayu-local-profile-v1`: version, id, name, email, age, gender, language, ongoingMedications, conditions, surgeries, allergies, healthConsent, historyConsent, onboarded.
- `ayu-local-chats-v1`: up to 40 threads, each with id, module, updatedAt and at most 20 messages. Messages contain role, text and optional citationIds. No raw evidence records or PDF excerpts are persisted.
- `ayu-local-temporary` in sessionStorage: the tab's current temporary-mode preference. The existing avatar appearance preference remains manually adjustable.

Adult health fields remain stored locally with sharing off; no hosted health context is sent. Adult health fields are removed when adult age is absent. Revoking history consent deletes saved archives. Temporary mode leaves existing saved archives intact but writes no new transcripts. Mode changes start a fresh server session. Closing a signed-in temporary chat aborts playback/capture via the existing voice cleanup and discards the chat session. Reload loses temporary messages. Saved archives are readable from `/profile` after reload; expired server sessions are not restored or replayed into a model. Start a new chat to continue an archived discussion.

**Download My Data (JSON)** exports the local profile and compact archives. **Clear All Chat History** removes archives and current in-memory threads. **Delete Account & All Local Data** removes AyuMitra-prefixed local and session storage and signs out. Sign out clears active chats and identity while preserving the saved profile and takeaways. Continue resumes them. Other browser applications' storage is untouched. Data is unencrypted browser storage; use synthetic information, especially on shared devices. Browser clearing/private-mode limits can remove it. The UI reports inability to save the profile when browser storage fails.

## Provider boundary and model context

`temporaryChatClient.ts` includes bounded profile context only for local inference or when the loopback status API advertises `llm.hostedProfileContext=true`. This capability requires Gemini, a non-production environment and `AYU_ALLOW_HOSTED_USER_INPUT=true` on the server. The launcher reads this setting from `.env.conversation.local`; `.env.example` defaults it to false. This workspace's conversation configuration explicitly enables it for development testing.

Hosted profile context additionally requires `healthConsent === true`, known adult age (`age >= 18`) and the existing external-processing consent. The browser excludes email, account IDs and hosted names; the backend independently strips unknown fields, names and entries containing email/URL/phone/identifier patterns. Free-text entries are not a guarantee of de-identification: use synthetic test details. AyuTann receives age, gender, language and bounded medications/conditions/surgeries/allergies. AyuMann receives only identity preferences (age, gender, language), never clinical fields. Local inference retains the preferred-name behavior. Minors, unknown ages and consent-off profiles have no hosted profile context.

The server-owned gate is separate from browser consent and does not permit arbitrary saved memory, the legacy `profileContext`, reports, identifiers, diagnosis or dosing requests. The transport independently rechecks adult consent before stripping the structured user wrapper; the validated profile block is assembled by the server into system instructions. No profile context is retained in server turn history. Existing free-tier/billing and clinical-evidence permissions remain required; this change does not upgrade plans or bypass provider access controls. `minorMode` remains a conservative safety signal, not proof of age. The synthetic tests make no real external-provider calls.

## Future persistence

The versioned camelCase profile/transcript objects define a transport boundary for a future account-backed repository. No Neon adapter, authentication trust, encryption, sync, retention service, parental verification, or migrations have been activated. Do not expose local simulated sign-in as production authentication. A future migration requires authenticated ownership checks, a reviewed consent/retention design and explicit authorization for database changes.

## Verification

Backend tests inspect actual assembled model messages for adult AyuTann fields, identity-only AyuMann, missing consent, minors, unknown age and hosted exclusion. Browser tests exercise real forms with synthetic intercepted chat responses, archive persistence, compact citation IDs, temporary chat, export/delete and mobile minor restrictions. Existing frontend and backend suites and a production build are run alongside these checks. Test replies are fixtures, not clinical advice or proof of hosted personalization.

### Verified result (21 November 2026)

- `npm test --prefix backend`: **111 passed**, zero failures (`work/profile-backend-tests.log`).
- `npm test --prefix frontend -- --workers=2`: **42 passed**, zero failures (`work/profile-frontend-tests.log`).
- Final targeted profile regressions after deletion/preference cleanup: **4 passed**, including manual avatar override, compact 20-message cap, actual JSON export contents, consent withdrawal and hosted exclusion (`work/profile-focused-tests.log`).
- `npm run build --prefix frontend`: TypeScript and production build passed (`work/profile-build.log`). Vite reports a non-fatal JavaScript chunk-size warning.
- Desktop profile, mobile consent and personalized AyuMann screenshots were inspected from Playwright outputs.
- Restarted local development server: `/profile` returns HTTP 200 at `http://localhost:5176/profile`; development status returns HTTP 200 on port 3002. The provider reports **Gemini**. This original verification preceded the separately gated hosted-profile update below.
- Tests use synthetic fixtures; they verify prompt wiring and privacy, not the medical quality of generated personalized answers. No Neon schema/data writes, OAuth setup, corpus re-ingestion or embedding requests were performed for this feature.

## Consented hosted-profile update

The local hosted-profile opt-in supersedes the original local-inference-only limitation. Backend and browser regression tests cover enabled/disabled gates, adult/minor/unknown age, consent withdrawal, identifier exclusion, and Mann isolation. See `work/profile-hosted-backend-tests.log`, `work/profile-hosted-frontend-tests.log`, and `work/profile-hosted-build.log` for the current run. Synthetic fixtures verify outgoing prompts and payloads; clinical response quality still needs controlled evaluation.

Hosted-update verification: **113 backend tests passed**, **43 frontend tests passed**, TypeScript/production build passed (existing chunk-size warning). The restarted status endpoint returned HTTP 200 with `provider=gemini` and `hostedProfileContext=true`. No real personal-profile model request was made during verification.

## Current consent and sign-out behavior

Adult onboarding defaults health personalization on, with an editable consent toggle. Sanitization respects an explicit off value. Hosted context requires server permission, explicit adult consent and removal of identity fields; Mann excludes clinical details. Withdrawing consent ends active chats but preserves the local snapshot. Sign out preserves profile/takeaways and marks the browser signed out; Continue resumes the saved profile. Delete Data is the destructive action. Public preview additionally requires external-processing opt-in and has speech disabled.
