# Tideline recovery verification — 2026-12-11

## Production rules and route evidence

`npm run test -- experiments/tideline/core.test.ts` exercises the actual Rapier world and character controller. Nine tests cover ready/start/pause/resume, frozen simulation time, diagonal normalization, invalid inputs, solid containers and arena boundaries, boost duration/recharge, tide loss, complete three- and five-core extraction, deterministic replay, complete hull loss, and fresh retries. Thirty reserved shifts (9100–9129) also verify the safe route through real steering inputs. No test teleports the rover or substitutes a separate collision model.

`node --import tsx experiments/tideline/simulate.ts` reproduces the final comparison below. The route planner uses the visible fixed map, current rover/core positions and patrol geometry. It follows a one-unit navigation grid and uses the same normalized steering and boost inputs as the UI. Its threat response extrapolates the deterministic, visible patrol movement by 0.16 seconds. These are precise 60 Hz controllers, not estimates of human performance.

| Policy | Shifts | Extractions | Mean hull | Mean time | Mean score |
| --- | --- | --- | --- | --- | --- |
| Three cores, boost at threats | 100 | 100 | 2.39 | 10.32 s | 1112.27 |
| Five cores, boost at threats | 100 | 96 | 2.16 | 13.50 s | 1422.90 |
| Five cores, no boost | 100 | 72 | 1.38 | 13.92 s | 1038.72 |

All use reserved seeds 9100–9199. Means include failed runs, whose score is zero. Safe-route times span 9.68–10.68 seconds; full-route times span 11.95–14.38 seconds. A separate 60-shift tuning set (7000–7059) produced 60/57/36 extractions respectively. The optional right-side vertical patrol was added after the first version made the full route too safe. The 65-second tide allowance leaves room for human exploration and route correction. These results establish reachability, reproducibility and a risk/reward distinction; they do not prove human difficulty or fun.

## Headless UI and composition

`npm run visual -- tideline` captures reduced-motion desktop and phone first-use screens with the repository workflow. `node --import tsx experiments/tideline/verify-ui.ts` additionally checks real keyboard and touch-pointer steering, boost activation/recharge, pause with identical canvas pixels and frozen time, restart, a complete DOM-keyboard extraction, a real hull-loss outcome by parking in a patrol lane, new patrol phases, focus-loss pause, context interruption and unsupported WebGL. Console/runtime errors are checked. Screenshots and accessibility snapshots were inspected.

Primary root bottoms are 758 px at 1366×768, 837.19 px at 390×844 and 733.19 px at 360×740, with no horizontal overflow or essential controls outside the viewport. Ready, playing and paused states are checked at all three sizes; win and loss are checked on short desktop and phone. Small windows and enlarged text retain document scrolling. The phone uses a more overhead camera, visible direction pad and touch-specific hints. The dock label sits beside the rover. Phone tests emulate touch and viewport dimensions; physical touch feel and real-device performance remain unverified.

## Rendered motion and lifecycle

The simulation runs at 60 Hz. Rover and patrol positions interpolate between logical steps. Turns ease with elapsed time, the follow camera tracks interpolated positions, and rendering uses requestAnimationFrame without a frame cap. Resume deltas and catch-up work are bounded. Reduced motion removes decorative bobbing, spinning, trails, blinking and UI animations. Paused, settled outcome and reduced-motion ready scenes stop redundant GPU draws. Hidden tabs skip rendering, and visibility/focus loss pauses the mission.

The scene batches static boxes using vertex colors and uses instancing for rail posts and water marks. Pixel ratio is capped at 1.5; the first 100 active frames adapt to 0.85 if mean intervals exceed 27 ms. Scene resources, temporary merged geometry, observers, listeners, RAF, renderer, textures and the Rapier world are disposed, including WebGL initialization failure.

The final warmed-up animated scene has changing canvas pixels and actual WebGL clear calls across frames. At 1366×768, device ratio 1, adaptive buffer 1139×416, Chromium reported **ANGLE / Vulkan SwiftShader Device (Subzero)**, a software GPU. The 4173.4 ms sample rendered 121 frames: median interval **35.2 ms**, p95 **39.2 ms**, maximum **41.5 ms**; 120 intervals exceeded 25 ms, with 120 estimated missed 60 Hz intervals using per-interval rounding. This is approximately 29 rendered frames/s in that software environment. Batching reduces draw calls, but the larger final camera composition did not improve the software frame interval. This diagnostic does not establish physical-display presentation, hardware acceleration or 60 fps on a real device.

## Dependency and release gate

Rapier 0.21.0 is pinned as a runtime dependency. The official maintained browser/WebAssembly bindings and Apache-2.0 license were reviewed through the registry and [Rapier documentation](https://www.rapier.rs/docs/user_guides/javascript/getting_started_js/). Installation audit reported zero vulnerabilities. Its Apache notice is present in `dist/licenses.md`. The compatibility package bundles WebAssembly locally and adds roughly 1.68 MB gzip to this experiment's entry; it is isolated from other experiment entry graphs. This is a material first-load cost. No external executable CDN is used.

`npm run check` validates strict types, zero-warning lint, metadata/assets/import boundaries, all 237 tests across 35 files, and production compilation for 21 experiments. The large Rapier and shared Three.js chunks produce Vite size advisories. `git diff --check` and the scoped diff are reviewed before release. No shared infrastructure or schedules are changed.
