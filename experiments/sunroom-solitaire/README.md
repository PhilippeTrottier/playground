# Sunroom solitaire

A complete Golf solitaire game on a composed Three.js card table. Seven columns of five face-up cards, one initial discard, sixteen stock draws; rank neighbors wrap A–K. No suit restriction, stock recycle, timer, or guaranteed-solvable shuffle. Undo includes finished deals. A bounded, six-card lookahead hint uses the visible tableau only.

`core.ts` owns shuffling, legal actions, status, immutable undo, chains, and hints. Rendering and optional sound do not affect the rules. `createGame(seed)`, `act(game, action)`, `legalColumns(game)`, and `snapshot(game)` form the headless interface.

```sh
npm run test -- experiments/sunroom-solitaire/core.test.ts
node --import tsx experiments/sunroom-solitaire/simulate.ts
npm run check
npm run visual -- sunroom-solitaire
node --import tsx experiments/sunroom-solitaire/verify-ui.ts
```

The scene renders at display refresh with elapsed-time card flights, capped resume deltas, bounded geometry and a 1.5 pixel-ratio cap. Reduced motion uses immediate card placement and a still table. Pause stops presentation and input. Native projected buttons provide the same actions as the production simulation and include the covered-card order in their accessible labels. No user input enters URLs or storage.

See verification.md for measured outcomes and rendering limits.
