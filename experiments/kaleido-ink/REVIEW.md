# Kaleido ink review

The existing promise is direct, repeatable mark making: a short gesture becomes a radial composition that remains editable and exportable. Preserve its hand-composed opening flower, crisp vector marks, captured/coalesced pointer input, keyboard drawing, edit history, and print workflow. The useful gaps were immersion, a reactive sound option, functional copy, and distinct starting compositions to draw into.

This review adds fullscreen with an expanded-view fallback, a bounded two-tone voice activated only by the Sound button, and undoable Petals/Orbits/Lattice starting patterns. Radial position selects a pentatonic note, speed changes filter brightness and level, and ink/Mirror alter the tone. Silence between gestures is deliberate. There is no autoplay music, microphone, external asset, or dependency change.


## Evidence

- Read AGENTS.md, README.md, CONTRIBUTING.md and inspected the standards change in 6acd6c8 before editing. Changes stay in this experiment and use the committed dependencies.
- `npm.cmd ci` completed with no reported vulnerabilities. `npm.cmd run check` passed on the final implementation: strict type checking, zero-warning lint, metadata/isolation validation, all 40 files / 275 tests, and production compilation. The existing large-chunk warning belongs to other experiments.
- Fresh headless Chromium 160.0.8195.19 contexts, owned production previews on dynamic 127.0.0.1 ports, DPR 1. Actual captures were inspected for Petals, Orbits, Lattice, 1366×768, 390×844, 320×568, 844×390, native fullscreen, and the expanded fallback. No console/runtime errors or horizontal overflow. The 390×844 primary controls fit; very small portrait windows retain scrolling. Landscape now places tools beside the sheet, including in immersion. Final status bounds were 689/768 px (desktop), 781/844 px (phone), and 376/390 px (landscape); 320×568 retains scrolling. `npm.cmd run visual -- kaleido-ink` and the final focused layout captures passed.
- A mouse gesture produced three different intermediate rendered images while the live path grew. Touch events delivered through Chromium's input API also produced an intermediate mark and a committed stroke. Pointer and keyboard strokes, cancellation, clear/undo/redo, and undo/redo across replacement patterns were exercised. The original Petals paths are unchanged. Native fullscreen exited successfully; the unsupported-API fallback and Escape were also exercised.
- Real downloads were inspected: SVG held the two drawn paths without guides/cursor/UI; PNG had the promised 2000×2000 dimensions. Existing export lifecycle tests remain intact.
- During a roughly 3.6-second drawing sample at 1366×768, 213 warmed-up rAF intervals had median/p95 about 16.7 ms. The renderer reported ANGLE/SwiftShader; intermediate image captures separately establish rendered changes. This is headless timing evidence, not a physical-device 60 fps claim.
- Audio was absent before activation. The actual Web Audio graph at 48 kHz produced RMS about 0.027 near the center and 0.039 farther out, with the dominant spectrum moving from about 170 Hz to 492 Hz. Release and cancellation returned RMS to 0. The visibility handler suspended the context (tested with a simulated hidden event), a subsequent real gesture resumed output, and mute closed it. Tests also cover bounded speed/level mapping and ink/Mirror changes.

## Limits

The headless Windows default audio output left AudioContext.currentTime at zero. Signal verification therefore selected Chromium's silent sink in the test harness and sampled the production graph with an analyser; production code still uses the normal output device. No speaker/headphone listening was available, so audible balance and timbre remain a human review item. Touch/mobile checks are emulation; no physical pen, iOS fullscreen, device suspension, high-DPR phone, or physical display timing was verified. The art remains a static drawing between gestures; it deliberately does not drift or animate completed marks. The three starters are authored compositions, with variation continuing through manual drawing and per-stroke tools rather than random recoloring.

No shared-site changes are proposed by this review.

## Pattern picker and cursor review

The three previews reuse each starter’s paths and mirrored copies with heavier lines at thumbnail size. Only an untouched starter is marked as current. Selecting it again leaves undo and redo intact. Adding a stroke clears the highlight and Undo can restore it.

Fresh headless Chromium checks at 1366×768, 1024×620, 390×844, 375×812, 844×390 and 320×568 covered switching patterns, restoring Orbits, adding mouse or emulated touch marks, and keeping a keyboard stroke on course while moving the mouse. The downloaded SVG retained that stroke without any preview definitions. At 320×568 the tools still scroll vertically. This pass did not evaluate physical touch, pen hardware or sound output.
