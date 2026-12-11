# Mosslight Pack

A seven-chamber, turn-based backpack dungeon. Three.js owns a lit cutaway room and the animation loop; ordinary TypeScript owns all combat, generation, inventory geometry, and progression. No additional dependency was added.

## Headless interface

`createGame(seed)` starts a reproducible route. `act(game, action)` returns the next immutable state, ignoring invalid actions. Actions include start, strike, guard, use a tonic/jar, move/rotate/discard a packed item, take a find at a grid position, and skip finds. `snapshot(game)` exposes the complete player-relevant state. `intent`, `equipment`, `canPlace`, and `firstFit` support inspection without graphics. The UI uses the same actions.

`simulate(seed, policy)` exercises a complete expedition and records a replayable action trace. Its careful, reckless, and collector policies use the current visible intent, gear, health, supplies, and revealed finds. They do not inspect unrevealed finds or future random values. Packing can discard replaced gear and move one item to make room. This limited planner and the combat heuristics are not optimal play.

## Verification

- `npm run test -- experiments/mosslight-pack/core.test.ts`
- `npm run check`
- `npm run visual -- mosslight-pack`
- `node --import tsx experiments/mosslight-pack/verify-ui.ts`

For balance summaries, import `measure(startSeed, count, policy)` from `simulate.ts`. It returns success, turn, health, and treasure statistics. See verification.md for the tested seeds and actual results.

The optional UI check uses an owned loopback production preview, a fresh isolated headless Chromium context, semantic controls, and the same trace from the production simulation. It verifies a complete win, a deliberate loss, direct drag packing, intermediate tap/keyboard transfers, restart/new route, viewport bounds, keyboard activation, full view, motion pause, context loss, and unsupported WebGL. It records actual default-framebuffer clears, changing canvas pixels, frame intervals, and generated PCM signals for core actions and mute, rather than counting animation callbacks or audio method calls alone. Its retained analyser window accommodates short sounds under software-rendering load; this is signal verification, not a listening review.

## Presentation and limits

Rendering follows requestAnimationFrame. Logical combat advances only on an action; interpolation and elapsed-time effects do not alter rules. A short action timeline shows strikes, enemy replies, jar travel, contact sparks, healing, and falling enemies. Combat inputs wait 620 ms for that exchange (120 ms with motion paused); restart cancels it immediately. Packing uses pointer capture and a single collision footprint, with animated transfers for the tap/keyboard alternative. Long frame deltas are clamped, hidden tabs skip rendering, and pause/reduced motion stop ambient drawing after a final still. After 60 animated frames averaging more than 25 ms, drawing resolution becomes 75% of 1× pixel density and the shadow map drops from 1024 to 512. This is a conservative one-way quality adjustment for the current visit.

Resources, animation frames, observers, context listeners, and visibility listeners are disposed, including after partial renderer initialization. Synthesized Web Audio voices start after activation, are bounded to 24 overlapping voices, stop on hide/mute/restart/unmount, and require no downloaded assets. The logical game remains usable without WebGL 2. There is no persistence, URL state, server, or remote asset. The default introductory route is seed 731; the ready and end screens offer a cryptographically generated new route. A seed fixes order, enemy health, and finds, but not every player strategy is guaranteed to win. Combat values and loot generation were preserved during this review because existing decision pressure held up on fresh-seed comparisons; see REVIEW.md.
