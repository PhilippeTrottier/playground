# Cloudwake

A one-button Three.js glider slalom. Hold to climb and release to descend through 18 seeded hoops. Broad opening turns give way to faster, narrower switchbacks and moving final hoops. Optional edge sparks trade margin for score; clean passages grow a scoring chain. Three hull hearts, pause, same-course retry, new skies, and fullscreen/expanded view support practice and replay.

## Experience intent

The promise is sustained piloting through a readable sky route, with continuous travel and quick control response. Decisions are when to reverse vertical motion and whether to risk an edge spark while preserving hull and a clean chain. A new sky changes vertical phrases, distances, spark sides, and moving-hoop phases. Repeat runs support learning a route and improving the score. The three sections develop demand within each roughly 37-second flight.

The previous random walk allowed a nearly level route with wide openings; a center controller cleared every sampled sky without meaningful pressure. Review now includes level-holding, a fixed pulse, delayed correction, and slower edge chase. A perfect anticipatory controller still establishes reachability, but success alone is not used as evidence of balance. See `verification.md` for outcomes and limits.

## Implementation and checks

`core.ts` owns seeded generation and deterministic 120 Hz rules; `App.tsx` and simulations use the same `act`/`tick` inputs. `scene.ts` interpolates travel at display refresh and anchors impact/collection particles in world space. `audio.ts` synthesizes a quiet engine/air loop, lift/release cues, passage, spark, collision, restart, and outcome sounds. No AudioContext is created before user activation. Loop sources stop on pause, outcome, hide, mute, and unmount. All resources remain experiment-local with existing dependencies.

```sh
npm run test -- experiments/cloudwake/core.test.ts
node --import tsx experiments/cloudwake/simulate.ts
npm run check
npm run visual -- cloudwake
node --import tsx experiments/cloudwake/verify-ui.ts
```

The policies use only visible next-hoop geometry, current altitude, velocity, and elapsed flight time. Tuning uses seeds 1000–1199; regression tests reserve 4000–4199. The focused browser check uses its own dynamic loopback preview, fresh headless contexts, real keyboard/pointer input, WebAudio instrumentation, rendered intermediate positions/pixels, and actual WebGL rendering intervals. It does not establish human fun, physical touch feel, audible quality, or hardware vsync.
