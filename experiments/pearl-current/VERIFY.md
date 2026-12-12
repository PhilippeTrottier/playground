# Pearl Current playtest notes

## What changed

The first design rewarded long words but made it too easy for a search to rush through the voyage. A search of paths up to seven letters using the full dictionary cleared ten reefs in 33 words. Raising the goals, giving players two more words per reef, doubling some pearl sites and rotating the flow midway made placement more consequential. The pleasure is finding a word that sweeps a group of pearls and leaves the star in a useful spot. On the second reef of seed 2468, HUGEST took four pearls in one word. The independent reviewer used Swap to place an E for OCEAN and take the last two pearls.

The reviewer cleared two reefs in 5 and 8 words, then tested a loss, rejected paths, touch, drag, backtracking and audio. The retry screen now shows the actual score after restarting. A last-word alert, larger numbered path markers, explicit bonus breakdown, labeled flow arrow, Stir confirmation and brighter pearl chime came out of that review. A second visual pass also replaced the large empty space on desktop with a scoring strip, tinted each location and added the palace illustration at the finish.

## Challenge and duration

A temporary diagnostic enumerated adjacent paths using only letters visible before each move and the same scoring and transition functions as play. To limit recognition, the diagnostic capped paths at seven letters and intersected accepted words with the first 3,500 or 10,000 entries from popular-english-words 1.0.2. Frequency is a rough English vocabulary proxy. This search sees more possible paths than a person will, including obscure short words. There was no lookahead, backtracking across submitted words or retry. The runs used seeds 1–50, reading-order tie breaks and Shallows routes unless marked Deep.

| Policy | 3,500 wins | 10,000 wins |
| --- | ---: | ---: |
| Shortest, longest or maximum points alone, tested separately | 0 each | 0 each |
| Points plus 4 per pearl, 12 once the goal is met | 10 | 28 |
| Same policy on Deep | 9 | 32 |
| Points plus 10 per pearl | 19 | 37 |

The last policy averaged 77 words per win with the smaller vocabulary (71–92) and 66 with the larger (57–78). Changing just one decision, using Stir when the best candidate missed every remaining pearl, raised the smaller-vocabulary result from 19 to 42 wins. Seeds 1, 2 and 10 respectively went from a 71-word win and losses at reefs 4 and 8 to wins in 67, 74 and 65 words. The smaller vocabulary exposed 10–52 distinct opening words, mean 27.3. At least eight unplayed words from the handpicked 468-word list were available across 7,390 sampled states with and without Stir. This does not guarantee every possible sequence will be winnable.

In fresh headless Chromium contexts the following paced runs used the first playable build, normal animation speed, visible button clicks or emulated touch, 170 ms between tile selections and **modeled** thinking pauses (4.5 s plus 610 ms per tile and a deterministic 0–2.2 s variation, 2.75 s per route choice). The elapsed column includes these pauses. The final interface also replayed both wins and a 13-word first-reef loss without these pauses.

| Seed and route | Outcome | Words | Elapsed | Modeled thinking |
| --- | --- | ---: | ---: | ---: |
| 1, Shallows desktop | 728 points | 71 | 11m44s | 10m30s |
| 24, Deep touch | 1,023 points | 91 | 14m56s | 13m15s |
| 35, Shallows touch | Lost on reef 3 | 25 | 3m56s | 3m30s |

I also selected words directly from displayed tile labels without a solver for the first two reefs of seed 2468. Those 15 words and the Deep choice took 79 seconds, including tool overhead and automated clicks. A fast, familiar player could beat ten minutes. A player taking 9–20 seconds per word would spend about 11–30 minutes on the 71–91 word routes. Full first-time human duration remains unmeasured.

## Checks and limits

- Run `npm run test -- experiments/pearl-current` for the recorded deep-route win, loss/retry, checkpoint recovery, duplicate letters, Qu, tools, scoring, currents and opening diversity. Run `npm run check` for the full release gate and `npm run visual -- pearl-current` or `npm run visual -- gallery` for fresh captures.
- Headless Chromium on Windows at 1366×768 and emulated touch at 390×844 reached the ending, reloaded mid-run and at the end, replayed and started fresh. Checked last-word loss, retry, tap, drag, keyboard, swap, Stir, rejection, sound persistence, reduced motion, expansion fallback, corrupt and unavailable storage. Rapid clicking exposed stray scrolling during falls. Preventing moving tile faces from intercepting input and settling animations on the next press removed it on both complete replay paths.
- A warmed 1366×768 sample at DPR 1 on the EASTERN cascade captured 54 animation frames in 883 ms, median and 95th percentile 16.7 ms. Three tile faces showed 22, 20 and 20 distinct vertical positions. This headless diagnostic does not establish physical screen performance.
- Heard the Web Audio graph through an in-memory recording of taps, submission, pearl collection, rejection and stirring. Verified muted taps created no oscillators. No physical phone, speakers or screen-reader speech were tested. Another hour with fresh players would be most useful for measuring actual word-search time and whether the final double sites feel fair.

## Route comparison playtest

Reef two of seed 24 used to offer only the goals, bonuses and arrows. Seeing the letters and pearl sites together made a specific opening worth trying. READY on Shallows earned 9 points and two pearls. YEARS on Deep earned 7 and one, with the prospect of 25 more points for clearing the reef. The first comparison pass remembered the traces, but it was easy to forget the other score. The switch button now carries the other valid trace’s points and pearl count.

For a narrow check of variety, I enumerated opening paths from the board generator’s small vocabulary, intersected with the accepted words. On reef two of seeds 1–50, ranking an opening by points plus 10 per pearl favored Deep 31 times, Shallows 13 times and tied six times. For example, seed 1 offered LIT through three pearls on Deep while seed 3 favored DOT through two on Shallows. This compares openings only. It ignores the extra cost and reward of clearing Deep. The original 13-word limit, goals, draws and replay format still apply. The paced runs above predate scouting. Human comparison time and its effect on win rate remain unmeasured.

In fresh headless Chromium I compared READY and YEARS on desktop and emulated touch, checked the previews against all 25 live letters, pearl counts and star locations, switched repeatedly and committed a word. The same save recovered after reload. Rejected input, a canceled Stir and an invalid Swap left the route open. A paid tool locked it. The 91-word seed 24 replay finished on desktop and compact touch with 1,023 points after scouting all nine choices. I checked keyboard, reduced motion, mute and a recording from the browser’s Web Audio graph. Physical devices and screen-reader speech remain untested.

Moving the whole board during a switch made rapid automated input scroll the page 78 px. Animating only the faces kept the grid still through the same sequence. In a warmed 32-frame sample on Windows at 1366×768, DPR 1, the first face had 11 vertical positions in 517 ms, with median and 95th percentile frame intervals of 16.7 and 16.8 ms. These are headless measurements. A compact layout pass also kept route comparison, play and replay controls visible at 320×568 and 568×320. Another test with new players should check whether the cost of committing a tool is clear before their first swap.

## Data

`assets/words.txt` comes from the npm archive of an-array-of-english-words 2.0.0 (SHA-1 2d9de64929b864f1eff5bd53dead275ff1ac0c32). Filter index.json to lowercase ASCII words with at least three letters and join with line feeds. This gives 274,804 entries. The package's MIT license is preserved in assets/WORDS-LICENSE.txt and shown in Menu. No network dictionary, new runtime library or build dependency is needed.
