# Sudoku notebook playtests

## Decision and challenge

The satisfying turn is crossing off enough possibilities to make two squares reserve a pair, then watching new singles open up. A bookmark lets players test a line of reasoning and recover their pencil work. The board marks local duplicates. Check now explains visible obstructions, as described in the final review below.

I generated seeds 0–199 at each level with the production rules. All 600 had exactly one solution. Each band had 200 distinct clue layouts and 200 distinct completed grids. No generator attempt exhausted the retry limit. The slowest measured Intricate generation took 555 ms on this laptop, motivating a worker for fresh pages.

| Strategy, in increasing order of available techniques | Gentle | Steady | Intricate |
| --- | ---: | ---: | ---: |
| First legal digit in row order, no backtracking | 1 | 0 | 0 |
| Naked singles only | 174 | 0 | 0 |
| Add hidden singles | 200 | 185 | 0 |
| Add line and box intersections | 200 | 200 | 0 |
| Add naked pairs | 200 | 200 | 200 |

Each row uses the same boards and only current candidates. The solution search is separate and verifies outcomes. For the logical rows, truncate the production deduction order before the first disallowed technique. This measures one route, not every human approach. Steady pages averaged 28.0 clues and Intricate averaged 26.7. That overlap is why the generator rates by deductions instead of counting givens.

On the first, second and tenth Steady pages (seeds 0, 1 and 9) the plain singles strategy stalled after 19, 3 and 0 entries. The first page needed a locked digit, the second needed two locks and 14 hidden singles, and the tenth yielded to nine hidden singles with no locks. Scanning only for near-complete rows doesn't reliably get play started. There is no forced loss or countdown. Locally legal mistakes can leave a dead end, which players can check, undo or rewind to their bookmark.

## Timing method

Five fresh, isolated Chromium contexts played the first production build at normal clock speed, with keyboard digits and pointer selection. Each solved its own seeded board by marking each legal candidate, then entering singles, scanning units, and crossing out eliminations as needed. These runs exercise the actual controls, automatic note pruning, clock, and win detection. No solution lookup or accelerated clock was used to play them.

Thinking time is modeled. I allowed 220 ms per inspected square, 650 ms per selection, 440 ms per digit and 480 ms per tool change. The first pass inspects each blank and its 20 peers. Later passes sweep open squares up to the next single, continuing through units when needed. This is one deliberate paper-style routine. A player who scans selectively or rarely pencils can finish much sooner. The independent reviewer solved a Steady page from the instructions alone with batched inputs and a displayed time of 1:26. That is a fast automated run. Human duration remains unverified.

| Page and seed | Square selections | Digit presses | Measured wall time | Game clock |
| --- | ---: | ---: | ---: | ---: |
| Gentle 1 | 92 | 178 | 7:46 | 7:39 |
| Steady 3 | 102 | 232 | 10:40 | 10:33 |
| Steady 9 | 108 | 242 | 11:08 | 11:01 |
| Steady 0 | 110 | 256 | 11:35 | 11:28 |
| Intricate 5 | 125 | 281 | 15:10 | 15:03 |

Measured wall times include the first scan, while the game clock starts on the first edit. The median was 11:08. All three default Steady runs landed inside the target range. Gentle was shorter in this sample. The game has recoverable errors in place of a loss state.

All five input traces were also replayed at full automation speed after the revisions. They completed in 12–15 seconds each, showing that the elapsed minutes depend on scanning and input pace. The game imposes no delays between moves.

## Iterations and verification

- Initial captures cut the koi off at the desktop page edges and lost them on the phone. Separate illustrations now scale in the available margin. Lining serif numerals replaced uneven printed clue heights. Blue handwriting still distinguishes entries when the square is highlighted.
- A fresh reviewer found the bookmark buried under Pause, faint notes on phones, and a results dialog that hid the last stroke. The progress row now offers Bookmark where space allows. Pencil toggles show the selected square's own marks on the keypad. Finishing replaces editing tools with a stamp and check count while keeping the grid visible.
- The first landscape phone layout needed scrolling. The second switches to a short split view. Checked active controls, taps, notes, duplicate feedback and horizontal fit in headless Chromium at 320×568, 375×667, 390×844, 412×790, 667×375, 768×1024, 844×390, 896×414, 1024×768, 1280×720, 1366×768 and 1440×1000. Completed a page by touch at 390×844 and keyboard at 1366×768. Also inspected the gallery thumbnail.
- Checked undo, redo, bookmark return across reload, conflicting and locally legal errors, completed-page reload, restart, cancellation, generation failure, corrupt saves, denied storage and audio, fullscreen and fallback. A simulated visibility change paused the clock. Browser tests used fresh profiles and loopback production previews.
- A warmed-up 1366×768 DPR 1 headless sample recorded 29 animation callbacks over about 480 ms, mostly 16–17 ms apart. The rendered ink stroke progressed through 13 intermediate dash offsets before settling. A reduced-motion check caught a selector that failed to suppress the stroke. After correction, the computed animation name is none. These samples do not measure physical display performance.
- Listened to captured Web Audio samples of selection, pencil, entry, erase, invalid moves, undo, check and the six-note finish. Softer rejection tones make repeated invalid marks less sharp. Mute suppressed new voices. Real phones, speakers and assistive technology were not tested.

Another hour would be best spent observing a first-time player on a small physical phone. Check the smallest note targets and compare selective pencil use with the full-marking routine.

## Reproduction

Run `npm run test -- experiments/sudoku-notebook` for seeded playthroughs, deduction checks, reversible notes, save validation and dead-end recovery. For a particular page, use `generate(seed, level)` and `analyze(clues)` in puzzle.ts. The tests keep the logical route separate from the independent counting search.

## Pinned digit review

On Intricate seed 5, pencil a 5 in each of its 13 locally legal squares in row order. Previously this took 27 taps including Pencil. Selecting each empty square also removed the trace of the other 5s. With Pencil, Pin and 5 it takes 16 taps, and only existing digits and the player's own matching notes light up. In a fresh 390×844 Chromium context the sum of straight lines between successive target centers fell from 9,071 to 2,357 CSS pixels. This compares input paths, not hand motion or time saved. Ordinary square-first entry is still useful for marking several candidates in one place.

- Pinned taps preserve ink. Every edit has its own undo step. The pin clears on bookmark return, reload and page replacement. The version 1 save, checks, puzzle generator and deduction rules are unchanged.
- A keyboard replay marked all 209 candidates, then followed the production deduction route through eliminations and 55 entries. It finished in 281 edits in about ten seconds at automation speed. Two touch replays grouped the known solution by digit and finished in 65 taps each at 390×844 and 568×320. The timing study above remains the evidence for deliberate play.
- On the fully marked board at 667×375, 50 note labels extended outside their squares. Sizing notes by board width brought that count to zero. At 568×320 the keypad initially scrolled the grid away. A compact split view now fits both. Tested blocked notes, duplicates, mute, undo, redo, bookmark recovery, restart and completed-page reload. Listened to captured Web Audio including pin, unpin, pencil and rejection. At 1366×768 DPR 1 a roughly 480 ms sample showed 15 distinct ink offsets. Reduced motion at 667×375 showed one.
- Touch was emulated. Dense marks remain small in the shortest landscape view. The next test would compare reading them and switching tools on a physical phone, including with a screen reader.

## Checking a deduction

On main at `fb19f64`, Check tested whether a solution existed. On the Steady fixture in `core.test.ts`, a headless script using only the displayed grid and messages cleared 55 blanks with 69 digit entries, 68 checks and 14 undos in 6.6 seconds. After placing 4 in row 1 column 3, Check ruled out 5 and 7 in the next square and confirmed 9. The revised build gives the same neutral reply for all three. Putting 5 in the first blank instead visibly strands the 4 in row 1. The striped row and circled 4s show why.

The same browser probe with backtracking on the revised build reached at most 30 of 55 blanks and ended at 29 after 300 actions (109 checks and 81 undos, 12.5 seconds). Production-rule simulations used the same ceiling on fresh seeds 2500–2539 per level. Count one action per digit, Check or undo, excluding navigation and thinking. The old verdict is equivalent to matching the unique solution while all earlier guesses have passed. The probes try locally legal digits in ascending order and backtrack on exhaustion. The second probe chooses the square with the fewest possibilities, breaking ties in row order. The deduction route counts ink entries only.

| Pages finished out of 40 | Gentle | Steady | Intricate |
| --- | ---: | ---: | ---: |
| Old Check, row order | 40 | 40 | 40 |
| Local Check, row order | 31 | 7 | 3 |
| Local Check, fewest possibilities | 40 | 34 | 19 |
| Production deductions without Check | 40 | 40 | 40 |

Backtracking remains possible, especially on Gentle. A clear check can leave a deeper dead end. New or replaced ink since the bookmark has a purple corner so the player can retrace a branch. Checks ignore pencil notes. Dense notes were easier to read with dashed borders confined to empty unmarked squares.

- Scripted production playthroughs followed deductions on the Steady fixture at 1366×768 and unfamiliar Intricate seed 88304 at 390×844 with touch emulation, mute and reduced motion. Both finished 55 entries with four checks. After 24 entries, a 7 blocked row 3 on Steady and a 6 blocked box 3 on Intricate. Tested undo, redo, reload, bookmark return, undoing the return, late play, completion, reload and a fresh Gentle page. All browser timings here reflect automation. The puzzle generator, move rules, save version and deliberate timing assumptions above are unchanged.
- Also exercised pinned notes, duplicates, blocked squares, arrow inspection, restart and expanded view. Checked fit across ten additional viewport configurations including 320×568 and 568×320. A warmed 1366×768 DPR 1 headless Chromium sample covered 950 ms with 58 callbacks, a median interval of 16.7 ms, 15 ink offsets and 12 ring opacities. Fixed a ring that still animated under reduced motion and confirmed both animations were disabled. Listened to captured Web Audio including blocked and clear checks, bookmark and undo. Mute stopped new voices.
- Physical devices and assistive technology remain untested. A next session could observe how quickly someone recognizes the distinction between a blocking digit and an incorrect entry, especially on a dense phone grid.
