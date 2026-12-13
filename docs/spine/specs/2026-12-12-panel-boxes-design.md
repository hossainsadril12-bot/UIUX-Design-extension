# Panel boxes: Typography and Colors as box fields (design)

Status: design approved by the owner on 2026-12-12 (canvas https://claude.ai/artifact/QyAECq3GBYyW62WoJEmBZV, artboard "Panel: Typography and Colors as boxes").
Branch: `feat/panel-boxes`, from main after Phase 4a merged (1e2261f).

## 1. Why

The Colors and Typography sections show values as plain label/value lists with a pencil (✎) per row. The owner finds this hard to scan and use. The Layout section already uses bordered box fields (type, arrow keys, drag the label). This change gives Colors and Typography the same box style, so the whole panel works one way.

## 2. Scope

In scope:
- Typography section: values in box fields, edited directly in the box (owner answer Q2 = A).
- Colors section: one box per colour plus one format tab bar for all colours (owner pick: option C, with the tab bar on the section header).
- The pencils on Typography and Colors are removed; boxes and swatches replace them.
- Tests for every new box and behaviour.

Out of scope:
- Layout section (already boxes).
- Changes inside the drawers (font list, colour picker, eyedropper).
- Phase 5 (component prompt), Phase 4b, Phase 3.
- Firefox QA of Phase 4a (separate, on main).

## 3. Typography section

Layout, top to bottom (panel width 320 px):

1. Header row: title "Typography" on the left; scope switch "This element | Same style · N" on the right.
2. Font box (full width): rendered family name, source tag (Google Fonts / Adobe Fonts / Self-hosted / System / local), chevron. Fallback warning stays under the box when the rendered font is a fallback. Click opens the existing font drawer (font list) for this element.
3. A 2-column grid of boxes, each with a small label above:
   - Size: number + "px", rem value on the right side of the box.
   - Weight: number + weight name (e.g. 400 Regular) + chevron; click opens a list of weights. An off-list current weight (e.g. 450) is added to the list.
   - Line height: number + "px", rem on the right; "normal" when the computed value is normal.
   - Letter spacing: number + "px"; "normal" when normal.
4. Read-only rows (plain label/value, no box): Declared, Transform, Contrast (ratio + AA/AAA badges, large text / approximate notes). Source moves into the Font box tag; its link to the font page stays on the tag when a URL exists. Color moves out of Typography; text colour lives in Colors.

Editing in the boxes:
- Size, Line height, Letter spacing: type a value and press Enter or blur; ↑/↓ nudge (Shift for ×10); drag the label left/right to scrub. Same behaviour and parsing as the drawer's ValueField today; reuse it.
- Esc while typing cancels the draft and leaves the box.
- An edited value shows the edited style: sky-blue label with a dot and a sky-blue box border.
- Edits go to the current scope: this element, or all same-style elements.
- While Before is on (edits suspended), boxes are read-only and show the original values.

Scope switch:
- Lives on the Typography header and is the one scope for Typography edits, in the boxes and in the font drawer. Opening the font drawer from the Font box uses the section's scope; changing scope in the drawer changes the section's scope too.
- Starts on "This element" each time a new element is selected.
- "Same style · N" shows the same-style count. The count is computed lazily (after paint), as the drawer does today.

## 4. Colors section

1. Header row: title "Colors" on the left; one format tab bar on the right: HEX | RGB | HSL | OKLCH. The selected tab applies to every colour box in the section.
2. One block per colour, in today's order (text, background, border, outline, shadow, gradient, fill, stroke):
   - Label above the box: role name + property in muted text (e.g. "Background · background-color"). Edited roles show the edited style.
   - Box: swatch cell on the left, value in the selected format, "Copy" hint on the right.
   - Swatch click opens the colour drawer for that role, only for editable roles (text, background, border). For other roles the swatch is not a button.
   - Value click copies the value in the selected format (existing copy feedback).
   - A CSS variable, when present, shows as a dashed box under its colour ("VAR var(--name)"), click to copy.
3. A transparent element still shows "Background · none" with an empty dashed swatch that opens the drawer (Phase 4a I1 behaviour kept).
4. The selected tab is remembered across panel sessions in extension storage (like the theme). Default: HEX.

## 5. Approach

Recommended: build the boxes from existing parts.
- Reuse `ValueField` (typing, arrows, scrub, Esc) for Size, Line height and Letter spacing in the section.
- Lift the Typography scope state from `TypographyDrawer` into `App` (or a small hook shared by section and drawer), reset on selection change.
- Reuse `useSameStyle` for the count and targets.
- New small components: `FormatTabs` (colour format tab bar), `ColorBox` (swatch + value + copy), `FontBox`, `WeightBox`.
- New storage item for the colour format, defined like `themeItem`.

Rejected: new standalone box components that duplicate ValueField logic (two copies of parsing and scrub would drift).

## 6. Constraints carried over

- Closed shadow root; handlers accept only trusted (isTrusted) events.
- Tailwind 3.4; rem-to-px in the panel; single quotes.
- Google font stylesheet loads only for Google-list rows (Phase 4a rule).
- Light and dark theme both supported; the wireframe shows dark.
- Touch targets in the panel stay at least as large as today's Layout boxes.

## 7. Acceptance

- Typography and Colors render as in the approved wireframe, light and dark.
- Typing, arrows and label drag in Size / Line height / Letter spacing change the page for the chosen scope, and the Edits list, Reset, Before/After and Copy CSS still work.
- Font box opens the font list; Weight box opens the weight list; both respect the scope.
- Format tabs switch every colour box; the choice survives closing and reopening the panel.
- Swatch opens the colour drawer for text, background, border; value box copies in the selected format.
- No pencils remain in Typography or Colors.
- All existing tests updated, new tests added; tsc clean; build succeeds.
