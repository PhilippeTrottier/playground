# Verification — 2026-12-10

## Production rules

Five focused tests cover query validation and restoration; deterministic and distinct seeded terrain; unchanged geometry across seasons and light; safe, flat building terraces over 100 seeds at both relief extremes (200 worlds); empty/dense groves and exclusion around buildings; pause, hidden documents, resume clamping, and ten simulated minutes of animation time. The final full repository gate passes strict TypeScript, zero-warning lint, metadata/import/CSS isolation, all 167 tests, and the production build.

## Presentation and integration

Owner-requested isolated headless Chromium was used with an owned loopback production preview. `npm run visual -- pocket-archipelago` produced desktop/mobile captures and accessibility snapshots. The experiment-specific check also tested 1366 × 768, 390 × 844, and 360 × 740. The primary card bottoms were 751, 827, and 723 pixels, respectively, in initial and changed season/light states. No horizontal overflow. Footer/About remain below the primary experience. Phone captures emulate touch rather than testing physical devices.

Reviewed actual desktop, phone, short-phone, autumn/evening, postcard, and thumbnail images. Refinements included a more legible lighthouse lantern/cap, larger touch season labels, a quieter short-phone heading, batched scenery, lower-cost matte lighting, and adaptive drawing resolution. The 640 × 400 gallery thumbnail is captured from the production scene (about 62 KB). The 1600 × 1100 postcard was inspected for scene composition, intact paper margins, caption, and island number.

The UI check verifies reduced motion starts frozen; keyboard and button camera input change real rendered pixels; landscape keyboard input updates query settings; history/reload restore settings; clipboard matches the URL; the postcard download has the correct name and dimensions; new-island changes the seed; play changes pixels; pause freezes pixels; and context loss produces a useful alert. No unexpected runtime or console errors.

## Animation and limits

The warmed check measured 150 animation intervals over 4.950 seconds and observed 151 main-framebuffer render submissions. Pixel captures before/after confirmed visible WebGL changes; paused captures matched. Viewport 1366 × 768, device DPR 1, final adaptive drawing buffer 577 × 402 (0.6 of the 962 × 670 CSS scene). Rendering environment: headless Chromium, ANGLE/Vulkan **SwiftShader software GPU**.

Final submitted-frame intervals: median **33.1 ms**, p95 **35.5 ms**, max **39.6 ms**. All 150 intervals exceeded 25 ms, with about 150 estimated missed 60 Hz frame opportunities. The initial unbatched Standard-material scene measured about 83 ms per interval; batching and Lambert/Phong materials improved this to about 57 ms, and bounded adaptive resolution settled at about 33 ms. These are diagnostic measurements in software rendering, including instrumentation. They do not demonstrate physical display presentation, hardware acceleration, or a 60 fps guarantee. Real GPU/phone performance remains unverified.

Three.js is isolated in this experiment's entry bundle (approximately 582 KB minified / 146 KB gzip); Vite emits its ordinary >500 KB chunk advisory. No shared/gallery bundle imports Three.js. Current full dependency audit found zero reported vulnerabilities. WebGL 2 is required. No audio is implemented, so no audible-output claim is made.
