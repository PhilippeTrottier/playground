# Thimblewick play notes

The useful question changes from “where can this cat go?” to “what would both possible cats block?” In Pocket Market, two cats share a line but every little patch needs its own cat. In Midnight Hall the patch quota changes between quilts. The final quilt brings bells, diamonds and all three letter pairs together. The last seam reveals the town blanket. All 126 quilts are on the main path. There is no clock, currency, required replay or optional area in the estimate.

## Trying an idea

In the original build (48c5fce), placing a cat in row 2, column 3 of Bun & Butter 3 immediately identified Patch 2 as short of space. Hayloft Twins 2 gave the same kind of warning in row 4, column 8. Both moves are legal. Hint also checked every mark against the answer. On the revised boards the same cats land with the usual chirp and dots. Tapping an already dotted square still explains its direct rule. The game only checks outstanding requirements at the finish. The deduction solver is outside the player bundle.

Try saves the current marks. A blue border shows the trial is active and dashed stitches distinguish each change, including removals. Keep and Rewind work even on a mistaken line of play. Both can be undone. On an unfamiliar Pocket Market 1 I placed four single-square cats, then used a two-square pocket to narrow the bottom rows. I could try the left of the two remaining green squares, see what happened to the neighbouring strip, then rewind with seven cats still in place. The illustrated guide teaches this kind of reasoning on a separate scrap. There is one trial at a time.

The repeatable comparison in `guessing.test.ts` uses four seeded starts per quilt. Both strategies try open squares without replacement and backtrack, allowing three placement attempts per required cat. This budget only applies to the experiment. The old-warning condition restores the prior shortage signal. Neither strategy knows the solution or uses Hint.

| Strategy | With old warning | Revised |
| --- | ---: | ---: |
| Try a random opening in the first available row | 94 / 504 | 8 / 504 |
| First count spaces in every unfinished group and choose the smallest surplus | 324 / 504 | 315 / 504 |

These are search outcomes. A person can still notice a shortage in the dots, and unrestricted backtracking can solve any quilt. The independent uniqueness check and the deduction route still cover all 126 quilts. No new human timing estimate was made. Future reviews should compare a player who probes for changes in messages, colour and sound with one who reads the clues, then verify that testing an idea only requires planning a few steps.

Fresh headless Chromium checks on the production build included the same two errors, right-click, keyboard, drag, undo, redo, clear, muted play, trial reloads, album detours and known-answer finishes for quilts 1, 17, 44, 99 and 126. Inspected desktop, 390 × 844 and 320 × 568 touch emulation, 844 × 390 landscape and the final blanket. A 100-frame Windows sample at 1366 × 768, DPR 1, spanned 1.65 seconds with 15 distinct cat widths including absence. Median and 95th percentile frame intervals were 16.7 and 16.8 ms. I listened to 3.35 seconds of captured Web Audio including the rising Try, Keep and descending Rewind cues, with peak amplitude 0.132. Physical touch, speaker balance and display refresh remain unverified.

## Original pacing evidence

Each chapter has 14 quilts. Run `npm run test -- experiments/thimblewick` to enumerate distinct solutions independently of the deduction solver, verify connected patches and play through the campaign. All 126 cat arrangements differ, each has one solution, and the path places 1,924 cats. The proof uses only the clues visible on the quilt. A group is a line, patch, neighbourhood or letter pair.

The five counts below are deduction steps, in this order.

1. A group has exactly as many spaces as cats needed.
2. More spaces remain, but every legal arrangement in a group uses particular squares.
3. Every arrangement touches one or more other squares, ruling them out.
4. A group necessarily fills the remaining quota of a second group.
5. A proposed mark eventually contradicts a clue. Ordinary deductions suffice to refute it.

A step can place several cats or exclude many squares. Dots applied automatically cost nothing. A brisk estimate allows 1.5, 4, 6, 8 and 15 seconds per step respectively for spotting and acting on it. That gives **193 minutes**. At 3, 6, 6, 10 and 18 seconds it gives **246 minutes**. At 1, 3, 4, 6 and 10 seconds it falls to **134 minutes**. These assumptions exclude failed attempts, story, replays, transitions and idle time. Expert shortcuts, other deduction orders and hints can shorten play. No uninterrupted human first play has been timed.

| Chapter | New decision | Steps by kind | Brisk minutes | Full route seconds | Sample seconds |
| --- | --- | --- | ---: | ---: | ---: |
| Button Lane | Read seams and leave space | 97 / 0 / 31 / 12 / 1 | 7.4 | 7.19 | 5.99 |
| Bun & Butter | Count around bells | 103 / 6 / 47 / 49 / 0 | 14.2 | 5.22 | 7.52 |
| The Post Loft | Choose between distant letters | 113 / 0 / 44 / 38 / 2 | 12.8 | 5.36 | 6.28 |
| Hayloft Twins | Fit two cats around buttons | 116 / 83 / 91 / 23 / 5 | 21.9 | 12.45 | 15.03 |
| Ferry Steps | Reconcile twins with bell counts | 124 / 90 / 143 / 20 / 6 | 27.6 | 12.37 | 17.14 |
| The Dye Works | Keep a single letter among twins | 140 / 67 / 130 / 28 / 4 | 25.7 | 11.50 | 10.46 |
| Glass Alley | Distinguish diagonal and all-neighbour counts | 120 / 85 / 116 / 21 / 11 | 25.8 | 11.57 | 15.07 |
| Pocket Market | Balance different line and patch counts | 207 / 28 / 189 / 12 / 1 | 27.8 | 11.90 | 15.62 |
| Midnight Hall | Combine clue types and changing quotas | 167 / 64 / 182 / 22 / 3 | 30.3 | 11.85 | 17.45 |

The last two columns measure execution with known solutions in fresh headless Chromium contexts. The full route used mouse clicks at 1366 × 768 with reduced motion, checked each result, reloaded mid-quilt once per chapter and reloaded the ending. It took 89.41 seconds. The separate 390 × 844 touch sample played quilt 10 of each chapter at normal animation speed, entering every deduction including crosses and waiting for each mark to settle. Those 325 marks took 110.56 seconds. These timings include browser automation overhead and provide no measure of human thinking time.

## Original development

- At size eight there are only two ways to put two cats in every row and column without touching. Double-cat play now uses sizes nine and ten. An independent first-time reviewer cleared quilts 1, 3, 17, 29 and 43 unaided. The reviewer found quilt 17 harder than 43, where three small patches gave away six cats. On 29 and 43 the reviewer observed about 4 and 10 seconds of inspection and decisions plus 3.4 and 10.1 seconds of paced input. These are agent observations from two introductory puzzles.
- I kept 43 as the introduction to twins and replaced 43 other layouts. The old path had 675 deductions from touching and 181 from overlaps. The revised path has 973 and 225. In Pocket Market and Midnight Hall the number of one-square patches fell from 78 to 36. Only six quilts now fall to forced placements alone in the fixed solver order. Removing the special clues stalled the solver on 73 of the 90 quilts with bells, diamonds or letters. The replacement puzzles were checked by enumeration and browser replay. The reviewer played the earlier build.
- The first street changed mainly in colour. The second has a landmark for each district, a visible thread of progress and a cat portrait on taller phones. Comparing captures led to a compact tool row on the shortest phones. The reviewer saw two identical outlines after a drag. Focus now has a dark outline with dashes and hover uses a light solid edge. Paired letters keep a larger corner tag. Fast strokes fill intermediate squares and undo together.
- I listened to Web Audio captures before and after lowering the cat chirp and strengthening the completion chord. The 3.48-second production sample peaked at 0.116 full scale and included placement, rejection, lifting, crossing, erasure, undo, redo, hint and completion. Muting prevented new voices. A 100-frame sample at 1366 × 768, DPR 1, Windows headless Chromium with SwiftShader covered 1.77 seconds and 16 distinct animated cat widths. Median and 95th percentile frame intervals were 16.7 and 16.8 ms. This does not establish physical display performance.

## Original recovery and limits

Checked touch, mouse, keyboard, drag, a blocked placement, a mistaken cross, restart and undo, visiting a solved quilt with work pending, confirmed deletion, mute across reload, denied storage, corrupt saves, backup recovery, the guide, fullscreen and its expanded fallback. The album and previous save live on the device. Undo history ends on reload. Clearing browser storage loses both copies.

The densest phone grids still need careful aim. Physical touch, speaker balance, screen-reader speech and long-session fatigue remain unverified. Another session would be best spent timing unfamiliar human players through the switch from Glass Alley to Pocket Market and checking how often they use hints.
