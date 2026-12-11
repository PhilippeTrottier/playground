# Creation verification — 2026-12-11

## Behavioral evidence

Nine focused tests cover route continuity and turns; invalid sites, money, upgrades, refunds, and phase restrictions; target priority and armor; slowing and splash; single kill rewards; pause/resume; losing/restarting; complete reproducible wins; and distinct purchase strategies.

`node --import tsx experiments/lantern-keep/simulate.ts` resolves the exact production campaign without rendering or wall-clock waits:

| Visible-information purchase queue | Result | Beacon lights | Spirits guided / leaked |
| --- | --- | --- | --- |
| Mixed defenses at bends | Win, six waves | 8 | 123 / 2 |
| Ember at bends | Win, six waves | 10 | 125 / 0 |
| Prism at bends | Win, six waves | 4 | 119 / 6 |
| Tide only at bends | Loss during wave 2 | 0 | 10 / 10, one still active |
| Ember starting at peripheral sites | Win, six waves | 8 | 123 / 2 |

All 224 affordable two-lantern/distinct-site opening combinations were evaluated: 128 cleared the opening wave without a leak, all survived it, and kills ranged from zero to nine. The nine-spirit opening intentionally permits recovery from an empty build. A small all-Prism plan initially dominated; splash radius/damage and armored-wave spacing were refined. In the final rules, two upgraded Prisms lose during wave 5, while a larger splash build can finish. A mixed plan truncated after eight purchases finishes with one light, while its full queue finishes with eight. Upgrade and placement decisions therefore affect outcomes without requiring a single mandatory composition.

These are deterministic scenario comparisons on one authored campaign. There is no random loot or seed distribution. The queues are plausible examples, not exhaustive search or proof of fun. Rapid towers offer the easiest general-purpose strategy; Tide is a supporting choice rather than a viable solo damage plan.

## Presentation and integration

Headless Chromium captures were inspected at desktop and phone sizes. The primary interface, controls, status, and restart actions fit within 1366×768, 390×844, and 360×740. Checked initial, built, paused, losing, and victorious presentations. Measured primary bottoms were 763, 838.2, and 734.2 pixels respectively, without horizontal overflow or out-of-viewport controls. The phone layout preserves the full map and uses a compact three-card build row. Mobile emulation is not a physical phone test.

The focused UI helper exercises real build controls, pause/resume, user-enabled sound, mute, restart, a no-defense loss, the mixed six-wave victory, context loss, and unsupported WebGL. Paused canvas pixels match across captures; active pixels differ. The headless environment verifies sound control wiring, not audible quality.

## Animation diagnostics

The warmed sample couples render-completion stamps with actual WebGL clear calls and a changing-pixel comparison. Rendering uses requestAnimationFrame without an artificial frame cap. Viewport 1366×768, device pixel ratio 1; adaptive light quality used an 853×527 drawing buffer with shadows off.

Renderer: ANGLE / Vulkan SwiftShader (software GPU). A 121-rendered-frame, 3.48-second sample recorded 121 WebGL clears, median interval 28.3 ms, 95th percentile 32.4 ms, maximum 33.4 ms, 120 intervals over 25 ms, and an estimated 120 missed 60 Hz slots. Earlier unoptimized full-quality rendering measured about 19 fps; batching and the quality fallback improved this diagnostic to about 35 fps.

This confirms rendered animation and a useful software-rendering fallback. It does **not** establish physical-device vsync or 60 fps on hardware, and the software sample remains below the target for capable supported devices. No desktop takeover or personal browser profile was used.

## Release gate

The final integrated tree passed `npm run check`: strict TypeScript, zero-warning ESLint, metadata/assets/isolation validation for 17 experiments, 31 test files / 204 tests, and the production build. `git diff --check` passed. Three.js is an existing shared dependency; this experiment adds no dependencies or infrastructure changes. Vite continues to report the existing large shared Three.js/OrbitControls chunk advisory; it is loaded only by 3D experiments.
