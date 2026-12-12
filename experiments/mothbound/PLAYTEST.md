# Mothbound play notes

The pleasure is finding a landing where there is no wall. Early on, moving Tide into the path of Sun can look like a mistake. Later, the same idea lets three moths stage a precise landing through a well and a turn. One flight always counts as one move, regardless of distance. The moon and the hatchlings return after the last garden. There is no time gate, currency or optional objective in the main path.

## How much play is here?

All 168 gardens are distinct and required. Each chapter has twelve. The fixed maps were selected from candidate layouts using the production rules, checking reachability, route length, use of the moths and interactions with the new terrain. A breadth-first search from each opening yields 2,475 flights. This gives a lower bound on moves. The search orders moths Sun, Tide, Rose and directions up, right, down, left. Other optimal routes can visit flowers in another order.

A first-play **estimate** uses the intervals between first lighting each flower, starting at entry. Count a ring only once even if a keeper has to leave. The campaign test in `core.test.ts` checks 105 intervals of 1–2 moves, 102 of 3–4, 95 of 5–6 and 164 of 7 or more. Longer intervals often involve setting up a stop with another moth, timing the shutters or reserving a shell. The longest spans 19 moves. A greedy probe searched up to four flights for any new light, committed to the nearest one and stopped at a dead end or repeated state. It cleared only 11 gardens. Extending the horizon to eight flights cleared 82. This tests how often short plans work.

The pacing column allows 6, 18, 35 and 65 seconds per respective interval for reading the board, planning and execution. This gives **274 minutes**. A faster assumption of 4, 12, 25 and 45 seconds gives **190 minutes**. Neither includes extra retries, hints, optional replays, reading the story or idle time. These are explicit assumptions. A fast expert or repeated use of the one-step hint can finish much sooner. There has been no uninterrupted three-hour human playtest.

| Chapter | New problem or combination | Minimum flights | First lights by interval size | Estimated minutes | Browser route seconds |
| --- | --- | ---: | --- | ---: | ---: |
| Honey Hill | Slide, stop and return for missed flowers | 86 | 6 / 11 / 3 / 3 | 8.9 | 9.82 |
| Riverglass | Use a moving stop and match wings | 114 | 3 / 6 / 5 / 7 | 12.6 | 10.73 |
| Canopy Choir | Choose an order across several flowers | 186 | 10 / 11 / 15 / 6 | 19.6 | 17.42 |
| Twin Wells | Plan the exit from a distant well | 147 | 7 / 8 / 9 / 7 | 15.9 | 13.99 |
| Clockvine | Spend flights to change shutters | 155 | 3 / 12 / 8 / 8 | 17.2 | 14.41 |
| Sailgrass | Predict a turn partway through a flight | 166 | 5 / 9 / 8 / 9 | 17.6 | 15.13 |
| The Narrows | Preserve phase through winds and wells | 204 | 7 / 6 / 6 / 13 | 20.1 | 18.41 |
| Amber Banks | Spend one-use stops | 155 | 6 / 8 / 7 / 10 | 17.9 | 14.18 |
| Drift Garden | Protect a shell through a winding approach | 190 | 6 / 5 / 7 / 14 | 21.4 | 17.50 |
| Star Ledger | Obey a fixed order | 241 | 9 / 6 / 13 / 15 | 26.5 | 21.56 |
| Lantern Watch | Leave keepers on rings | 259 | 9 / 3 / 2 / 25 | 30.1 | 22.98 |
| Bell Crossing | Set up the other moth on every turn | 262 | 7 / 7 / 1 / 25 | 30.5 | 27.33 |
| Silk Harbour | Coordinate a third moth | 144 | 12 / 7 / 5 / 10 | 17.1 | 13.86 |
| Moonrise | Combine numbered landings, turns, shells and shutters | 166 | 15 / 3 / 6 / 12 | 18.9 | 15.78 |

The browser column measures automated execution in the production UI (233.36 seconds in total) with reduced motion, including key input, animation, navigation and selected reloads. The route was known in advance. A separate normal-animation run through Lantern Watch and Bell Crossing took 83.28 and 83.53 seconds respectively with solutions known. Neither replay supplies the player time estimate.

## What changed in play

- A fresh read-only reviewer played without hints through Honey Hill 1–5 in 2, 3, 5, 5 and 9 flights, and cleared the first gardens of Riverglass, Twin Wells, Clockvine, Sailgrass and Amber Banks in 3–5 flights each. Most introductions took roughly 5–15 seconds including planning and tool overhead. Star Ledger 1 remained unresolved after more than 75 seconds before the first hint request. No complete first-player timing is inferred from these samples.
- The original twelve chapters had a faster estimate below three hours. I added Lantern Watch and Bell Crossing after that review to test two different kinds of coordination. The automated route and input checks cover these chapters. They have not had a second independent review.
- The first treatment changed mainly the sky colour. The second added location-specific silhouettes, visible hatchlings and distinct chapter chimes. The reviewer found identical edge and stone rejection messages and missed story text on a phone. Rejections now identify the obstacle. The story is available in the guide and atlas, and on tall phones during chapter openings.
- A rule audit found a shell breaking beyond a well with no landing space. A crossing without a landing now leaves that shell intact. The fourth Drift Garden depended on the old behaviour and was replaced. A regression fixture covers the crossing.

## Verification and remaining risks

- Run `npm run test -- experiments/mothbound` to solve and replay every board, test mechanics, reload each chapter ending, preserve the pending garden while revisiting and exercise malformed and denied storage. The atlas retains best counts separately from the unfinished path. A backup tracks the previous save. No off-device progress recovery is available.
- Headless Chromium used fresh contexts on a loopback production preview. The full route checked the save after each key move, crossed all chapter boundaries, reloaded mid-garden including an alternating turn and reloaded the ending. Additional checks covered pointer drag, touch tap, swipe cancellation, keyboard, two rapid flights, reset during reverse animation, blocked stone versus edge, restart, hints, muted audio, guide, atlas, confirmed deletion, denied storage, native fullscreen and the expanded fallback.
- Inspected desktop and touch captures, including 1366 × 768, 390 × 844, the final board and the gallery thumbnail. Checked opening control positions at 320 × 568, 375 × 667, 800 × 600 and 1440 × 1000 as well. At 1366 × 768, DPR 1, headless Chromium with SwiftShader, 100 warmed animation callbacks over 1.65 s showed 29 changing sprite positions over two flights. Median and 95th percentile intervals were both about 16.7 ms. This does not establish physical display performance.
- Listened to a short Web Audio recording of flight, rejection, undo and completion. A later 2.04 s capture peaked at 0.125 full scale. The reviewer also heard a separate sample. Physical touch precision, speaker balance, long-session fatigue and the time a first-time human takes on the hardest combinations need further playtesting. The most useful next session would time unfamiliar players on Lantern Watch and Bell Crossing and watch for repeated reliance on hints.

## Short-screen playtest · 2026-12-12

At 667×375, Honey Hill's first flower was below the screen and the bottom of Undo sat at y=595. Swiping on the garden launches a moth. Reaching Undo required scrolling outside the garden, which left the upper rows out of sight. The garden now sits beside its controls on short, wide screens. After a flight, Undo, a two-flight win and Next garden, the playing surface stayed between y=80 and y=355 without scrolling. A second pass brought the ending buttons and the longer Lantern Watch heading into view at 568×320.

- In fresh headless Chromium, tested the opening through the second garden, the atlas, guide and full view at 320×568, 390×844, 568×320, 667×375, 844×390 and 1366×768. Checked enlarged text with a 24px root font and the fallback when fullscreen was unavailable. Enlarged controls can wrap and the page can scroll.
- Replayed 148 flights on 11 gardens using known solutions from separate checkpoints. Included turn passing across reload, three moths and the ending. The unchanged rules test solves all 168 gardens in 2,475 flights. The pacing estimates above still apply. Replay timing measures input and animation only.
- At 667×375 and DPR 1, 84 warmed animation samples over 1.38 seconds showed 18 horizontal positions during a swipe. Median and 95th percentile intervals were both 16.7 ms. Heard a short Web Audio capture including a blocked flight, undo and completion. Muted replay started no voices.

A useful next check is to try the densest gardens on a physical phone with browser controls visible. Emulation leaves finger accuracy, device audio and hardware frame pacing unverified.
