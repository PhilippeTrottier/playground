# Canyon span

A compact bridge-budget game with three handcrafted crossings. The player chooses timber, steel, or an empty member on a constrained grid, then sends a truck over the design. Paired trusses, a deforming road, a truck, canyon terrain, and a river are rendered in Three.js. Desktop and touch controls use the same actions; every canvas construction action has a native button equivalent.

## Rules and model

`core.ts` is independent of the browser. `createGame`, `act`, and `advance` cover the complete session. `evaluate` returns 81 reproducible static load frames for a crossing. There is no randomness or hidden player information. The UI presents the same trial and smoothly interpolates its deformations as the truck moves.

The model assembles an axial elastic stiffness matrix for the road chords and selected bars, with a finite bending stiffness for the road. A pin and a vertical roller support the endpoints. Two axles distribute the payload between neighboring road joints; a small road dead load is included. Timber and steel differ in stiffness, axial strength, compression buckling strength, and cost. Compression strength decreases with squared member length. A road bending limit and maximum sag also apply. A tiny diagonal regularizer makes unused and dangling nodes numerically harmless. This is a game abstraction with small-deformation assumptions, no dynamic impact or real material specification; it must not be used for bridge design. Visual displacement is amplified 3×.

Use `node --experimental-strip-types experiments/canyon-span/simulate.ts` for the small policy comparison, and `npm run test -- experiments/canyon-span/core.test.ts` for full scenario and edge-case regression. `scenarios.ts` holds reproducible legal solutions used only by verification tooling. No hints are obtained from hidden solver information during policy comparison; the compared designs use the public grid and materials.

The selected calibration targets were: bare/cheap designs fail; deliberate mixed designs win under budget; each later contract needs more deliberate reinforcement; brute-force all-steel construction exceeds budget. Every scenario is tested along the entire production crossing, not only at its midpoint. This comparison is evidence about four explicit policies on three fixed puzzles, not an estimate of human difficulty or proof of fun.

## Presentation and lifecycle

Rendering uses requestAnimationFrame, elapsed time, interpolated load frames, capped resume deltas, and no per-frame React updates. Terrain is instanced by geometry/material. Pixel ratio starts at at most 1.5 and adapts down to 0.8 if a representative crossing sustains slow frame intervals. Decorative river motion and collapse animation respect reduced motion. Pause freezes the truck and river; background tabs stop unnecessary rendering and simulation. All GPU allocations, controls, observers, media listeners, and context-loss listeners are disposed, including partial initialization.

After `npm run check`, use the repository workflow `npm run visual -- canyon-span`, inspect its screenshots, then run `node --import tsx experiments/canyon-span/verify-ui.ts` for a focused integration check. That script checks viewport bounds, complete crossings, revision, undo, pause, actual canvas selection, changing rendered pixels, WebGL calls, frame intervals, and GPU fallbacks. Artifacts stay in ignored `.visual-checks/canyon-span/`. Frame timing in a headless software GPU is diagnostic and cannot establish physical-device vsync.
