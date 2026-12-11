# Cargo-line improvement review

## Promise and decisions

Set a depot's routes, then watch every parcel travel to its lettered dock. Decide where fixed routes lead, which alternating direction goes first, and when a detour makes a merge safe. The second play can use different bay timing and cargo orders; later plays combine sorting, recirculation and multi-bay traffic. The generated contracts preserve recognizable geometry so players can build understanding while the necessary settings change.

The previous six shifts were a useful tutorial but insufficient replay content. The former renderer dropped delivered parcels before animating their final cell and relied on CSS transitions between logical endpoints. This revision retains explicit transport events and animates one-cell carriers with the Web Animations API, independently of the instant simulation. Dock intake finishes visibly; same-cell collisions leave both letters visible. Pause freezes current motion, revisions cancel it, and hidden pages stop motion/audio. Reduced motion uses stationary carriers and restrained fades.

## Replay evidence

`node --import tsx experiments/cargo-line/audit.ts` uses 512 fresh deterministic seeds starting at `0x9e3779b9`, incremented by 104729. All generated successfully. The sample has 128 contracts in each of four families and exhausts 16,384 switch configurations.

| Measure | Observed |
| --- | --- |
| Clear configurations per contract | 1–3 of 16, 32 or 48 |
| Essential junction decisions | 4–5 |
| Peak parcels sharing the floor | 3–10 |
| Reference completion | 18–64 beats |
| Distinct cargo-order patterns | 458 / 512 |
| Distinct alternating/static switch patterns | 27 |
| Priority-merge reference choice | 62 direct, 66 detour |

The direct/detour split checks that one route-length policy does not solve the generated timing family. Every candidate is evaluated beyond solvability: initial configuration, relevant visited switches, solution density, overlapping traffic, wrong-dock failures, bounded duration and collision alternatives for merge families. The tests separately reserve 128 seeds (`10000 + index * 7919`), check varied orders and switch types, and complete representative contracts through production session actions. Generation took about 2.4–5.2 seconds for the full 512-seed audit on this concurrently used machine; individual generation is normally a few milliseconds. These measurements do not prove human difficulty or fun.

## Experience verification

The full `npm run check` gate passes strict TypeScript, zero-warning lint, metadata/import isolation, 278 repository tests and production compilation. The cargo-line subset contains 21 focused tests. Focused tests cover complete lesson/contract runs, alternate routes, collisions, broken belts, wrong docks, bounded loops, pause/step/reset, validated URL restoration, retained dock carriers, reduced motion and named sound events.

Fresh headless Chromium contexts verify the production page at 1366×768, 1280×720, 390×844 and 360×780. The floor and primary controls fit, junction targets meet 44px, and no page-level horizontal overflow occurs. Tests exercise keyboard and touch junctions, real intermediate positions and dock travel, frozen pause, revision cancellation, win/jam outcomes, contract progression, reload/back, immersion exit, hidden-page pause and reduced motion. Screenshots were inspected. The review caught and fixed primary-hover contrast and obscured collision letters.

The audio probe observes the actual Web Audio graph and checks mechanical turn, loading, belt contact, switch, delivery and success frequencies plus the distinct failure oscillator. Mute suppresses new sound voices. A connected analyser confirms a nonzero signal, and hidden-page checks confirm silence. This verifies event wiring and signal production; speaker/headphone listening was not available.

A warmed-up native-motion sample records actual carrier positions plus rAF intervals, viewport, pixel ratio and browser version in the focused browser helper’s diagnostic output. Headless measurements are diagnostic only: concurrent work, the compositor and software/virtual graphics can affect them. They do not establish physical-display vsync or phone performance.

## Remaining weaknesses and scope

The four geometry families become familiar; this is varied dispatch planning, not an unrestricted floor generator or construction editor. Some contracts have alternate clear configurations. Long dispatches can take about 36 seconds at normal speed; Step supports quick inspection without forced waiting. Progress lasts for this visit; the URL preserves the contract seed, not edited arrows or traffic. Mobile checks use emulation, not a physical phone. Listening quality and physical-device performance still need owner review.

No shared infrastructure or dependency change is needed or proposed. All tracked changes remain inside `experiments/cargo-line/`.
