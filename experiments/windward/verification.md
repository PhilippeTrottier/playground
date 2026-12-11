# Windward verification

Completed 2026-12-11. No dependencies or shared infrastructure changed.

## Behavior and structural design

The final repository gate passed strict TypeScript, zero-warning ESLint, metadata/assets/import/CSS validation, all **195 tests in 30 files**, and production compilation. Windward adds 17 meaningful cases, including parameterized complete scenarios: five winning designs, five unmodified failures, accurate gravity/wind moments and symmetry, reverse-gust risk, heavier eccentric collars, paused time, budget rejection, invalid actions/time, revision/reset, and stepping across a later failing gust. Full winning runs agree between one large production time step and 60 Hz stepping.

Known solutions (floors listed base first; all unspecified shifts are straight):

| Site | Structures | Lean | Cost / budget | Worst load, rounded |
| --- | --- | --- | ---: | ---: |
| First light | truss, open, open, open | none | 5 / 6 | 63% |
| Trade winds | five open | floor 1 left | 5 / 7 | 89% |
| Crosswind | truss, four open | floor 5 left | 6 / 9 | 93% |
| Headland | truss, truss, open, collar, open, open | none | 10 / 11 | 96% |
| Last beacon | collar, collar, truss, truss, open, open, open | none | 13 / 13 | 89% |

Design measures were affordable solutions, load reserve, escalation, and whether lean/reinforcement choices behave differently in one-way and reversing winds. The initial first site survived without editing; its gust was strengthened so construction matters immediately. The transparent forecast exposes the weakest floor before testing, keeping the tighter final site approachable through feedback rather than hidden randomness.

The optional production-rule sampler uses seed 751, 60,000 uniformly random piece/shift configurations per site, one continuous deterministic PRNG stream, and rejects over-budget configurations. Results:

| Site | Affordable samples | Safe samples | Safe / affordable | Lowest cost observed |
| --- | ---: | ---: | ---: | ---: |
| First light | 11,303 | 6,270 | 55.47% | 4 |
| Trade winds | 5,168 | 1,939 | 37.52% | 5 |
| Crosswind | 23,729 | 4,312 | 18.17% | 6 |
| Headland | 24,133 | 507 | 2.10% | 9 |
| Last beacon | 24,841 | 6 | 0.02% | 13 |

These are samples of construction space, not human completion rates or optimality proofs. The last site deliberately has a narrow design space, but a simple straight solution with 11% load reserve exists and is verified. The sampler and known recipes are evidence about the rules; they do not establish fun or human difficulty.

## Browser presentation and integration

`npm run visual -- windward` completed with no browser/runtime errors. Inspected desktop and mobile PNGs, accessibility snapshots, the hand-composed SVG gallery thumbnail, and focused initial/win/failure/GPU captures. Refinements included larger phone structure labels and floor targets, a smaller narrow-screen site heading, a live weakest-floor readout, explicit loading/error handling, and accessible wind direction/strength text. An empty Three.js brace-list addition found in the first capture was corrected before final verification.

The focused `verify-ui.ts` command passed in fresh headless Chromium contexts:

- 1366 × 768: primary interface bottom 753 px; construction, failure/revision, first win, seven-floor build and final win all fit. No horizontal overflow or out-of-viewport controls.
- 390 × 844: primary bottom 830.19 px; initial, seven-floor blueprint, and final win fit.
- 360 × 740: primary bottom 726.19 px; the same states fit.
- Tested piece/lean controls, budget/readout wiring, floor selection by buttons and 3D raycast, keyboard view controls, pause/resume, restart/revision, session beacon progression, context loss, and initial WebGL failure. The fallback is useful and visible.
- Pause reached the explicit paused state and produced identical canvas screenshots 150 ms apart. The timing diagnostic intentionally starts a fresh trial for this check: otherwise a locator could target a primary button just as its trial/outcome action changes.

The default captures request reduced motion; the desktop animation diagnostic requests normal motion. Phone support is viewport/touch emulation, not a physical-device claim. Unusually short windows and zoom retain natural page scrolling instead of clipping the controls.

## Animation diagnostic and limitations

A warmed-up seven-floor trial at 1366 × 768, device pixel ratio 1, drawing buffer 974 × 614, used headless Chromium with **ANGLE Vulkan SwiftShader Device (Subzero)** software rendering. One 121-frame sample lasted 4149.8 ms, with 242 WebGL clears (shadow plus scene), median render interval 33.0 ms, p95 43.7 ms, max 47.1 ms, 120 intervals above 25 ms, and 133 estimated missed 60 Hz intervals. Render completion stamps were collected after actual Three.js rendering; screenshots separated by 180 ms had different pixels.

The loop follows requestAnimationFrame with elapsed-time interpolation and no artificial frame cap. This software-GPU run was roughly 30 fps, **not a verified hardware 60 fps result**. It cannot establish physical display presentation or device vsync. The renderer caps pixel ratio and reduces shadow resolution under slow rendering. No desktop takeover was used.

WebGL is required. The physics are a simplified puzzle model; progress lasts for the current visit. Sound is intentionally absent. The existing shared Three.js/OrbitControls production chunk still emits Vite's size advisory; runtime dependencies remain locally bundled and isolated from non-3D experiment entry graphs.
