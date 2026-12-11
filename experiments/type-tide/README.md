# Type tide

A09 / Type in motion. A local Three.js kinetic typography studio, with an original block alphabet, three continuous motion functions, three colorways, and a high resolution PNG export. Text never enters storage, query parameters, or a network request.

`core.ts` owns phrase validation, layout, bitmap silhouette tracing (including counters and disconnected dots), continuous letter poses, and controlled time advancement. `scene.ts` only presents those poses and owns camera input, GPU resources, nudge feedback, adaptive rendering quality, and PNG capture. React controls do not rerender at animation frequency.

Run from the repository root:

```sh
npm run test -- experiments/type-tide/core.test.ts
npm run check
npm run visual -- type-tide
node --import tsx experiments/type-tide/verify-ui.ts
```

Run the visual command before the focused helper to create its ignored output directory. The helper starts and closes an owned loopback preview and fresh headless Chromium contexts. It verifies phrase/error handling, keyboard controls, PNG dimensions, reduced motion, actual rendered pixel changes, pause, nudge, GPU fallback/context loss, and parent/child viewport bounds. It also samples WebGL default-framebuffer draws alongside animation callbacks. See `verification.md` for observations and limitations.

No additional runtime dependency or shared infrastructure change was needed. The block alphabet is original local geometry, not a downloaded font. Removing this folder removes the complete experiment.
