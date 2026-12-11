# Cloudwake improvement review

## Owner feedback addressed

The original broad random walk could stay close to one altitude, and successful center-policy tests were treated as good balance. The revised course has 18 hoops in climb/dive/reversal phrases, variable spacing, forward acceleration, narrower later openings, and moving final hoops. Every evaluated seed requires substantial vertical travel. A fixed pulse or a controller holding altitude seven loses every sampled sky. The test controller can still clear the route by reading the next visible hoop and anticipating vertical velocity; that establishes reachability, not human enjoyment.

Optional edge sparks and clean-chain scoring create a choice between hull margin and score. Fast edge chasing earns more, but loses hull and occasionally the flight; slower edge chasing usually fails. A fresh sky changes the route, timing, spark sides, and sway phases. Repeating a sky supports learning its reversals and choosing which bonuses to attempt. Collecting every spark is deliberately optional and is not guaranteed for every route.

Sound now starts after a launch/enable gesture. A soft engine and air loop responds to lift, with rate-limited control cues and distinct clean passage, spark, strike, restart, win, and loss sounds. Mute, pause, hidden-tab state, outcomes, and disposal stop the loop sources. Browser instrumentation checks actual WebAudio calls from game events, including rapid mute toggles; listening quality remains unverified.

The playfield contains the compact HUD. Fullscreen and a usable expanded fallback retain controls and exit. Copy states controls, rules, and outcomes. Impact particles stay at the impact location, the glider remains visible after a strike, cloud layers show flight limits, and the collision margin matches the hull/fin height. A first opaque cloud treatment was rejected during visual review because it obscured the route. Soft layers and a limited number of distant hoops retain legibility. Paused, reduced-motion ready, and settled outcome scenes avoid repeated unchanged WebGL draws.

## Remaining limits

This remains a one-axis arcade flight game; the depth comes from timing, reversals, and optional score risk. Policy comparisons and complete runs expose obvious balance failures but cannot establish human fun. Physical touch, audible quality, and hardware rendering smoothness still need owner judgment. Headless SwiftShader is below 60 fps in this environment, which may also be affected by concurrent review work. The renderer caps pixel ratio, adapts resolution, instances repeated props, and limits distant hoop geometry; no universal frame-rate claim is made.

## Shared infrastructure / dependency proposals

None. Existing dependencies suffice. All tracked changes are inside `experiments/cloudwake/` on `review/cloudwake`; no shared documents, infrastructure, dependency manifests, or other experiments were changed.
