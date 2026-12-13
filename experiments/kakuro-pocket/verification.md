# Kakuro pocket review evidence

## Promise and retained strengths

A small cross-sum notebook should reward choosing useful clue combinations, carrying candidates through crossings, and resolving the last sums without a clock. A second or tenth page should change those deductions. The original readable triangular clues, crossing highlights, rule-based conflicts, manual notes, immutable undo, and clear confirmation were retained. The six original pages remain test fixtures, rather than the replay supply.

The application now generates seeded pages in a worker. A page is accepted only after clue-only logical analysis completes it, it meets a difficulty screen, and an exact clue-only search counts one solution. Changing pages cancels obsolete workers. Open pages retain entries for the current tab session; validated seed/difficulty URLs reproduce blank pages and browser history revisits retained entries. Reload still clears entries, which the interface and About state.

## Logical screen

The grader starts with digits 1–9. Its basic pass intersects digits appearing in possible distinct-digit sum combinations, removes placed digits from each run, and records resulting singles. When that stalls, its crossing pass enumerates clue-compatible ordered assignments against the candidates at each position, retaining supported candidates. It never branches or reads answer digits. The positional pass includes multi-position reasoning; this is a solver model, not a claim that every deduction is equally easy for a person.

- Gentle: 12–16 squares in the reviewed sample, no crossing pass, at least three placement waves.
- Steady: 12–21 allowed squares, one or two crossing passes and at least four crossing eliminations.
- Tricky: at least 16 squares, at least three crossing passes and 16 crossing eliminations, at most two immediate singles.
- All bands reject stalled/contradictory pages and pages with over 35% immediate singles. Search is reserved for certification, never used to rescue a stalled page.

The generator selects connected masks, varies orientation, fills distinct digits in randomized order, then derives clues. The fill deliberately favors lower digits, with a random complement to balance low/high orientation. It does not uniformly sample every possible Kakuro. Candidate attempts are bounded at 30,000: a rare failed seed receives a retry message, never an unchecked fallback.

## Automated evidence

Run `npm run test -- experiments/kakuro-pocket`.

Ten focused tests retain the original editing/network regressions and add 180 deterministic held-out replays (60 per band). These check complete play through production actions, uniqueness, logical criteria, connected networks, run lengths, canonical topology variety, clue-profile variety, digit-frequency bounds, reproducibility, URL validation, and undo/clear after completion. Independent entry-based search agrees on representative generated pages. Dummy answer digits leave the analysis and unique result unchanged. An explicit unique but logically stalled fixture is rejected, so uniqueness alone cannot pass the quality screen.

A further study used 100 fresh seeds per band: `0xd5e200 + i * 7919`, for `i = 0..99`. All 300 generated.

| Band | Canonical shapes | Distinct sorted clue profiles | Placement waves | Crossing passes | Crossing eliminations |
| --- | ---: | ---: | ---: | ---: | ---: |
| Gentle | 3 | 97 | 5–13 | 0 | 0 |
| Steady | 6 | 100 | 4–13 | 1–2 | 5–35 |
| Tricky | 8 | 100 | 6–16 | 3–8 | 16–48 |

The same study's warm Node timings on this Windows host were median / p95 / maximum: Gentle 22 / 93 / 175 ms, Steady 15 / 59 / 127 ms, Tricky 113 / 365 / 723 ms. The maximum attempted candidates were 1,101 / 434 / 2,881. These are host measurements, not phone or cold-browser speed promises. Generation runs off the UI thread.

Across the study each digit appeared in every band; 1/9 were more frequent than middle digits as expected from the clue-entry bias. The regression sample requires each digit's aggregate share to stay between 4% and 22%, and the mean digit between 4.4 and 5.6. Neither these metrics nor the logical screen proves human fun or difficulty. Gentle still draws mostly from three small topologies; more human playtesting would be useful before expanding the bands or making stronger difficulty claims.

## Headless experience review

`npm run browser:install` and the repository visual workflow ran with fresh Chromium contexts and an owned loopback server on a dynamic port. Production desktop/mobile captures were inspected. A temporary ignored script at `.visual-checks/kakuro-pocket/replay-check.mjs` checks 1366×768, 390×844, and 360×780, including tall 7-row generated boards. It verifies:

- Real keyboard movement and digit input; touch-sized number controls; manual notes, undo, erasure, clear/cancel, deliberate duplicate conflicts, and full puzzle completion.
- Current-page retention, New page, difficulty changes, rapid worker cancellation, and browser back/forward.
- Initial, conflict, completion, and clear-confirmation layouts, horizontal overflow, and enlarged root text with board panning.
- No answer-revealing button, no AudioContext before activation, actual oscillator starts for core input/notes/erase/undo/conflict/sum/completion actions, and no starts after mute.
- Intermediate entry animation samples (scale .70 → .78 → .999 → 1 with rising opacity) and the reduced-motion alternative.

The initial review exposed tall-phone and completion/confirmation fit issues; row-aware board sizing and stable feedback height were refined from those observations. The final reviewed controls fit the three listed ordinary viewports. At enlarged text sizes the board pans inside its mat and the page scrolls normally. The notebook's subdued mint, cream, coral, and amber presentation was retained and the generator controls use its existing visual language.

These are headless viewport/touch emulations, not physical-phone, screen-reader, or physical-device frame-pacing tests. Audio envelopes and event wiring were checked; actual speaker/headphone listening was unavailable. This is a discrete puzzle with brief entry/outcome transitions, so no continuous-animation frame-rate claim is made. No continuous timers run during play.

## Final gate and scope

`npm run check`: strict TypeScript, zero-warning ESLint, metadata/assets/import isolation, 275 tests in 40 files, and production compilation. The existing production warning about large unrelated experiment chunks remains. `git diff --check` reviews whitespace.

All tracked changes stay inside `experiments/kakuro-pocket/`. No dependency, shared-code, manifest, lockfile, root-document, deployment, or schedule changes were needed.

## Pencil and crossing feedback review

Tricky seed 9 has a 7×7 grid. On its first square, mark 7 and 9, move right, then return. Only the player's own notes should be checked on the keypad and announced as pressed. Undo removes the last mark. Entering 1 in the first two squares of column 1 creates two different conflicts at the crossing. Select the first square and switch direction to read each explanation.

Headless Chromium at 1366×768, 390×844 and 360×780 covered those interactions, Escape from clear confirmation, confirmed reset, movement to the bottom-right square with a 24px root font, and completion using the generated solution. These checks cover focus and exposed button state. Physical touch, screen-reader speech and speaker output remain unverified.

## Whole-sum pencil review

On Tricky seed 9, choose row 3, column 4, Down 30 and Pencil. The four different digits that total 30 are 6, 7, 8 and 9. Recording those possibilities in all four empty squares used to take 16 digit presses and three more selections. On the same page, Whole sum and four digit presses produced the identical marks in five actions. No digit is suggested or ruled out. Generation, uniqueness, difficulty and the session-only book are unchanged.

The first pass left a partial mark ambiguous. The keypad now explains its dash and check, and the outlined squares show which notes will change. A dense conflict also exposed the ! covering a penciled 9. The marker now sits beside the notes. Focused tests cover mixed sets, one-step undo, skipped ink, crossing boundaries and leaving the group.

Fresh headless Chromium at 1366×768, 390×844 and 360×780 covered the comparison, partial and full marks, rapid and held keys, group erase, conflict with all nine notes, clear and cancel, completion, undo and browser history. The 19-square answer replay took 0.9–2.6 seconds of automated input. Human solving time remains unknown. A 24px root font allowed panning to the last column on the small phone.

On desktop and the larger phone emulation at DPR 1, 32 animation samples over 517 ms had median and 95th percentile intervals of 16.7 ms. Note opacity rose from 0.3 to 1. Reduced motion removed that animation. A short Web Audio recording of rapid edits contained the paired note cue. The probe observed no new starts after mute. Physical touch, speaker output, screen-reader speech and sustained hardware frame pacing remain unverified. A useful next test would be to watch first-time players discover the partial-mark workflow without instructions.

## Short-screen review · 2026-12-12

On Tricky seed 9 at 667×375, the keypad used to start below the screen. Selecting row 3, column 4, Down 30, Pencil, Whole sum and 7 left even the bottom of the board 55 pixels above the viewport. The same sequence now keeps the grid and controls together with zero page scroll. On the shortest phones the page and sound controls follow the puzzle. Keypad targets retain at least 44 pixels of height. The rules, generation, challenge and session-only book are unchanged.

A first side-by-side layout still required panning at 568×320. Reducing outer margins preserved the full grid. On the 5×7 page from seed 18, a column-count font size let the last row of notes spill into the next square. Notes now scale with the displayed cell width. In fresh headless Chromium, all nine notes stayed inside their squares across twelve viewport sizes and six Tricky shapes (seeds 0, 1, 3, 9, 18 and 43). Enlarging the root font to 24px still allowed panning to the last column.

Replayed seed 9 at 568×320, 667×375, 844×390, 360×780, 390×844 and 1366×768. Covered mixed marks, rapid keyboard and touch edits, conflicting ink, erase, undo, clear and cancel, completion and history. Entering the known 19-square answer took about 1–3 seconds of automated input. Human solving time remains unmeasured.

At 667×375, DPR 1, a warmed 32-frame sample spanned 517 ms with a median interval of 16.7 ms and a visible rise in note opacity from 0.3 to 1. Reduced motion removed the transition. Reviewed the paired note cue in a Web Audio recording and checked silence after muting. No physical phone, speaker, screen reader or hardware frame-rate test. The densest notes are small. A useful next check would be to observe real touch accuracy when editing these marks on a compact phone.

## Larger pages · 2026-12-12

On the original Tricky seed 9, the 19 light squares occupied a 340px grid at 1366×768. The same bookmark still gives those 19 squares, now in a 458px grid. Large seed 9 has 41 squares in that space. A 1920×1080 viewport uses a 594px grid. Pocket remains the default. Size and difficulty travel with the puzzle URL and open-book entry. As before, reloading keeps the puzzle and clears the entries.

Each of the 12 new layouts is one connected grid of crossing sums. Repeatedly drawing complete random fills rarely gave easy pages. The worker now adjusts one crossing at a time, scoring progress by singles and remaining candidates under the chosen deduction rules, trying another layout after 500 attempts. Only the larger size uses that search. Acceptance still requires a complete clue-only solve in the requested band and an exact uniqueness check. The same limit of 30,000 attempts applies. Existing seed 9 solutions are pinned for all three bands.

A separate run of 100 seeds per band (`0xcaf33 + i * 104729`, i from 0 through 99) generated all 300 large puzzles. Each band produced 100 distinct sorted clue profiles. These are warm Node timings on this machine, excluding browser and worker startup.

| Large page | Light squares | Placement waves | Crossing rounds | Median / p95 / max ms |
| --- | ---: | ---: | ---: | ---: |
| Gentle | 40–42 | 9–26 | 0 | 48 / 201 / 462 |
| Steady | 40–46 | 8–29 | 1–2 | 50 / 203 / 365 |
| Tricky | 40–46 | 11–33 | 3–11 | 66 / 211 / 388 |

Fresh headless Chromium checks covered the original Tricky 9 before the change and both sizes afterward. On the production build I replayed known answers for Large Tricky 9 (1366×768 and 667×375), Steady 74888 (390×844) and Gentle 105 (360×780). Keyboard and touch entry took 2–6 seconds of scripted input. I exercised N, S, all nine marks, Escape, arrows, undo, duplicate ink, Backspace, clear/cancel, completion, reopening, history, reload, and reaching the last cell with a 24px root font. Audio starts followed note actions and stopped after mute.

The first large layout cut off feedback on the 360×780 viewport. Reducing the rim and top spacing kept the whole board and controls in view there. In 11 viewport checks per size, from 320×650 and 568×320 to 1920×1080, all nine notes stayed inside the square, with no horizontal document overflow. The smallest or shortest screens still need internal panning. At 667×375 the vertical travel was 7px. On short landscape phones the large board and keypad come first, with page controls below them.

The focused tests include 36 large replays, concealed-answer grading, connectivity and independent solution search on one large page per band. The full `npm run check` passed 145 tests. Inspected the production desktop and mobile visual captures. No physical-device touch, listening or screen-reader test, or measurement of human solving time. A useful follow-up would be to watch a player use dense pencil marks and navigate between distant clues on a small phone.

## 2026-12-13 · Recovery during longer solves

On the pre-edit local production preview (checkout at 7236b5a), I used the two-square 17 and 16 across and the 18 and 23 down to fill the upper left of Large Gentle 4163100646. A reload erased all seven entries. Replaying the same taps on the revised build at 390×844 restored the same seven entries, selected square and crossing direction. A second reload preserved whole-sum marks. After moving to the far corner, Undo returned to the changed pair and outlined both. I also tested an excessive sum, correction, switching pages, browser history, cancel and confirmed clear. The first progress label clipped on mobile, so the picker now uses a fraction (7/41).

The rule checks still leave uncertainty. Before and after, entering every digit in every blank square and undoing allowed 145 of 369 probes on that page, 62 of 144 on Pocket Tricky 81037 and 204 of 378 on Large Tricky 26319. Only 6, 1 and 0 squares respectively had a single unflagged digit. With seven ink or undo actions on the Gentle opening, trying digits in ascending order left a conflicting 4 in the first square. The deliberate seven entries completed five sums. These are local rule checks, with no tuning of generation or difficulty.

On Large Tricky 26319 a scripted known solution in fresh headless Chromium took about 3 seconds of input and reloads. It resumed at 21/42, undid a remote edit via keyboard, completed the page, reloaded the win and undid it at 667×375. At 1366×768, DPR 1, 24 animation callbacks over 383 ms (about 16.7 ms apart) showed the undo overlay fading to transparent while the dashed border stayed. Reduced motion kept the border without animation. Checked 320×650 with a panned board and 360×780 with storage blocked. Web Audio scheduling included the descending undo pair and four-note finish. No listening, physical-device, screen reader or human timing claims.

Storage is scoped to the tab. Only the last 12 edited pages and up to 30 prior edits per page survive reload. Pages are regenerated and checked against stored clues before applying marks. A blocked write leaves play available in memory with a warning in the footer. A future test could follow a player returning to several similarly advanced pages after their page numbers change.
