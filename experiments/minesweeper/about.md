## Playing

Reveal every square that does not contain a mine. A number tells you how many mines touch that square, including diagonals. The first revealed square and its neighbors are always safe. After that, some layouts require a guess; this is classic Minesweeper, not a guaranteed no-guess generator.

Click to reveal. Right-click to flag, or choose Flag mode for touch screens. Hover over a number or move keyboard focus to it to highlight adjacent flags and covered squares. On touch screens, tapping a number with too few or too many flags also shows this count. Select a revealed number to open its covered neighbors when the adjacent flag count matches the number. Incorrect flags can make this move lose the game.

Use arrow keys to move around the board, Enter or Space for the selected action, and F to toggle a flag. Home and End move to the ends of a row. You can still navigate the board after a game ends. Flag mode and Reveal mode are also regular keyboard-accessible buttons. Larger boards scroll within the playfield; Meadow is the most comfortable phone board.

The clock starts at the first reveal. Pause hides the board and stops the clock; leaving the tab pauses an active game automatically. Replay board returns to the same opening if one has been chosen. New board uses a new seed. Progress is not saved when you refresh.

Short sounds accompany reveals, flags, blocked actions, and outcomes after your first interaction. Sound on/off remembers your preference on this device. Sounds stop when the tab is hidden. Expand opens a fullscreen view when supported, or an expanded page view otherwise. Use Exit view or Escape to leave.

Share board includes the difficulty, seed, and first opening, so another person receives the same layout with only the opening revealed. A seed shared before the first reveal also depends on which square the recipient opens. There are no accounts, streaks, purchases, or leaderboards.

## How the rules are checked

The renderer uses the same TypeScript rules as the tests and headless simulation. Tests cover safe openings, counts, flags, flood reveals, correct and incorrect chords, winning, losing, replay, and elapsed time. The simple simulation player only sees revealed numbers and flags. It is a correctness exercise, not a measure of human difficulty or proof that every board is solvable without guessing.
