# Minesweeper review — 2026-12-11

The promise remains quick, repeatable classic Minesweeper: read the revealed boundary, choose flags and reveals, use chords when justified, and retry a layout or start a fresh seed. Different seeds change the deductions and guesses rather than adding a progression system. Safe openings, deterministic shared boards, the three existing densities, and the green tile presentation are retained. There are no solution hints or no-guess claims.

## Changes

- Local Web Audio plucks distinguish single reveals, flood openings, flag placement/removal, blocked moves, restart, pause/resume, loss, and win. A flood produces one bounded cue. No context is created on load; the first deliberate interaction activates sound. Sound on/off is visible beside the play controls and remembers a versioned, namespaced preference. Muting, hiding, and unmounting stop active voices; sounds have short envelopes and a 12-voice cap.
- Reveals and blocked moves have a short cell pulse, with a fade-only reduced-motion alternative. No input waits for an effect. End states remain visible and keyboard-readable.
- Arrow keys stop at the correct row and column boundaries. Exhausted chords leave the move count unchanged. Pause fully conceals the board rather than showing numbers through a translucent layer. Replay uses the live opening.
- Reduced excess spacing and kept large fields inside a scrollable board viewport. Expand and Exit view stay in the main controls, using native fullscreen where available and a keyboard-contained expanded fallback otherwise. Secondary keyboard controls are collapsed. Status copy describes the current state.

## Verification

`npm.cmd ci` installed the existing lockfile without dependency changes. `npm.cmd run check` passes strict TypeScript, zero-warning lint, metadata/import isolation, 275 tests in 40 files, and the production build. The added regression tests cover focus boundaries, transition feedback, terminal cue priority, and exhausted chords.

The existing simulation was rerun over seeds 1–100 and 1001–1100 at all difficulties: 600 complete runs, none unfinished. Meadow won 91/89, Hillside 54/51, and Mountain 5/2 per 100-game group, matching the prior documented results. This limited visible-information policy is useful regression evidence, not a human difficulty rating or proof of fun. Classic late-game guesses remain a weakness, especially on Mountain; the review does not change that contract.

A focused Playwright review used fresh headless Chromium contexts, this checkout's production build, and an owned loopback preview with a dynamic port. It exercised a keyboard safe opening, right-click and keyboard flag/unflag, a single reveal, correct and rejected chords, pause/resume with a frozen clock, replay, actual loss and full win, clipboard sharing, new-board history navigation, expanded view, touch flag mode, board scrolling, reduced motion, and blocked storage/audio fallbacks. Complete win traversal uses the production rules as an oracle for integration coverage, not as a player strategy.

The audio check attached an analyser in parallel with the actual destination and sampled time-domain output. It verified nonzero waveform energy for the game events, no context before activation, silence while muted, persistence after reload, and voice cancellation on a visibility event. This establishes a generated signal routed to the destination, rather than only checking a toggle or counting method calls. It does not establish sound quality through laptop speakers: human listening and physical-device output were unavailable.

Viewport captures include 1366×768 desktop and 390×844 touch emulation, active/pause/outcome states, and larger phone boards. The primary game and controls fit at the reference sizes; large boards pan inside their own viewport. At 320×568, ordinary page scrolling remains available. The cell pulse was inspected between rendered states and sampled over 24 animation frames at DPR 1 in headless Chromium; this short DOM animation check does not establish physical display vsync or sustained hardware performance. No 60 fps guarantee is claimed. All review browsers and the owned preview close in `finally`.

## Remaining limits and proposals

Progress still resets on refresh; the UI and About say so. Only the sound preference persists. Touch and fullscreen checks use emulation and Chromium, rather than physical Safari/Android devices or a screen-reader listening session. These checks do not prove perceived difficulty or long-term enjoyment.

No shared-code changes are proposed by this review. The browser probe and captures live in ignored `.visual-checks/`; the regression tests, sound implementation, and this evidence remain experiment-local. Root documentation, dependencies, shared infrastructure, and other experiments were left untouched.
