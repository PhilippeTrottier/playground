# Kakuro pocket verification

## Production rules

Run `npm run test -- experiments/kakuro-pocket/core.test.ts`.

Seven focused tests cover all six puzzle networks, exact clue sums, two crossing runs per white square, no one-square runs, and unique solutions. The solver uses only the sum clues and the positions of white squares; a test replaces every stored answer digit with a dummy and obtains the same unique solutions. The fixed pages contain 4, 9, 12, 12, 12, and 19 white squares.

Every page is completed with `act` using the solution obtained from the clue solver. Tests also cover completed-state input, undo reopening a page, restart, candidate-note toggles, replacement and erasure, invalid input, row boundaries and movement through blocks, repeated/excessive/impossible sums, incorrect completed sums, and reveals. A complete reveal-only path checks correct answers and help accounting. Undo restores entries and notes but does not erase a reveal from the help count.

The small headless interface is `createGame(puzzle)`, `act(puzzle, game, action)`, `isComplete(puzzle, game)`, and `snapshot(puzzle, game)`. Actions are the same ones used by the UI. `solve(puzzle, entries, limit)` exposes reproducible clue-based completion and uniqueness checking. No timers or random input are involved.

## Browser review

The required `npm run visual -- kakuro-pocket` workflow captures the production build in fresh, isolated headless Chromium contexts at 1440×1000 and 390×844. Both captures were inspected.

A temporary Playwright script in the ignored `.visual-checks/kakuro-pocket/` directory checks 1366×768, 390×844, and 360×780. It measures the board and controls against the actual viewport in initial, completed, restart-confirmation, dense-page, and conflict states, and checks for horizontal overflow. It enters a complete warm-up through real keyboard actions, checks focus movement, taps a number on touch emulation, toggles and undoes notes, reveals an answer, cancels/confirms restart, changes pages and retains the completed page, and checks a rule conflict on the final puzzle. It verifies entry/outcome animation names and their reduced-motion alternative. Completion and dense-page screenshots were inspected; no console or runtime errors were recorded.

An enlarged root-font check verifies that the grid grows and pans inside its mat, rather than shrinking the clue text or clipping it, while the page can scroll to the controls. The ordinary primary interface stays above the fold in the supported viewport checks; the tightest tested completion state ends at 767 px in the 780 px phone viewport.

These are viewport/touch emulations, not physical-phone or screen-reader tests. There is no audio to verify. Progress is deliberately scoped to the open page and clears on reload; this is stated in the interface and About. The six pages are fixed, rather than an unbounded generator, and the mood labels are editorial rather than solver technique grades.

## Release gate

`npm run check`: strict TypeScript, zero-warning ESLint, metadata/assets/import boundaries, all 138 tests across 22 files, and the production build. `git diff --check` reviews whitespace. No dependency or shared-infrastructure changes are needed.
