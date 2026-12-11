# Tideline recovery review — 2026-12-11

## Challenge and replay

The original fixed arena's precise three-core route took about 10 seconds against a 65-second timer. New seeds only changed patrol phase. Six contracts now use distinct container topologies and cargo bays, with quotas 3/3/4/4/5/5, patrol counts 3/4/4/5/5/6, rising patrol speed, and tide windows 44/42/40/38/36/34 seconds. All yards contain seven cores. Each core adds 2.5% vehicle weight; a shielded boost still preserves responsive acceleration.

A voyage seed mirrors and offsets containers, shifts the first cargo bays, changes patrol phases, and rotates the five later yards through the contract sequence. The opening quay stays introductory. This is bounded authored variation, not unlimited procedural novelty. Personal recovery records and unlocked contracts remain local. A second voyage changes crossings and routing; later replays pursue optional cargo and intact-hull recoveries.

The controller comparison uses the displayed map and current visible patrol geometry. Required and sweep policies follow a one-unit navigation grid and boost near visible threats, with a short linear velocity extrapolation. Unshielded follows the same required route without boosts. Rushed drives directly toward cargo without navigating around containers. All use actual production Rapier collisions, normalized steering, acceleration, cargo weight and event timing. These are precise controllers, not human difficulty estimates.

Final held-out comparison: `node --import tsx experiments/tideline/simulate.ts 10000 40`. Each cell is successful extractions / 40 fresh voyage seeds. Sweep successes all extracted seven cores.

| Contract | Required cargo | Seven-core sweep | Unshielded required | Direct rushed |
| --- | --- | --- | --- | --- |
| 1 | 40 | 40 | 38 | 36 |
| 2 | 39 | 32 | 34 | 11 |
| 3 | 39 | 32 | 28 | 6 |
| 4 | 38 | 18 | 21 | 1 |
| 5 | 32 | 22 | 12 | 0 |
| 6 | 29 | 16 | 7 | 0 |

Required-route mean hull declines 2.73 → 1.30 across the sequence; its static route lengths span 48 grid steps initially and 54–76 in the final contracts. Mean required extraction/scenario time spans 8.95–12.33 seconds; mean sweep scenario time spans 15.31–18.31 seconds. Means include failures. Final-contract mean score is 1285.65 required, 857.55 sweep and 297.50 unshielded: chasing every core is deliberately risky rather than universally better. Contract four's sweep was harder than five's on this set; authored geometry and timing matter in addition to nominal stage.

Tuning sets exposed cargo bays too close to offset containers and an overly broad final orbit patrol. Cargo clearances were repaired; the final orbit was narrowed/slowed and its fastest sweep reduced. The regression target was retained. Fresh seeds 10000–10039 were reserved until that refinement. Tests separately reserve seeds 9100–9131 for every cargo bay's reachability and 9200–9211 for policy behavior.

These comparisons show pressure, route variety, a useful shield and a credible progression. They do not prove enjoyment, a monotonic human difficulty curve, optimal play, or a winning control sequence for every seed. Waiting, alternative routes and skilled timing can outperform these policies; the tide allowance permits exploration and correction.

## Focused rules

`npm run test -- experiments/tideline/core.test.ts` passes 11 tests: lifecycle/frozen pause, actual intermediate movement, normalized/invalid steering, container and boundary collisions with contact rate limits, finite boost/recharge, real tide and hull losses, required and all-cargo extraction, deterministic retry, varied traversable maps, introductory/advanced policy distinction, validated saves/unlocks/records, and engine/action/outcome audio signal coverage.

The map checks are reachability evidence, not a substitute for challenge review. Successful scenarios use steering through the production controller; none teleport the rover or substitute a separate collision model.

## Actual browser behavior and sound

`node --import tsx experiments/tideline/verify-ui.ts` passes against an owned dynamic loopback production preview, headless Chromium and fresh contexts. It verifies keyboard and held-pointer driving, boost/recharge, intermediate rover transforms and changing canvas pixels, frozen paused physics and pixels, restart, complete DOM-keyboard extraction, next-contract advancement, persisted unlocks, mute, fullscreen entry/exit, blur pause, an actual advanced hull loss with hit/loss events, retry, context interruption and unsupported WebGL fallback.

A Web Audio analyser on the real destination graph measured activated engine/boost RMS **0.0345**. Pause and mute settle below the 0.0005 threshold. Production signals recorded three pickup sounds and one extraction sound for a complete drive; the advanced loss emitted three hit events and one loss event. Core sounds include the continuous motor, boost glide, container contact, pickup, damage, start, extraction and loss. Activation, mute, gain envelopes, overlapping voices and unmount cleanup are implemented. No sound starts on page load.

The final DOM-controlled extraction completed with 3 cargo, 2 hull and 1343 points in 19.58 simulation seconds, including the diagnostic warmup. The simulation policy's shorter times exclude that warmup. Audio waveforms and event wiring were measured; **speaker listening and subjective mix quality were not verified**.

## Layout and rendering

Desktop 1366×768, phone 390×844 and small phone 360×740 pass ready/playing/paused bounds. Root bottoms are 752, 810.19 and 706.19 pixels, with no horizontal overflow or off-screen essential controls. Win is checked on short desktop and phone; advanced loss is checked on desktop. Fullscreen fits the 390×844 viewport with essential controls and discoverable exit. The supported phone layouts use touch-specific controls; these are emulated touch tests, not physical-device validation. Small windows retain scrolling.

Inspected screenshots include the ready screens, active desktop/phone harbors, intermediate driving, fullscreen, extraction, advanced geometry and hull loss. The field is dominant, the HUD appears only during play/pause, patrol bodies clear container roofs, cargo visibly transfers to the rover, and outcomes replace gameplay controls contextually. Hover feedback changes brightness/shadow rather than moving a touch target. Reduced motion removes decorative spinning, bobbing, trails and flashing while retaining actual driving and patrol movement.

The renderer retains static geometry batching, instanced water/rails, capped pixel ratio, fixed 60 Hz physics with interpolated rover/patrol positions, bounded catch-up, background pause, context failure UI and resource cleanup. The warmed diagnostic waits for at least 130 rendered frames before sampling motion.

At 1366×768, DPR 1, adaptive drawing buffer 1139×478, Chromium reported **ANGLE / Vulkan SwiftShader Device (Subzero)**, a software GPU. A warmed 4370.6 ms sample recorded 100 actual WebGL clear/render frames and 100 distinct rover poses: median **44.1 ms**, p95 **48.9 ms**, maximum **53.4 ms**, 99 intervals over 25 ms and 183 estimated missed 60 Hz intervals. This is about 23 drawn frames/s in that environment, not a 60 fps result. Concurrent agent/host work may affect timing. Physical hardware acceleration, display vsync, real phone performance and physical control feel remain unverified.

## Isolation and release

No dependencies, shared infrastructure, package manifests, lockfiles, root documents, schedules or deployment settings change. The existing Rapier/Three.js payload remains material: the production Rapier-containing entry is about 1.68 MB gzip and Vite retains its chunk-size advisory. No new dependency or external asset fetch is introduced.

Required final release gate: `npm.cmd run check` (strict types, zero-warning lint, metadata/import boundaries, all tests and production build), followed by `npm.cmd run visual -- tideline`, image inspection and `git diff --check`. Only the authorized review branch may be pushed; no main merge or deployment belongs to this review.
