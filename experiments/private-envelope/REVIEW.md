# Private envelope review — 2026-12-11

The promise is a complete, on-device text exchange: write a note, confirm a passphrase, seal it, copy or download the envelope, then paste or import it and recover the exact text. Repeat use should make these steps predictable without retaining private drafts.

The existing implementation already covers this workflow with a bounded standard JWE profile. No cryptographic redesign or dependencies were needed. This review keeps the format, algorithms, work factor, validation, limits, and privacy behavior unchanged.

## Improvement

On phones a successful operation hides the composer while its submit button still holds keyboard focus. Result actions that replace the view can leave focus on the page body, and Clear desk tried to focus the still-hidden composer before React committed the reset. Focus now moves after the next view mounts: to the result heading on success instead of the long ciphertext field, to the new input on mode/reset/check/another actions, and to the passphrase after a valid file import. Existing live error feedback remains in place.

Empty-state and thumbnail copy now describe the actual steps instead of ornamental slogans. The stationery layout and drawing remain. On narrow screens the empty-state illustration and instructions can wrap onto separate rows as text grows. Browser failure text names the attempted action.

## Verification

- The final implementation is checked with npm run check: strict TypeScript, zero-warning lint, validation of all 25 experiment boundaries, all 272 tests in 39 files, and production compilation. The repository build retains its pre-existing large-chunk warning for unrelated 3D bundles.
- npm run visual -- private-envelope captures fresh headless Chromium desktop and phone layouts and accessibility snapshots. Initial, sealed, and opened screenshots and the revised SVG thumbnail were inspected for readable text, useful state labels, focus visibility, and controls. No runtime/console errors or horizontal overflow were reported.
- node --import tsx experiments/private-envelope/verify-ui.ts completes the real production workflow at 1366×768, 1280×720, 390×844, and 360×780: confirmation mismatch, malformed import, show passphrase, seal, keyboard order and Enter activation, exact envelope clipboard/download bytes, wrong-passphrase recovery, valid import, exact opened text, plaintext clipboard/download bytes, another envelope, and clear. It checks focus after each view change and after a held decryption is cleared. URL, storage, and operation-time network checks still pass.
- The primary interface fits all four measured viewport sizes in initial, error, sealed, opened, and cleared states. At 1280×720 the longest measured state ends at 710px; at 360×780 it ends at 758px.
- An additional fresh-context check at 320px with a 200% root font size completes seal and clear without horizontal document overflow. This tests text enlargement and scrolling, not physical browser zoom. Visual inspection identified the shared-header issue below; absence of overflow alone is not a layout-quality verdict.

## Limits and proposals

Chromium phone checks are viewport/touch emulation, not physical devices. Screen-reader speech and Safari/Firefox behavior have not been exercised. This is a UI review, not an independent security audit. Existing cryptographic and device-compromise limits remain in About. No shared files were changed. A shared-site proposal remains: at 320px with a 200% root font size, the shell header squeezes this long title into nearly one character per line and becomes roughly 930px tall. Allow the title/navigation to wrap into separate rows or otherwise keep the enlarged title readable. This belongs in the shared shell rather than experiment CSS.
