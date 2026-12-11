# Second Shift verification

## Production scenarios

`npm run test -- experiments/second-shift/core.test.ts` exercises the actual `act`, `tick`, `advance`, course generator, and sound plans. The test-only movement policy in playtest.ts reads visible platform geometry and uncollected targets; it does not teleport the player, set cargo, or invoke an auto-solver in the UI.

Twelve tests cover a complete six-floor shift with 36 cogs and all twelve aerial stamps, the final frozen outcome and same-seed reset, 96 fresh complete shifts (24 seeds × two difficulties × reversal enabled/disabled), optional-stamp route differences, geometric variation, a missed-gap failure, retained cargo, exits in both machinery directions, cargo rejection, lift/rider/cog continuity, fixed checkpoint respawn, pause and released input, buffered/coyote jumps, and action/outcome sound plans.

An exploratory sweep used seeds `1237 * n`, n=1…40, with two difficulties, reversal enabled/disabled, and late/safe versus early/aerial jumps: **320/320 shifts completed**, all with 36 cogs and zero retries under precise controls. Safe crossings collected zero stamps. Standard aerial policies collected 480/480 stamps for each reversal policy. Overtime collected 465/480 with reversal and 468/480 without. These controls know the visible geometry exactly; this is a solvability and reward-choice check, not a human difficulty estimate. A fresh aerial sweep with seeds `7919 * n`, n=101…124 completed 48/48 shifts: 288/288 Standard stamps and 284/288 Overtime stamps. Holding right without jumping fails the first gap.

## Browser and visual review

Used repository-installed headless Playwright Chromium, fresh contexts, owned dynamic loopback previews, and isolated generated outputs in `.visual-checks/`. No desktop takeover or personal browser was used. The complete keyboard replay went through all six floors, delivered all 36 cogs, reached the final door while grounded, and recovered from one missed jump: 45.07 simulated seconds, one retry. It exercised actual keyboard handlers, fixed-step rules, scene rendering, overlays, pause/resume, restart, reversal, checkpoints, door transitions, failure, mute, and full-view entry/exit. It used a controlled browser clock and coarse polling; it is separate from the real-time performance sample.

Live browser sound-event counts included start 7, footsteps 65, jumps 38, landings 37, reversals 15, cargo pickups 37 (including a pre-replay pickup), checkpoints 6, deliveries 6, fall 1, and retry 1. Muting prevented further sound scheduling while retaining visible retry feedback. The audio engine renders all queued events rather than only the latest event of a simulation step.

A separate focused browser run collected an actual aerial stamp with a corresponding `stamp` audio event and visible pickup feedback, then verified a fall/retry and muted retry. Changing difficulty and generating a new seed updated the URL; browser Back restored each earlier course setting. The 320 px HUD was inspected after its final layout correction and keeps all essential buttons in one row.

A final short preference check verified mute survives reload and New layout. At 320 px, the pause, sound, and full-view controls all had the same y=79.2 top coordinate; no runtime errors were recorded.

Inspected initial, intermediate jump/lift, per-floor delivery, final result, paused, full-view, and phone images. Deck edges agree with the one-way landing surfaces; no closed gate remains. Targets face the camera, cogs follow lift height, the robot stands inside the final green door, and doors show collected cargo sockets. Phone camera width preserves the next landing sightline. No console/runtime errors or horizontal overflow were recorded. The primary interface bottom was y=739 at 1366×768, y=806.2 at 390×844, and y=602.2 at 320×640. The collapsed About can remain below the fold. Phone checks are viewport/touch emulation, not physical-device testing.

## Audio and motion

The production synth was rendered through Chromium OfflineAudioContext for all twelve core cue types. Every cue had nonzero sample energy: RMS 0.0013–0.0196, peak 0.0292–0.0994, and bounded duration/envelope. This checks actual generated samples and clipping headroom, not just a sound toggle or event name. No physical audio device or listening review was available; timbre and perceived loudness remain unverified by listening.

The renderer uses requestAnimationFrame, 120 Hz fixed simulation steps, interpolated player/lift positions, bounded catch-up, a 1.5 DPR cap, merged gear shapes, and static batching by material. Generated batch geometry is disposed when changing floors. Pausing stops machinery time and sound; reduced motion removes decorative spin, bobbing, and particles, retaining essential travel.

A warmed-up real-time diagnostic at 1366×768, DPR 1, reported ANGLE Vulkan SwiftShader (software rendering). Over 3.002 seconds it sampled 45 callbacks, 45 distinct rendered frames and 44 distinct player positions; median interval 68 ms, p95 130 ms, maximum 132 ms. Earlier unbatched concurrent review measured a 133 ms median. Browser concurrency and software GPU load affect these numbers. This environment did not establish 60 fps, hardware GPU performance, physical vsync, or phone performance. Intermediate screenshots and changing rendered positions establish continuous visible motion separately from callback counts.

The final focused diagnostic sampled 50 distinct rendered frames and positions across 4.116 seconds, at 102 draw calls, with median 87 ms and p95 184 ms. These differing concurrent software-renderer measurements are recorded without treating batching as a hardware performance guarantee.

## Release gate and scope

The full `npm run check` gate passes strict TypeScript, zero-warning lint, metadata/import/CSS isolation, 274 tests in 39 files, and production compilation. The repository's existing large-chunk advisory remains. No dependencies, lockfile, shared infrastructure, root documentation, backlog, or schedules changed. Final scope review and `git diff --check` are required before the review branch commit/push.
