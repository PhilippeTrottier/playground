# Canyon span

A bridge construction game: connect numbered joints above or below the supplied road, choose timber or steel, then send a delivery truck across. Direct two-joint picking and native From/To controls perform the same construction action. The player can replace any bar, remove it for a full refund, undo, and revise immediately. There are no solution hints.

The central decisions are the load path (upper, lower, or combined), geometry and member length, and where to spend stronger material. Cost and strength reserve provide competing goals after a successful delivery. Best costs persist locally per survey; changing surveys starts a fresh design. The sound preference persists separately. Both records are namespaced and storage failure leaves the game usable.

## Contracts and replay

Eight route families produce a finite set of 120 shareable surveys, spanning 30 distinct joint geometries. Payload and budget also vary. Survey geometry changes span length, upper/lower height, missing joints, and whether building above or below the road is permitted. This is a calibrated contract catalogue, not an unbounded random-puzzle claim. A second play can explore another load path or reduce the material bill; later routes require longer or combined structures rather than the same assembly with another background.

`contracts.ts` contains budgets calibrated offline with full production crossings. `scenarios.ts` contains independent verification fixtures and is never imported by the game. `simulate.ts` compares upper, lower and combined public-grid policies, then greedily removes or downgrades members. Its search is intentionally limited: fixtures demonstrate feasible alternatives, not optimality or exhaustive solution counts. The final 81-position evaluator accepts or rejects every candidate, including candidates initially screened at 17 positions.

All 120 surveys have a legal winning fixture. The limited search found at least two distinct under-budget designs in 114 surveys; six have one retained fixture. The first survey has successful upper and lower constructions with different costs and reserves. Full timber and full steel versions of the standard two-level web produce zero affordable wins across the catalogue, for different strength/cost reasons. Bare decks fail every survey. These comparisons identify resource pressure and counter the blanket-build policies; they do not measure human difficulty or prove enjoyment.

## Structural model and presentation

`core.ts` owns deterministic actions, controlled time and the elastic solver. Axial bar stiffness and finite road bending stiffness distribute two axle loads between neighboring road joints. The endpoint supports are a pin and a vertical roller. Compression buckling strength decreases with squared member length; timber and steel have different stiffness, strength and price. Unused or dangling joints have negligible numerical regularization. Bars up to 4.8 m may connect any available pair except road chords and lines passing through a third joint. Crossing bars join only at their endpoints.

`presentation.ts` interpolates the same load frames and separately controls the visible fall. The first overloaded member splits at its actual location; road failure starts at its failed joint. Stress changes member color before failure, the deck separates and falls, the truck tips and drops, and the water impact expands into a ring. Rules expose a 2.2-second collapsing state so pause freezes the entire failure and revision cancels it cleanly. Reduced motion retains essential motion with a restrained fall and omits debris/decorative water motion. This remains a small-deformation game model, not real structural engineering or a dynamic fracture simulation. Displacement is amplified 3×.

`audio.ts` supplies selection, construction contact, removal, rejection, engine, strain creaks, fracture, deck collision, splash, revision and success sounds. It starts after user activation, limits voices and gain, and suspends on hidden pages. Pause silences the engine. Mute is visible, persists across surveys, and does not remove visual feedback. No external audio assets or services are used.

Rendering uses requestAnimationFrame with elapsed time, interpolated load frames, capped resume deltas and no per-frame React state updates. Terrain is instanced. Pixel ratio starts at at most 1.5 and adapts down to 0.8 during slow crossings. All GPU allocations, generated label textures, controls, observers, listeners and audio are disposed on unmount or failed initialization. WebGL absence and context loss present recovery UI. Full view uses fullscreen when available and an expanded fallback otherwise.

## Verification

Run `npm run test -- experiments/canyon-span/core.test.ts` for full survey crossings, alternative load paths, geometry restrictions, failures, supports, pause, refund, undo, reset, cancellation and timed sound/fall events. Run `node --experimental-strip-types experiments/canyon-span/simulate.ts [survey indices...]` to inspect the policy search. Both use production rules.

Run the full `npm run check`, then `npm run visual -- canyon-span`, inspect those screenshots, and run `node --import tsx experiments/canyon-span/verify-ui.ts` for focused production interaction checks. That script owns its dynamic loopback preview and fresh headless contexts, and closes both in finally blocks. It captures intermediate falling frames, actual changing pixels, construction picking, completed deliveries, sound-source signals, mute, pause, fullscreen, URL navigation, viewport bounds and GPU fallbacks. Screenshots are in ignored `.visual-checks/canyon-span/`; diagnostics print to stdout. Final review evidence and limits are recorded in `verification.md` and `REVIEW.md`.
