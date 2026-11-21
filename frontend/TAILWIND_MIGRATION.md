# Tailwind migration verification

Status: **COMPLETE for the existing frontend styling surfaces and tested scenarios.**
Verified on 20 November 2026. No visual design change was intended or retained.

## Visual authority and recovery

The running frontend at `http://localhost:5173` was captured before styling edits. Its current appearance, including the transparent navigation, current chat frame and customized buttons, supplied the baseline. Earlier screenshots and design prose were not used to restore designs.

This workspace has no Git repository. The recoverable source checkpoint is `work/tailwind-migration/frontend-before-20261120-221636.zip`, relative to the repository root. `before-manifest.json` records SHA-256 hashes. The archive includes the current frontend source, configuration, public assets and lockfile, excluding dependencies and generated output. Extract it to a separate directory to review or recover individual files; do not blindly overwrite later edits.

Fresh baseline and final captures are in `work/tailwind-migration/baseline/` and `work/tailwind-migration/migrated/`. Each contains 70 PNGs and computed-style/geometry records. The final comparison reports zero geometry or recorded-style differences. Pixel comparison found identical images in all 70 states.

## Audit and migration checklist

| Styling source before migration | Dependants and scope | Outcome |
| --- | --- | --- |
| `styles/base.css` | Root palette, browser normalization, accessibility preferences, offline status | Retained as Tailwind base-layer foundation; independent status layout moved into JSX utilities. |
| `styles/app.css` | Buttons, fields, dialogs, chat, citations, profile, medicines, About and voice | Removed. Ordinary styling now uses JSX utilities and reusable Tailwind component-layer recipes in `components.css`. |
| `styles/hero.css` | Header/menu, both landing compositions, portrait controls, scene effects | Removed. Navigation recipes live in `navigation.css`; original composition and specialized effects live in `landing-scene.css`. |
| `features/speech/speech.css` | Standalone development speech dialog and its scrolling body | Converted to Tailwind recipes with `@reference` to the main theme. |
| Supplied/fallback font CSS | Existing development and production font selection | Unchanged. Existing Vite font alias and licensing gate remain authoritative. |
| Inline JSX/DOM styles | Microphone levels, SVG transform origins, textarea sizing, visual viewport variables | Retained because values are runtime measurements or animation inputs. |
| `useScene.ts`, Motion, animated SVG paths | Entrance, assistant/appearance transitions, sidebar, book, response reveal, icon paths | Animation code and timing preserved. Presentation utilities do not take ownership of Motion transforms. |

The initial audit found unlayered ordinary rules overriding Tailwind utilities, repeated exact declarations, broad form/type selectors, styles for removed components, an unreachable duplicated chat ancestor, and styles spread between landing/application files. These were cascade and ownership problems, rather than evidence that replacing the animation library was necessary. No competing UI library was added.

Independent JSX utility recipes and composed controls/dialog variants use the same Tailwind pipeline. Five composed families remain shared recipes so their contextual variants retain precedence: dialog shell, send control, voice strip, utility page and checkbox label. Repeated button, input and modal styles are shared utility recipes rather than duplicated class strings. Semantic class hooks remain for component states, tests and contextual variants.

Fifteen exactly overridden declarations and 24 obsolete/unreachable component rules were removed. Superseded opaque header backgrounds were also removed, leaving the current transparent navigation explicit. General labels, fields, paragraphs, small text and press feedback are scoped to application/dialog surfaces. Only intentional browser normalization and application motion/accessibility preferences are global. The old application and hero imports are gone.

## Foundation and conventions

Tailwind **4.3.5** and its existing Vite plugin were retained; no framework or dependency upgrades were needed. `src/styles/tailwind.css` is the single CSS entry and explicitly scans `src/`. Backups, screenshots and scripts are outside that scan. It imports base, navigation, scene and component recipes in a defined layer order.

`@theme` defines existing colors, fonts, control/dialog radii, dialog shadow, easing and named responsive boundaries. `@theme inline` connects semantic utilities such as `text-ayu-ink` to the existing palette variables. Existing spacing and motion custom properties retain their values. The 940px navigation, 760px scene and 700px chat boundaries, plus existing finer layout conditions, intentionally preserve the incumbent behavior.

Use literal utility strings in React. Use `@apply` in `@layer components` for repeated controls and contextual/state selectors; this is the same Tailwind system, not a second global styling pipeline. Exact arbitrary values are intentional where rounding to a standard scale would change the user's design. Length-valued CSS variables need explicit type hints, for example `text-[length:var(--headline)]`.

Keep scoped CSS for cinematic scene variables, keyframes, masks, transforms, backdrop effects, native dialog starting styles and discrete transitions. Keep dynamic recording amplitudes and visual-viewport measurements in their existing browser code. Do not add blanket SVG sizing, fill or stroke rules. Do not use `transition-all` on Motion-owned elements.

Tailwind directive and token conventions follow the official [directives documentation](https://tailwindcss.com/docs/functions-and-directives) and [theme documentation](https://tailwindcss.com/docs/theme).

## Screens and behavior verified

The capture set includes both landing pages, appearance and talk popovers, desktop/mobile navigation, About cover/spread, sign-in entry, visitor profile, profile editor, Settings, history, terms, urgent-help directory, medicine idle/results/suggestions, voice controls, and both assistants' empty/draft/reply/attachment/close-confirmation chat states. Chat streaming, error and sidebar states are included.

Page captures cover 320, 375, 430, 768, 1024, 1440 and 1920px widths, and 844 × 390 landscape. Chat captures cover six additional responsive widths. Existing tests cover account onboarding, authorized family selection, draft recovery, session lifecycle, sources expansion, temporary sessions, simulated microphone capture and fixture playback. Added regression checks protect header transparency, menu positioning/focus, chat width, long-draft composer visibility, SVG dimensions/stroke and existing Escape behavior.

The production preview passed 12 public-route checks, including eight 125%/200% zoom-equivalent viewport/pixel-density checks. It loaded compiled styles, fonts and artwork without missing assets or console/runtime errors in those checks. The launcher started successfully with `npm run dev:ayu`, printing `http://localhost:5177` for this run. The live launcher test confirmed 14-second ring drift advances, pauses behind About, and respects reduced motion.

During migration, comparison caught and resolved dialog/variant precedence changes and an ambiguous font-size variable. None were retained in the final result. A new test initially assumed Escape closed desktop chat immediately; it was corrected to respect the existing sidebar-first behavior, without changing application logic.

## Automated checks and performance

- Before edits: 17 frontend tests and TypeScript/production build passed.
- Final: **19 frontend tests passed**, with two workers.
- One intervening repeat timed out at the existing five-second synthetic microphone startup assertion while other capture browsers were running. The following full run passed all 19 tests without changing speech code or loosening the assertion.
- Relevant backend regression check: **92 tests passed**; backend source was not edited.
- TypeScript and production build passed. No new dependencies, hosted calls or model requests were introduced for styling verification.
- Final CSS: approximately 50.23 kB, gzip 12.63 kB; baseline 50.14 kB, gzip 12.26 kB.
- Main application JavaScript: approximately 499.99 kB, gzip 163.24 kB; baseline 495.90 kB, gzip 161.59 kB. Utility strings account for the modest increase; no new UI runtime was added.
- Artwork, logo, supplied font and existing production fallback behavior are preserved. No frame-rate claim is made.

## Practical limits

No known migration-related visual or interaction regression remains in the tested states. Physical phone keyboards and native browser-toolbar zoom were not tested; the existing visual-viewport keyboard handling was preserved, and viewport/density equivalents were used for zoom checks. Provider and account flows use existing isolated fixtures; live paid services and real personal data were not used. Automated accessibility checks remain part of the existing test suite, not a claim of universal accessibility conformance.

The existing development/production font difference remains intentional: development uses the supplied font, while production uses Instrument Serif unless the existing licensed-font flag is enabled. Neither font choice was changed in this migration.

## Repeat the verification

Run commands from `frontend/` while the existing development server is running:

```powershell
node scripts/capture-style-baseline.mjs baseline-next
node scripts/capture-style-baseline.mjs migrated
node scripts/compare-style-captures.mjs migrated baseline-next
npm test -- --workers=2
npm run build
```

The comparison script uses the preserved `baseline/` by default. Do not overwrite it to make a regression disappear. Set `AYU_CAPTURE_URL` when testing a different development origin. `check-styling-runtime.mjs` expects the production preview on 5182 and the combined launcher on 5177 for this recorded run. These scripts use local synthetic fixtures and do not send chat text to hosted models.
