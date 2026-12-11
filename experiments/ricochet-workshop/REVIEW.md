# Ricochet workshop review

The promise is to aim an exact, repeatable bank shot, watch its full flight, and learn from contact and near misses. The meaningful decisions are the launch angle and how to divide the remaining rings between a small shot budget. New seeded layouts must change those decisions, with spatially separated rings and distinct bumper arrangements rather than cosmetic rearrangements.

The old six-room visit, best-angle button, and outgoing bounce guide made discovery shallow. This review replaces assistance with unobstructed geometry, live contact feedback, unrestricted undo, and evaluated seeded rooms. Physics resolves immediately; visible travel and event sounds reveal that result over time. No answer is shown before firing.

## Delivered behavior

- Exact physics still resolves instantly. A separate clock now moves the ball continuously, removes rings on contact, plays impacts, and reveals the result after the flight. Reduced motion retains the moving ball and removes trails and expanding effects; it no longer skips the defining action.
- Pause freezes the clock and sound. Hidden-page events pause it. Undo, restart, and changing rooms cancel the old flight. Gesture-created audio covers launch, walls, bumpers, rings, miss, failure, success, and restart, with persistent mute and bounded voices.
- Future trajectories and Useful angle are removed. Only a small launcher direction arrow and a short already-traveled tail remain. Quarter-degree keyboard and touch buttons supplement field dragging.
- Seeded ring placement and six varied bumper families replace the fixed six-room visit. Casual is four rings/three shots, Standard five/two, and Expert six/two. Room/difficulty links validate input and follow back/forward navigation. A worker keeps generation off the input thread; error recovery offers another room.
- The field dominates the layout. Controls and concise outcomes fit the three reference viewports. Fullscreen has an expanded-view fallback. Very short windows retain a minimum readable field and ordinary scrolling. Metadata, About, and thumbnail match the revised experience.

## Challenge critique and refinement

The first generated version used the old 2,500-unit travel budget. Almost every ring subset could be reached, making many partial chains interchangeable. Validity alone would have missed that weakness. The final 1,800-unit budget gives more distinct consequences and shortens the attempt/observe/adjust loop.

Every accepted room needs two shots, separated targets spanning at least 240 horizontal and 220 vertical units, and a complementary solution with three adjacent quarter-degree choices for each shot. Every ring has at least 28 selectable hit angles. Standard requires at least one broadly aimable chain of two or more rings that cannot be complemented in the final shot. Expert requires at least three, spreads targets across left/right and upper/lower regions, and rejects five-ring sweeps. Casual deliberately leaves a spare shot and gentler recovery.

The repeatable calibration and held-out commands each evaluated 30 seeds per difficulty. All 180 rooms had legal complete solutions and distinct ring compositions within each difficulty/set. All six geometry families appeared in each set. The held-out seeds were `811001 + 7919 × i`, for `i = 0…29`; they were reserved until the acceptance criteria were fixed.

| Held-out result (30 rooms each) | Casual | Standard | Expert |
| --- | ---: | ---: | ---: |
| Mean exact uniform-angle win probability | 9.39% | 1.24% | 0.43% |
| Range of coverage patterns | 12–15 | 22–28 | 38–51 |
| Broad partial chains with no one-shot complement | 0 | 1–3 | 3–13 |
| Repeating the initial -115° angle | 0/30 | 0/30 | 0/30 |
| Direct aim at the nearest live ring | 19/30 | 2/30 | 0/30 |
| Exhaustive largest-chain search | 30/30 | 30/30 | 30/30 |

Uniform probabilities enumerate all 601 legal quarter-degree choices and their coverage unions. They are not human win rates. The search policy is a solver diagnostic, unavailable in play; largest chains remain a strong principle, and the skill is predicting them without an outgoing guide. These puzzles intentionally permit multiple solutions. A second or tenth room changes target composition and bank geometry while developing the same spatial skill. There is no campaign/story progression or human-fun claim.

Held-out generation/evaluation took about 2–207 ms in this run, with no exhausted search. This is a machine/concurrency observation, not a latency guarantee. Other seeds can hit the bounded search limit; the UI handles that state rather than accepting an unchecked room. Quality filtering makes family frequency nonuniform (Open banks was 9/30 Standard rooms), while all six families remained represented.

## Verification

The complete `npm.cmd run check` gate includes strict TypeScript, zero-warning ESLint, metadata/import/CSS boundaries, all 308 tests in 39 files, and production compilation. No check, dependency, root manifest, or shared source was changed. The expanded experiment tests exercise complete seeded solutions, failed budgets, reset/undo snapshots, finite collision geometry, interpolation, contact event order, sound vocabulary, reproducible rooms, and all six families across 30 compositions.

The focused headless helper checks actual projectile transforms, contact-time DOM mutations, launch/contact/outcome audio scheduling and nonzero output samples, pause/resume and silence while paused, a simulated hidden-page event, complete Standard and Expert clears, failure/retry, undo, restart in flight, quarter-degree input, persistent mute, URL/back/forward, fullscreen/expanded view, builder-error recovery, and viewport bounds. Standard captures and intermediate flight/outcome captures were inspected. The reference sizes are 1366×768, 390×844, and 360×740; a 320×568 reflow check permits vertical scrolling without collapsing the field.

The final warmed-up diagnostic recorded 46 different ball transforms over roughly 750 ms, median/p95 intervals around 16.7 ms, and zero intervals over 32 ms in each reference viewport. Pixel ratio was 1, with Chromium reporting ANGLE/SwiftShader. Audio produced nonzero analyser samples (peak observed RMS about 0.047), and the expected distinct launch, wall, bumper, collection, and success pitches were observed. Miss, failure, restart, mute, and pause wiring were also exercised. The final production review passed after the challenge refinement, including contact order/timing, builder-error recovery, and 320×568 reflow.

## Remaining limits and proposals

Headless SwiftShader diagnostics establish continuous rendered-state changes, not physical-device vsync or a hardware 60 fps guarantee. Mobile checks use viewport/touch emulation, not a physical phone; the hidden-page check dispatches a controlled visibility event. The audio graph and event coverage were verified, but a real listening review was unavailable, so timbre, speaker balance, and headphone comfort remain unassessed. Human perceived difficulty and enjoyment are unmeasured. Browser behavior beyond Chromium is not claimed.

No shared/infrastructure changes are proposed. A useful next owner review is a short play/listening session on a physical phone to assess aiming comfort and sound balance. The focused browser helper and calibration commands remain local to this experiment for future changes.
