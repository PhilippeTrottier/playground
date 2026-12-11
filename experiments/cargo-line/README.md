# Cargo line

A conveyor routing game with six teaching shifts and generated dispatch contracts. All rules, presentation, sound, generation and verification stay inside this folder; no dependency was added.

The player sets amber junctions, chooses alternating-switch phases and uses route length to coordinate shared lanes. Production rules resolve beats immediately. Separate native animations carry parcels between cells, retain their final dock journey and show collisions. Local Web Audio synthesis supplies a quiet motor, switch contacts, loading thunks, cargo-specific delivery notes, a failure buzz and a clear-line chord. The floor, bay queues and contextual transport controls replace the former side dashboard. Mute, pause, revise, fullscreen and keyboard/touch controls are available without solution hints.

## Verification

From the repository root:

```sh
npm ci
npm run check
npm run visual -- cargo-line
node --import tsx experiments/cargo-line/verify-ui.ts
node --import tsx experiments/cargo-line/audit.ts
```

The browser helper creates a fresh context per viewport, owns a dynamically allocated loopback preview and disposes both in `finally`. Pass a hosting base such as `/playground/` if the build used it. Browser output goes to ignored `.visual-checks/cargo-line/`. Install Chromium with `npm run browser:install` when needed. The normal gate remains browser-free.

`core.ts` exposes the exact production actions and a fast `simulate`. `Game.transports` retains each beat's load, travel, dock and fault events independently of the surviving logical parcels. `motion.ts` builds native animation keyframes; `audio.ts` maps actual state transitions to sounds. `session.ts` handles lesson/contract progress, editing, validated URLs and back/forward restoration. A reload restores the selected lesson or contract with its original arrows.

`contracts.ts` builds dispatches through the production movement and collision rules, assigns cargo from resulting dock arrivals, then exhaustively evaluates every switch configuration. Acceptance requires a non-winning initial setup, two or more cargo types, at least four essential visited junctions, three parcels on the floor together, no more than one eighth winning configurations, and a clear route of at most 64 beats. Both merge families also need at least two losing collision configurations. Four layout families rotate between contracts; timing, source orders, switch behavior, phases and orientation vary within them. Uniqueness is not promised.

See [REVIEW.md](REVIEW.md) for design critique, measured replay evidence, browser findings and limitations.
