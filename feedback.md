# Owner feedback

Append-only proposals for larger codebase improvements that warrant the owner's input before implementation. This is a discussion log, not authorization to make the proposed change.

## Rules

- Read existing entries before appending. Add concrete evidence or a materially different proposal rather than repeating an existing request.
- Append new entries at the end of this file. Never edit, delete, reorder, or rewrite existing content, including this introduction and template.
- Corrections, owner decisions, and progress updates must be new entries that reference the earlier entry's date and title. Do not change old status labels or checkboxes.
- Keep entries concise and grounded in an actual experiment, maintenance task, or observed limitation. Omit speculative wish lists and sensitive data.
- Larger architectural changes, broad refactors, changes to experiment contracts, and new shared frameworks belong here for owner review. Small, focused improvements are covered by CONTRIBUTING.md.
- Continue independent work that does not require the proposal. If the current task cannot finish without a larger unapproved change, append the blocker here, report it, and follow the existing no-push rule. Appending feedback does not bypass validation or authorize publishing unfinished work.

## Entry template

Use this structure for new proposals; do not modify this template to submit one.

```markdown
## YYYY-MM-DD - Short proposal title

- Context/evidence: Experiment or task, relevant files, and the observed problem.
- Proposal: The concrete change and expected benefit.
- Tradeoffs/scope: Costs, affected contracts or experiments, and a smaller alternative if useful.
- Owner input needed: The specific decision or question; say whether current work is blocked.
```

## Entries

## 2026-12-10 - Compact experiment title in the shared header

- Context/evidence: The owner supplied a desktop screenshot where Dice Orchard's large title and scenery push its main controls below the viewport, and suggested reclaiming the title area through the shared navigation row.
- Proposal: Render an experiment title from metadata in a standardized compact position in the shared header, preserving its accessible heading and allowing the experiment body to start with the working interface.
- Tradeoffs/scope: Requires reviewing header space on narrow screens, heading semantics, and existing experiments' headings. Keep experiment styling independent. Compact local titles are the immediate alternative and do not require infrastructure changes.
- Owner input needed: Confirm whether to adopt this shared-header title convention and migrate existing experiments. The owner raised it as a possibility; the viewport and interaction-feedback guidance has been updated independently. Current work is not blocked.

## 2026-12-10 - Shared-header title approved and implemented

- Follow-up to "Compact experiment title in the shared header": the owner explicitly requested implementation. The shared header now renders the metadata title as the page h1; existing experiment title blocks were removed. Narrow screens retain accessible home/gallery navigation and allow long titles to wrap. Future creation guidance uses this convention.

## 2026-12-12 - Check play in both phone orientations

- Context/evidence: At 667×375 in fresh Chromium touch emulation, Minesweeper opened with the entire field below the fold. Kakuro pocket book on Tricky seed 9 showed half the grid and none of the keypad. At 390×844 the opening controls fit. Mothbound had a similar landscape issue addressed in this review.
- Proposal: Add an optional landscape capture to the existing visual check for mobile games. Use it to guide separate local layout passes for Minesweeper and Kakuro. Keep mode switches and clues beside the field, with larger grids still able to pan.
- Tradeoffs/scope: One more screenshot to inspect per game. The initial capture alone cannot check whether controls stay reachable after a move. A smaller option is to document a manual landscape check in the review instructions.
- Owner input needed: Should the shared capture script include a landscape phone by default for mobile games? The current release is independent of this decision.

## 2026-12-12 - Rotate a game in progress

- Context/evidence: Follow-up to “Check play in both phone orientations” from 2026-12-12. Fresh landscape loads missed a separate problem. Opening Mountain at the last cell in portrait and rotating to 844×390 hid that cell below the visible field. This review fixes it in Minesweeper.
- Proposal: Include a rotation during active play in mobile review guidance for scrollable or zoomable games. Start near an edge and verify the player can continue in the same area after rotating and returning.
- Tradeoffs/scope: One extra manual scenario in existing headless checks. Games can choose a suitable scene without adding a shared test harness or a required browser step in CI.
- Owner input needed: Should the mobile review guide include this scenario alongside initial viewport checks? The current release is independent of this decision.
