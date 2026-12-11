# Clockwork harmonograph

An idealized two-axis harmonograph with a slowly rotating sheet. Two sine oscillations are damped exponentially, rotated, and sampled at 0.015 simulated seconds. Four studies, live tuning, five inks, playback, time scrubbing, query state, and SVG/PNG export form the workflow.

The central promise is to explore how simple periodic motion produces an intricate print: choose a composition, watch its continuous line emerge, tune its geometry or color, inspect a moment, and save it. The warm paper, four original studies, and precise scrub/export workflow remain the visual and functional foundation.

`core.ts` owns geometry, sampling, validated query state, shared ink colors, segmented vector paths, and SVG export. `playback.ts` owns clock-driven transitions. `renderer.ts` accumulates only new canvas segments and moves an exact pen endpoint on each display frame; The optional instrument diagram shares that display clock; React updates only the text readout at a slower rate. `sound.ts` maps the same settings and positions to two activated sine tones. There are no added dependencies, remote services, storage, or GPU requirements.

Run focused tests with `npm run test -- experiments/harmonograph/core.test.ts experiments/harmonograph/playback.test.ts experiments/harmonograph/sound.test.ts`. Tests cover geometry, damping, sampling error, malformed queries, trace prefixes, chromatic segment continuity, export safety, production playback transitions, and bounded/reactive audio mapping. The full repository gate remains `npm run check`.

The on-screen paper has a faint guide grid. Exports omit guides and the pen, capture the current time, and use warm paper. PNG is 1800 × 1800; SVG uses portable hex strokes and remains vector. Prism colors follow simulated time, so playback speed, scrub, and both exports agree. Very simple tuning combinations intentionally produce repeated lines or circles.

Playback begins after user action and pauses when hidden. Sound is off initially; it fades to silence on pause, hidden state, mute, and completion, suspends processing after the fade, resumes on activated playback, and releases its context on unmount. Full view uses native fullscreen where available and an expanded layout otherwise. Escape closes a panel first, then leaves full view. Reduced-motion mode starts still and disables the 180 ms tuning/ink crossfade; explicitly activated drawing remains available.

See [REVIEW.md](./REVIEW.md) for the review scope, evidence, and material limits.
