# Bellhaven playtest notes

The central decision is when to move a switch. You can prepare distant branches while the leading train is on the way, but setting the root too soon sends that leader off course. A pair sharing a spring switch can need no inputs or two quick corrections. A mail train arriving in the middle of that pair makes it worth spending a whistle before the refill. Each district changes the layout, traffic or switch behaviour. A player who finishes with spare tickets can trade Local recovery for the higher-scoring Express timetable.

## What changed after play

A fresh-context reviewer used the visible queue and numbered switches to reach Cider Quay at normal speed with six deliveries, five misses and one ticket. On the choice screen that last ticket was invisible. The screen now shows the balance, recovery limit and tighter Express spacing. The reviewer liked the gold routes, instant switch response and specific wrong-turn messages, but a train hid its switch just when the crossing mattered most.

The first art pass put a round symbol over almost the entire engine. Comparing the moving train on the bridge and in a crowded Central crossing led to a longer carriage that follows the previous rail around bends, a visible headlamp, pier supports, a second arrow down each gold track, persistent numbers and a brief crossing pulse. I moved the tunnel inward to fit the carriage and explained centre crossings at the start. Short phones now use a more compact desk. In recordings the old slow cue sounded too much like a departure. The new whistle holds two blasts with a descending second chord.

## Timing and challenge

I ran the production TypeScript rules against wall time in parallel, sampling elapsed time about every 100 ms. Automated dispatchers acted on moving trains only, with at most one flip per decision and no future departures or whistles. District changes were immediate, with no added thinking time. Early means sorting visible trains by next arrival and correcting the first unset switch, reserving each switch for its nearest arrival. Late uses that policy only in the final second before each crossing.

| Seed | Policy and decision interval | First playable wall time | Deliveries / misses | Final rules time |
| --- | --- | --- | --- | --- |
| 1 | Early Local, 0.70 s | 11m07s | 138 / 0 | 11m03s |
| 2 | Early Express, 0.84 s | 11m23s | 159 / 0 | 11m20s |
| 10 | Early Local, 0.90 s | 11m09s | 138 / 0 | 11m06s |
| 17 | Late Local, 0.74 s | 11m06s | 135 / 3 | 11m03s |

The final column replays the same policies in fixed 100 ms simulation steps after shortening the approach by 24 map units. Late seed 17 then missed two. Early seeds 1, 2 and 10 used 208, 236 and 216 flips respectively. Their final districts put springs on switches 2/4/6/7, 3/5/6/7 and 1/2/5/7. On seed 10 the root flips after each crossing. Neither of the first two runs has that behaviour at Central.

On the final rules, seeds 1–50 with no changes all lost, averaging 49 seconds. With one decision per 0.9 seconds, Early Local finished 50/50 with no misses and Late Local finished 27/50 with 9.18 misses on average across all attempts. Slowing decisions to 1.8 seconds gave Early Local 14/50 and Early Express 0/50. At 0.9 seconds Early Express finished 50/50. These policies know map distances and never misread a symbol. Human success rates and first-time thinking pauses remain unmeasured.

## Verification

- `npm run test -- experiments/bellhaven` covers 80 maps, route commitment, spacing, whistle timing, loss, both full wins, spring handling, mail, replay and damaged saves. Use `npm run check` for the release gate and `npm run visual -- bellhaven` for stills.
- With a controlled animation clock in fresh headless Chromium, UI clicks from the opening reached 52,950 Express points on seed 2, 31,050 Local points on seed 10 and a 200-point first-district loss on seed 17 with no switches. Reload and replay worked at the end. Separately checked real-time keyboard, mouse and emulated touch, quick repeated whistles, mute, pause and reload, corrupt data, expansion, restart, reduced motion and late traffic. Inspected 1366×768, 390×844, 375×667, 320×568 and 844×390 layouts. On the smallest device the secondary toolbar can scroll on the longer between-district screen.
- At 1366×768, DPR 1, the warmed Central scene yielded 60 distinct downsampled canvas hashes over 983 ms. Median and 95th percentile animation intervals were 16.7 ms. This headless Windows sample cannot establish physical-device performance. Listened to an 18-second recording of the Web Audio mix and verified that a muted switch created no new oscillators.
- No physical phone, speakers or screen-reader speech tested. Another hour with human players would help tune how quickly paired departures arrive, especially with the root spring. The current renderer labels switches for keyboard control, but following moving trains still requires vision.
