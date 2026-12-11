# Verification — 2026-12-11

Creation baseline. The later [review](REVIEW.md) supersedes the presentation/audio statements below and records the current interaction checks and remaining limits.

## Production rules and balance

Ten focused tests cover seeded routes, exact inventory bounds/collisions/rotation, immutable moves, non-stacking equipment, focus, retaliation, finishing blows, offered-item validation, consumable use, armor, refuges, complete replayable wins, deliberate losses, restart, and 300 varied complete routes with valid inventory throughout. The repository gate also exercises every existing experiment and infrastructure test.

Before measuring, the useful balance questions were whether reading intent outperforms constant attacks, whether relic-first packing carries a survival cost, whether runs terminate promptly, and whether supplies/gear meaningfully compete for space. Production rules were used throughout. No combat numbers were changed in response to these runs.

Seeds 1–500, 500 complete routes per policy:

| Policy | Wins | Mean turns, all runs | Health on wins | Treasure on wins | Winning treasure range |
| --- | --- | --- | --- | --- | --- |
| Constant attacking, with emergency supplies and gear upgrades | 79 / 500 (15.8%) | 21.0 | 4.01 | 7.91 | 0–25 |
| Careful guarding, safe healing, gear upgrades | 319 / 500 (63.8%) | 28.2 | 8.38 | 26.96 | 0–50 |
| Same careful combat, but relic-first packing | 78 / 500 (15.6%) | 34.3 | 3.42 | 50.0 | 50 |

Fresh seeds 10001–10200, 200 routes per policy, without tuning between sets:

| Policy | Wins | Mean turns | Health on wins | Treasure on wins |
| --- | --- | --- | --- | --- |
| Constant attacking | 39 / 200 (19.5%) | 20.8 | 4.05 | 6.41 |
| Careful | 140 / 200 (70.0%) | 27.7 | 8.84 | 25.89 |
| Relic-first | 25 / 200 (12.5%) | 33.8 | 3.16 | 50.0 |

Across both sets, complete runs took 14–42 combat turns. The introductory route (731) was replayed from its recorded actions and completed through the actual DOM controls: 35 turns, 7 health, and 25 treasure. Holding Guard indefinitely loses as enemy pressure rises. The policy comparison uses only current visible intentions, health, available equipment/supplies, and revealed finds. It is not optimal play, a solvability proof for every seed, or evidence of human difficulty/fun. A failed policy run may have a better route through different choices. The compact packing planner is limited to replacing gear and moving one other item.

## Browser and presentation

The required repository visual command captured desktop (1440×1000) and touch-emulated phone (390×844) with reduced motion. Images and accessibility snapshots were inspected. The focused production-browser check additionally exercises 1366×768, 390×844, and 360×740 in ready, combat, find/placement, win, and loss states. It checks bounds with the page at its origin so browser auto-scroll cannot hide an overflow. The full primary interface remains above the fold; footer/About may scroll. No desktop takeover or personal browser profile was used.

The focused check drives the same action trace through semantic buttons and compares every resulting snapshot with the production rules. It covers inventory replacement/moving/rotation, collection, tonic and spark-jar use, keyboard Enter activation, visible strike motion, full victory, an intentional loss, retry/new route, reduced-motion defaults, frozen paused pixels, WebGL context loss, and usable combat with WebGL unavailable. The game has no sound to verify. Phone checks are emulation rather than physical-device tests.

## Animation diagnostic

The warmed-up production scene is checked for changing canvas pixels. A separate sample instruments real default-framebuffer WebGL clears rather than requestAnimationFrame callbacks alone. One post-refinement sample recorded 121 draws over 3.23 seconds at 1366×768, device pixel ratio 1, a 734×274 drawing buffer (automatic economy quality): median 26.6 ms, p95 29.1 ms, maximum 32.1 ms, 119 intervals above 25 ms, and an estimated 120 missed 60 Hz intervals. The earlier full-quality software-rendered sample had a 38.2 ms median; measured resolution/shadow adaptation improved it.

The renderer was **ANGLE / Vulkan / SwiftShader Device (Subzero)**, a software GPU. These results confirm displayed state changes and actual drawing, and disclose that this environment did not sustain 60 fps. They do not prove physical-display vsync, hardware-GPU performance, or a universal frame-rate guarantee. Rendering still follows the display-synchronized animation loop with elapsed-time motion; logical combat is independent of animation speed.

## Release scope

One new experiment folder and its approved G13 backlog completion are the only source changes. No dependencies, shared infrastructure, schedules, remote services, or persistent user data were changed. The production build retains the repository's existing large-chunk warning for Three.js and the pre-existing Rapier-dependent game.
