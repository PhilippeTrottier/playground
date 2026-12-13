# Pollen Rush playtest

## Independent drives

Both reviewers started without source, runs or solutions. They chose actions from visible frames in fresh headless Chromium. Playwright executed timed inputs. Checkpoints supplied middle and late starts after the cold play. No human timing claims.

- **87fa6af, first reviewer.** Identified the scarf, lanes and gold before About. On Daisy Downs, launching at 0.32 led to a burr at 2.72. A retry with a rightward pickup and leftward flight recovered first by 6.92. Compared the ground boost and airborne hoop in Copper Canyon, then finished Sunrise Summit second while winning the cup. Heard the shifting buzz, impact and rising pickup sounds. The high shell covered upcoming rows and the starting grid offered no preview.
- **c604c93, second development pass.** Compared the same Copper Canyon approach at 5.08 seconds on seed 981131. Lowering the flight arc opened the next wall above the shell. Added a projected landing mark, a trial away from the scored course, quarter splits against a retry best, and shorter captions. Added flight-to-ground sequences and a landing reward so the best time to fly can depend on the following pad. Varied the trackside plants and landmarks.
- **c604c93, second reviewer.** Holding a side and tapping Fly led at 0:22, dropped to fifth by 0:53 and finished fifth in 1:52.19. Sampled Copper Canyon and Firefly Fen. Swapping a straight flight for a left touchdown turned a 4.72-second collision into first at 5.02. On Summit, a planned closing route beat repeated flight by 7.74 seconds and nine fewer hits. Both left the inherited cup fourth. The point needed for third was hard to spot, the nearest rival could switch behind the player, and Daisy Downs thinned out from 0:35 to 0:55.
- **11911c7.** Added paired pickup and dodge lines in the middle of Daisy Downs. Show the next rider ahead, clear the blocked-flight caption on landing and give a final-quarter comparison and a replay target that accounts for a passed rival losing points. Verified at seed 523137 that second place, 44 to 47, gave a target of 1:37.90 to win the cup. Replayed wins, losses, retries and reloads in the browser. The second reviewer returned on this build. They reached halfway on three different openings at 0:59.01 hugging an edge, 0:56.69 zigzagging and 0:46.53 responding to gold. Summit's 1:45.88 and 1:51.72 finishes both correctly offered 1:41.34 for third. Their final continuity finding led to keeping that goal next to the personal best on retry, also verified after reload.

## Timing and challenge

In normal-speed Chromium on c604c93, seed 419783, a scripted cup won 56–33. Race clocks were 92.31, 87.37, 84.99, 94.08, 88.35, 87.54 and 91.33 seconds, totaling 10:25.97. Wall time was 10:35.07 with immediate menu navigation. The script knew the generated rows and used visible distance, flight status and charges, steering one lane per decision. No accelerated clock. After the opening weave changed, repeated the affected race on 11911c7 with the same seed in 92.63 seconds, 95.74 wall. Remaining courses and rival drives were unchanged.

For repeatable comparisons use `trackTest(seed, strategy)` and `trial(results)` in `trials.ts` with Node and tsx. The final comparison used seeds 713821, 81228, 20314, 53296, 583172, 313227, 889011, 1320914, 99018 and 32001. These use the rules from 11911c7 in full fixed-step simulations at a decision every 0.2 s, excluding menus, with identical rival drives per seed.

| Strategy | Mean cup time | Cups won |
| --- | ---: | ---: |
| Stay centered | 16:16 | 0/10 |
| Hold right and repeatedly launch | 15:53 | 0/10 |
| Repeated launches in center | 15:08 | 0/10 |
| Follow ground rewards only | 13:05 | 0/10 |
| Steer precisely to ground rewards and launch whenever possible | 11:11 | 10/10 |
| Take hoops and time flights for obstacles | 10:19 | 10/10 |
| Also line up pad landings | 10:06 | 10/10 |

The strongest shortcut still needs continuous steering. It won 52 of 70 races, versus 70 with deliberate routes. Sampling every 0.5 s at 22 m reduced those cup wins to six versus nine, with mean times of 11:34 and 11:27. At 0.7 s and 18 m neither won a cup. The fastest automated pad run took 9:58. This tests control sensitivity and gives a plausible 10–16 minute range, not a human distribution. The cup runs all seven races even after setbacks.

At 109 m in Firefly Fen, the first seed offers a gap one lane right followed by the far right. The second keeps both gaps one lane right. The tenth offers two right-side hoops above burrs or a left-side ground route. The same deliberate driver took 45, 32 and 40 hoops on those three courses.

## Browser checks and limits

Playwright checks covered keyboard, tap, drag, held steering, pause, in-flight rotation, corrupt storage, mute, reload, retry, expansion, reduced motion and distinct finishes. Inspected 1366×768 and both phone orientations down to 320×568 and 568×320. Listened to captured Web Audio during collection, impact, launch and steering. On the first build a warmed 1366×768 headless Chromium sample at DPR 1 with SwiftShader reported 150 frames in 2.52 s, 16.7 ms median and 16.8 ms p95. A track scanline changed across 140 distinct samples. No physical phone, speaker, screen reader or hardware frame-rate verification. Another hour would go toward a human steering and sound-fatigue session, especially on small phones and for experienced players who can already collect nearly every pickup.
