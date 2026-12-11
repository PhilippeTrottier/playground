# Ricochet workshop verification

## Production rules

`core.ts` exposes `createGame(room)`, `fire(game, angle)`, `traceShot(room, angle, remaining)`, `positionAt(shot, distance)`, `usefulAngle(game)`, and `snapshot(game)`. Fire normalizes legal aim inputs to the UI's quarter-degree grid. No clock or randomness affects a shot. Targets collect without changing the ball's direction. Exact ray/circle intersections and reflected vectors produce both the rule outcomes and displayed flight. Travel is bounded at 2,500 logical pixels or 12 reflections.

Run the focused checks with:

```
npm run test -- experiments/ricochet-workshop/core.test.ts
```

The tests complete all six rooms, play a complete visit with optional assistance, exercise failure and restart states, preserve undo snapshots, check reflection symmetry and direct impacts, reject invalid actions, check animation interpolation, and scan all UI aim angles for finite bounded trajectories.

## Puzzle calibration

Each room has 601 selectable angles, from -165 to -15 degrees in quarter-degree increments. An exhaustive scan yields the following distinct target-collection sets. A set-cover search over these sets verifies minimum shot counts on that exact aim grid. Targets do not deflect the ball, so a shot's coverage can be combined with other shots without introducing a separate physics approximation.

| Room | Rings | Budget | Distinct coverage sets | Minimum shots | Reference angles |
| --- | ---: | ---: | ---: | ---: | --- |
| Bank on it | 3 | 2 | 8 | 1 | -154.5 |
| Roundabout | 4 | 2 | 16 | 1 | -113 |
| Twin engines | 4 | 2 | 16 | 1 | -140.5 |
| Side pocket | 5 | 2 | 29 | 2 | -165, -157.5 |
| Pinball bouquet | 5 | 2 | 30 | 2 | -164.5, -58 |
| The grand ricochet | 6 | 3 | 58 | 2 | -164.5, -57.5 |

The first three rooms allow an imperfect two-shot finish and optional one-shot mastery. Rooms four and five require combining chains. The finale has more geometry and a spare shot. Optional Useful angle greedily maximizes remaining rings using the same visible board and production trace; this policy clears all six current rooms in nine total shots. Undo is unlimited and carries no penalty.

An exact comparison policy chooses each shot independently and uniformly from the same 601 angles. Dynamic enumeration of coverage unions gives completion probabilities of 12.14%, 6.58%, 8.73%, 2.48%, 1.62%, and 6.18% within the room budgets. These describe untargeted shooting, rather than human difficulty. The guide, deliberate aiming, undo, and optional assistance are central to the intended relaxed loop. There is no claim of novelty for the reflection mechanic or of measured human fun.

## Presentation and limits

The required isolated headless Playwright captures were inspected, followed by targeted checks of the production build: pointer aiming, keyboard quarter-degree adjustment, Useful angle, win, undo, miss/failure, retry, and resetting during normal-motion flight. Reduced motion skips flight while preserving shot trails and outcomes. Hover/focus and pressed controls, bumper flashes, expanding contact rings, a clearance stamp, failure wobble, and a short restart entrance provide visible feedback. There is no audio.

Reference viewport reviews cover 1366×768, 390×844, and 360×740. Normal scrolling remains available for smaller viewports, enlarged text, and zoom. Mobile verification is Chromium touch/viewport emulation, not a physical-device or cross-browser test. Room progress lasts only for the current visit. The six rooms are curated, with no unvalidated generator.

The optional integration checks are retained beside this experiment. After the build and standard captures, run `node --import tsx experiments/ricochet-workshop/verify-ui.ts`. An optional hosting-path argument such as `/playground/` is supported. The check owns a loopback preview and fresh headless browser contexts, then closes both. Screenshots stay in ignored `.visual-checks/ricochet-workshop/`.
