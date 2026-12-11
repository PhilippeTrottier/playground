# Text diff review — 2026-12-11

The tool promises a private comparison from pasted text or local files through a readable result. The useful repeat workflow is to edit or replace either version, inspect line/word changes, move between sections, and take the comparison elsewhere. The existing worker limits, line-ending handling, stale-file safeguards, source preservation, settings history, and document privacy were retained.

## Changes

- Added Copy report using the same formatter as Export, with a specific export fallback when clipboard access is denied. Empty, pending, and failed comparisons cannot be copied.
- Reduced the privacy banner, empty-state copy, and editor height on short/narrow screens. Editors remain resizable and internally scrollable; normal page scrolling remains available for long comparisons.
- Made file controls and ordinary controls at least 44 CSS pixels tall. Copy and Export stay together when the result toolbar wraps.

## Evidence

- Read AGENTS.md, README.md, CONTRIBUTING.md, and the principles introduced by 6acd6c8. Changes are confined to this experiment.
- `npm.cmd ci` and `npm.cmd run browser:install` succeeded. The full `npm.cmd run check` passed strict typing, zero-warning lint, metadata/import checks, all 272 tests in 39 files, and production compilation. The repository retains existing large-chunk build warnings outside this utility.
- Ran `npm.cmd run visual -- text-diff` and inspected desktop/mobile captures and accessibility snapshots.
- A focused headless Playwright check used the production build, a dynamic loopback port, and fresh contexts. It completed paste/edit, section navigation with focus and wraparound, swap, spacing/word/view settings and browser history, actual clipboard copy, report download, settings-link copy, Unicode file imports, binary/size rejection, edit during a pending file read, cancellation, the character limit, clear, denied clipboard access with export available, and refresh behavior.
- Copied and downloaded report content matched after accounting for Windows clipboard CRLF conversion. No runtime/console errors or external requests were observed, and document content remained outside the URL and localStorage.
- Inspected 1366×768, 390×844, and 320×720 layouts. No horizontal page overflow was observed. The phone comparison begins about 113 CSS pixels earlier than the baseline; longer inputs/results still require normal scrolling. File controls measured 44 CSS pixels tall. Rose/teal changes retain minus/plus cues.

## Limits

Phone checks used Chromium viewport/touch emulation, not physical devices. Clipboard success and denial were checked in Chromium on Windows; browser policy may require the provided export fallback. The text report remains a readable comparison rather than an application-ready patch. No shared-site change is proposed by this review.
