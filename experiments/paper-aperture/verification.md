# Verification — 2026-12-11

## Logic and repository gate

- `npm run test -- experiments/paper-aperture/core.test.ts`: six tests passed. They check rigid lengths and widths, shared hinge edges, constant paper area while folding, exact slit/window area removal, deterministic studies, 1,000 bounded parameter combinations, preset/reset round trips, and invalid query input.
- `npm run check`: strict TypeScript, zero-warning ESLint, metadata/assets/import-boundary validation, all 173 tests in 27 files, and the production build passed. No dependencies or shared infrastructure changed. The existing Three.js/OrbitControls chunk remains subject to Vite's bundle-size advisory.
- `git diff --check`: passed.

## Production browser checks

`npm run visual -- paper-aperture` and `node --import tsx experiments/paper-aperture/verify-ui.ts` ran with repository-installed headless Chromium, fresh contexts, and an owned loopback preview. Desktop/phone captures, edited studies, PNG print, thumbnail, and unsupported-GPU output were inspected.

The complete primary interface stayed within these viewport bounds in initial, edited, and reset states, without horizontal overflow:

| Viewport | Primary bottom | Available height |
| --- | ---: | ---: |
| Short desktop, 1366 × 768 | 751 px | 768 px |
| Phone, 390 × 844 | 826 px | 844 px |
| Small phone, 360 × 740 | 722 px | 740 px |

The review removed secondary scene text at short phone heights to prevent overlap. Browser checks exercised preset/cut changes, back/forward restoration, a keyboard range control, keyboard camera movement with changed rendered pixels, reset, clipboard content, reload restoration, a decoded 1600 × 1200 PNG download, still reduced-motion initialization, actual moving pixels, pause, context loss, and unavailable WebGL. No unexpected console or runtime errors occurred. Mobile checks are viewport/touch emulation, not physical-device tests. No sound is used.

## Animation diagnostics

The final warmed sample enabled both turntable and breathing, then measured 151 actual default-framebuffer WebGL clears across 4.883 seconds. Screenshots taken apart also confirmed changed rendered pixels; disabling both motion controls produced identical screenshots afterward. The diagnostics count WebGL rendering work, rather than relying only on requestAnimationFrame callbacks.

- Rendering environment: ANGLE / Vulkan SwiftShader software GPU, Chromium headless.
- Viewport: 1366 × 768; device pixel ratio: 1.
- Scene CSS area: 960 × 670; adaptive drawing buffer: 816 × 569 (pixel ratio 0.85), 512 × 512 shadows.
- Render interval median: 32.7 ms; p95: 36.7 ms; maximum: 38.6 ms.
- Intervals over 25 ms: 150 / 150. Estimated missed 60 Hz intervals: 150.

This environment rendered at roughly 31 fps after the low-quality fallback. It does not establish physical-device vsync or a hardware-accelerated 60 fps result. The scene uses elapsed-time animation, reusable buffers, a capped initial pixel ratio, bounded geometry, demand rendering when still, hidden-page suspension, and adaptive quality; capable-device performance remains unmeasured here.

## Scope limits

The construction is a procedural assembly of ribbons. It has rigid facets and shared crease edges, but no paper collision or fabrication solver; some settings intentionally overlap ribbons. The current view is exported as a raster print, not a cut/fold manufacturing template. WebGL 2 is required and failure states remain usable.
