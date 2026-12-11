# Dice orchard

A six-day push-your-luck game, with no real-time simulation or persistent state. `core.ts` owns all production rules; the React interface submits the same `pick`, `bank`, and `next` actions as the headless runner. New seasons use browser-generated seeds, and finished seasons can replay their original seed. Rendering and animation do not change game state.

## Verification

- `npm run test -- experiments/dice-orchard/core.test.ts`
- `node --import tsx experiments/dice-orchard/simulate-cli.ts`
- `npm run check`
- `npm run visual -- dice-orchard`

The focused tests cover immutable deterministic rolls, scoring, invalid actions, banking, protected earlier harvests, accumulated-crow loss, first-pick busts, the fourth-pick bank/bust boundary, daily reset, complete winning and losing seasons, frozen final actions, replay, and exact full-pick risk.

The simulation compares three transparent policies using only player-visible state:

- **Cautious:** five dice, bank after two picks or upon reaching two crows.
- **Bold:** always pick five dice until an automatic bank or crow bust.
- **Adaptive:** bank at two crows with at least 7 points, one crow with at least 16, or any basket of at least 24. Otherwise pick three dice at one crow and five at zero/two crows.

Each die is independent, with faces apple/apple/pear/pear/plum/crow and values 1/1/2/2/3/0. Crow risk is enumerated over every possible next pick (216 or 7,776 outcomes), rather than estimated from a sample.

| Crows already present | Three-die bust | Five-die bust |
| --- | ---: | ---: |
| 0 | 0.463% | 3.549% |
| 1 | 7.407% | 19.624% |
| 2 | 42.130% | 59.812% |

## Balance evidence

The goal is 80 points over six days, with a maximum of four picks per day. Review used seeds 1–3,000; a fresh range 100,001–103,000 checked the result. Each table row below represents 3,000 complete seasons, run with production rules. Percentages are rounded.

| Seed range | Policy | Mean score | 10th–90th percentile | Goal reached | Days busted | Picks/season |
| --- | --- | ---: | ---: | ---: | ---: | ---: |
| Review | Cautious | 72.80 | 51–93 | 35.8% | 13.3% | 10.78 |
| Review | Bold | 64.62 | 26–110 | 30.2% | 67.6% | 19.60 |
| Review | Adaptive | 83.18 | 56–110 | 57.7% | 18.9% | 14.34 |
| Fresh | Cautious | 73.09 | 52–93 | 36.7% | 13.0% | 10.79 |
| Fresh | Bold | 64.49 | 26–110 | 29.9% | 67.6% | 19.63 |
| Fresh | Adaptive | 83.19 | 56–109 | 57.8% | 19.1% | 14.36 |

On the fresh range, at least three consecutive busted days occurred in 0.6% of cautious, 62.5% of bold, and 2.1% of adaptive seasons. The longest observed streaks were four, six, and five days respectively. Bold play ended with zero points in 9.6% of seasons; neither other policy had a zero-point season in this sample. Earlier banked harvests are never exposed to a later bust.

Fresh-range score extremes were 11–116 (cautious), 0–216 (bold), and 7–151 (adaptive). More aggressive play sometimes produces much larger harvests but loses many more days; attentive banking improves consistency. This is a short game of judgment with real uncertainty, not a promise that every seed can reach the goal. These simple policies are illustrative, not optimal strategies, and the results do not establish human difficulty or enjoyment. Mobile verification is viewport/touch emulation, not a physical-device test.

No external assets, dependencies, sound, network calls, timers, or background loops are used. Animations are brief presentation-only feedback and respect reduced motion. Reloading discards the current season.
