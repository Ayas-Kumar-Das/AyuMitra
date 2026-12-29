# Frontend architecture

## Entry points

- `src/main.tsx` boots React Router (a data router, so the profile page can ask about unsaved changes) and the local styles.
- `src/app/App.tsx` coordinates the route, account, page preferences and active overlay. The fixed header stays mounted across the two landing routes.
- `src/landing/` renders the artwork and owns the cinematic timeline. Hero text, images and controls are separate elements.
- `src/features/` contains sign-in, profile onboarding, the conversation controller, dialogs and the lazy-loaded utility pages.
- `src/services/api.ts` owns HTTP request types and adapter methods. The client queues protected calls because the existing server serializes requests per account. Public requests bypass that queue.
- `src/services/auth.ts` lazy-loads the SDK, restores the managed session and obtains an owner-bound signed JWT. The API remains responsible for cryptographic validation and resource authorization.
- `src/styles/` separates shared tokens, the supplied hero composition and provisional app surfaces.

## Account and conversations

Ayu profile state becomes visible after a managed identity is established. Onboarding saves the supported privacy choices and records required profile sections with either supplied values or a preference to withhold. Supported family profile updates stay scoped to backend IDs. The existing authorization rules limit AyuMann to the self profile.

The conversation controller owns one live session and one draft in page memory. Closing the overlay can preserve the session. Ending, changing accounts and changing patients clear the conversation. A session timeout or an uncertain send can preserve an unsent draft only when the next session uses the same module and profile. The transport renders the complete JSON response and uses structured server statuses for safety display. Abort stops the browser from waiting. The server may finish a request it already received.

When an authorized request returns 401, the client asks the SDK for a fresh managed session and retries once with a new token for the same account. A persistent 401 opens sign-in. Drafts and transcripts stay outside browser storage. Appearance, language and animation storage contain only preference values.

## Extending avatars and voice

`AvatarRenderer` consumes an appearance and an `AvatarState`. `useScene` implements the animation controller for the current 2D elements. A later GLB renderer can keep the same state vocabulary and selector behavior, and own its runtime-specific pose transitions. Voice entry points are explicit disabled controls. A future audio path can be added alongside the text transport after microphone capture, cancellation and audio lifetime are supported.

The chat CSS is provisional. Its native dialog, message semantics and transport can be retained during a visual redesign.


## Chat presentation refinement

Tailwind v4 is registered with Vite. Its theme and utility layers coexist with the established CSS without injecting a reset into landing and utility pages. The @ alias resolves to src in Vite and TypeScript. Motion and Animate UI wrap chat icon and sidebar interactions. Dialog focus and cancellation remain owned by the shared native dialog shell. The shared Settings modal owns reply language and external-processing consent. Word reveal is a display effect for completed text, separate from provider streaming.

The history sidebar exposes current in-memory module sessions. This implementation supports the existing one active local thread per module. A multi-thread archive remains future work.
