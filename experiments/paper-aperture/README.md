# Paper aperture

Approved backlog A08. A constrained kirigami sculpture studio with three radial studies, three cut patterns, and three papers. The visual focus is the colored face, pale reverse, and shadows passing through real openings.

`core.ts` computes connected rigid rectangular panels without WebGL. The fold controls pitch at shared hinge edges; turn rotates each ribbon's starting direction. Slits and windows are constructed from four border rectangles, rather than painted onto solid geometry. Rendering interpolates hinge angles and control values through a display-synchronized loop. This is a sculpture study, not a fabrication or collision solver; independent ribbons may overlap.

`scene.ts` owns the camera, controls, GPU resources, animation, context-loss state, and PNG export. It reuses dynamic vertex buffers, caps initial pixel ratio at 1.6, pauses rendering while hidden, and lowers shadow resolution and pixel ratio if its first 100 animated frames are slow. Reduced motion starts both animation choices off and makes control transitions immediate. The geometry and scene are self-contained; Three.js is the existing shared dependency.

Settings use the repository query-state helper, with clamping and preset-aware defaults. Browser history restores meaningful choices. No content is uploaded or stored. Camera and animation settings last only for the visit.

Verification:

```sh
npm run test -- experiments/paper-aperture/core.test.ts
npm run check
npm run visual -- paper-aperture
node --import tsx experiments/paper-aperture/verify-ui.ts
```

The optional browser command expects the standard visual command to have created `.visual-checks/paper-aperture`. It runs isolated headless Chromium against its own production preview, then closes both. It verifies bounds, settings/history, keyboard camera/slider input, clipboard, a 1600 × 1200 PNG download, rendered pixel changes, pause, and GPU failures. Its animation diagnostics instrument actual default-framebuffer WebGL clears in addition to inspecting changed screenshots; they are not a physical-device frame-rate guarantee.
