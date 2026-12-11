# Verification — 2026-12-11

## Production rules and challenge

Seven focused tests exercise the actual immutable game rules: reproducible Fisher–Yates shuffles (including zero and invalid seeds), one complete 52-card deck, rank adjacency and A–K wrap, illegal actions, exposed-card removal, exact undo, stock exhaustion, chain accounting, stock-independent hints, complete wins/losses, post-outcome undo, restart, and card conservation over 150 complete deals. The opening shuffle is seed 2, verified clear with a first-legal-card policy. Random deals are explicitly not guaranteed solvable.

`node --import tsx experiments/sunroom-solitaire/simulate.ts` compares two player-information policies. Both always play before drawing. “First” takes the leftmost legal card. “Lookahead” uses the shipped hint: six visible cards of lookahead, with a tiny tie-break toward shorter columns. Neither reads the hidden stock. Each policy plays seeds 1–300, then a separate 1001–1300 set; there is no seed-specific tuning or guarantee of optimal play.

| Policy | Seeds | Wins / 300 | Mean cleared / 35 | Min / median / max cleared | Mean actions | Longest chain |
| --- | --- | --- | --- | --- | --- | --- |
| First | 1–300 | 16 | 29.18 | 12 / 30 / 35 | 45.07 | 17 |
| Lookahead | 1–300 | 43 | 30.76 | 15 / 32 / 35 | 46.45 | 22 |
| First | 1001–1300 | 14 | 29.17 | 14 / 30 / 35 | 45.08 | 16 |
| Lookahead | 1001–1300 | 28 | 30.43 | 19 / 31 / 35 | 46.20 | 17 |

Planning improves these policies' outcomes, while full clears remain challenging. Partial clears are always visible and the finite deal takes at most 51 non-undo actions. No exact solver was used; these results do not establish solvability rates, optimal strategy, human difficulty, or fun.

## Presentation and integration

The repository's headless Playwright capture workflow and the experiment's isolated owned-preview script verify the production bundle. Initial, active, won, and stuck states fit without horizontal overflow at 1366×768, 390×844, and 360×740. Primary interface bottoms are respectively 744, 825, and 721 pixels. Footer/About may fall below the fold. Captures were inspected for readable ranks, card targets, initial instruction, outcome/restart visibility, and compact controls. The first pass's washed-out card faces were replaced with authored high-contrast print, and ranks were enlarged. The decorative table sides crop on narrow phones so the seven columns retain comfortable targets.

Checks cover Enter-to-play on a projected native card button, hint marking, stock draws, undo, complete seed-2 victory through production actions, a complete draw-first loss, post-win undo, replay, pause/resume, and sound toggling. Audio instrumentation confirms zero oscillator voices during muted complete play and exactly one after a user-enabled draw. Audible output was not assessed in headless Chromium. Accessible column labels include the exposed card and the ordered face-up cards behind it.

WebGL-2-unavailable and context-loss states show useful errors and keep the primary interface within bounds. All scene allocations, animation frames, observers, preference/context listeners, textures, materials, and geometries are disposed, including initialization failures; audio voices and context are cleaned up. No external assets, runtime fetches, added dependencies, or persistence are involved.

## Rendered motion

Rendering uses requestAnimationFrame, elapsed seconds, cubic interpolation, bounded resume deltas, and a 1.5 pixel-ratio cap. There are no frame-rate caps or per-frame React renders. Shadows are recalculated only for dirty or moving cards. Sustained slow rendering disables shadows and caps pixel ratio at 1. Reduced motion gives immediate card placement and a still scene; pause freezes actual rendered pixels and blocks card input.

The focused check warms the scene, verifies changing canvas pixels during a card flight, then records 151 actual default-framebuffer WebGL draws across 150 intervals. At 1366×768, device pixel ratio 1, and a 1284×456 backing buffer, the final warmed sample lasted 8,149.6 ms: median 52.6 ms, p95 64.4 ms, maximum 67.9 ms, 150 intervals over 25 ms, and 326 estimated missed 60-Hz slots. The available renderer is ANGLE/Vulkan **SwiftShader software graphics**, not hardware acceleration. Shadow fallback improves this environment's earlier 82–94.5 ms median, but it remains below 60 fps. The measured sample diagnoses actual rendered changes; it does not establish physical-device vsync, presentation pacing, or performance on a capable hardware GPU.

## Release checks

The final release gate is `npm run check`: strict TypeScript, zero-warning lint, metadata/assets/isolation validation of 25 experiments, all 272 repository tests in 39 files, and production compilation passed. Required visual captures use `npm run visual -- sunroom-solitaire`; integration uses `node --import tsx experiments/sunroom-solitaire/verify-ui.ts`; both passed and the captures were inspected. The SVG thumbnail was separately rendered and inspected in isolated headless Chromium. No desktop takeover or personal browser profile is used. Build output retains the repository's existing large-chunk advisory for shared Three.js and the existing physics experiment; no dependency changes were made.
