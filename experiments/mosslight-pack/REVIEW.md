# Mosslight Pack review — 2026-12-11

The promise is a short, readable expedition where the same twelve squares must hold survival equipment, expendable supplies, and treasure. Meaningful decisions are when to guard or finish a fight, when a supply is worth its turn, which single find to take, and what to discard or rotate to carry it. Replaying should reward different packs and better intent reading without a timer.

## What held up

The existing colorful diorama, compact phone layout, visible enemy intent, and strongest-equipment rule were worth preserving. Inventory geometry matters: a 2×2 hammer is stronger than a 1×3 pike, but makes a weapon/shield/relic layout harder. A relic has no combat benefit and scores only after survival. Guarding forever loses; simply attacking also performs poorly. The core numbers, enemy order generator, and find generator were left unchanged.

Fresh seeds 20001–20300, 300 complete production-rule runs per existing visible-information policy:

| Policy | Wins | Mean combat turns | Health on wins | Treasure on wins |
| --- | --- | --- | --- | --- |
| Careful intent reading and gear upgrades | 203 / 300 (67.7%) | 28.32 | 9.14 | 25.74 |
| Attack first, emergency supplies | 55 / 300 (18.3%) | 20.82 | 3.62 | 8.18 |
| Careful combat, relic-first packing | 43 / 300 (14.3%) | 34.09 | 3.93 | 50 |

These results expose an actual survival/treasure cost and a benefit from combat decisions. The planner can replace gear and move one other item; it is neither optimal nor a proof of solvability. These numbers do not establish fun or human difficulty. The visual/interaction review was separate.

## Refinements

- Added direct mouse and touch dragging, while retaining labeled grid buttons, rotation, and tap/keyboard placement. Only the current footprint shows collision feedback; the former map of every valid anchor was removed.
- Packed items travel between their previous and next rectangles. New finds travel from their card; a drag settles from the moving ghost. Consumed/discarded items leave visibly. Rapid transfers replace their prior animation, and restart cancels effects.
- Combat now has a short coherent exchange: weapon travel and contact sparks, an arcing jar, enemy retaliation even when fully blocked, healing, and a falling defeated foe. Free packing neither provokes retaliation nor replays a fallen enemy. The 620 ms exchange prevents rapid actions from erasing each other; reduced motion uses a 120 ms restrained response.
- Added activation-gated, bounded synthesized sound for strike, guard, supplies, damage, packing, rejection, room entry, and outcomes. Mute, hiding, restart, and unmount stop active voices. No audio assets or dependencies were added.
- Replaced filler with rules and outcomes, fixed the refuge's inaccurate unconditional “+6” stamp, exposed New route before starting, and added fullscreen with a usable expanded fallback and visible exit.

## Verification and limits

The original verification.md records the creation baseline, including its then-silent audio. This review supersedes those presentation statements. Production-rule tests cover the existing win/loss and packing decisions; new controlled-time tests cover action contact/reply order, finishing-blow cancellation, intermediate jar travel, and action/outcome sound selection.

The focused browser check uses an owned dynamic loopback preview and fresh headless Chromium contexts. It compares every action in a complete reference win to production snapshots, deliberately loses, and checks retry, new route, restart during an exchange, mute, full view, paused pixels, WebGL loss/unavailability, and 1366×768 / 390×844 / 360×740 layouts. It inspects intermediate packing rectangles, an actual Enter-key placement, a moving drag ghost, rejected overlap, and emulated touch dragging followed by another tap. It also records actual post-render jar positions (six distinct intermediate positions in the final run) and an inspected canvas image. Generated PCM for packing, strike/retaliation, guard, tonic, jar, and victory is measured through an analyser connected to the actual output graph. Final observed peaks were 0.059–0.147; mute was silent. The context is warmed at pointer/key activation, with a bounded diagnostic wait for the device audio clock. Signal measurement is not a listening review; no physical speakers/headphones or device were auditioned.

The final inspected software-GPU sample at 1366×768, DPR 1 and a 734×274 economy buffer drew 121 changing frames over 3.40 s: median 27.9 ms, p95 32.1 ms, maximum 32.7 ms. The renderer was ANGLE/Vulkan/SwiftShader. It did not sustain 60 fps here. Concurrent headless work and software graphics limit the relevance of these timings to hardware devices. Phone checks are touch emulation, not physical-device testing.

Remaining design limit: this is a compact seven-chamber expedition with four enemy families and two middle-fight orders. Offer combinations and packing tradeoffs provide replay, but learned attack cycles will become familiar. A future branching route choice could add breadth; it should earn its scope through fresh encounter/loot decisions and balance review rather than more near-identical rooms. That larger addition was not needed for this presentation repair.

All changes are experiment-local. No shared infrastructure, manifests, lockfiles, schedules, gallery, or deployment behavior changed.

Validation: `npm.cmd ci`; `npm.cmd run check` (40 files, 275 tests, strict types, zero-warning lint, metadata/import boundaries, production build); `npm.cmd run visual -- mosslight-pack`; `node --import tsx experiments/mosslight-pack/verify-ui.ts`; and `git diff --check`. Desktop/mobile stills, intermediate strike/jar/drag frames, selection, victory, touch packing, and the existing thumbnail were inspected. The build retains the repository's existing large-chunk warning.
