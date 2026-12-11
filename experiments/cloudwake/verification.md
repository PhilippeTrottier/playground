# Cloudwake verification — 2026-12-11

## Production rules

`npm run test -- experiments/cloudwake/core.test.ts` is also part of the full repository gate. Seven tests cover deterministic/bounded generation, exact hoop crossings, spark rewards, damage recovery, complete win/loss, pause, repeated launch rejection, fresh replay state, and controlled simulation time. Generation bounds are checked on 1,000 seeds; complete center and spark routes run through the production controls on 200 fresh seeds (400 complete voyages, seeds 4000–4199).

`node --import tsx experiments/cloudwake/simulate.ts` compared 200 reproducible skies (1000–1199) per policy. Policies observe the next hoop/spark, current height, and current velocity. They use no future-course information or privileged actions.

| Policy | Input interval | Landfalls | Mean score | Mean hearts | Mean sparks |
| --- | --- | --- | --- | --- | --- |
| Anticipate center | 0.1 s | 200 / 200 | 1500 | 3 | 0 |
| Anticipate spark | 0.1 s | 200 / 200 | 2100 | 3 | 12 |
| React to height without velocity anticipation | 0.3 s | 187 / 200 | 1436 | 1.915 | 3.23 |
| Anticipate center, slower input | 0.4 s | 200 / 200 | 1541.5 | 3 | 0.83 |
| Anticipate spark, slower input | 0.4 s | 88 / 200 | 1128.5 | 0.705 | 6.23 |
| Never lift / always lift | 0.1 s | 0 / 200 each | 0 | 0 | 0 |

Complete flights take 31.225 simulated seconds. Unbroken lift loses in 4.417 s; no lift loses in 4.858 s. The center is deliberately forgiving, while the optional edge rewards punish large delayed corrections. These controllers establish reachability and a measurable risk/reward distinction, not human difficulty or fun. Generated-course solvability is tested over these seeds rather than claimed as a formal exhaustive proof.

## Headless UI and composition

`npm run visual -- cloudwake` captures reduced-motion desktop and phone first-use screens. The images and accessibility snapshots were inspected. `node --import tsx experiments/cloudwake/verify-ui.ts` additionally verifies keyboard/pointer holds, exact frozen canvas pixels while paused, restart, user-enabled/muted sound, a no-input loss, a complete 12-clean-hoop/3-heart victory through DOM keyboard input, a new course, focus-loss pause, interrupted WebGL, and unsupported WebGL.

The primary UI stays inside the viewport with no horizontal overflow at 1366×768, 390×844, and 360×740. Primary root bottoms are 763, 838.19, and 734.19 px respectively. Ready, paused, and relaunched states are checked at each size; loss and victory are additionally checked at short desktop and phone sizes. The footer/About can scroll below. Phone tests are touch-viewport emulation, not a physical device test.

Visual refinement made the hoop trim thin enough to retain saturated course colors, kept the sun warm through fog, and gave held-climb feedback constant light text against dark backgrounds. Focus moves to the enabled climb control after launch. The diagnostic uses an ordinary pointer click for newly entering absolute cards because Playwright's automatic scroll-into-view could itself scroll the document; direct pointer activation preserves scrollY=0.

## Rendered motion

The scene uses requestAnimationFrame, 120 Hz deterministic physics with interpolated visual positions, bounded catch-up, elapsed-time animation, automatic focus/tab pause, and reduced decorative motion. Repeated clouds, islands, trees, ocean marks, and trails use instancing. Pixel ratio is capped at 1.5 and reduces to 1 or 0.8 when the first 120 active frames average over 26 ms. No frame-rate cap is imposed.

The final warmed-up representative flight sample records actual WebGL clear calls, not just RAF callbacks; two separated canvas captures also have different pixels. At 1366×768, requested device ratio 1, adaptive drawing buffer 1047×396 (0.8×), Chromium reported **ANGLE / Vulkan SwiftShader Device (Subzero)**, a software GPU. Over 2963 ms it rendered 121 frames: median interval **24.4 ms**, p95 **27.7 ms**, maximum **29.5 ms**, with 37 intervals over 25 ms and 41 estimated missed 60 Hz intervals using per-interval rounding. The earlier 1× buffer measured 29.6 ms median / 33.8 ms p95; reduced resolution improved this software diagnostic.

This is roughly 41 frames/s in that software environment. It verifies animated pixels and records rendering cadence; it does not establish physical-display presentation, hardware acceleration, or 60 fps on a real device. Audible output and physical touch/control feel remain unverified; event wiring, sound opt-in/muting, and visual feedback were checked.

## Release gate

`npm run check` runs strict types, zero-warning lint, metadata/assets/import boundaries, all repository tests, and production compilation. The integrated collection has 18 experiments and 211 tests across 32 test files. No dependency or shared-infrastructure changes are needed. The existing large Three.js chunk notice remains a build advisory.
