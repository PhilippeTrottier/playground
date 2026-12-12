## Playing

Reveal every square that does not contain a mine. A number tells you how many mines touch that square, including diagonals. The first revealed square and its neighbors are always safe. Choose **Classic** for the original layouts, where you may have to guess, or **No guess** for a board you can solve by deduction from your chosen opening. Both modes let you make mistakes. Changing rules starts a fresh board.

Click to reveal. Right-click to flag, or choose Flag mode for touch screens. Hover over a number or move keyboard focus to it to highlight adjacent flags and covered squares. On touch screens, tapping a number with too few or too many flags also shows this count. Select a revealed number to open its covered neighbors when the adjacent flag count matches the number. Incorrect flags can make this move lose the game.

### Comparing numbers

After opening the board, choose **Compare** and select two numbers. Circles belong to A, squares with a gold outline belong to B and stripes mark covered squares shared by both. The counts subtract your flags, so check your assumptions. If A needs one mine in two squares and B needs two in those same squares plus one more, the extra square must contain a mine.

Select a number again to remove it or a third number to start a new comparison. In Compare mode even right-click and F only inspect. Choose **Reveal** or **Flag** to return to play. Once every mine is correctly flagged, all other squares are safe.

### Controls and sharing

Use arrow keys to move around the board, Enter or Space for the selected action, and F to toggle a flag. Home and End move to the ends of a row. You can still navigate the board after a game ends. Flag mode and Reveal mode are also regular keyboard-accessible buttons. Larger boards scroll within the playfield; Meadow is the most comfortable phone board.

The clock starts at the first reveal. Pause hides the board and stops the clock; leaving the tab pauses an active game automatically. Replay board returns to the same opening if one has been chosen. New board uses a new seed. Progress is not saved when you refresh.

Short sounds accompany reveals, flags, blocked actions, and outcomes after your first interaction. Sound on/off remembers your preference on this device. Sounds stop when the tab is hidden. Expand opens a fullscreen view when supported, or an expanded page view otherwise. Use Exit view or Escape to leave.

Share board includes the rules, difficulty, seed, and first opening, so another person receives the same layout with only the opening revealed. A seed shared before the first reveal also depends on which square the recipient opens. There are no accounts, streaks, purchases, or leaderboards.

## How the rules are checked

The renderer uses the same TypeScript rules as the tests and headless simulation. Tests cover safe openings, counts, flags, flood reveals, correct and incorrect chords, winning, losing, replay, and elapsed time. No guess checks each candidate layout using single numbers, overlapping groups and the total mine count. A board is accepted only when those deductions suffice. The game never moves mines after the first reveal.
