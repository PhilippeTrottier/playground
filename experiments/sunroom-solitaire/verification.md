# Verification — 2026-12-11 review

## Rules and replay

The immutable production rules remain unchanged. Seven core tests cover deterministic shuffling, all 52 distinct cards, adjacency and A–K wrap, illegal actions, exact undo, finite stock, chains, complete wins/losses, post-outcome undo, reproducible replay, and card conservation over complete action runs. Two presentation tests add intermediate travel/retargeting and action/outcome sound-event contracts. The UI does not import the lookahead helper or show solution hints, next-rank answers, legal-card outlines, or matching-card counts.

`node --import tsx experiments/sunroom-solitaire/simulate.ts` was rerun. Both policies always play before drawing. First chooses the leftmost legal card; Lookahead searches up to six visible cards with a small shorter-column tie-break. Neither sees the hidden stock. Seeds 1001–1300 are separate validation deals, with no seed-specific tuning.

| Policy | Seeds | Wins / 300 | Mean cleared / 35 | Min / median / max | Mean actions | Longest chain |
| --- | --- | --- | --- | --- | --- | --- |
| First | 1–300 | 16 | 29.18 | 12 / 30 / 35 | 45.07 | 17 |
| Lookahead | 1–300 | 43 | 30.76 | 15 / 32 / 35 | 46.45 | 22 |
| First | 1001–1300 | 14 | 29.17 | 14 / 30 / 35 | 45.08 | 16 |
| Lookahead | 1001–1300 | 28 | 30.43 | 19 / 31 / 35 | 46.20 | 17 |

The policies differ meaningfully on fresh deals, supporting the value of planning through exposed columns. Replaying a deal allows exploring branches with unlimited undo; fresh seeds change the entire tableau and finite stock. This is an ordinary random Golf deck, with no claim of guaranteed solvability, optimal strategy, human difficulty, or fun. The known opening seed 2 clears with First; New deal produces fresh random seeds. A deal has at most 51 non-undo actions.

## Controls and layout

`verify-ui.ts` launches its own loopback-only production preview on a dynamically assigned port and fresh headless Chromium contexts. It closes the browser and server in `finally`. There is no desktop access or personal browser profile. All contexts use device pixel ratio 1; phone tests emulate touch and mobile viewport behavior.

Welcome, play, won and stuck states fit at 1366×768, 390×844 and 360×740 without horizontal overflow. Primary bottoms are 743, 824 and 720 pixels respectively. Immersive mode fills the 768-pixel desktop viewport with its exit and controls visible. Footer/About may follow below. Captures were inspected for rank/suit contrast, entire tableau visibility, contextual controls, status text and outcomes. Portrait rows spread vertically, rather than retaining the desktop overlap and excess empty space. Card action targets remain at least 44 pixels wide at the tested phone sizes.

Checks exercise real Enter activation, taps/clicks, exposed-card drag/drop, stock drag/draw, invalid-rank drops, off-target returns, Escape cancellation, exact undo, replay, full seed-2 wins, draw-first losses, post-win undo, pause/resume and full-view exit, including a held drag during native fullscreen exit. Native Chromium touch-start/move/end events also play exactly one card on each phone. Accessible column labels retain the exposed card and ordered face-up cards behind it; the discard has a labelled image role so its rank is exposed in the accessibility tree. No answer assistance is present.

Unavailable WebGL 2 and context loss produce useful errors within the viewport. Allocation disposal, frame cancellation, ResizeObserver/listener cleanup and partial startup failure paths were reviewed. Audio voices/context and hidden-tab behavior remain owned by this experiment.

## Motion and sequencing

Production interpolation is independently tested at controlled intermediate progress and when a flight is retargeted from its current pose. Live click/keyboard/undo and drag release use those same poses. Replay/new deals retarget existing rendered cards. Invalid/off-target drops return to the source. The result panel and outcome sound wait for the scene to settle; animated victory and undo during the winning flight are checked to prevent an obscured transfer or stale outcome.

A recorded focused capture sampled six actual rendered canvas frames at 0, 200, 333, 467, 583 and 700 ms; all six were distinct. Saved frame images show K♥ between its column and the discard, with the previous A♠ face still visible until covered. A held drag independently changes actual canvas pixels and was inspected in its intermediate position. Paused canvas pixels stay identical. The still table is checked to make no additional WebGL draws after movement finishes. Reduced motion removes automatic flights while retaining direct pointer manipulation.

A warm diagnostic repeatedly alternates play and undo during 91 animation callbacks, counting actual default-framebuffer WebGL draws. At 1366×768, pixel ratio 1, and a 1100×544 backing buffer, the recorded sample lasted 6,449.7 ms and rendered 91 frames: median 70.6 ms, p95 79.7 ms, maximum 84.4 ms; 90 intervals exceeded 25 ms, with 283 estimated missed nominal 60-Hz slots. The renderer is ANGLE/Vulkan **SwiftShader software graphics**. Concurrent independent review work can affect CPU measurements. This is below 60 fps in that environment and does not establish physical-device vsync or capable-hardware performance.

Rendering follows requestAnimationFrame with elapsed time and bounded resume deltas; there are no per-frame React renders or imposed frame caps. Covered face/back surfaces are omitted, static cloth geometry is shared, shadows update for dirty/moving scenes, and sustained slow motion disables shadows/caps pixel ratio. The still table avoids continuous GPU work. These choices do not erase the measured software-rendering limitation.

## Sound coverage

No voices are created before activation or during complete quiet phone runs. Play with sound and the Sound toggle explicitly unlock Web Audio. Each play, draw, undo and rejection creates the expected two short voices; pickup adds one, restart creates three, and settled win/stuck outcomes add four/three. The browser checks exact counts through full winning and losing runs, as well as invalid/off-target drops, dragging, replay and mute. A warmed inline analyser measured a nonzero peak of 0.073365 after activation. Warm retries avoid a main-thread analyser missing a short cue while software GPU compilation blocks its sampling.

This verifies a generated signal and actual event wiring, not listening quality or speaker volume. Headless audio was not assessed by ear. Voices use short envelopes, bounded overlap and explicit stop/disconnect on mute, pause, hidden and disposal. There is no music loop. Muted play retains all visual feedback.

## Release validation and limits

The final gate is `npm.cmd run check`: strict TypeScript, zero-warning lint, metadata/assets/import isolation, all 274 tests in 40 files and production compilation. Required captures use `npm.cmd run visual -- sunroom-solitaire`; interaction checks use `node --import tsx experiments/sunroom-solitaire/verify-ui.ts`. The revised local SVG thumbnail is rendered and inspected separately. Existing large-chunk advisories for shared Three.js and another experiment remain; no package or infrastructure files change.

The review checkout has its own `npm.cmd ci` installation. Only experiment files are tracked. Ignored builds/captures remain local. Required owned servers and browsers are closed. Physical phone ergonomics, speaker sound and hardware GPU pacing remain unverified; there is no persistence or guaranteed-solvable shuffle. See REVIEW.md for the critique and rationale. No dependency or infrastructure proposals are required.
