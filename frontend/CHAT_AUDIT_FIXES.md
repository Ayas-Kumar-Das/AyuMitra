# Chatbox and AyuTann audit fixes

Completed on 21 November 2026. The existing cream/teal identity, supplied fonts, landing artwork, privacy gates and PDF behavior are retained.

## Completed changes

- **Voice recovery:** removed the external orb-ui runtime dependency. `VoiceOrb.tsx` draws a local radial SVG on animation frames without updating React state per frame. `VoiceStageBoundary.tsx` catches voice rendering and lazy-module failures, preserves the mounted conversation and offers Return to text chat. The regression suite deliberately fails the visualizer import and verifies recovery.
- **Voice states and cadence:** microphone amplitude drives listening bars, with a gentle harmonic baseline while input starts. Thinking sends a slow wave around the ring. Audio-blob playback is measured with a local Web Audio analyser; browser speech uses utterance start/word-boundary events. Pause, finish and stop clear activity, animation frames and audio resources. Voice mode retains one visible status caption and three composer pills. Compact dictation no longer repeats Listening below the input.
- **Icons and controls:** upload arrow segments move while the tray stays still; the send path glides/launches; the mic capsule and individual audio lines have independent active variants; the sidebar divider moves independently. None uses tilt. The primary circle's child is explicitly centered with zero line-height slack. Pause/stop controls use fixed square dimensions and cannot shrink into ovals.
- **Header and sidebar:** the title/subtitle live in a fixed 260px sidebar inner column, beside the collapse control. The outer width animates without squeezing its text. When collapsed, the title fades into the main header beside the expand control. The main header is borderless translucent cream, with blur and a fading lower edge.
- **History:** only threads with a sent message appear. Creation time is recorded once, retained in snapshots and used for descending display order. Selecting an older thread does not change its position. Only the selected row keeps its fill; other hover fills disappear on pointer exit. Assistant/profile boundaries, expiry and in-memory-only storage are preserved.
- **Replies:** compact bubble padding, floating focus-accessible copy actions, inline Sources/copy alignment, and snug Thinking/Hmmmm pills with cascading dots replace the extra action-row whitespace.
- **Retrieval:** the pediatric wasting/malnutrition title guard applies to both bulk passages and curated excerpts of those PDFs. Adult fever queries exclude them; pediatric malnutrition queries remain eligible. The existing canonical provenance, publisher, permission, consent and provider gates remain intact.

## Verification

| Check | Result |
| --- | --- |
| `npm test --prefix backend` | 93 passed |
| `npm test --prefix frontend -- --workers=2` | 25 passed |
| `npm run build --prefix frontend` | TypeScript and production build passed |

The failure-recovery test intentionally logs a synthetic visualizer exception that is caught by the boundary. It verifies recovery, rather than suppressing or treating a real application crash as success.

The local SVG frame sample recorded 178 intervals: median **6.9 ms**, 95th percentile **7.1 ms**. This is an isolated animation-frame cadence measurement on the current Chrome environment, not a universal frame-rate or paint-performance guarantee. The renderer honors reduced motion and cancels its frame loop on unmount. The lazy visualizer chunk is approximately **1.56 kB**, versus the prior external renderer's approximately **47.60 kB**.

A read-only search of the existing local index for adult fever symptoms/warning signs returned ICMR Standard Treatment Workflows first, with no wasting/malnutrition PDF in the results. Isolated fixtures additionally verify both bulk and curated malnutrition passages are excluded for adults and retained for an explicit child malnutrition query. No datasets, indexes, embeddings, database rows, model prompts or provider settings were rewritten.

## Evidence and limits

The pre-change source checkpoint is `work/chat-audit-fixes/before.zip`, relative to the project root. Current screenshots and the frame sample are in `work/chat-audit-fixes/`. Screens were reviewed at desktop and phone widths. The test suite covers chat geometry at 320–1920px widths, speech controls, playback states, recoverable mount failure, stable history, path animation, citations and existing account/privacy behavior.

Real provider speech was not requested for UI tests. Browser voices differ in their support for word-boundary callbacks; those callbacks are cadence cues, not PCM amplitude. For returned audio blobs, amplitude is measured directly. An existing non-watching backend process needs its normal restart to use the updated retrieval guard.
