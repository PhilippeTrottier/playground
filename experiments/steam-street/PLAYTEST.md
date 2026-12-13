# Steam Street playtest

## Independent play

Two reviewers used fresh headless Chromium contexts with player instructions only. Both chose actions from the playfield. Scripts handled the input timings. These are agent observations, with no human playtime data.

- **b8616b1, first reviewer.** Cold read identified the keys and coin goal. The opening could deal four identical orders. Early lift and wrong sauce were recoverable. A drag and two keyboard deliveries made 18 coins in 12 seconds on night four. Burning and clearing a basket worked on night seven. Replaying the last 18 seconds from 85 produced 103 or 126 depending on refills and sauce choice. Both got the same ribbon. Preserve the expressive guests, match glow, sale chirp and direct manipulation. Give players something to plan during the first wait.
- **c8d3ab7.** Guaranteed a mixed first queue. Added a changeable refill that starts on lift, tour groups with shifting favorites, a three-coin burn cost and graded ribbons using the best attempts. In 60 tuning weeks starting at seed 44521, cycling with refills and matching available tickets earned 56 ribbons at one decision per second before the burn cost, 29 after. Planned refills earned 60 in either version.
- **c8d3ab7, second reviewer.** After a 9.4-second normal-speed opening, controlled-clock comparisons found a shortcut by 42 seconds on night four. Cycling fillings, trying every sauce in sequence and discarding leftovers earned Gold with 1,099 coins despite 37 walkouts in one continuous week. At 250 ms per key, night seven scored 153 blind against 187 deliberate. Both earned Bronze on that checkpoint. A closing setback ended at 79/125. The tour label looked like a promise about the next customer.
- **643a6d9, retest.** Removing just the hot tip still let the sweep earn Gold in 25 of 60 tuning weeks. Kept the plate recoverable for one coin. That gave the same simulated sweep one ribbon and zero golds. The reviewer replayed the night-seven comparison. The sweep earned 77 and the deliberate plan still earned 187, with ten walkouts versus two. The blind week earned three stamps. At normal speed a wrong Soy at 6.8 seconds and Chili at 7.5 paid one. Clarified the group preference, kept sale feedback on extra taps and added weekly service totals and a ribbon celebration.
- **b1123cb.** Replaced an unattainable gold prompt with the actual final goal. The first reviewer returned for a focused check on nights one and seven. Dragging straight to chili paid five and started the next pork immediately. A wrong sauce kept the bao on the plate, started the refill and paid one after correction. Four existing stamps correctly offered Bronze.

## Pacing and strategy

On c8d3ab7, seed 600173, a normal-speed Chromium week took 706.635 seconds including immediate menu navigation. The keyboard script sampled saved counter state about every 730 ms and planned refills. It made 639 inputs and waited at 301 polls, mostly with full baskets. By 17 seconds it had sent 16, 14 and 13 inputs on nights one, four and seven. Nightly scores of 159, 137, 162, 167, 195, 155 and 158 earned Gold with 202 orders, 181 hot, four burns and 11 walkouts. Scoring and text changed afterward. Seven 100-second services give 11:40 of play even after missed targets, with no forced retries. Both losses and wins last the week. Each full retry adds 1:40.

On b1123cb, a complete controlled-clock browser replay of that seed with a decision every 800 ms earned Gold, 1,121 coins and 201 sales. In a separate real-time mobile checkpoint on seed 271035, leaving a pea bao on the plate ended at 122/125. Adding lime while warm earned exactly 125 and the fifth stamp for Bronze.

Run `play(seed, style, interval)` from `trials.ts` with Node and tsx. These are first attempts over 100 held-out weeks at one decision per second, seeds 16937591 + 17851 × index starting at zero. Each player sees the current baskets, plate, tickets and one preview.

| Approach | Ribbons | Gold | Mean night 5 / 7 coins |
| --- | ---: | ---: | ---: |
| Pea only | 0 | 0 | 19 / 27 |
| One basket | 0 | 0 | 59 / 61 |
| Cycle fillings | 8 | 0 | 79 / 100 |
| Cycle with refill | 37 | 2 | 85 / 115 |
| Also discard surplus, match sauces | 95 | 31 | 111 / 127 |
| Serve earliest deadlines | 96 | 8 | 123 / 108 |
| Forecast cooking and prioritize express | 100 | 45 | 127 / 127 |
| Also queue refills | 100 | 94 | 154 / 149 |

The strongest shortcut still needs ticket matching. At 1.2 seconds per decision, cycling and discarding earned 60 ribbons versus 99 with planned refills. At 1.35 seconds the split was 3 vs 32. At 1.5 neither won. At 0.8 both won all weeks, with 61 vs 100 golds. In a separate 100 weeks starting at 380172, `sweep(seed, .25)` earned zero ribbons against 100 with planned refills at the same key interval.

The first, second and tenth weeks at 1.2 seconds opened night seven with pork/pork/yam, three peas and yam/yam/pork. The next refill was pork, pea and pea respectively. The last one anticipated the next group instead of cooking a third yam for a departing guest. Those nights scored 135, 91 and 109. The first run earned Gold, the others Silver.

## Presentation and limitations

Headless checks covered keyboard, click, drag, emulated touch, queued replacement and cancellation, mute, expansion, reset confirmation, invalid saves, reload, retry bests, reduced motion and both endings. Inspected layouts down to 320×568 and 568×320. A warmed 2.5 s sample at 1366×768, DPR 1, Chromium SwiftShader measured 150 frame intervals with 16.7 ms median and p95. The lantern had 151 distinct horizontal positions and flying bao had 43 vertical positions. The first reviewer heard captured tab audio and I listened to offline Web Audio renders of the cues.

A first batch still leaves several seconds for planning. Faster players can clear the early goals with room to spare. Another hour would go toward a human phone playtest of late order reading and sound fatigue. Physical touch, speakers, screen readers and hardware refresh rates remain unverified.
