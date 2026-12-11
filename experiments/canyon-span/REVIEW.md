# Review notes — 2026-12-11

## What changed and why

The reviewed version offered three small fixed upper trusses, displayed a solution hint, had no sound, and collapsed by bending an intact welded frame. That limited construction choices and hid the defining consequence of a failed bridge.

The revised promise is to choose a load path, build it joint by joint, and watch the actual structure carry or lose the truck. Available upper and lower joints admit different geometries; arbitrary legal joint pairs allow short triangles, longer braces, uprights, chords and mixed structures. The direct scene and native controls share the same fit action. No solver answer or solution hint is shown.

The original scene and elastic model remain the foundation. A separate presentation module interpolates loading and the bank approach, identifies the actual failed bar or road joint, and drives a timed break and fall. The fracture opens visibly before deck pieces and the truck descend. Contextual construction controls disappear during the trial; pause freezes both crossing and collapse. A dashed line distinguishes an unfitted preview from a real bar. The scene owns the screen, with immersion and accessible controls retained.

A finite catalogue of 120 surveys spans eight route families and 30 joint geometries, with different height, clearance, missing-joint, span, payload and budget combinations. Budgets were calibrated offline against complete crossings, rather than adding a random seed and assuming useful puzzles. All surveys have a legal winning fixture. The limited search retains two or more under-budget alternatives for 114 surveys, including upper and lower solutions on the opening survey. Six surveys retain one search fixture; this is a search limitation, not a uniqueness claim. The fixtures' cheapest found builds use 5–17 bars, and 16 combine upper and lower nodes. Blanket standard-web timber and steel policies achieve zero affordable wins. Cost records and strength reserve create reasons to revisit a successful design.

## Critical review and remaining limits

The opening lower truss is intentionally forgiving; later spans and blocked joints require more material planning. The catalogue contains related contracts and repeated route silhouettes, rather than 120 unrelated puzzles. Free placement of joints is not supported: expression comes from connecting the available joints, topology and material allocation. Alternative fixtures demonstrate choice and feasibility, not exhaustive optimization, measured human difficulty or proof of fun.

The structure uses linear small-deformation rules with 81 load positions and simplified buckling/deck limits. The fall is deterministic presentation, not a dynamic fracture or collision solver. Deformation is amplified 3×. It must not be used for engineering. Color communicates strain, while shapes, member separation, motion, status and sound communicate the consequence.

Desktop and phone viewport/touch emulation were reviewed. Actual phone hardware, assistive-technology use and hardware-GPU vsync were not tested. Headless Web Audio instrumentation confirms all event schedules and nonzero noise buffers, including mute suppression; it does not establish perceived timbre, loudness or listening quality. The software-GPU samples vary considerably during concurrent isolated reviews; neither a 60 fps claim nor a physical-device claim is made. See verification.md for measured intervals.

Best costs and mute persist; bridge designs intentionally start fresh on changing surveys. A best-score deletion control is provided. Storage failures leave the session usable.

## Scope and shared proposal

All tracked edits are inside experiments/canyon-span/. Dependencies, manifests, shared infrastructure, root documents and schedules are unchanged. The work targets review/canyon-span from 6acd6c8, with no main checkout, merge or push.

A possible infrastructure follow-up is a deliberate convention for experiment-local Node verification scripts in the import-boundary validator. The current validator classifies verify-ui.ts as browser code and rejects Node builtins; this patch preserves that rule, writes screenshots through Playwright, and emits its report to stdout. A future convention could permit local diagnostic report files without naming the helper as a normal .test.ts file or adding browsers to the standard test gate. No shared change is included here.
