# Cloudwake verification — improvement run, 2026-12-11

## Production rules and challenge

The production rules run at 120 Hz through `act` and `tick`. Seven focused tests cover deterministic generation, moving-hoop crossings, scoring chains, damage/recovery, pause, complete outcomes, reset, elapsed time, progression, and contrasting policies. The generator is evaluated on 1,000 seeds: all have at least six climbs and six dives, over 40 world units of base-height changes, varied spacing, bounded openings, and unique sampled route signatures. Hoops get tighter and later hoops sway. The glider's half-unit hull margin matches its tail fin, and the ring's inner surface matches the crossing rule.

Fresh seeds 4000–4199 are reserved for regression validation. All 200 anticipatory center runs finish with 18 clear hoops. Level holding and a fixed repeating pulse lose every fresh sky. A complete default-seed test records more than 40 units of actual vertical travel and more than 50 input changes; reaching the end no longer amounts to nearly straight flight. Seed 1013 also retains an exact perfect-bonus regression: 18 sparks, three hull hearts, and 5000 points. Optional spark routes may require choosing which bonuses to skip.

`node --import tsx experiments/cloudwake/simulate.ts` compares tuning seeds 1000–1199. Controllers read the next visible hoop/spark, current height, and velocity; no future random choices or special actions are used.

| Policy | Reaction interval | Finishes / 200 | Mean score | Mean hull | Mean sparks |
| --- | --- | --- | --- | --- | --- |
| Anticipatory center | 0.14 s | 200 | 3753.50 | 3.00 | 1.38 |
| Anticipatory edge spark | 0.14 s | 193 | 4532.13 | 2.21 | 16.32 |
| Anticipatory center | 0.35 s | 189 | 3530.88 | 2.14 | 3.52 |
| Anticipatory edge spark | 0.35 s | 10 | 1346.38 | 0.06 | 4.08 |
| Height reaction without velocity anticipation | 0.25 s | 1 | 1196.63 | 0.01 | 1.65 |
| Hold altitude seven | 0.14 s | 0 | 301.13 | 0 | 0.01 |
| Fixed lift/release pulse | 0.14 s | 0 | 300.75 | 0 | 0.35 |
| Never lift / always lift | 0.14 s | 0 each | 0 | 0 | 0 |

Completed flights average about 37 seconds. These results support reachable courses, sustained movement, a useful difficulty curve, and risk/reward separation. A perfect controller's 100% success is not treated as proof of balance: the trivial-policy comparison was added specifically to reject the previous near-level behavior. Simulations do not prove human fun, perceived difficulty, or exhaustive solvability of all possible seeds.

## Production browser checks

Commands: `npm.cmd run browser:install`, `npm.cmd run visual -- cloudwake`, and `node --import tsx experiments/cloudwake/verify-ui.ts`. The helper owns its dynamic loopback preview, launches headless Chromium with fresh contexts, and closes its browser and server in `finally`, including startup failures after server creation. No personal browser or desktop control is used.

Checks include keyboard/pointer holds, pause from toolbar focus, frozen paused pixels and stopped WebGL draws, same-sky reset, complete no-input loss, all 18 hoops cleared with three hull hearts through DOM keyboard events, a new sky, window-blur and hidden-document pause, graphics interruption, unsupported WebGL, fullscreen exit, and an expanded-view fallback when fullscreen rejects. Early flight and the moving-hoop straits are captured, as are outcomes.

Primary controls, status, and outcomes fit within 1366×768, 390×844, and 360×740 without horizontal overflow. Normal primary root bottoms are 763, 838.19, and 734.19 px. Expanded roots fill their viewport exactly. Ready, paused, relaunched, loss, victory, and GPU fallback states are covered; phone checks are viewport/touch emulation, not physical-device tests. Desktop, phone, intermediate flight, straits, and outcome screenshots are inspected for composition and occlusion.

## Sound and rendered movement

WebAudio instrumentation verifies no AudioContext before activation, engine plus air sources during flight, and actual launch (330/440 Hz), lift (240 Hz), release (170 Hz), clean passage (660 Hz), spark (988/1319 Hz), strike (100/65 Hz), restart (392/523 Hz), loss (220/165/110 Hz), and victory (ending at 1046 Hz) calls. Loop sources stop while paused, muted, hidden, and after both outcomes, then resume correctly. Rapid mute/re-enable leaves one running context with two flight-loop sources. Control cues are limited to five per second; effect voices are bounded and released. Audible output and speaker mix quality cannot be established by this headless instrumentation.

The scene interpolates actual distance and altitude at display refresh. Thirty sampled rendered positions all differ, travel advances continuously, altitude rises and falls between gates, and separated canvas captures have different pixels. Impact/collection particles are anchored to their world event positions. Reduced motion retains necessary forward/hoop movement while removing decorative effects. Paused and settled scenes stop unchanged GPU draws; resize and preference changes invalidate the frame.

The warmed-up diagnostic samples actual WebGL clear calls, not RAF callbacks alone. Chromium reports ANGLE / Vulkan SwiftShader Device (Subzero), a software GPU. Requested viewport 1366×768, device ratio 1; adaptive buffer 1047×449 (0.8×). The latest representative 121-frame sample spans 4920.8 ms, median 39.9 ms, p95 52.0 ms, maximum 82.5 ms, with 120 intervals over 25 ms and 154 estimated missed 60 Hz intervals. This is below 60 fps. Concurrent independent review processes may affect the diagnostic; it does not establish physical-display presentation or hardware smoothness. Repeated geometry is instanced, hoop meshes have bounded detail/range, and pixel ratio adapts, but a hardware frame-rate guarantee is not claimed.

## Release checks and scope

The full `npm.cmd run check` runs strict TypeScript, zero-warning lint, metadata/assets/import-boundary checks, all 272 tests across 39 files, and the production build. The collection contains 25 experiments. The existing large-chunk advisory remains; checks are not weakened. `git diff --check` and final branch/diff/scope review are also required before the review-branch push. No dependency or shared-infrastructure changes are proposed; see `REVIEW.md` for the final critique and remaining limits.
