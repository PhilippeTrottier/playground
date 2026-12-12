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

## Short screens and rotation · 2026-12-12

At 667×375 the first Meadow square began at y=414. Opening seed 35 in No guess mode at row 5, column 5 and comparing the two numbers at row 3, columns 3 and 4 scrolled Reveal and Flag offscreen. With controls alongside the board the first square begins at y=71. All 81 squares, both counts and the controls stay visible. The first pass still clipped the last row at 640×360. Tighter gaps and a field sized to the available height fixed that. At 568×320 and 320×568, Meadow targets can shrink to 25 CSS pixels. Larger fields keep a 30-pixel minimum and pan within the frame.

On Mountain, try `?level=mountain&mode=logic&seed=35&open=479`. Rotating from 390×844 to 844×390 used to leave the opening below the frame. The frame now retains the relative scroll position on each axis. Verified the opening stays visible after rotation, expansion, exit and rotation back. Panning to the top left before rotating retained that corner. An axis that previously fit in full uses the active cell when it starts scrolling.

Fresh headless Chromium at DPR 1 covered a rejected comparison, the two-clue example, cancelling a rule change, pause and recovery, flagging, a blocked reveal, loss, replay, a 19-move win and history/reload at 1366×768, 390×844, 667×375 and 320×568. Automated wins used the production board as an oracle. Rules, seed order and pacing are unchanged. These checks measure layout and input, with no new human duration or challenge estimate.

The opening pulse changed opacity and scale across a 21-frame desktop sample (317 ms, median interval 16.7 ms). Reduced motion at 320×568 kept scale fixed. Checked recorded Web Audio output for the opening through loss and silence after muting. Physical phones, speakers, screen readers and sustained frame rate remain unverified. A useful next check would be how accurately players hit the smallest Meadow targets on a real phone.
