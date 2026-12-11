# Ricochet verification

`core.ts` owns the exact ray/circle physics and immutable `createGame`, `fire`, `traceShot`, `positionAt`, and `snapshot` APIs. Quarter-degree input, live target sets, reflection limits, and all outcomes are production rules. A shot ends at its last collected ring, 1,800 field units, or 12 reflections. The walls, ring outlines, bumper borders, and five-unit ball use matching visible collision boundaries.

`flight.ts` exposes the independent `advanceFlight` clock. The view uses its distance for the ball, a short traveled tail, contact effects, collections, and sound. A requestAnimationFrame loop changes only the small projectile/effects layer; React updates on meaningful events. Pause retains distance and the event cursor. Restart, undo, room changes, hidden-page pause, and unmount cancel or stop the relevant work. Reduced motion keeps travel visible while removing the trail and expanding impacts.

`rooms.ts` rejects uninteresting or brittle candidates using exhaustive production traces at all 601 player-selectable angles. Every room requires two shots, has separated targets spanning both axes, and offers complementary shot patterns with at least three adjacent quarter-degree choices per shot. Every ring is reachable from at least 28 angles. Standard and Expert also require partial chains of two or more rings that cannot be complemented in one shot: collecting something is not always enough. These alternatives must also have usable aim windows. Expert rooms spread six rings across left/right and upper/lower regions, cap the largest chain at four, and require at least three such stranded chain patterns. Six bumper arrangements have seeded position/radius variation; ring placement changes independently. A bounded search tries alternative arrangements when the preferred family cannot satisfy the checks. It never accepts an unchecked fallback. Generation runs in a disposable local worker, with a useful retry state on failure.

`sound.ts` supplies synthesized launch, wall, bumper, collection, miss, failure, success, and restart sounds. AudioContext is gesture-created; mute is stored under the experiment's storage namespace. Voices are bounded and stopped on pause, hidden, reset, mute, and unmount. The optional browser helper samples actual output through an analyser as well as observing scheduled pitches. These checks establish event wiring and nonzero samples, not the quality of a listening experience.

Run the complete release gate and visual checks:

```sh
npm run check
npm run visual -- ricochet-workshop
node --import tsx experiments/ricochet-workshop/verify-ui.ts
```

The browser helper owns a dynamic loopback preview and fresh headless Chromium contexts. It closes all owned resources even on failures. It covers 1366×768, 390×844, and 360×740; normal and reduced motion; intermediate projectile transforms; contact collections; pause/resume and a simulated hidden-page event; complete Standard and Expert clears; miss/failure/retry; keyboard/pointer aim; undo; restart in flight; mute across rooms; URL/back restoration; expanded view; and builder-error recovery. Images stay in ignored `.visual-checks/ricochet-workshop/`. The optional hosting-path argument supports `/playground/`.

For reproducible challenge review, run both seed sets:

```sh
node --import tsx experiments/ricochet-workshop/calibrate.ts
node --import tsx experiments/ricochet-workshop/calibrate.ts validation
```

Each set checks 30 fresh rooms per difficulty, exact uniform-angle completion probabilities, geometry families, distinct compositions, useful coverage patterns, usable complementary windows, and complete solution sequences. Comparison policies use only visible geometry: repeat the initial angle; aim directly at the nearest remaining ring; or exhaustively search the current angle grid for the largest chain. The last policy is a solver diagnostic and is unavailable in the UI. These measurements can expose trivial or repetitive structures, but cannot establish human fun or perceived difficulty. Current results, visual critique, proposals, and verification limits are recorded in REVIEW.md.
