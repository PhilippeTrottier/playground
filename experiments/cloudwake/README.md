# Cloudwake

Approved backlog G15. A complete one-button Three.js glider voyage: 12 hoops, three hull hearts, optional edge sparks, a 32-second finish, repeatable courses, pause, and immediate retry.

The production state machine lives in `core.ts`. `act`, `tick`, `createGame`, and `snapshot` expose the same controls and state used by the UI. Flight runs at a fixed 120 Hz; the scene interpolates position at display refresh without React frame renders. Physics contains no Three.js/browser dependencies. The first course uses seed 731; new skies use a locally generated seed. No remote assets, storage, or extra dependencies.

```sh
npm run test -- experiments/cloudwake/core.test.ts
node --import tsx experiments/cloudwake/simulate.ts
npm run check
npm run visual -- cloudwake
node --import tsx experiments/cloudwake/verify-ui.ts
```

The simulation policies observe only visible next-hoop/spark altitude, current altitude, and velocity. They vary reaction interval and anticipation; they do not inspect future random choices. `core.test.ts` uses an independent seed range for complete route verification. The browser helper records viewport bounds and WebGL-rendered frame pacing; it is a focused diagnostic outside the ordinary gate.
