# Lantern Keep

A bounded six-wave tower-defense game on a floating lantern garden. Approved backlog G12. Direct Three.js supplies the battlefield, orbit camera, selectable pads, distinct tower geometry, spirits, range circles, health bars, and attack effects. The navy, jade, coral, lilac, and warm gold palette belongs to this game.

## Rules and headless interface

`core.ts` has no browser or rendering dependencies. `createGame()` resets the authored campaign; `act(game, action)` submits the exact build/upgrade/sell/launch/pause actions used by the UI; `tick(game)` advances one 1/30-second simulation step; `runWave(game)` resolves a whole wave immediately; `snapshot(game)` returns a compact inspectable state. There is no hidden random generation or seed-dependent difficulty.

Enemies advance along a piecewise-linear route. Towers target the leading living spirit in range; stable ID ordering resolves ties. Damage, per-hit armor, slow duration, splash distance, cooldowns, kills, income, leaks, bonuses, and campaign transitions all live in the production simulation. The six-wave game is finite, with ten beacon lights and no forced waiting between waves.

The scene uses requestAnimationFrame and interpolates previous/current enemy distances between logical steps. Frame deltas and catch-up work are bounded. Hidden tabs stop advancing, pause freezes combat and ambient motion, and reduced motion removes ambient movement and celebratory animation. React receives throttled state snapshots rather than a rerender per animation frame. Repeated path and garden meshes are instanced; fireflies use one point draw. Device pixel ratio is capped at 1.5, with smaller buffers and optional shadow removal if sustained frame intervals exceed the quality budget. Scene objects, instance buffers, materials, textures, renderer, controls, observers, audio, and listeners have explicit cleanup.

## Verification commands

```sh
npm run test -- experiments/lantern-keep/core.test.ts
node --import tsx experiments/lantern-keep/simulate.ts
npm run check
npm run visual -- lantern-keep
node --import tsx experiments/lantern-keep/verify-ui.ts
```

The simulation compares fixed purchase queues using only visible costs, sites, and waves. It also exhausts the 224 affordable distinct-site opening pairs. These policies are reproducible examples, not optimal bots or statistical estimates of human difficulty. The UI helper uses a fresh headless Playwright context and an owned loopback production preview. It checks viewport bounds, a complete six-wave win, a no-build loss, restart, pause, sound controls, and GPU failure states. Screenshots stay under ignored `.visual-checks/lantern-keep/`; raw animation metrics are printed to the console.

See `verification.md` for the creation-run evidence and practical limits.
