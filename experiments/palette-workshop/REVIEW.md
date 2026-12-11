# Palette workshop review

## Intended workflow

Start with one color, compare hue relationships, build an editable palette, refine it in actual light/dark specimens, repair text contrast, then export CSS or save a portable editable palette. Repeated use should make it easy to try another direction without losing the previous result.

The previous editor had accurate contrast calculations and role-linked previews but no assistance choosing related colors. The seed builder now previews complementary, triadic, analogous, split-complementary, and monochromatic colors before an explicit Build action. Every resulting swatch remains editable. Generated light/dark neutrals and independent button shades satisfy the four 7:1 text pairs without overwriting the exact seed or harmony colors. Undo/redo and editable palette files make comparison and reuse practical.

Build and Refine expose the relevant controls in the same panel; both theme specimens stay visible on desktop. Phones switch between light/dark previews and omit role assignments during the Build step. Keyboard focus moves to the generated palette after Build or Open, and to the seed field after Use as seed. Existing contrast repair remains scoped to the chosen pair. No-op edits do not consume undo history.

## Experience review and verification — 2026-12-11

Read AGENTS.md, README.md, and CONTRIBUTING.md in full and inspected the updated principles in commit 6acd6c8. This is an existing-experiment improvement in an isolated review branch, following the user's explicit branch/scope instructions.

- `npm.cmd ci`: committed dependencies installed, audit reported zero vulnerabilities. No dependency or lockfile changes.
- Final `npm.cmd run check`: strict TypeScript, zero-warning ESLint, metadata/import/CSS boundaries, all **279 tests across 39 files**, and production compilation passed. The build retains existing large-chunk notices for unrelated engine bundles; palette workshop has no new runtime dependency.
- Palette workshop has 18 focused logical tests, including HSL reference colors and round-trips, all five harmony modes, neutral/extreme colors, 285 seed/mode generation cases with exact original colors and four passing AAA text pairs, independent contrast repair, project validation, and complete generated → edited → reordered → repaired → saved → reopened → CSS scenarios.
- `npm.cmd run visual -- palette-workshop` captured initial desktop/mobile layouts. After refinement, a focused production Playwright script used fresh contexts at **1366×768**, **390×844**, **320×740**, and **820×900**, loopback preview port 0, reduced motion, and try/finally teardown. Inspected screenshots and accessibility snapshots rather than treating capture success as a visual verdict.
- Browser actions verified invalid seed/hex input, triadic generation, handoff to the exact seed swatch, keyboard focus and Enter-to-apply, undo/redo, reorder, body contrast failure/repair, light/dark switching, add/remove, exact CSS output and downloaded bytes, actual clipboard copying, a deliberately rejected clipboard API's selected-text fallback, invalid JSON feedback, editable JSON download, reload/reopen, undo/redo of the import, and using a selected color as the next seed.
- Computed specimen background/text colors matched the exported theme roles. Downloaded projects reproduced the exact edited stylesheet. All four contexts had **zero runtime/console errors, zero external requests, and no document horizontal overflow**. Build and Refine exports ended at y=609 on short desktop and y=725/y=807 on the reference phone, within their viewports.

Local, ignored browser artifacts are in `.visual-checks/palette-workflow/` (screenshots, accessibility snapshots, report, and downloaded CSS/JSON); the focused check script is `.visual-checks/palette-workshop-workflow.mjs`. Standard reproducible checks are `npm.cmd run check` and `npm.cmd run visual -- palette-workshop`.

## Limits and proposals

HSL hue relationships are a design starting point, not perceptually uniform spacing or a guarantee of an attractive palette. Black, white, and gray seeds stay neutral; the interface says so. Contrast checks cover opaque sRGB text pairs, not complete accessibility. The 320×740 layout needs vertical scrolling to reach lower refinement controls; no clipping or horizontal page overflow is used to force a fit. Browser phone/tablet tests are emulation, not physical-device validation.

Working state and builder settings stay in memory and clear on reload. Save palette file preserves editable colors and both theme assignments in version 1 JSON; Open validates size (100 KB), colors, identifiers, version, and every role reference. CSS import and palette share links are outside this focused workflow. No data is uploaded, persisted automatically, or put in URLs. The existing thumbnail still represents the starter palette and paired contrast specimens.

No shared infrastructure or dependency proposal is required. All tracked changes are confined to this experiment; no schedules, main-branch writes, or deployment are part of this review.
