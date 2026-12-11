# Windward verification

Reviewed 2026-12-11 in the isolated `review/windward` checkout. No dependency, manifest, shared-code, or root-document changes.

## Rules and replay

The focused suite has 19 cases, including five complete nontrivial winning designs, 360 generated complete trials using 72 held-out seeds per coast, wind/gravity symmetry, crown weight, shelter, berth and budget rejection, later-gust failure under large and small time steps, pause, revision, reset, invalid input, and locked construction during trials. Motion cases inspect intermediate bends, continuity at fracture, progressive rotation and descent, grounded landing, intact lower floors, reduced motion, and clean revision.

The exhaustive construction study is reproducible with `node --import tsx experiments/windward/explore.ts [seed]`. Default briefs have 148, 1,059, 795, 2,550, and 103 surviving affordable, berth-aligned constructions respectively, covering 19, 30, 45, 126, and 53 lean silhouettes. The last coast requires at least 14 of 15 bolts, while seeds 37 and 811 permit 13 and 12 respectively and materially change feasible material layouts. Details and limits are in README.md. Counts describe the rule space; they do not establish human enjoyment or completion rates.

## Browser observations

The focused browser command passed a full normal-motion review in fresh headless Chromium contexts with owned dynamic loopback previews. It checked all five coasts, seven-floor construction, and complete final-site wins at 1366×768, 390×844, and 360×740. Primary-interface bottoms were 755, 829.19, and 725.19 px respectively, with no horizontal overflow or out-of-view visible controls. The fullscreen layout fit at 768 px. Sound mute, pause/resume, URL history, new weather, and WebGL context-loss recovery passed.

Actual rendered crown positions were sampled during bending and after fracture. A representative failure progressed from (0.553, 4.394) to (4.424, 0.942), then settled near (4.540, 0.938). More than 50 distinct displayed poses were sampled across the sequence. Canvas captures were inspected, including intermediate and grounded states; software readback latency motivated additional controlled-browser-time captures so diagnostic screenshots can retain exact fracture/fall phases.

The browser instrumented the real master GainNode with an AnalyserNode. Measured output peaks included construction 0.024, trial/launch 0.176, fracture 0.083, impact 0.135, and beacon success 0.077. Muted output stayed below 0.0001. AudioContext did not exist before interaction, and pause suspended it. These are actual output-signal checks rather than assertions about a mute toggle. They do not establish audible timbre or listening comfort: no human listening review was available.

## Rendering and limits

A 1366×768, DPR 1 normal-motion sample used ANGLE Vulkan **SwiftShader Device (Subzero)** software rendering. Before the shadow-work reduction, a 2,606.1 ms sample contained 43 rendered frames and 43 distinct crown poses: median interval 60.5 ms, p95 68.9 ms, maximum 91.9 ms. The final renderer avoids scenery shadow casting, starts at a 512 px shadow map, and can reduce to 256 px plus 0.9 pixel ratio after 30 slow trial frames.

Post-refinement software-GPU samples varied substantially during concurrent isolated experiment work. One 2,621.6 ms sample had 69 frames and 66 distinct poses, median 36.1 ms, p95 53.5 ms, max 54.9 ms. The last 2,615.7 ms sample had 36 frames and 36 distinct poses, median 65.5 ms, p95 113.4 ms, max 121.7 ms. Both used a 928×561 adaptive drawing buffer. These runs are roughly 14–26 fps, **not verified hardware 60 fps or physical-device vsync**. They establish continuous rendered changes and expose the software/concurrency limitation; they do not establish performance on capable supported hardware.

Phone checks emulate viewport and touch; physical devices and device vsync were not tested. WebGL is required. Sound depends on Web Audio and browser audio policy. There is no external audio asset or network processing. Briefs and retries are deterministic, while exact debris and sound texture are presentation. The final brief remains demanding, and there is no saved blueprint or long-term progression. The existing shared 3D bundle emits Vite's size advisory.

## Final gate

`npm.cmd ci` completed with zero reported vulnerabilities. The final `npm.cmd run check` passed strict TypeScript, zero-warning ESLint, 25 experiment metadata/assets/boundary checks, all **274 tests in 39 files**, and production compilation. `npm.cmd run visual -- windward` captured desktop/mobile layouts with no console/runtime errors or horizontal overflow. Its images and accessibility snapshots were inspected. `git diff --check` passed.

The final `node --import tsx experiments/windward/verify-ui.ts` passed on that build, including the final sound-toggle semantics, mute persistence across briefs, 44 px phone controls, full normal-motion/audio checks, controlled captures, raycast/keyboard input, higher-floor failure, and graphics fallbacks. All preview servers and browser contexts were closed. The optional 300,000-design random sampler also completed; the exhaustive study remains the stronger design-space evidence.

Earlier checks found and fixed a disallowed Node filesystem import in the optional browser harness; the boundary rule was preserved. A raycast diagnostic initially targeted empty space between posts; it was corrected to click the actual visible lower deck, then passed. Controlled browser time produced distinct wobble, fracture, mid-fall, and landed crown positions: (0.234, 4.420), (0.327, 4.418), (1.684, 3.975), and (4.501, 0.939). A higher-floor fixture fractured at connection 2 while its collar-reinforced base stayed standing; both initial break and mid-fall captures were inspected. Initial WebGL failure and invalid URL fallback also passed.
