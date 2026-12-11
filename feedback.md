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
