# Implementation and simulation

The UI and headless runner use the same production rules in core.ts. A fresh page without a valid seed generates one before mounting and records it in the URL. Explicit shared seeds and openings reproduce the same board. Replay starts that board again; it does not restore previous progress.

From the repository root:

```sh
npx tsx experiments/minesweeper/simulate-cli.ts
npx tsx experiments/minesweeper/simulate-cli.ts 42
```

The first command runs 600 games; the second prints a final board and run summary. The visible-information policy uses local deductions, then guesses, without inspecting hidden mines. Across seeds 1–100 and a separate set 1001–1100, respectively, it won 91/89% on Meadow, 54/51% on Hillside, and 5/2% on Mountain (100 games per group, 600 total, none unfinished). These measure this limited policy, not human difficulty or fun. Classic boards can require guesses; there is no no-guess guarantee.

See [REVIEW.md](./REVIEW.md) for the action/outcome sound vocabulary, input corrections, browser/audio evidence, and verification limits from the 2026-12-11 improvement review.
