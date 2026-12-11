# Verification — 2026-12-11

## Rules and integration

`npm run check` passes the repository's strict TypeScript, zero-warning ESLint, metadata/asset/import boundaries, complete tests (38 files / 265 tests), and production compilation. Eight local tests cover validation and error preservation, every alphabet mask, closed outlines and counter areas, disconnected dots, wrapping, continuous deterministic poses, motion bounds, pause/hidden-tab time clamping, and safe export names. Pose checks exercise all three motions across 40 simulated seconds without waiting for animation.

`npm run visual -- type-tide` captured the production page through the repository's headless workflow. `node --import tsx experiments/type-tide/verify-ui.ts` then checked:

- 1366 × 768 desktop, 390 × 844 phone, and 360 × 740 small phone, at DPR 1. Root and both primary child regions fit; observed primary bottoms were 768, 843, and 739 pixels. Initial, edited, invalid-input, and GPU interruption states were checked without horizontal overflow.
- Phrase normalization and unsupported-character feedback, keeping the previous sculpture on invalid submission, and keeping text out of the URL.
- Keyboard range entry, keyboard camera rotation with changed rendered pixels, and reset view.
- Download wiring, filename, and actual decoded PNG dimensions of 1920 × 1200.
- Reduced-motion start, frozen paused pixels, changed animated pixels, visible nudge motion, context-loss feedback, and an unsupported-WebGL fallback with disabled export.
- No unexpected console or runtime errors in the supported contexts. The intentionally unsupported context was checked separately.

Screenshots of desktop, phone, the shorter phone, an edited phrase, the after-hours palette, the PNG export, GPU fallback, and the actual scene thumbnail were inspected. Refinement enlarged the letters, adapted the stage width to the phrase, removed decorative copy that could overlap high-energy lettering, reserved space around the short-phone camera controls, and tightened export framing.

## Animation diagnostics

Fresh headless Chromium, ANGLE Vulkan / **SwiftShader (software GPU)**, 1366 × 768 viewport, DPR 1. Three.js adapted its drawing buffer to **707 × 481** after a slow warm-up sample; shadows also reduced to 512 pixels. The representative scene used Twist at 100% energy with nine animated letters and the after-hours palette. After four seconds of warm-up, 151 actual default-framebuffer WebGL renders were observed across a **4.116 second** sample. Render-interval median was **26.1 ms**, p95 **33.4 ms**, maximum **35.5 ms**; 148 intervals exceeded 25 ms, with roughly 150 missed 60 Hz opportunities under a rounded-interval estimate.

Rendered screenshots changed across frames; paused captures remained identical. This verifies rendering activity and pause behavior, not only animation callbacks. An earlier full-resolution software run had a 39 ms median; the adaptive buffer improved this diagnostic without lowering PNG export resolution.

The software renderer did **not** sustain 60 fps. These are headless software-GPU measurements, not physical presentation or hardware vsync measurements. The display-synchronized loop has no fixed frame cap, rendering time is continuous, and resume deltas are bounded. Real desktop/mobile GPU performance and physical touch have not been measured. WebGL 2 is required. The alphabet is deliberately limited to the displayed character set, and the phrase resets on reload.
