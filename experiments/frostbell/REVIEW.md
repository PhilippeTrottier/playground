# Frostbell design and checks

## Promise

Lay out a maze that makes the most of the buildings you discover, then defend its weak spots yourself as a skating fox. Greed can pay for late upgrades, but every coin left in the bank means another gap to cover. The player controls when to commit to a lane, which threats to focus and where to vault. Stars and the charged bell fire on their own.

The return trip should reward reading a different map, planning around a different Santa gate and finding another combination of tower plans and ornaments. A familiar placement or favorite upgrade should sometimes be the wrong move.

## Towers and skating · 2026-12-12

The whole-run figure from the first review concealed the opening. At 48c5fce, seed 151's Expert keyboard pilot stopped the first 50 toys without **any** tower damage. Across seeds 151–162, even counting every burn as a tower hit, Adaptive towers dealt at most 0%, 1% and 10% in wave 1, wave 2 and waves 3–5 respectively, rounded. On all twelve maps a pilot without buildings kept full health for the first two waves. Holding F and tapping R added work without solving the problem.

Stars now auto-cast with optional mouse focus. The bell holds its charge until at least one vulnerable target is within its circle. A vault through a toy gives towers four seconds to land a double hit. The gold ×2 tag changes to a starburst label and a two-note chime on contact. Tower shots have colored trails and the radar shows firing positions. The HUD counts finishing blows and wave summaries show the towers' share of actual damage. Mixed burns split by source, with a lethal tick going to the larger share. Santa's departing escorts count as stops without a finishing blow.

The first revision still gave Adaptive towers only 32% and 18% of early damage on the twelve tuning seeds. I lowered early fox power, raised tower power and eased the third-wave jump in toy health. The opening pilots now grow their reserves over five waves, spending more up front. To separate the new balance from that change, I also replayed the **original** seed 151 planning checkpoints with the same keyboard policy. On waves one and two the original towers now dealt 53% and 51%, finishing 44 of 50. On wave eight they dealt 70% and on wave eighteen 84%. This was a checkpoint comparison with fresh movement decisions. A continuous new keyboard run won in 1,232 simulated combat seconds with 24 health and all six stars.

With the same 64 coins and no skating on wave one of seed 151, a Hearth at (10, 1) and canes at (13, 3) and (10, 4) stopped the pack with 86% tower damage. Moving those towers near the tree to (12, 10), (10, 12) and (10, 9) also protected all 24 health, with 64% tower damage. The same purchases at (0, 0), (0, 2) and (0, 4) left the route uncovered and lost the tree. The opening forecasts now flag an uncovered gate, including after a sale or upgrade.

### Fresh boards

Run `node --input-type=module -e "import { towerStudy } from './experiments/frostbell/measure.ts'; towerStudy()"` in the root under Node 24. The 48 seeds 321701–321748 were separate from tuning. Adaptive and the fixed lists used the same 17-site budget and nine-tick steering interval. Expert used 84 sites, faster reactions and its own economy. Each list may take fallbacks and adapt placements. These are simulations, with perfect position information and no human camera or planning time.

| Policy | Reached Santa | Won out of 48 |
| --- | ---: | ---: |
| Adaptive | 41 | 28 |
| Expert | 45 | 41 |
| Candle | 22 | 21 |
| Hearth | 23 | 14 |
| Clockwork | 16 | 10 |
| Evergreen | 34 | 10 |
| Choir | 24 | 6 |
| Adaptive, keyboard only | 38 | 27 |
| Adaptive, eight sites | 34 | 18 |
| Adaptive, spend early | 42 | 24 |
| Adaptive, no vault | 23 | 10 |
| Camp at tree | 10 | 2 |
| Stand still | 0 | 0 |
| Canes only | 23 | 0 |
| No buildings | 0 | 0 |

Adaptive tower shares pool actual damage / stops **including losses**. Wave 1 had 57% / 84%, wave 2 had 53% / 82%, waves 3–5 had 70% / 83%, waves 6–12 had 75% / 84%, waves 13–17 had 75% / 81% and Santa had 85% / 72%. Overall, towers dealt 77% and finished 82%. Every no-building run ended by wave two. Seven Adaptive wins eluded all five lists. Seed 321706 used Frost fir, Chimes and North star together. Each fixed list also won at least once where the other four lost. Candle remains particularly strong against Santa. These samples do not establish optimal strategies or a human win rate.

Median winning combat took 18m53s Adaptive and 20m02s Expert. Adding an assumed 15–30 seconds per planning turn gives about 23–29 minutes. Expert won 85.4% with a wide 95% Wilson interval of 72.8–92.8%. Another pass should observe new players choosing between covering a second gate and extending a busy shared bend.

### Browser checks

Fresh headless Chromium covered the original and revised opening and wave eight, Santa's approach, Space, focus, mute, pause, reload and pre-change saves. A production run with the gate-side Hearth completed wave one with 87% tower damage and no leaks. I saw the vault tag and its conversion, confirmed the 587/880 Hz pair, heard the bell in recorded post-compressor output and restored the wave-two draft. Short excerpts included skating, attacks and Santa's entrance. Three samples peaked at 0.276, 0.348 and 0.263. Muting gave zero and pause suspended audio. The final 920×658 capture showed the uncovered north gate warning, its removal after building, the automatic bell pulse and the stable control row through cooldown. Pre-change wave-eight and wave-eighteen saves loaded. Physical speakers and long-session fatigue remain untested.

SwiftShader, DPR 1, 1366×768 with an 887×459 drawing buffer, changed on all 19 consecutive frame pairs over 1.12 seconds in wave one and 1.52 seconds in the finale. Median intervals were 67 and 83 ms respectively. At 920×658 with reduced motion, all 19 pairs changed over 0.83 seconds in wave eight. These software timings cannot predict hardware smoothness. The browser checks sampled later waves from checkpoints. The continuous full runs above used the production rules outside the renderer.

## Historical playtesting before automatic combat

The following results describe earlier builds and control schemes.

### What changed during playtesting

- A first balance pass let cheap walls and the fox clear almost anything. Very long mazes also stalled waves. Toys now accelerate after 18 steps, up to 2.35× speed. Group attacks can exploit the queues that remain. Turn bonuses reward corners.
- Tower pairs alone did too little to break fixed shopping lists. Seals now change between seeds. Their conditions tie damage to skating position, corners, chill or fire. One ornament can amplify several plans and a sale returns 80%, so changing course can be worth its cost.
- In one intermediate study Candle led spending on 39 of 91 successful adaptive boards. A Candle-first list then won 31/160 additional trials. I shortened Candle's range, reduced several base hits and raised matching ornaments from +70% to +100% of base damage. The following evaluation uses different seeds.
- I moved action controls onto the first plans, added a landing marker, exposed enemy health and leak cost, and added last-wave attacks to the tower inspector. A close-up shows Santa arriving even when the skater starts round a corner.

## Original balance check

Run `node --import tsx --input-type=module -e "import { study } from './experiments/frostbell/measure.ts'; study()"` in the repository root. This is a longer optional study. The fast tests include full winning and losing runs.

Each row uses the actual planning commands and the same 30 Hz battle as the renderer. No policy can see upcoming discoveries. Every run has a deterministic seed for the map, schedule and offers. Identical decisions and inputs give identical outcomes.

On 256 fresh seeds, 134901–135156, the first five players have fixed plan and perk priorities. They can take a fallback when a preferred plan is missing or paired against another favorite. They build their preferred available plans and cheap walls. They still adapt the **maze** to the current gates and the known Santa route. They use the same 17-site search budget, 70-coin reserve, nine-tick reactions and active skater as Adaptive. Saving scales down near the end and changes with tree health and the bank perk.

Adaptive also scores seal conditions, matching colors, existing towers and complementary effects. Expert uses the same draft logic with up to 84 valid sites per purchase, a 100-coin reserve, a final sale pass, four-tick reactions, more movement directions and more focused targeting.

| Policy | Wins | Win rate | 95% Wilson interval | Reached wave 18 |
| --- | ---: | ---: | ---: | ---: |
| Clockwork | 32 | 12.5% | 9.0–17.1% | 82 |
| Evergreen | 38 | 14.8% | 11.0–19.7% | 221 |
| Hearth | 29 | 11.3% | 8.0–15.8% | 86 |
| Choir | 18 | 7.0% | 4.5–10.8% | 185 |
| Candle | 38 | 14.8% | 11.0–19.7% | 45 |
| Adaptive | 93 | 36.3% | 30.7–42.4% | 178 |
| Expert | 187 | 73.0% | 67.3–78.1% | 228 |

Averaging the five fixed results **within each seed** gives 12.1% (approximate 95% interval 10.2–14.0%). The paired adaptive gain is 24.2 percentage points (18.4–30.0), using the sample spread of the 256 per-seed differences. Adaptive won 41 seeds on which all five fixed lists lost.

Winning Adaptive runs took 19m37s of combat at the median, with 10th–90th percentiles of 18m34s–21m11s. Expert took 20m18s (19m13s–21m36s). Adding an assumed 15–30 seconds for each of 18 planning turns puts the medians around 24–29 minutes. A slow planner can take longer. On Adaptive wins direct fox hits, vaults and the bell averaged 50% of all damage, counting burns separately. The final path averaged 43.4 steps for Adaptive and 53.4 for Expert.

### Which discoveries changed a win?

Adaptive's 93 wins used 45 different sets of four plans. In 33 wins the largest investment in a discovered tower was a later pick. Leading seals were Ember 27, Bend 24, Frost 22 and Fox 20. Candle still led 28 winning boards. Carousel led only one. The approaches are uneven.

| Seed | Final path | How Adaptive won despite all five fixed lists losing |
| --- | ---: | --- |
| 134914 | 63 | Opened Frost fir, later bought 295 coins of Frost Icicles. Three matching ornaments gave ×4 base damage and Thin ice rewarded the chill. |
| 135119 | 45 | Compound helped earn 223 interest. Four Ember ornaments boosted Hearth to ×5 base and Coal sack doubled its burns. |
| 134985 | 19 | Icicles and Cuckoos shared Bend. Three matching ornaments reinforced both in a much shorter corridor. |
| 135112 | 60 | A late North star joined Frost fir under the Fox seal. Four matching ornaments rewarded staying close to the targets. |

I also tested whether a more careful planner would reach the 80% goal. Master considers 128 sites per purchase, weighs upgrades against the current discoveries, changes reserves after a costly leak and emphasizes Santa's route earlier. On another 192 unused seeds (900001–900192), it won 143 (74.5%, Wilson interval 67.9–80.1%). Expert won 138 (71.9%, 65.1–77.8%). The paired difference was small and inconclusive at +2.6 points (−3.9 to +9.1).

These are simulation examples. The pilot has exact positions and distances, can track simultaneous warnings and can steer at arbitrary world angles. A human must also manage the camera. Even the stronger planning proxy fell short of the requested 80%. Human win rates and mathematical optimality remain unknown.


### Solvability and sensitivity

The seven original rows supplied at least one win on 213 of the 256 boards. For the other 43, retrying with six different reserves and placement budgets found wins on 33 more. Varying the plan priorities, responding to ornaments and using the expert skater found wins on the remaining ten. All 256 boards therefore have a winning example. This is retrospective search, excluded from all win rates. It gives no guarantee for untested maps.

A separate structural check generated 1,024 distinct boards with seeds 200001–201024. Every board had 11 gifts and four open paths, with initial lengths of 11–16 steps. The sample produced 1,012 distinct plan orders. A wave-17 stress test on seeds 1–100 let queues form behind walls with tower damage disabled and extra tree life. None of 9,427,241 enemy pair checks found centers closer than 0.7 cells, including corners.

Each comparison below used 128 fresh seeds, 331201–331328. These measurements probe how the strategy depends on a particular decision. Removing a skill leaves the usual movement logic in place, so a specialist might do better without it.

| Change | Wins out of 128 |
| --- | ---: |
| Adaptive control | 47 |
| Spend early, median 7 interest | 37 |
| Hold 120 when possible, median 137 interest | 50 |
| React every 17 ticks | 41 |
| Consider eight sites | 25 |
| Expert economy and layout with ordinary skater | 90 |
| Expert skater with ordinary planning | 64 |
| Evergreen with flexible ornament picks | 30 |
| Eight directions, fixed camera, nearest casting and taps | 49 |
| Nearest casting only | 47 |
| Without vault | 2 |
| Without bell, no input, camping, skater alone or candy canes alone | 0 each |

The strongest evidence here is for layout quality and using the active abilities. The saving tradeoff is less certain. The two savings policies both reached the final wave 91 times, and spending early reached it 90 times. The first two waves give a good pilot time to save. Manual focus on individual targets was useful for directing marks in play, but its benefit is unclear in these scores.

## Original browser and rendering review

All browser checks used fresh headless Chromium contexts against owned loopback servers. The game targets desktop, starting at 920 CSS pixels wide. At 920×658 a five-type forecast originally pushed the clear reward out of view. After shortening the copy both side panels, including a selected tower plan, fit without scrolling. Checked 1366×768, true fullscreen, expanded fallback, reduced motion, help scrolling and a wave-17 reload.

- Used mouse placement, selection, U, Delete and Z to buy, upgrade, sell and undo. An intermittent missing placement in a keyboard replay led to a focused regression test. A pointer leave between arrows shifted the build, and one just before Enter canceled it. Keyboard placement now owns its cursor until actual pointer input. Both cases placed at (4, 0).
- Checked click focus against the projected enemy ID, camera rotation by keyboard and right drag, zoom, C recentering, pause and a directional vault. Of 143 instrumented poses, none had an illegal grounded position. The fox stayed in frame after the opening transition. Eight airborne samples rose from 0.55 to 2.29 cells and fell back to 0.50.
- Captured post-compressor PCM and reviewed short excerpts of construction, upgrades and combat. The sample had 289 scheduled sources, peak 0.348 and RMS 0.023. Audio started after interaction, measured zero during mute, resumed and suspended on pause. An unattended first wave triggered the darkened tree, descending six-note motif and failure result. Checked replay, typed seed, new run, blur, corrupt storage and forced WebGL context loss with recovery.
- Batched meshes, frustum checks, one opaque rink texture and adaptive 3D resolution help contain rendering costs. At 1366×768, DPR 1 on ANGLE Vulkan SwiftShader, the game reduced the 3D drawing buffer to 887×459. A warmed 4.37 s capture recorded 59 callbacks (13.3 fps, median 83.2 ms, 95th percentile 83.4 ms). In a separate 80×45 downsample of the WebGL canvas, all 30 successive pairs changed during movement and casting. Software rendering here was slow. Hardware smoothness, physical audio output, long-session listening and human control comfort remain unverified.
- In a small finale-only comparison, 18 of 20 Expert runs on seeds 151–170 reached Santa. Active play won 17 of those battles. Replaying from the same pre-boss checkpoints with fire and ring held and no movement won two. On one of those, seed 163, the maze was powerful enough to win despite missing all six stars. Checked the approach, spell, warnings and ending in the browser on that seed.
- A full production Chromium replay of seed 151 used 43 planning commands and 18 launch clicks. Recorded movement keys, F, Space and R replayed the keyboard pilot from the unit tests. The test advanced five simulation ticks per display frame. Results matched the simulation including all six stars, 678 stops, 132 interest, 18/24 health and 20m43s skating. Reviewed the recorded eight-note win cue. Santa briefly obscured the fox in a tight bend. I extended the scenery fade to close enemies and replayed the final battle from its checkpoint. The skater stayed visible at that crossing and the result matched.

## Tower comparisons before automatic combat · 2026-12-12

The original planning view showed a tower's range circle and the proposed route lengths. It took a good memory to compare sites, and the only way to see a sale's consequences was to sell and undo. On seed 151 in wave 17, adding a cane at (4, 0) lengthened the north route from 42 to 46 steps. Selling the cane at (6, 11) then cut the west route from 88 to 20, the south from 72 to 26 and the east from 60 to 44. The refund alone gave no warning.

Replayed that position with mouse and keyboard. The gate badges now show the differences before committing. Focusing Sell revealed all three shortcuts, the 51-coin balance and five interest. Leaving the preview kept the checkpoint intact. A real sale followed by undo restored the towers. Gold edges indicate reachable stretches of the active routes. The first pass let a restore notice hide the comparison, so the live preview now takes priority. Number keys also keep the site fixed while comparing plans.

- Checked a blocked build, an out-of-range site, switching plans, upgrading, selling, undo, pause, reload and launch in fresh headless Chromium on the production build. Inspected 1366×768 and 920×658 (reduced motion) planning views, the desktop opening and the narrow-screen explanation. Four focused tests cover comparisons, including a lane crossing between cell centers and an upgrade that brings a route into range.
- Seed 151's keyboard simulation still won in 1,243 seconds of combat. Idle lost in wave one after 54 seconds. A Chromium replay from the wave 18 checkpoint used the recorded sale, upgrade and five-tick input sequence and matched the prior win with 18 health and six stars. Human planning time and the effect on new players' win rates remain unmeasured.
- On SwiftShader at 1366×768, DPR 1, a 4.30-second warmed sample had 72 callbacks (median 66.6 ms). A separate movement sample changed on all 34 consecutive image pairs. Reviewed short Web Audio excerpts covering construction, upgrades, sale and combat. Mute produced zero peak and sound returned after unmuting. Physical display and speaker performance remain unverified.

Coverage shows geometry only. Fire timing and target priority still matter. A useful next playtest would ask first-time players to identify which gates share the same highlighted stretch before spending coins.
