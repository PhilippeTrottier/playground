# Dice orchard

A six-day dice game. Five dice form the current hand; selected fruit survives rerolls, crows lock, and three crows bust. Fruit values, combination bonuses and six shuffled market orders make holding a mixed basket, a pair, or a rarer plum worth considering at different times. The target is 160 points. Four rolls at most per day; bank earlier at any time.

The central promise is a short orchard game in which the player shapes a hand rather than only choosing how many dice to risk. A second play changes the order schedule and dice; repeated play can develop judgment about which combinations to preserve, how far to chase an order, and when the current payout is enough. No holds or best moves are suggested in the UI.

`core.ts` owns seeded immutable rules. The UI and simulations submit the same roll/hold/bank/next actions. `Art.tsx` retains the original orchard illustration with a brighter palette. CSS moves each rerolled die through a throw and landing, lifts held dice, flies banked fruit to the market counter, and scatters a lost basket. Outcome totals wait for delivery. Pending actions finish on hiding the page; restart clears pending timers and motion. Reduced motion uses brief state changes. `audio.ts` synthesizes a small wood/pluck/chime/crow vocabulary, activates after a deliberate action, caps voices, and stops audio on hidden/unmount/mute. No external assets or new dependencies.

## Verification

- `npm.cmd run test -- experiments/dice-orchard/core.test.ts`
- `node --import tsx experiments/dice-orchard/simulate-cli.ts`
- `npm.cmd run check`
- PowerShell: `$env:DICE_ORCHARD_BROWSER='1'; npm.cmd run test -- experiments/dice-orchard/browser.test.ts`
- `npm.cmd run visual -- dice-orchard`

The optional browser test uses an owned loopback preview with an OS-assigned port and fresh headless Playwright contexts. Its captures/report go into ignored `.visual-checks/dice-orchard-review/`. It is skipped during ordinary tests so the repository gate does not need a browser installed. See REVIEW.md for the latest complete review, balance numbers, and environment limits.

Tests cover combination precedence and separate order bonuses, seeded order shuffling, immutability, selected holds, locked crows, randomness consumption, empty/all-held/invalid actions, protected earlier deliveries, fourth-roll bank/bust priority, day reset, exact selected-dice risk, complete winning/losing seasons, and deterministic replay. The browser check covers intermediate motion, keyboard holds, transfers, crow loss, core action sound node scheduling, mute, full seasons, replay, expanded view, cancellation and viewport fit.

## Policy assumptions

The simulation compares four policies using player-visible state only. First-roll banks immediately. Chase keeps the largest matching fruit group (ties prefer the higher-value fruit) and banks at two crows or four of a kind. Combinations uses exact expected score across all legal holds and remaining rolls but ignores orders when choosing. Market uses the same enumeration with the visible order included. The last two use symmetric face counts and memoized multinomial outcomes, not hidden future rolls. They maximize expected hand value, not season-goal win probability; they are stronger references, not a claim of optimal human play.

The first calibration used a 125 target; immediate banking succeeded too frequently. Raising the target to 160 rewards using holds while leaving substantial luck. Simulation metrics can reveal a dominant safe policy and whether orders affect decisions; they cannot establish enjoyment or human difficulty. There are no stakes, persistence, or guarantees that each seed can meet the goal.
