# Windward

Construct a beacon, put its lantern in the site's berth, then watch the announced weather bend or break the structure. The central decisions are where to lean, where to spend the bolt budget, and when a heavy collar is worth its weight. Five coasts have different height, berth, crown payload, lower-floor shelter, and wind direction sequences. Each also has a different palette and surrounding architecture.

The build UI shows the constraints and current blueprint, not a predicted solution or weakest-floor hint. Testing reveals consequences at the failed connection. Revision restores the blueprint. New weather creates a reproducible URL brief; retries keep the same conditions. Progress is visit-local; only the sound preference persists.

## Rules and presentation

`core.ts` exposes `createGame(site, seed)`, `siteFor(game)`, `act`, `advance`, `evaluate`, `forecast`, and `snapshot`. Rules have no browser dependencies. Each connection carries signed gravity and wind moments from the structure above. A floor's shift is -1, 0, or 1, in 0.42-unit steps. Wind moment uses relative gust strength × 0.45 × exposed area × shelter exposure × height above the connection. The lens adds the site's crown payload. Absolute moment divided by structural strength must remain at or below one. A trial must also fit the bolt budget and place the crown within 0.1 units of the berth. This is a puzzle model, not engineering software.

| Material | Bolts | Mass | Area | Strength |
| --- | ---: | ---: | ---: | ---: |
| Open frame | 1 | 1 | 0.65 | 4.8 |
| Cross truss | 2 | 1.4 | 0.75 | 11.5 |
| Stone collar | 3 | 3.4 | 0.35 | 21 |

`motion.ts` calculates the actual rendered bay poses from the trial clock. Gusts ramp up and down. At fracture, the upper section pivots from the failed joint, falls under gravity, and lands; the crown follows its top deck's world transform. Lower bays remain intact when failure is higher up. Debris, a short fracture ring, wind streaks, and outcome light are presentation effects. Reduced motion retains a shorter, restrained fall. Pause freezes both trial time and scene time. Revision cancels the old sequence.

`audio.ts` synthesizes material contact, lean adjustment, launch, continuous gust wind, fracture, landing impact, and beacon chords. AudioContext creation requires an interaction. Mute gates the master output; pause, hidden state, graphics failure, navigation, and unmount suspend or dispose sound. Sources, voices, filters, controls, observers, GPU resources, and animation callbacks are cleaned up.

The direct Three.js renderer shares geometry and materials, caps pixel ratio at 1.5, and lowers buffer/shadow resolution after a sustained slow sample. It uses requestAnimationFrame with bounded elapsed time. Simulation and React notifications are separate from display cadence. Fullscreen has an expanded-view fallback and Escape exit.

## Replay study

`explore.ts` exhaustively enumerates affordable, berth-aligned designs. Default-brief results:

| Coast | Candidate designs | Surviving designs | Material layouts | Lean silhouettes | Lowest cost |
| --- | ---: | ---: | ---: | ---: | ---: |
| Sandbar | 285 | 148 | 15 | 19 | 4 / 6 |
| Copper stack | 1,530 | 1,059 | 51 | 30 | 5 / 8 |
| Twin harbors | 4,320 | 795 | 41 | 45 | 6 / 9 |
| Rose cliffs | 54,810 | 2,550 | 81 | 126 | 9 / 12 |
| Polar reach | 438,102 | 103 | 13 | 53 | 14 / 15 |

The first two coasts permit cheap expressive lean solutions. Reversing winds and payloads make later material placement consequential. Polar reach has 53 viable silhouettes rather than one prescribed assembly, but only 0.024% of affordable aligned designs survive. This is a difficult final brief, not evidence of human completion rate. No solution is shown in the game.

Weather seeds 37 and 811 change Polar reach's surviving design counts to 510 and 773, material layouts to 47 and 63, and minimum costs to 13 and 12. Direction reversal mirrors the berth, while pressure, shelter, and lens mass alter load tradeoffs. These are measured changes in feasible construction space. Core tests complete five distinct designs across 72 held-out seeds per coast (360 generated trials), plus the default briefs. The bounded generator and witnesses provide solvability evidence; neither counts nor automation prove enjoyment. A second play can optimize bolts or use a different silhouette; later plays can take fresh weather to different coasts. There is no endless progression claim.

## Verification

- `npm.cmd ci`
- `npm.cmd run test -- experiments/windward/core.test.ts`
- `node --import tsx experiments/windward/explore.ts [weather seed]`
- `node --experimental-strip-types experiments/windward/simulate.ts`
- `npm.cmd run check`
- `npm.cmd run visual -- windward`
- `node --import tsx experiments/windward/verify-ui.ts`

The focused browser check owns a dynamic loopback preview and fresh headless contexts. It checks visible intermediate poses, changing rendered pixels, actual master-bus audio signals during actions/outcomes, mute silence, pause, complete trials, history restoration, immersion, device layouts, and graphics errors. It is separate from the normal build gate. Artifacts are ignored under `.visual-checks/windward/`. See `verification.md` and `REVIEW.md` for observed evidence and limits.

For a focused rerun of controlled-time motion, raycasting, keyboard view controls, higher-floor fracture, and graphics fallbacks, append `--motion-only` to the browser command. Controlled time holds the scene at exact fracture/fall poses during screenshot readback; the normal pass separately measures real-time rendering and audio output.
