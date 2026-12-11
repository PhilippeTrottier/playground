# Verification — 2026-12-11

## Rules and campaign balance

The production interface is `createGame`, `act`, `emergencyRescue`, and `snapshot`; simulation does not wait for render time. Ten focused tests exercise deterministic maps, guaranteed starter veins, drilling and banking, exact shortest-path return costs, full holds, drill locks, upgrade transactions and limits, cooling, overheating, fuel loss, three-rescue defeat, pause/restart, relic capacity, recovery after a dropped relic, and complete campaigns.

Three public-survey policies ran on seeds 1000–1039 (40 each), followed by fresh seeds 9000–9019 (20 each). All 180 campaigns recovered the sun with no rescues. Policies see the same full-mine survey as the player and use only production actions. Copper positions vary by seed except for deliberately guaranteed starter veins. Rewards become known when inspecting the survey; there are no hidden post-action reward rolls.

| Policy | Upgrade plan | Decisions, initial / fresh | Trips, initial / fresh | Mean banked earnings, initial / fresh |
| --- | --- | --- | --- | --- |
| Cautious | Hold I, drill I, tank I, drill II | 66–110 / 67–101 | 5–6 / 5–6 | 288.2 / 279.2 |
| Direct | Drill I, tank I, drill II | 66–161 / 68–105 | 4–8 / 5–7 | 268.6 / 261.8 |
| Greedy | Drill I, drill II; tank if needed | 67–116 / 61–110 | 4–7 / 4–6 | 276.7 / 256.6 |

Initial/fresh earnings ranges were 210–376 / 214–366 for cautious, 190–348 / 196–332 for direct, and 214–358 / 172–324 for greedy. Earnings include ore sold before spending on upgrades. Decisions include moves, cooling, upgrades, and auto-return; returning covers several tunnel cells in one decision. These policies plan routes and cooling carefully. Their success shows finite, reproducible campaigns and a viable economy across the sampled seeds; it does not establish novice difficulty or fun. The hold upgrade reduces trips, while a leaner rig can finish with less total mining. No finite sample proves every possible mine or policy succeeds.

Reproduce:

```sh
node --import tsx experiments/ember-depths/simulate.ts 1000 40
node --import tsx experiments/ember-depths/simulate.ts 9000 20
```

## UI and viewport review

`npm run visual -- ember-depths` captured the production page with the repository workflow. `node --import tsx experiments/ember-depths/verify-ui.ts` used fresh headless Chromium contexts and semantic controls. Screenshots were inspected for initial composition, deep survey, outcomes, and unsupported graphics. Refinements improved exposure and ore shapes, surface framing, intro contrast, ship visibility, touch target sizes, and the completed mission label.

| Viewport | Primary interface bottom | States checked |
| --- | --- | --- |
| 1366 × 768 | 763 px | Ready, mining, paused, complete win, restart |
| 390 × 844 | 840 px | Ready, mining, deep survey, paused, loss, restart, GPU failure |
| 360 × 740 | 736 px | Ready, paused, loss, restart |

No horizontal overflow was found. The desktop UI replayed the full seed-427 production action trace, including purchases, and recovered the relic in six trips with three hull remaining. Targeted checks also verified direction-pad input, keyboard input, cooling, banking, view reset, pause/resume, rescue/loss, and restart. Reduced-motion captures stayed pixel-still; normal-motion captures changed during movement and idle drill animation, then froze after pausing. Disabling WebGL 2 produced a useful explanation and disabled gameplay, with no partially attached canvas. A graphics-failure guard also blocks keyboard and canvas actions after an interrupted context. No unexpected console or runtime errors occurred. Mobile results are viewport/touch emulation, not physical-device tests.

## Rendering measurement

The scene uses a display-synchronized animation loop, elapsed-time interpolation, instanced terrain and ore, capped pixel ratio, bounded resume deltas, and adaptive drawing-buffer reduction. It skips drawing unchanged paused/reduced-motion scenes and hidden documents. Geometry, materials, instance buffers, renderer, observer, and listeners are disposed on teardown, including partial failures.

After a 4.5-second warm-up, the headless animated check recorded actual default-framebuffer WebGL clears and compared rendered screenshot pixels. At viewport 1366 × 768, nominal DPR 1, the adaptive buffer settled at 759 × 420 for a 1013 × 560 canvas (effective DPR 0.75). Renderer: **ANGLE Vulkan SwiftShader (Subzero), software GPU**.

- Sample: 174 rendered frames over 4891.3 ms, approximately 35.6 fps.
- Frame intervals: median 28.1 ms, p95 30.1 ms, maximum 38.2 ms.
- 173 intervals exceeded 25 ms; the per-interval rounded 60-Hz missed-frame estimate was 173.

An initial full-resolution diagnostic measured approximately 24 fps. Adaptive resolution improved this software-renderer result, but it did **not** reach 60 fps here. Screenshots add measurement overhead. Clears plus changed pixels establish rendering activity; this does not measure physical display presentation, hardware acceleration, mobile thermals, or actual vsync. Capable hardware remains unmeasured; no universal frame-rate claim is made.

## Repository gate

`npm run check` passes strict TypeScript, zero-warning ESLint, metadata/asset/isolation validation for 20 experiments, all 228 tests in 34 files, and the production build. `git diff --check` passes. No dependencies or shared infrastructure changed. The existing Three.js chunk-size notice remains a non-failing build advisory.
