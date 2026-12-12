# Implementation and simulation

The UI and headless runner use the same production rules in core.ts. A fresh page without a valid seed generates one before mounting and records it in the URL. Explicit shared seeds and openings reproduce the same board. Replay starts that board again; it does not restore previous progress.

From the repository root:

```sh
npx tsx experiments/minesweeper/simulate-cli.ts
npx tsx experiments/minesweeper/simulate-cli.ts 42
```

Both commands use Classic. The first runs 600 games and the second prints a final board and run summary. The visible-information policy uses local deductions, then guesses, without inspecting hidden mines. Across seeds 1–100 and a separate set 1001–1100, respectively, it won 91/89% on Meadow, 54/51% on Hillside, and 5/2% on Mountain (100 games per group, 600 total, none unfinished). These measure this limited policy, not human difficulty or fun. Classic boards can require guesses.

## No guess and Compare · 2026-12-12

**Reproduction.** Open Meadow seed 35 at index 40. In Classic, the visible-information policy clears 70 of 71 safe squares and leaves indices 63 and 72 with one mine between them. Each touches exactly the same revealed clues. Choosing 63 loses. With `?seed=35&open=40&mode=logic`, choose Compare and select row 3, columns 3 and 4. The two striped cells contain one mine and B requires a second in its extra square. Comparing never acts on a deduction. Clearing that same board requires 28 more actions from the simulation after opening.

**Generation.** The unchanged Classic shuffle is the first candidate. No guess checks candidates against the requested opening using zero expansion, single numbers, subtraction of overlapping groups and the total mine count. It sees a clue only after committing to reveal a safe square. An early version let the opening flood win 3 of 10,000 center-start Meadow boards. The final check requires at least as many safe squares left to uncover as there are mines. Each seeded stream stops after 256 candidates. Seed zero serves as a deterministic fallback, checked at every one of the 817 possible openings in `logic.test.ts`. Proofs ignore pre-opening flags and the live field stays fixed. Preserve the shuffle and acceptance order for shared links.

**Challenge.** A separate policy uses visible cells and plays ordinary flags and reveals. It bounds the shared mine count between pairs and opens remaining squares when all mines are flagged. It never reads the generation proof. For each row the same policy used center openings on seeds 1–100, stopping whenever a guess would be required. Counts are complete wins out of 100. The last column counts actions after the opening, without chording.

| Field | Classic, singles | Classic, plus pairs and total | No guess, singles | No guess, plus pairs and total | No guess actions, min / median / max |
| --- | ---: | ---: | ---: | ---: | --- |
| Meadow | 67 | 94 | 74 | 100 | 15 / 26 / 40 |
| Hillside | 19 | 57 | 36 | 100 | 88 / 115 / 143 |
| Mountain | 0 | 13 | 1 | 100 | 254 / 308 / 356 |

These are solver outcomes. The variable sizes and density retain their natural pace. No human duration estimate follows from the automated input times or the simulated clock. Run `npm run test -- experiments/minesweeper` for fixed shared layouts, reproducibility, all fallback openings, comparison counts, flags, wins and losses. Call `simulate(difficulty, seed, true)` for individual No guess replays.

**Browser checks.** Fresh headless Chromium sessions at 1366×768 and 390×844 touch emulation played seed 35 in both modes. Checked keyboard and tap selection, invalid comparison, deselection, pause and recovery, loss, replay, complete win, clipboard URL, reload, history, cancellation, switching rules and a bottom-right Mountain opening. Compared the same two numbers before and after adding the stripe legend and flag caveat. A warmed 20-frame sample at DPR 1 ran for about 317 ms with median intervals of 16.7 ms. The desktop pulse changed scale and opacity while reduced motion kept the scale fixed. Listened to a recording tapped from the Web Audio output, including comparison, rejection and loss. Muting stopped new voices. No hardware frame-rate, physical phone, speaker or screen-reader testing. Another hour would be most useful observing how easily first-time players move between Compare and Reveal on a narrow phone.

See [REVIEW.md](./REVIEW.md) for the action/outcome sound vocabulary, input corrections, browser/audio evidence, and verification limits from the 2026-12-11 improvement review.
