# Animation specification

## Timeline

`src/landing/useScene.ts` contains the choreographed Web Animations API timeline. Its initial composition is revealed after a bounded artwork decode wait. Artistically important transforms run on separate layers so the hand can rise while rotating around its wrist and headings can enter from independent directions.

| Sequence | Timing and behavior |
| --- | --- |
| First landing visit | About 3.2 seconds on desktop. The rising hand or figure leads the scene. The headlines follow in two beats, with navigation and lower controls resolving last. |
| AyuTann ↔ AyuMann | About 2.3 seconds. The current composition has time to clear before the new artwork rises. AyuMann rings enter in perspective around the X axis. |
| Appearance switch | About 1.6 seconds. The departing figure descends and its rings turn edge-on around the Y axis. The new figure and corresponding rings enter together. |
| Mobile | The timeline runs at 86 percent of the desktop duration at phone widths. |
| Resting rings | A 4 px drift over 14 seconds. Pauses in the background and under dialogs. |

The scene controller keeps one requested destination. If another request arrives during a timeline, it completes that timeline and compares the latest request to the completed scene. This leaves at most one pending destination. A fresh page load plays the intro again. Returning from a utility page in the same document uses the settled composition.

## Interface motion

CSS transitions handle hover, press, popovers, dialog entrances and the Talk with Ayu split. The same duration and easing tokens live in `src/styles/base.css`. The split replaces the main CTA with text-chat and voice affordances in the same space. The voice choice explains its availability. The head selector can be activated by pointer hover, touch or keyboard.

Animation follows the device’s reduced-motion setting by default. Profile also offers an Off setting. Both present all controls and skip the choreographed movement.
