# Review — 2026-12-11

The existing colored faces, pale reverses, real openings and cast shadows already made a coherent paper study. Those constructions, three distinct profiles, palettes, plinth, thumbnail and PNG composition are preserved. The warranted changes make the artwork easier to explore: collapsed construction controls, fullscreen with an expanded fallback, direct crease manipulation and restrained reactive sound. The numbered control headings and ornamental status copy were removed. No shared code, dependencies or root documents changed.

The central action is to turn a flat radial assembly into different sculptures and inspect how the cutouts and shadows change. Shape supports continuous vertical folding and horizontal turning with mouse or touch, alongside keyboard arrows and the original sliders. The three profiles change the geometry meaningfully; further preset padding was unnecessary. The studio remains a constrained sculpture study rather than a collision or fabrication solver.

## Validation

- `npm.cmd ci`: the committed graph installed; no vulnerabilities reported.
- `npm.cmd run check`: strict TypeScript, zero-warning lint, metadata/assets/import boundaries, all 272 tests in 39 files, and production compilation passed. The existing large-bundle advisory remains.
- `npm.cmd run visual -- paper-aperture` and `node --import tsx experiments/paper-aperture/verify-ui.ts`: fresh headless Chromium contexts, owned dynamic loopback previews and clean teardown.
- `git diff --check`: passed.

Rendered desktop and phone images were inspected with construction controls hidden and open, at intermediate pointer edits, in fullscreen, and with Bloom, Crown and Pinwheel using solid, slit and window cuts from oblique cameras. The old near-horizontal camera limit exposed clipped floor bands and flattened the openings; the orbit now retains enough elevation to read the paper and keep the floor continuous. The plinth, paper edges and shadows remain separate without added decorative geometry.

Primary interface bounds in initial, edited and reset states:

| Viewport | Primary bottom | Viewport height | Fullscreen bottom |
| --- | ---: | ---: | ---: |
| Desktop, 1366 × 768 | 751 px | 768 px | 768 px |
| Phone, 390 × 844 | 826 px | 844 px | 844 px |
| Small phone, 360 × 740 | 722 px | 740 px | 740 px |

There was no horizontal overflow. Browser checks exercised study/cut history and reload restoration, keyboard ranges and camera movement, distinct intermediate pixels during continuous shaping, emulated touch dragging, clipboard contents, decoded 1600 × 1200 PNG export, native fullscreen and exit, deliberately rejected fullscreen with expanded-view Escape exit, motion/pause, unavailable WebGL and actual context loss. No unexpected console or runtime errors occurred.

## Audio output

No AudioContext exists before user activation. An analyser attached to the real final mix measured zero RMS/peak while stationary, then RMS 0.00503 and peak 0.0204 during repeated crease movement. Movement released back to silence. Mute, a simulated hidden-document event, and actual graphics-context loss suspended the context. The sound graph follows crease velocity, fold-dependent filter/pitch and turntable movement, with bounded gains and smoothed changes; it is disposed with the scene.

This verifies real generated samples and lifecycle behavior. Subjective listening quality and physical speaker/headphone output were not assessed in this headless environment.

## Rendered motion

A warmed sample with turntable and breathing enabled recorded 151 actual default-framebuffer WebGL clears over 4.867 seconds. Screenshots also changed during animation and became identical after pause. These measurements count actual rendering work rather than requestAnimationFrame callbacks alone.

- GPU: ANGLE / Vulkan SwiftShader, headless Chromium software rendering.
- Viewport 1366 × 768, device pixel ratio 1, adaptive drawing buffer 891 × 465, 512 × 512 shadows.
- Render interval median 32.5 ms, p95 34.6 ms, maximum 36.3 ms.
- All 150 intervals exceeded 25 ms; estimated missed 60 Hz intervals: 150.

The wider artwork initially cost more software-GPU fill time. The existing adaptation now scales drawing resolution using measured frame cost; this sample was approximately 31 rendered fps. Concurrent isolated review work may also affect timing. This is not evidence of hardware-accelerated 60 fps or physical-device vsync. The scene retains elapsed-time animation, reused vertex buffers, bounded geometry, demand rendering when still and hidden-page suspension.

## Remaining limits

Mobile checks use viewport/touch emulation, not physical phones. Native fullscreen was verified in Chromium; unsupported fullscreen was exercised through the fallback. WebGL 2 is required. The paper is an assembly of rigid zero-thickness ribbons, and independent ribbons can intersect at extreme folds and turns. No collision solver or manufacturing template is claimed. All work remains local to this experiment; no shared-infrastructure proposal was needed.

## Follow-up review — camera and paper

The pale reverse disappeared against the plinth at the default angle. The reverse now takes the printed hue with a darker paper tint. Drawing only the three physical hinges per ribbon removes the false seams between rectangles around each window. The gallery thumbnail is a fresh frame of the default sculpture.

Top view makes it possible to compare the radial patterns without dragging. The browser check now compares the center of the scene at an angle, overhead, tilted by keyboard and after Reset view, excluding button focus and hover. In the compact editor the controls originally obscured part of the overhead pattern. They now have their own space above and below the canvas. The short canvas accounts for the projected height of the plinth as the camera tilts.

Reviewed Crown, Bloom and Pinwheel at desktop and emulated phone widths, including intermediate motion into the overhead view and return to the original camera. The software-rendering, simulated touch and audio listening limitations above still apply. Zooming in deliberately crops the scene.
