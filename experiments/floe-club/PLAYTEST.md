# Floe Club playtest

## What to learn

Read the next contact, decide whether the opponent can dislodge a scoring stone, then change the weight in flight. The first open rink makes an apparently perfect center draw easy to answer. Split Rock demands a different line. Later, guarding the rings may cost the separate star, and a snow patch can turn a drive into a short draw. The last throw alternates. There is no elimination, even after an expensive miss.

## Pacing and challenge

Run `node --import tsx experiments/floe-club/tour.ts` from the repository. This runs the shipping fixed-step physics to rest, counting game seconds at normal presentation rates (player 1×, Otter 2×). The simulations don't wait for the visible 950 ms opponent line on each of 50 replies. No player thinking or input time is included. All 60 tours finish and each lasts ten ends.

| Player policy | Wins / 12 | Travel seconds, min / median sample / max |
| --- | --- | --- |
| Always draw to center | 0 | 557 / 569 / 575 |
| Cycle all three bends to center | 0 | 557 / 572 / 579 |
| Compare draws, takeouts and stars | 8 | 554 / 570 / 591 |
| Same decisions with automatic snow sweeping | 7 | 554 / 571 / 590 |
| Tighter aim and snow sweeping | 8 | 545 / 564 / 586 |

Each row uses the same seeds. Tactical players evaluate public positions before sampling execution error of ±12 rink units on each axis (±5 for precision, ±14 for Otter). They have no knowledge of future throws. Tactics without brushing won the first tour 9–5, lost the second 9–10 and won the tenth 11–7. Automatic sweeping is situational. It can overshoot a star or a useful guard. A live dashed marker now shows where a stone will coast if released. This makes short manual corrections possible.

A normal-speed desktop Chromium tour with tactical scripted mouse and keyboard input took 658.35 seconds (10 min 58 s), including input and screenshot overhead. It finished 9–6. This run used the first playable build, before the spacing adjustments to stars and floes, and no artificial clock. The final-build touch replay used a controlled clock and separately verified the ending.

Including the opponent line gives medians just over ten minutes before choosing shots. For perspective, an assumed five seconds per throw adds 4 min 10 s. These are software proxies. There is no human timing distribution.

## Verification and changes

- Nine focused tests cover scoring, equal distances, bonus capture, 1,500 generated layouts, delivery, impacts, curves, banking, snow, brush limits, ten-end progression and save validation. A wider layout sweep found overlapping stars and rings, so the star now stays farther outside. The same sweep identified a snow and rock intersection on Moon Drift.
- A fresh independent reviewer tried a full accelerated straight-shot loss (6–16). Following that review the end score updates immediately. The targeting ring now breaks into arcs drawn beneath the stones so it leaves the white scoring pips visible. Drive retains its weight warning during aim.
- The original desktop Sweep moved 53 px above Slide. On the revised 1366 × 768 layout both buttons occupy the same 252 × 54 px rectangle. Verified dragging, bend keys, holding at the original pointer location, pause and resume in flight, mute, fullscreen entry and exit, reload and restart. The browser default Escape action originally closed the pause dialog on the same keypress. Preventing the default on opening fixed it, verified with two separate presses.
- In a warmed-up headless Chromium sample at 1366 × 768, DPR 1, ANGLE SwiftShader, 105 frames over 1.75 s gave 105 distinct on-screen stone positions with 16.7 ms median and 95th percentile frame intervals. This says nothing about hardware refresh guarantees.
- Sampled Web Audio from the connected graph in Chromium. The original brush sounded clicky and the glide was mostly silent. Added a filtered sliding texture tied to speed, longer varied brush noise and a softer onset. Heard the launch, brushing rhythm and pause in the revised sample. Mute returned zero samples. No speaker or real-device listening test.
- A controlled-clock 390 × 844 touch tour finished 12–6, including mid-tour reload, scorecard persistence, fresh rinks, corrupt data and storage failure. Also inspected 320 × 640, 360 × 740, 844 × 390 landscape, tablet and desktop. Small screens make close aim harder. Pinpoint touch accuracy, fatigue across human tours and screen-reader play remain unverified. Another hour would be best spent trying a magnified touch reticle with players on physical phones.

## Short shots and results pass

- Replayed seed 3 in fresh headless Chromium. A straight shot aimed at (180, 272) still stopped at y = 272, with Otter scoring near center. The opening now names short shots and the slider follows rink aim. Tested Home, End, bend, Drive, keyboard launch, pause and resume. At 1366 × 768, DPR 1, a 1.07 s sample after resuming had 65 distinct rendered stone positions, median and p95 frame intervals of 16.7 ms.
- Replayed the same final shot on Star cove. The 0–1 loss used to change a label while the tour became tied. Now Otter leaps, the red stone earns a visible +1 and the tour shows 2–2. Advancing immediately kept the correct card. On an unfamiliar Moon drift (seed 329), a left bend and brief sweep followed by Otter's reply left four ring points and the star to Otter. Inspected the staggered count in progress.
- Played final throws from constructed Crown inlet checkpoints with touch controls. Tested a 2–0 win, 0–1 loss and 1–1 split, cup screen, reload and restart. Heard the point chimes and separate rising, falling and alternating end and cup phrases in recordings from Chromium's audio graph. With mute and reduced motion the split still showed both owners, no audio graph started, and there were no result animations.
- Checked production layouts and accessibility snapshots, including the Short–Long slider. The first pass clipped tools at 320 × 640 and moved Sweep on tablet. Rechecked those sizes after fitting the controls, plus 390 × 844, 568 × 320, 667 × 375, 844 × 390 and desktop. Slide and Sweep stayed aligned. The smallest rink still makes precise taps and tiny scoring marks harder to read, so the text also identifies the point owners.
- Ran npm run check and npm run visual -- floe-club. These were scripted samples with simulated checkpoints, not a new full-tour timing study. No physical phone, speaker, screen reader or first-time human test.
