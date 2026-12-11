Start with a hex color or color picker, choose a **color harmony**, and select **Build palette**. The small preview shows the seed and its related colors before you replace the current palette. **Use selected** starts from a color in your current palette. Building replaces the colors and theme assignments; Undo restores the previous result, and Redo brings it back.

- **Complementary:** the opposite hue, 180° away on the HSL color wheel.
- **Triadic:** two companions at 120° and 240°.
- **Analogous:** neighboring hues at −30° and +30°.
- **Split complementary:** companions at 150° and 210°.
- **Monochromatic:** lighter and darker tones of the seed.

Hue relationships use HSL, not a perceptually uniform color space or a traditional pigment wheel. They are a starting point for design, not a guarantee of pleasing results. A neutral seed stays neutral. The seed is preserved exactly. The builder adds tinted light/dark neutrals and, where needed, separate button shades or tints so all four initial text pairs reach 7:1. Contrast adjustments never overwrite the original harmony colors.

**Refine your result.** Select any color and edit its hex value or open the color picker. The order buttons move it without changing assignments. Add or remove colors, then assign any palette color to canvas, text, button, or button text. Editing a swatch updates every role that uses it. Build and Refine show the controls for the current step. On phones, Light and Dark switch previews. The overall contrast score always includes both themes.

**AAA target: 7:1.** Body text and button text are checked against their backgrounds with the WCAG relative-luminance formula for opaque sRGB colors. Pass/fail uses the unrounded ratio; the display rounds to two decimals. This is the enhanced contrast target for ordinary-size text; large text has a lower AAA threshold. Read the [W3C explanation of enhanced contrast](https://www.w3.org/WAI/WCAG22/Understanding/contrast-enhanced.html).

**Repair** first mixes text toward black or white. If the surface prevents 7:1, it adjusts the surface instead; if neither color can stay fixed, it uses black/white. Repairs reuse or add swatches and update only the chosen pair. Other roles retain their colors. Undo and Redo cover palette edits, role assignments, builds, imported files, and resets, with up to 40 undo steps. A new edit clears Redo.

**Keep your work.** Copy or download CSS custom properties for the palette and both themes. The dark theme follows `prefers-color-scheme`; View CSS provides a manual-copy fallback. To keep an editable palette, choose **File → Save palette file** and reopen that JSON file here later. Open replaces the current palette and can be undone. Only Palette workshop version 1 JSON projects up to 100 KB are accepted; this is not a general CSS importer. Reloading or leaving clears this page's working state, including undo history and builder settings. All processing is on-device; no palette data is uploaded or added to the URL.

Text contrast alone does not establish accessibility. These checks do not audit focus indicators, non-text controls, imagery, transparency, gradients, color-vision differences, or complete WCAG conformance. The button in each preview is a visual specimen.
