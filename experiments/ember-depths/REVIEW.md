# Ember Depths presentation review — 2026-12-11

The promise is to pilot a mining rig down a visible cutaway, choose ore and upgrade routes, manage heat/fuel/hold space, and bring the sun home. Repeat play comes from changed deposits and different investment/trip choices. This revision addresses the disconnected presentation without changing the economy or map generator.

## Delivered

- One action timeline connects the production result to visible movement, contact, collection cues and unloading. Returns and rescues traverse the actual shortest tunnel route, including bends. Overheating still shows the final cut before the tow. Refused actions stay in place.
- The UI commits the pending rule result after the visible action, so ore cannot bank while the rig is underground. Unloading sends visible ore to the dock building before the bank balance changes.
- Engine, soil/basalt/vent impacts, copper/gold/crystal/relic contact, collection, cooling, unloading, upgrades, rejection, rescue, failure and success have bounded synthesized audio. Audio starts with user activation; mute, pause, hidden documents and teardown stop voices.
- Compact instruments and controls sit over the mine. The survey is disclosed on demand; the workshop is available only at the surface. The workshop displays banked credits and upgrade costs. Full view uses fullscreen with an expanded-view fallback and an exit control.
- Pause freezes the current action and ship pose; restart cancels the pending result and effects. Reduced motion retains continuous shorter travel while suppressing idle and dust animation.

## Rules and replay evidence

The complete gate passes 277 tests in 40 files. The five new choreography tests cover intermediate movement and event timing, bent return paths and unloading, reduced motion and sound cues, overheating before towing, and refused returns. The ten existing production tests still cover banking, capacity, drill locks, upgrades, heat/fuel rescues, the recoverable relic and complete campaigns.

The production simulation was rerun on seeds 9000–9019 for each policy: 60/60 wins, no rescues. Cautious hold-first play takes 5–6 trips (mean earnings 279.2), direct drill/tank play 5–7 (261.8), and greedy drill-first play 4–6 (256.6). These reproduce the earlier fresh-seed results in verification.md. They show viable alternatives and unchanged rules; optimized public-survey policies succeeding reliably also limit any claim about challenge. Neither simulation nor browser automation proves human enjoyment or tenth-play appeal.

## Production review

`npm.cmd run check` covers strict TypeScript, zero-warning ESLint, metadata/isolation validation for 25 experiments, all 277 tests and the production build. `npm.cmd run visual -- ember-depths` and `node --import tsx experiments/ember-depths/verify-ui.ts` use fresh headless Chromium contexts and owned dynamic loopback previews.

The final focused browser review completes the seed-427 campaign through production controls (six trips, 236 credits earned, three hull), purchases upgrades at the workshop, and checks loss/restart on phone sizes. At return time 0.3167 s, the rig is visibly at (5, 1.5638) with no transfer yet, the bank still at 0 and 32 credits aboard; arrival/unloading then banks 32. Pausing freezes that intermediate position and stops additional WebGL draws. Web Audio oscillator/buffer starts are instrumented during real movement/digging/return: 27 voices total, nine during return/unloading; mute prevents new scheduled voices. Restart during travel cannot later commit the cancelled result. Fullscreen exit, reduced-motion stillness, paused pixels, unavailable WebGL and interrupted context handling are checked. The final gate and focused UI helper both exit successfully.

Viewport checks: 1366×768 ends at 763 px; 390×844 ends at 840 px; 360×740 ends at 736 px. Ready, dock workshop, paused, win/loss and graphics error states fit without horizontal overflow. Screenshots are reviewed, not merely generated. Phone framing was tightened after inspection; the surface workshop's bank balance and the completed mission label were also corrected.

## Limits and follow-ups

- The renderer is headless ANGLE Vulkan SwiftShader, a software GPU. The final warmed sample produced 144 actual WebGL clears over 6038.3 ms: median 42.3 ms, p95 44.3 ms, maximum 45.1 ms (about 23.8 fps), with a 1024×526 adaptive drawing buffer at DPR 1 and viewport 1366×768. Multiple isolated review/build jobs may share this host; this is not an isolated hardware benchmark. No physical display/vsync, accelerated-device or thermal claim is made.
- Rendered changes and intermediate positions establish continuity separately from that frame-rate limit. Hardware 60 fps remains unverified. Existing large-chunk build advisories are unchanged; no warning threshold or check was weakened.
- Actual speakers/listening were unavailable. Browser audio scheduling and mute are verified, and the sound envelopes/levels are bounded in code; this does not establish perceived timbre, balance or listening comfort on real hardware.
- Phone results are touch/viewport emulation, not physical-device testing. Fullscreen fallback is implemented; the browser test exercises the supported fullscreen path.
- The economy remains approachable, with all deposits visible and carefully planned policies consistently safe. Any new scoring/contracts or difficulty changes should be a separate reviewed design task; no such expansion is included here.

No shared infrastructure, manifest, lockfile, root document or schedule changes are required or proposed. All tracked changes are confined to this experiment. Browser helpers close their owned contexts and servers in `finally`; no other process is terminated. Generated builds, installed dependencies and screenshots remain ignored and local.
