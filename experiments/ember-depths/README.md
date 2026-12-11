# Ember depths

A finite mining expedition for desktop and touch. A Three.js cutaway makes excavated tunnels, ore, strata, and the rig spatial, while deterministic local TypeScript owns every resource rule. There are no realtime resource drains or external assets/dependencies.

`core.ts` exposes `createGame(seed)`, `act(game, action)`, `emergencyRescue(game)`, `snapshot(game)`, `returnRoute(game)`, and `returnDistance(game)`. The UI uses these exact rules on a pending copy and commits it after the visible action, so cargo banks after arrival and unloading. `presentation.ts` supplies a tested timeline through the real tunnel route; `scene.ts` renders that timeline, material impacts and cargo transfer at display refresh. `audio.ts` supplies bounded Web Audio voices activated by a user gesture. Rendering never determines resource rules.

Commands from the repository root:

```sh
npm run test -- experiments/ember-depths/core.test.ts
npm run test -- experiments/ember-depths/presentation.test.ts
node --import tsx experiments/ember-depths/simulate.ts
npm run check
npm run visual -- ember-depths
node --import tsx experiments/ember-depths/verify-ui.ts
```

Run `visual` before `verify-ui.ts` to create the ignored capture directory. The optional simulation accepts a first seed and sample count, for example `node --import tsx experiments/ember-depths/simulate.ts 9000 20`. It uses visible survey information and the public production action interface, comparing a hold-first conservative plan, drill/tank progression, and a cargo-filling drill-first plan. It does not claim to model human skill or establish fun. See verification.md for the original balance evidence and REVIEW.md for the current presentation review and limits.
