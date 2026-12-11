# Second Shift verification

## Production rules

Run `npm run test -- experiments/second-shift/core.test.ts`.

Ten tests exercise the production `act`, `tick`, and `advance` API. The input recordings in `routes.ts` complete the entire three-room campaign, collect all nine cogs, reach both intermediate outcomes and the final win, and restart cleanly. The recordings take roughly 4.3, 4.7, and 5.1 simulated seconds per room with no retries; these are precise agent routes, not estimates of human completion time.

The first room also completes with each of its three jumps independently shifted 50 ms early and late (six additional recordings). Other checks cover a missed-gap retry, retained cogs, checkpoint respawn, both exit conditions, closed/open gates, reversing a lift while standing on it, reverse cooldown, pause and input release, buffered/coyote jumps, and two identical 30,000-step sessions. Timing tolerance is not a claim about every possible jump or human difficulty.

## Final release gate

`npm run check` passed against the final application and backlog changes: strict TypeScript, zero-warning ESLint, metadata/assets/import isolation, 257 tests across 37 files, and the production build. No dependencies or shared infrastructure changed. The production build retains the repository's existing large-chunk advisory.

## Headless presentation and interaction

Used the repository-installed Playwright Chromium API, headless, with fresh contexts and owned loopback Vite previews. `npm run visual -- second-shift` captured the final desktop and phone views; screenshots and accessibility snapshots were inspected. Focused checks exercised keyboard movement, jumping, reverse, pause/resume, restart, progression, and touch reverse/pause. A separate clock-controlled browser replay completed all three rooms with all nine cogs and no retries through the actual keyboard handlers.

At 1366×768, the complete primary interface ended at y=749; its room-clear state had the same bounds. At 390×844, the primary interface ended at y=815.2, including the pause and final-win states. The final-win state also fit at 320×640, ending at y=611.2. No horizontal overflow or console/runtime errors were recorded. The collapsed About section can remain below the fold. Mobile checks are viewport/touch emulation, not physical-device testing.

## Animation diagnostic

The scene uses requestAnimationFrame, 120 Hz fixed-step rules with interpolated player/lift transforms, bounded elapsed time and catch-up, no per-frame React state updates, and a pixel-ratio cap of 1.5. Repeated gear geometry is merged into one shared mesh per gear. Pause stops machinery time; hidden/focused-out play pauses; reduced motion removes decorative rotation, bobbing, and particles.

The final warmed-up sample used a 1366×768 viewport, DPR 1, and a 1272×474 drawing buffer. Chromium reported ANGLE Vulkan **SwiftShader Device (Subzero)**, a software renderer. Across 179 intervals over 8.00 seconds, median interval was 50.0 ms, p95/p99/max 50.1 ms; 179 intervals exceeded 25 ms, with 301 estimated missed 60 Hz opportunities. All 180 samples observed distinct rendered frame counters and player positions; before/after screenshots differed and were inspected.

This software-rendered run did not reach 60 fps. The sample establishes actual changing rendered output and diagnostic pacing in this environment; it does not establish physical presentation/vsync or hardware-GPU performance. No physical phone, hardware-GPU benchmark, or audible output was tested (the game intentionally has no audio).
