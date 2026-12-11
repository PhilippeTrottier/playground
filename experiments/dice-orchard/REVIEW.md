# Dice Orchard review — 2026-12-11

## Scope and intent

Improve the existing orchard game while preserving its SVG fruit and warm rural setting. Previously, every fruit was immediately converted into an additive score, so the central choice was mostly a crow-risk threshold. The revised hand makes fruit identity part of the decision: preserve a pair, keep a mixed hand, change targets for the market order, reroll selected dice, or bank. There are five dice, four rolls at most per day, three locked crows to bust, and six days to reach 160. Orders are a shuffled deck of six distinct conditions, so a season has variety without a large content campaign. No moves are recommended and no solution is shown.

The playfield replaces the large side ledger with one contextual order, a crow watch, the basket, a five-die tray and two main actions. Payouts and season deliveries expand when requested. Bright red apples, yellow-green pears, purple plums, stronger greens, cyan sky and yellow sun retain the old illustration with clearer accents. Sound and expanded/fullscreen controls remain available in the playfield. No shared source, dependencies, manifests, lockfiles, root docs or scheduling changed.

## Decision and balance evidence

Production-rule simulation, 3,000 complete seasons per policy per range. Review seeds 1–3,000; fresh validation seeds 100,001–103,000. Policies use only visible faces, roll count and order. Combinations and Market enumerate exact expected hand value across all legal holds and remaining rolls; neither sees the actual random future. They do not optimize the season-goal win probability. First-roll immediately banks, and Chase preserves the largest matching group and banks at two crows or four matching fruit.

| Range | Policy | Mean | 10th–90th percentile | Reached 160 | Busted days | Rolls/season | Orders/season |
| --- | --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Review | First-roll | 131.05 | 101–161 | 10.7% | 3.77% | 6.00 | 1.73 |
| Review | Chase | 143.64 | 104–184 | 29.8% | 4.94% | 13.89 | 1.08 |
| Review | Combinations | 156.59 | 113–200 | 45.4% | 8.44% | 16.04 | 1.25 |
| Review | Market | 161.17 | 117–205 | 51.4% | 8.71% | 15.42 | 2.31 |
| Fresh | First-roll | 131.62 | 101–162 | 11.9% | 3.66% | 6.00 | 1.76 |
| Fresh | Chase | 144.71 | 106–185 | 31.1% | 4.56% | 14.03 | 1.09 |
| Fresh | Combinations | 157.24 | 114–201 | 47.1% | 7.80% | 16.19 | 1.24 |
| Fresh | Market | 162.58 | 119–206 | 53.5% | 7.95% | 15.47 | 2.30 |

Across every safe first-roll face multiset and every order, adding the actual order changed the expected-score-maximizing hold/bank choice in 56 of 276 cases (20.3%; this is an unweighted count of hand types, not their rolled probability). Accounting for orders raised fresh mean score by 5.33 over combination-only decisions and increased order fulfillment from 1.24 to 2.30 per season. Holding and rerolling improved the fresh mean by 30.96 over immediate banking. This supports the existence of consequential choices; it does not prove fun or human difficulty. A 125-point first calibration made immediate banking too successful, so the final target is 160. Luck remains substantial: fresh Market scores ranged from 32 to 286.

A second and tenth play can change which hand is worth preserving and how much risk is justified by the day’s order and season score. Some choices remain deliberately obvious, such as retaining an already valuable set. There is no guarantee that each seed can reach the goal, and the exact policy is a reference for tuning rather than a player-facing assistant.

## Presentation and browser evidence

Fresh headless Chromium contexts and an owned OS-assigned loopback preview. No personal browser profile, visible browser or desktop takeover. Purposeful review covered:

- Pointer and keyboard holds, held dice remaining fixed through a selective reroll, locked crows, and keyboard activation without repeated toggles.
- Continuous die throw/rotation/landing; outcome faces change during the throw, not by remounting dice at the endpoint. Held dice lift independently.
- Banked fruit moving from basket to market and the counter updating after arrival. Crow fruit follows a separate outward falling/scattering path; three distinct rendered intermediate transforms were recorded.
- A complete 153-point losing season and a complete 178-point winning season, replay, fresh restart during a roll, next-day reset, muted play and expanded view with exit.
- Core action sound scheduling: wood-like roll frequencies 115/162/209 Hz, hold 620 Hz, landing 160 Hz, crow 190/135 Hz, combination 660/880/990 Hz, delivery 392/494/587/784 Hz. Zero notes before activation and no additional notes during the muted season. This verifies wiring and parameter scheduling, not perceived loudness or timbre.
- No page/runtime console errors. Viewport captures and bounds at 1366×768, 1366×650, 390×844 and 360×740 in initial, active and end states. Main controls remained above the fold with no horizontal overflow. The board bottom was 685px on the 768px desktop, 622px on the 650px desktop, and about 626px on the 844px phone. Payouts and ledger can expand below the primary controls.

A warmed second-roll diagnostic sampled 1 second at 1366×768, DPR 1: 61 callbacks, 34 distinct computed die transforms, median interval about 16.7 ms and 95th percentile about 16.8 ms, zero estimated missed 60-Hz intervals in that sample. Intermediate screenshots confirm visible displacement. The scene is SVG/DOM/CSS rather than WebGL; no hardware GPU acceleration or physical-device vsync claim is made. Headless sampling and concurrent machine work are diagnostic conditions, not a universal 60-fps guarantee.

During review, the wide SVG’s default aspect fitting left scenery edges visible; it now fills the scene with intentional cropping. Rapid Playwright locator clicks could automatically center the page while CSS controls were transitioning. Fit checks now use semantic targets, assert their visible bounds, and send real pointer/touch coordinates without automatic scroll. This preserves a strict above-fold check rather than scrolling the view into compliance. Browser artifacts remain ignored under `.visual-checks/dice-orchard-review/`.

## Checks and limits

The final `npm.cmd run check` passed: strict TypeScript, zero-warning lint, 25-experiment metadata/isolation validation, 270 unit/integration tests and production compilation. The separate final browser review passed in 25.75 seconds, and the standard visual command captured desktop/mobile with no errors or horizontal overflow; images and accessibility snapshots were inspected. The focused browser test is explicitly enabled separately so normal repository tests need no installed browser. The standard repository visual capture command also checks the final production artifact.

Mobile review is viewport/touch emulation, not a physical phone. Chromium was the exercised browser. Audio was inspected through live Web Audio scheduling; physical speaker/headphone listening was unavailable, so audible balance remains a listening limit. Procedural policy measurements and visual captures cannot replace user playtesting. Progress intentionally remains page-local and resets on reload.

No shared-code proposal is required by this improvement. Existing unrelated production bundle-size warnings remain outside this experiment’s scope.
