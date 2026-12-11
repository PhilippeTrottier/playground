# Tempo grove

A self-contained Three.js kinetic music sculpture. `core.ts` defines the production score, `scene.ts` presents it at display refresh, and `audio.ts` owns user-initiated Web Audio synthesis. The gears are deliberately driven by musical ratios rather than physical pendulum periods. All five voices return to the same phase after sixteen beats.

## Verification

```sh
npm run test -- experiments/tempo-grove/core.test.ts experiments/tempo-grove/audio.test.ts
npm run check
npm run visual -- tempo-grove
node --import tsx experiments/tempo-grove/verify-ui.ts
```

The optional UI script launches a fresh headless Chromium context and an owned production preview. It checks short desktop and phone bounds, native fullscreen and expanded fallback, contextual tuning, keyboard focus and exit, audio activation and sampled output/mute, JSON round trips, pause/rewind, changing rendered pixels, actual default-framebuffer rendering intervals, and GPU failure states. It assumes the standard visual command has created `.visual-checks/tempo-grove/`. Production rules and audio lifecycle tests run without a browser.

Motion uses exact continuous phase evaluation, with deterministic strikes over open/closed beat intervals. There is no fixed-rate rendering timer or per-frame React state. Hidden pages stop the score, and resume deltas are capped. Still scenes render on demand. One bounded quality check can lower pixel ratio and shadow-map resolution if the first eighty moving frames are slow. Browser measurements in software rendering are diagnostic and do not establish hardware vsync or audible speaker output.
