# Clockwork harmonograph

Approved backlog item A07. An idealized two-axis harmonograph with a slowly rotating sheet: two sine oscillations are damped exponentially, rotated, and sampled at 0.015 simulated seconds. Four studies, tuning, ink choice, playback, time scrubbing, portable query state, and SVG/PNG print export form the complete experience.

`core.ts` owns the production rules, trace, validation, playback clock, and vector export. React only presents those rules and advances time. No randomness, runtime dependency, storage, remote service, audio, or GPU is required.

Run focused verification with `npm run test -- experiments/harmonograph/core.test.ts`. Tests cover known circles and damping half-life, rotation, print-area bounds, maximum-frequency sampling error, complete replay and scrub prefixes, malformed queries, study restoration, and vector export. The final repository gate is `npm run check`.

The drawing is a geometric model, not a physics solver. The instrument diagram illustrates axis displacement and sheet rotation; it is not a dimensionally accurate mechanical linkage. Playback begins only after a user action and pauses when hidden. The on-screen paper includes a faint guide grid; exported prints omit the guides and moving pen. Exports capture the current time, not necessarily the finished study, and use warm white paper. PNG output is 1800 × 1800; SVG remains vector. Extremely simple tuning combinations intentionally produce lines, circles, or repeated paths.

## Verification notes

The nine focused tests cover production rules and representative complete drawing scenarios. Targeted real Chrome checks cover playback/pause, scrub, preset selection, complete/restart, selecting the current preset during playback, back/forward restoration, native keyboard slider focus, the visibility pause handler, and actual SVG/PNG downloads. Desktop, phone, tablet, gallery-thumbnail, and exported-print screenshots were visually reviewed. Width checks cover 320, 390, 768, and 1440 pixels; reduced-motion emulation starts still. Exported SVG was parsed as XML and PNG dimensions were checked. Mobile checks use emulated viewports, not physical devices. Safari and Firefox were not tested. The visibility handler was exercised through the production event with a controlled hidden state.
