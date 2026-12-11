# Windward implementation notes

Approved backlog G07: a compact structural construction puzzle. Five coastal sites require four to seven floors and progressively more demanding, fully visible wind forecasts. Desktop and phone controls use the same production actions; selecting the tower by raycast is an optional shortcut.

## Headless rules

`core.ts` has no rendering or browser dependencies. `createGame(site)`, `act(game, action)`, `advance(game, seconds)`, `evaluate(floors, gust)`, `forecast(game)`, and `snapshot(game)` form the headless interface. Trial time can be advanced in one call; every crossed gust is checked. Paused and terminal states do not advance.

Floors are numbered from the base. Each floor's shift is -1, 0, or 1, representing -0.42, 0, or 0.42 units relative to its predecessor. A connection's bending moment is the signed sum of gravity moments from the mass above it and horizontal wind moments. The crown adds 0.7 mass. Wind moments use relative gust strength × 0.45 × exposed area × vertical lever arm. Absolute moment divided by the piece's strength is its utilization. A ratio above 1 fails. This is a deliberately transparent puzzle model, not a structural engineering simulation.

| Structure | Bolts | Mass | Exposed area | Strength |
| --- | ---: | ---: | ---: | ---: |
| Open frame | 1 | 1 | 0.65 | 4.8 |
| Cross truss | 2 | 1.4 | 0.75 | 11.5 |
| Stone collar | 3 | 3.4 | 0.35 | 21 |

A collar shelters the wind and handles bending, but its mass becomes costly on a leaning tower. A lean can save reinforcement in a one-way wind, while a reverse gust discourages extreme cantilevers. The live weakest-floor and selected-floor readouts expose these tradeoffs before a trial.

## Verification commands

- `npm run test -- experiments/windward/core.test.ts`
- `node --experimental-strip-types experiments/windward/simulate.ts`
- `npm run check`
- `npm run visual -- windward`
- `node --import tsx experiments/windward/verify-ui.ts`

The optional UI command uses an owned loopback preview and fresh headless Chromium contexts. It captures initial and outcome layouts, exercises construction/failure/revision/wins/pause and graphics errors, and briefly measures actual render completion with WebGL clears and changing screenshot pixels. Artifacts remain ignored under `.visual-checks/windward/`.

## Rendering and lifecycle

Direct Three.js with a capped pixel ratio, shared geometry/materials, a bounded 28 wind streaks, and 24 short-lived celebration sparks. Rendering runs on requestAnimationFrame; the elapsed-time rule model is independent of drawing. Tower shifts blend between positions, and sway/collapse are presentation only. The game updates React at about 8 Hz plus state transitions, while Three.js draws at display cadence. Hidden tabs stop simulation and rendering; resume deltas are bounded. Reduced motion removes sway, collapse, drifting streaks, and celebration particles. Pause freezes the game and ambient scene; view controls remain usable.

The experiment disposes its animation callback, controls, observer, event listeners, geometry, materials, shadow resources, and renderer, including renderer-creation failure and Strict Mode cleanup. Context loss offers reload rather than continuing an invisible trial. No audio, storage, networking, or new dependencies are used.
