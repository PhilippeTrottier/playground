# Verification — 2026-12-11

## Rules, audio, and repository validation

- `npm run test -- experiments/tempo-grove/core.test.ts` passed four score/file tests. They cover exact visible center crossings, sixteen-beat repetition for all presets, a 160-beat run split into 6,000 frames, boundary deduplication, mute, pause, and valid/corrupt/oversized scene files.
- `audio.test.ts` adds a lifecycle test covering silence before a user gesture, context resume, two bounded chime partials, immediate mute, disconnection, disposal, and attempts to enable a disposed instrument.
- `npm run check` passed strict TypeScript, zero-warning ESLint, metadata/assets/import isolation, all 178 tests in 29 files, and the production build. No dependencies or shared infrastructure changed. Vite reports the existing shared Three.js/OrbitControls chunk-size advisory.
- `git diff --check` passed.

## Production browser review

`npm run visual -- tempo-grove` and `node --import tsx experiments/tempo-grove/verify-ui.ts` used repository-installed headless Chromium, fresh isolated contexts, and an owned loopback production preview. Desktop, phone, edited, thumbnail, and unsupported-GPU captures were inspected. The review shortened the custom arrangement caption to keep it clear of the sculpture on a short phone, reduced secondary scenery/control spacing at short heights, and preserved scrolling rather than clipping oversized accessible content.

All primary panels and controls fit in initial and edited states without horizontal overflow:

| Viewport | Primary bottom | Available height |
| --- | ---: | ---: |
| Short desktop, 1366 × 768 | 759 px | 768 px |
| Phone, 390 × 844 | 832 px | 844 px |
| Small phone, 360 × 740 | 728 px | 740 px |

Focused interactions verified actual 3D bob selection, preset changes, note/speed editing, part mute, keyboard tempo, keyboard camera with changed pixels, user-initiated native Web Audio oscillator creation, global mute, an edited JSON download/import round trip, preset import, invalid import retaining the current scene, obsolete imports preserving newer edits, reduced-motion still initialization, changing animated pixels, pause, rewind, context loss, and unavailable WebGL with usable tuning controls. There were no unexpected console/runtime errors. Mobile checks emulate viewport and touch support; no physical phone or audible speaker output was tested.

## Rendered-frame diagnostics

The final warmed sample ran the Tide pattern at 72 BPM with sound muted. It measured 121 actual default-framebuffer WebGL clears over 4.200 seconds, rather than relying only on animation callbacks. Screenshots taken apart confirmed changing pixels; pausing produced identical screenshots.

- Environment: Chromium headless, ANGLE / Vulkan SwiftShader software GPU.
- Viewport: 1366 × 768, device pixel ratio 1. Scene CSS area: 976 × 589.
- Adaptive drawing buffer: 780 × 471 (ratio 0.8), shadows: 512 × 512.
- Render intervals: median 34.1 ms; p95 40.5 ms; maximum 43.2 ms.
- Intervals over 25 ms: 120 / 120. Estimated missed 60 Hz intervals: 121.

This software renderer achieved roughly 29 fps after the adaptive quality reduction, improving on the initial 46.6 ms median. It does not establish hardware-accelerated 60 fps or physical-device vsync. The scene evaluates continuous swing phase at display refresh, caps pixel ratio, renders still scenes on demand, pauses hidden-page time, bounds resume deltas, and lowers quality once after slow initial frames. Hardware performance remains unmeasured.

## Scope

The pendulums use musical gearing, not a gravitational physics model. Exported scenes preserve musical settings rather than audio recordings, camera position, or playback time. Synthesized chimes depend on the browser's audio support; WebGL 2 is required for the sculpture.
