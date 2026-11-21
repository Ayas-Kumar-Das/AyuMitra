# AyuMitra design

Implementation note, 20 November 2026: the current running frontend and freshly captured states are authoritative for preservation work. Older composition prose below is historical context, not permission to restore previous layouts. The Tailwind migration retained the transparent navigation, current chat frame, customized buttons and cinematic timings. [Migration evidence and styling conventions](TAILWIND_MIGRATION.md)

The two landing views inherit the supplied 1366 × 768 compositions. The mode is Experience. Each scene pairs two oversized blue text anchors with its central artwork, over the original cream field. The hand pivots from its wrist and yields the stage to AyuMann's figure and rings. The head is the point of interaction for changing appearance.

Use Seasons Regular for the hero, an upright sans serif for controls and reading, and deep ink blue on parchment. Match the reference pill actions and fixed navigation. App screens use the same ink and parchment with restrained borders and standard inputs. Preserve task order on smaller screens by bringing action labels together beneath the artwork.

Use a brief coordinated entrance, keep navigation stable during scene changes, and pause the ring drift when the hero is obscured or the tab is hidden. All destinations and controls work with motion off.


## Chat workspace

The latest audit fixes move the title into the fixed-width sidebar, fade it into a borderless frosted main header when collapsed, and order message-bearing history by immutable creation time. Replies have compact padding and floating or source-aligned copy controls. Voice uses a local guarded radial SVG renderer with microphone and playback activity. [Verification and rationale](CHAT_AUDIT_FIXES.md)

Chat precision polish, 21 November 2026: Close dismisses immediately and preserves the active thread in memory. New Chat creates a fresh session and keeps unexpired same-profile/assistant threads available in the sidebar. The primary composer control changes from Voice to Send to Stop. Dictation and voice use three separate pills; full voice replaces message/welcome content with circular orb-ui bars and a status caption. Cited sources sit inside the assistant bubble. Icons stay upright, hover surfaces are circular, and the message scrollbar is minimal. No transcript is written to browser storage.

Chat is an Operate surface. Cream paper, restrained blue ink, a Seasons title and a dedicated reading column inherit the landing identity. The sidebar lists unexpired conversations for the active assistant only. User messages use deep blue, assistant responses use off-white with compact copy actions. The composer groups upload, editable text, dictation, voice and sending within one capsule. The warm translucent shell lets the obscured hero provide context behind the modal.

Motion acknowledges input and changes of state. Sidebar transitions resolve in 220 ms. Completed responses reveal in word groups, while safety and already streamed responses display immediately. System and app motion preferences disable these presentation effects.
