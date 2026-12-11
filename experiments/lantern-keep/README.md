# Lantern Keep

A bounded six-wave tower-defense game on a floating lantern garden. Approved backlog G12. Direct Three.js supplies the battlefield, orbit camera, selectable pads, distinct tower geometry, spirits, range circles, health bars, and attack effects. The navy, jade, coral, lilac, and warm gold palette belongs to this game.

Choose Garden watch (110 starting light) or Midnight watch (90 light, 25% tougher spirits) before building. Each lantern can target the first spirit to the beacon or the one with the most remaining health; priorities can change during combat or pause. The build shop becomes a compact inspector when a site is occupied or a wave is active. Fullscreen keeps the HUD and essential controls; unsupported fullscreen uses an expanded layout with an Exit button and Escape.

## Rules and headless interface

`core.ts` has no browser or rendering dependencies. `createGame(watch?)` resets the authored campaign; `act(game, action)` submits the exact build/upgrade/sell/target/launch/pause actions used by the UI; `tick(game)` advances one 1/30-second simulation step and returns combat events; `runWave(game)` resolves a whole wave immediately; `snapshot(game)` returns a compact inspectable state. There is no hidden random generation or seed-dependent difficulty.

Enemies advance along a piecewise-linear route. Towers target the leading living spirit in range; stable ID ordering resolves ties. Damage, per-hit armor, slow duration, splash distance, cooldowns, kills, income, leaks, bonuses, and campaign transitions all live in the production simulation. The six-wave game is finite, with ten beacon lights and no forced waiting between waves.

The scene uses requestAnimationFrame and interpolates previous/current enemy distances between logical steps. Frame deltas and catch-up work are bounded. Hidden tabs stop advancing, pause freezes combat and ambient motion, and reduced motion removes ambient movement and celebratory animation. React receives throttled state snapshots rather than a rerender per animation frame. Repeated path and garden meshes are instanced; spirit bodies and paired eyes use baked shared geometry, impact motes are instanced, and fireflies use one point draw. Device pixel ratio is capped at 1.5, with smaller buffers and optional shadow removal if sustained frame intervals exceed the quality budget. Scene objects, instance buffers, materials, textures, renderer, controls, observers, audio, and listeners have explicit cleanup.

Rules resolve hits immediately. Presentation consumes immutable impact records: a 140 ms projectile arc arrives before the health change, contact ring, and 420 ms spirit dissolve. The last attack survives a wave transition; restart clears every presentation event. Pause retains the current interpolation and effect clocks. Restrained rings replace scattered motes under reduced motion.

`feedback.ts` owns the independently tested flight curve and sound vocabulary. User-enabled Web Audio distinguishes firing, contact, defeat, leaks, construction, upgrades, sale, targeting, pause/resume, speed, reset, wave clear, and final outcomes. A master gain/compressor, 18-voice cap, variation, and combat rate limits contain busy waves. Pause and hidden tabs stop pending voices; mute closes the context. There is no music or background loop.

## Verification commands

```sh
npm run test -- experiments/lantern-keep/core.test.ts
node --import tsx experiments/lantern-keep/simulate.ts
npm run check
npm run visual -- lantern-keep
node --import tsx experiments/lantern-keep/verify-ui.ts
```

The simulation compares fixed purchase queues using only visible costs, sites, and waves. It exhausts the 224 affordable Garden opening pairs and compares 27 Midnight compositions. These policies are reproducible examples, not optimal bots or statistical estimates of human difficulty. The UI helper uses fresh headless Playwright contexts and an owned dynamic loopback production preview. It checks viewport bounds, complete victory/loss, restart, upgrade/sale, pause, target priority, fullscreen, real audio events and waveforms, speed/mute, intermediate projectiles/impacts, and GPU failure states. Screenshots stay under ignored `.visual-checks/lantern-keep/`; raw animation metrics are printed to the console.

See `verification.md` for the creation-run evidence and practical limits.
