# Lantern Keep verification — 2026-12-11

## Improvement review

`npm.cmd ci` installed the committed graph with zero reported vulnerabilities. The integrated `npm.cmd run check` passes strict TypeScript, zero-warning ESLint, metadata/assets/import isolation for 25 experiments, 40 test files / 277 tests, and the production build. The experiment has 12 rule tests and two presentation/audio tests. Repository validation rules, shared files, dependencies, and manifests remain unchanged.

The retained `verify-ui.ts` uses fresh headless Chromium contexts and its own dynamic loopback preview. It checks Garden/Midnight selection, real keyboard building and focus after the shop closes, upgrade and sale, pause/resume, target priority, fullscreen focus containment, phone expanded-view fallback, restart, a no-build loss, all six waves of the mixed Garden victory, context loss, and unavailable WebGL. The primary UI fits 1366×768, 390×844, and 360×740 in initial, built, active, and end states, with no horizontal overflow. Primary bottoms are 763, 838.2, and 734.2 pixels; expanded phone roots end at 844 and 740. Phone checks emulate viewport/touch and reduced motion.

### Sound and movement

Audio starts after the Sound control is activated. Browser probes observe native oscillator completion frequencies and a passive analyser tap. They verify distinct Tide/Prism/Ember firing, defeat, and speed-change notes; non-silent output; and no new sound after mute. The final six-wave run's busy mix reached a sampled absolute waveform peak of 0.0706 and seven simultaneous voices, below the production cap of 18. Core hits, leaks, wave clears, final outcomes, and construction/control actions have separate cues. No music or background loop is present. These are wiring and waveform checks; audible quality was not reviewed by a human listener.

An opening-wave capture paused a real projectile at age 0.05 s, x −2.797, z −1.779 between its source and target. The impact capture shows contact and the reduced health bar. The probe recorded 69 projectile states, contact effects, and 274 distinct rendered spirit positions. Paused canvas captures match; resumed canvas pixels change. Wave-ending splash/death events remain available to presentation after the logical phase changes. Screenshots of initial/built/active, upgrade, sale, midflight, impact, loss, and victory were inspected under `.visual-checks/lantern-keep/`.

Spirit bodies and paired eyes are baked into shared geometry, and each impact uses one instanced mote draw. The final warmed combat sample used 121 rendered frames and 121 WebGL clears over 4.37 s. Viewport 1366×768, device pixel ratio 1; adaptive light quality, 853×527 drawing buffer, shadows off. Renderer: ANGLE Vulkan SwiftShader (software GPU). Median interval 36.0 ms; 95th percentile 41.8 ms; maximum 46.1 ms; 120 intervals above 25 ms; estimated 126 missed 60 Hz slots. The sample confirms actual rendered movement but remains below the capable-hardware target. Concurrent workstation work and software rendering limit comparisons; this does not establish hardware vsync or physical-device 60 fps.

### Replay evidence and remaining limits

`node --import tsx experiments/lantern-keep/simulate.ts` compares both watches through the production rules. Garden's original mixed queue still wins with eight lights. In Midnight it loses during wave five, while an upgrade-first mixed queue wins with four; Ember-only at bends wins with eight, and the peripheral Ember queue loses during wave two. Nine of 27 fixed Midnight composition queues win, with one to seven surviving lights. The 224 Garden opening-pair comparison is unchanged.

This supports meaningful budget, placement, composition, and upgrade-timing consequences. It does not prove fun or optimal balance. Ember remains the easiest general-purpose choice; Tide is support. Both watches use one authored six-wave route. Midnight is an optional constraint challenge, with a complete win verified in simulation; the full browser victory uses Garden. See `REVIEW.md` for scope, assumptions, and the proposal boundary.

## Historical creation evidence

The original creation-run record below predates this review; current results above supersede its implementation descriptions, counts, and measurements.

### Behavioral evidence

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

### Presentation and integration

Headless Chromium captures were inspected at desktop and phone sizes. The primary interface, controls, status, and restart actions fit within 1366×768, 390×844, and 360×740. Checked initial, built, paused, losing, and victorious presentations. Measured primary bottoms were 763, 838.2, and 734.2 pixels respectively, without horizontal overflow or out-of-viewport controls. The phone layout preserves the full map and uses a compact three-card build row. Mobile emulation is not a physical phone test.

The focused UI helper exercises real build controls, pause/resume, user-enabled sound, mute, restart, a no-defense loss, the mixed six-wave victory, context loss, and unsupported WebGL. Paused canvas pixels match across captures; active pixels differ. The headless environment verifies sound control wiring, not audible quality.

### Animation diagnostics

The warmed sample couples render-completion stamps with actual WebGL clear calls and a changing-pixel comparison. Rendering uses requestAnimationFrame without an artificial frame cap. Viewport 1366×768, device pixel ratio 1; adaptive light quality used an 853×527 drawing buffer with shadows off.

Renderer: ANGLE / Vulkan SwiftShader (software GPU). A 121-rendered-frame, 3.48-second sample recorded 121 WebGL clears, median interval 28.3 ms, 95th percentile 32.4 ms, maximum 33.4 ms, 120 intervals over 25 ms, and an estimated 120 missed 60 Hz slots. Earlier unoptimized full-quality rendering measured about 19 fps; batching and the quality fallback improved this diagnostic to about 35 fps.

This confirms rendered animation and a useful software-rendering fallback. It does **not** establish physical-device vsync or 60 fps on hardware, and the software sample remains below the target for capable supported devices. No desktop takeover or personal browser profile was used.

### Release gate

The final integrated tree passed `npm run check`: strict TypeScript, zero-warning ESLint, metadata/assets/isolation validation for 17 experiments, 31 test files / 204 tests, and the production build. `git diff --check` passed. Three.js is an existing shared dependency; this experiment adds no dependencies or infrastructure changes. Vite continues to report the existing large shared Three.js/OrbitControls chunk advisory; it is loaded only by 3D experiments.
