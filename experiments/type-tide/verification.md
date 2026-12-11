# Verification — 2026-12-11 review

## Scope and gate

The refinement stays in experiments/type-tide/. It retains the original alphabet, motions, palettes, local/private text handling, keyboard view controls, reduced-motion start, graphics failure handling, and 1920 × 1200 PNG export. REVIEW.md records the design decision and remaining scope.

The final npm.cmd run check passes strict TypeScript, zero-warning ESLint, metadata/assets/import/CSS boundaries, all tests (39 files / 274 tests), and the production build. Ten local core tests include unchanged contour areas/perimeters/counters after simplification and a continuous, delayed spring from a chosen source. Across the supported alphabet, contour vertices fall from 1393 to 729 (47.7% fewer) before beveling. The two screen-size detail levels are cached; PNG export uses detailed glyph geometry and restores the interactive level.

## Actual browser workflow

npm.cmd run visual -- type-tide and node --import tsx experiments/type-tide/verify-ui.ts ran against the owned loopback production preview in fresh headless Chromium contexts. The helper closes its browser and server on completion and partial failure.

The review checked:

- 1366 × 768 desktop, 390 × 844 phone, and 360 × 740 small phone at DPR 1. Closed, opened, edited, invalid-input and interrupted-GPU states fit without horizontal overflow. Observed primary bottoms were 768, 843 and 739 pixels. Text, errors and 44-pixel essential touch targets remain readable.
- The three original motions/palettes, phrase normalization, invalid text preserving the previous sculpture, keyboard ranges, and keeping private text out of the URL.
- Native fullscreen, essential controls while immersed, correct phone resizing, explicit exit, rejected-fullscreen expanded-view fallback and Escape exit.
- Keyboard camera turns with changed rendered pixels, smoothly sampled camera movement, reset, and a turned 18-character sculpture at high energy. Repeated turns to the orbit limit settle with no further WebGL renders while paused.
- A tap located from actual rendered letter pixels, starting motion with zero underlying energy. The 70, 170 and 300 ms spring captures were inspected; the wave moves through neighboring letters. Space and Nudge also start visible motion. Paused and reduced-motion captures remain identical.
- A downloaded PNG with its real decoded dimensions of 1920 × 1200 and the correct filename. The image, controls-free refreshed thumbnail, initial/edited/immersed phone views, both long-phrase frames, three palettes and graphics failure views were inspected.
- Unsupported WebGL 2 and deliberate context loss show useful feedback; export is disabled when the scene is unavailable. No unexpected console or runtime errors occurred in the supported contexts.

## Rendered motion and audio evidence

The warmed-up representative scene used Twist at 100% energy with nine letters and the After hours palette. Fresh headless Chromium reported ANGLE Vulkan / SwiftShader (software GPU), viewport 1366 × 768, DPR 1, and an adapted drawing buffer of 732 × 490. A 4.3831-second sample observed 151 actual default-framebuffer WebGL renders: median interval 29.4 ms, p95 32.8 ms, maximum 34.5 ms. 138 of 150 measured intervals exceeded 25 ms; the rounded estimate was 139 missed 60 Hz opportunities. Actual rendered images changed between intermediate frames, separately from callback counting.

No AudioContext exists before Sound on. A browser analyser attached to the live master output measured a peak of 0.0451, RMS 0.00796, and nonzero samples in 45 of 75 sampled frames, with 22 note voices created during the motion run. This establishes bounded, nonzero synthesized output from the moving scene. Pause suspended the context; Nudge resumed enabled sound; Mute suspended it and prevented new voices while the visible sculpture kept moving.

## Limits and critique

The software GPU did not sustain 60 fps. Concurrent isolated review work was running on the same machine, so these numbers are diagnostic, not an isolated hardware benchmark or a regression comparison. The loop follows display callbacks without an arbitrary low frame cap, bounds interrupted deltas, reduces buffer/shadow detail after slow warm-up, and uses lower bevel detail for small glyphs. Physical-device performance, hardware vsync, real touch feel and mobile browser chrome were not measured.

Audio signal output and lifecycle were verified; speaker/headphone listening and subjective timbre quality were not available. The pitch set and short envelopes are intentionally restrained, and sound remains opt-in. The artwork remains a limited block-letter sculpture with three motions, rather than a general font editor or a collection of unrelated scenes. Its 18-character supported alphabet and fresh-on-reload phrase are deliberate, documented limits. No shared-site follow-up is required for this change.
