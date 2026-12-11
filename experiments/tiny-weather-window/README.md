# Tiny weather window

An illustrated, interactive coast. Shape its light, clouds, rain and wind; stir the trees or water; view it fullscreen; keep a PNG postcard or share the four weather settings. The original cottage, layered headlands, boat, paper texture, URL/history behavior and export format are retained.

`core.ts` validates portable settings, defines five contrasting presets, supplies palettes and deterministic rain, and advances bounded motion/ripple lifetimes. Weather approaches its next state with an elapsed-time exponential curve. `render.ts` is shared by the live canvas and composed 1800 × 1250 PNG export. Printed grain paths are cached. Screen rendering follows requestAnimationFrame without a low frame cap; there are no per-frame React updates.

`audio.ts` synthesizes filtered noise for surf, rain and wind, plus brief gust and ripple responses. Only the Sound button creates an AudioContext. Weather edits ramp the mix; pause, mute and visibility changes suspend processing; unmount closes the context. Short responses have rate limits. There are no new dependencies, external assets, storage, location access or live weather requests.

Run `npm run test -- experiments/tiny-weather-window/core.test.ts` for focused URL, palette, rain, motion, transition and ripple tests. `npm run check` is the complete repository gate.

After a production build, `npm run visual -- tiny-weather-window` captures standard desktop/mobile views. `node --import tsx experiments/tiny-weather-window/verify-ui.ts` runs the optional, owned-loopback headless workflow with fresh contexts. It checks five viewport sizes, reduced motion, actual frozen/changing canvas pixels, keyboard and pointer ripples, mood/history/reload restoration, clipboard, PNG size/border, native fullscreen, expanded fallback and mobile orientation changes. It samples actual generated PCM, weather-dependent spectral changes, pause/mute context suspension, and a brief rendered-motion diagnostic. Artifacts are ignored under `.visual-checks/tiny-weather-window/`. This optional check assumes a local build without a SITE_URL override.

See [REVIEW.md](REVIEW.md) for the review rationale, final measurements and verification limits. Browser diagnostics and PCM analysis are evidence of functioning rendering/audio, not proof of physical-device smoothness or audible quality.
