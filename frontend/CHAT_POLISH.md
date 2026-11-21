# Chatbox precision polish

The subsequent [Chatbox and AyuTann audit fixes](CHAT_AUDIT_FIXES.md) supersede the visualizer, header/sidebar, history ordering and copy-action details below. The current renderer is local SVG with a voice error boundary; orb-ui is no longer a runtime dependency.

Completed and verified on 21 November 2026.

The current source files were reviewed directly because `E:\AyuMitra` is not a Git repository. A source checkpoint is saved at `work/chat-polish/before.zip`, relative to the project root. Fresh pre-change captures are in `work/tailwind-migration/chat-before/`; final browser-test screenshots are preserved in `work/chat-polish/screenshots/`.

## Completed scope

1. **Upright icons:** shared controls use Lucide geometry inside Motion spans. Hover/press scales and upload/send directional motion keep rotation at zero. Icon-button hover surfaces are circular and use a quiet teal wash. Reduced-motion preferences remain supported.
2. **Composer:** the single primary circle changes from Voice to Send when text appears, and to Stop while a reply is pending. Stop restores the submitted draft without triggering a second submit. Speech mode presents an editable waveform capsule and separate circular pause/resume and stop controls. The dictation Cancel control is removed.
3. **Voice stage:** the welcome, suggestions and conversation messages are replaced while full voice is active. `VoiceOrb.tsx` uses orb-ui's controlled activity/lifecycle with a custom circular bars renderer and a status caption. The orb code is loaded only when needed. Microphone volume is measured; speaking activity is a state indicator rather than an analyzed playback waveform. Thinking, listening, speaking and paused playback are exercised with synthetic fixtures.
4. **Conversation flow:** Close dismisses immediately. New Chat creates a fresh session and retains prior unexpired same-assistant/profile threads in memory. Thread selection restores its messages and draft. Session expiry and privacy invalidation remove snapshots; no transcript storage was added to local/session storage. Profile/module changes retain the existing privacy boundaries. Sidebar width and opacity use the requested spring; toggles dock inside the sidebar or header. Confirmation overlays, duplicate assistant badges/labels and the ended-chat toast are removed.
5. **Sources/PDF:** cited-only disclosures now live inside the assistant bubble under a subtle separator. Links retain page fragments, new-tab semantics and `noopener noreferrer`, with no `download` attribute. The local PDF route explicitly responds with `application/pdf`, `inline; filename="document.pdf"` and `nosniff`, retaining the existing cookie, origin, traversal, permission and rate-limit guards. Chromium uses a 5px transparent-track scrollbar; Firefox uses its supported thin scrollbar.
6. **Verification:** all required checks pass. The new fixtures exercise the actual chat component, conversation hook, recording and playback presentation; no hosted inference or paid speech requests were required.

## Final checks

| Command | Result |
| --- | --- |
| `npm test --prefix backend` | 92 passed |
| `npm test --prefix frontend -- --workers=2` | 23 passed |
| `npm run build --prefix frontend` | TypeScript and production build passed, no bundle-size warning |

The browser suite covers instant close/reopen, fresh-thread creation/restoration, Voice/Send/Stop morphing, long-draft composer visibility at 320–1920px widths, dictation pause/resume/transcription, full voice without welcome bleed-through, thinking/speaking/playback states, integrated citations and PDF link semantics. Existing account, family-profile, privacy, public-page, accessibility, microphone-denial and speech tests also pass.

During verification, two real issues were corrected: phone-width overflow during citation expansion, and the morphing button's native form-submit race after Stop. Tests were also aligned with instant close/profile switching, and the speech fixture mocks both voice and utterance objects so native browser setters do not reject synthetic data.

Final screenshots were visually reviewed at desktop and phone widths. Real devices, live hosted speech providers and browser preferences that force PDF downloads were not exercised; server headers and anchor behavior are verified. An already-running backend without file watching needs its usual restart to load changed response-header code.

## Main implementation files

- `src/components/animate-ui/icons/AnimatedIcons.tsx`: upright shared icon wrappers.
- `src/features/chat/ChatDialog.tsx`: composer modes, immediate dismissal, sidebar and integrated citations.
- `src/features/chat/useConversation.ts`: expiring tab-only thread snapshots and cancellation draft recovery.
- `src/features/chat/MessageSources.tsx`: explicit PDF anchors and compact reference disclosure.
- `src/features/speech/ConversationVoice.tsx`: recording/playback state, split controls and stage portal.
- `src/features/speech/VoiceOrb.tsx`: lazy circular orb-ui bars.
- `src/styles/tailwind.css` and `components.css`: utility recipes, scoped scrolling and removal of obsolete confirmation/voice styles.
- `src/app/App.tsx`: removed ended-chat toast.
- `../backend/src/development/temporary-chat-api.js`: explicit inline PDF response headers.
- `tests/chat-polish.spec.ts`, `chat.spec.ts`, `sources.spec.ts` and the backend PDF test: updated regression protection. Existing `speech.spec.ts` and `guest.spec.ts` required no behavior edits and pass unchanged.
