# Pixel Lens Phase 2 (Measurement): Design

> Status: APPROVED by owner 2026-12-07 (v2: live spacing edit added, panel layout = wireframe B).
> Source: SPEC.md, section "Measurement (Figma-like)" and build order item 2. Framing on 2026-12-03.

## Owner decisions (grilled)

1. **How to measure:** two ways. Alt-hover works like Figma: select A, hold Alt, hover B. The **M** key toggles a sticky measure mode in which plain hover measures from A. M or Esc turns the mode off. The M key is there because Alt alone can move focus to the browser menu bar on Windows.
2. **Sibling gaps:** when an element is selected, show the gap to its nearest sibling on each side (above, below, left, right). That is at most 4 redlines.
3. **Display:** redlines with px labels are drawn on the page, in the existing shadow-root overlay. The panel shows the gaps as the "Spacing to siblings" cards described in item 4. Each card shows px and has rem in its tooltip. Every value can be copied with a click.
4. **Layout section (added 2026-12-07, wireframe B chosen):** the panel's spacing UI follows wireframe B, "Field rows", in the canvas https://claude.ai/artifact/KiPgJGD9U3Wd1B86U4w1Ja. It is in Figma auto-layout style:
   - The header line shows W × H and the layout type, for example "flex row".
   - **Padding** has two fields, horizontal and vertical, and an "each side" toggle that opens 4 fields (T/R/B/L). Unequal sides open the 4 fields automatically.
   - **Margin** has 4 fields (T/R/B/L).
   - **Gap** has column and row fields. They are shown only on flex and grid elements.
   - **Spacing to siblings** is a 2×2 grid of cards (↑ ↓ → ←). Each card shows the sibling's selector and the gap in px, and a click copies the value. A side with no sibling shows "none".
   - A small preview above the buttons shows the CSS that Copy CSS will produce.
   - The footer has Reset, Reset all and Copy CSS.
   - Fields marked as edited show their value in blue, and the section label says "edited".
   The page overlay tints the element's padding and margin areas, as in Figma and DevTools.
5. **Live spacing edit (added 2026-12-07):** padding, margin and flex/grid gap are editable. To edit a value, click it and type, or press ↑/↓ for ±1px and Shift+↑/↓ for ±10px. The page updates live, and the redlines and box diagram recompute.
6. **Edit behavior (added 2026-12-07):** edits are temporary inline style overrides on the selected element. A reload removes them. Reset restores one element, and Reset all restores every edited element. "Copy CSS" copies only the changed properties, for example `padding: 12px 32px; gap: 16px;`. This edit engine is built so that Phase 4 can reuse it for colors and fonts.

## Assumptions (confidence 90% or higher)

- Gaps are measured border-box edge to edge with `getBoundingClientRect`, in CSS px (zoom-corrected), the same as the W×H label.
- **Nested:** if B contains A, or A contains B, show 4 lines from the inner edges to the outer edges (Figma behavior).
- **Partial overlap:** show the offset between corresponding edges on each axis.
- **Siblings** are the other element children of A's parent. Elements that are `display: none`, zero-size or invisible are skipped.
- The M key follows the same rules as I: it is not captured in editable targets (composedPath), and only trusted events count.
- **Esc order:** cancel pick, then exit measure mode, then exit inspect mode, then close the panel.
- Measurement and the overlay never change the page DOM. The only page change is a user's spacing edit. Each edit sets an inline style on that one element. The edit engine records the original inline value, including its `!important` priority, so Reset restores the element exactly.
- An edit uses `setProperty(prop, value, 'important')`, so it wins over the site's CSS.
- Typed input accepts `px`, `rem` and a bare number, which counts as px. Negative values are allowed for margin only.
- Gap fields (`row-gap`, `column-gap`) appear only when the element's computed `display` is flex, grid or one of their inline forms.
- Edits are kept per element while the tab is open. Closing the panel does not reset them, so the user can compare. Changing the selection keeps earlier edits.
- No undo history beyond Reset (Ctrl+Z is out of scope).

## Out of scope

- Grid / 4px / 8px checks, the column overlay and page spacing-scale detection (all Phase 5).
- Distance to viewport edges.
- Cross-origin iframes (accepted limit).
- Editing width/height, border, colors and fonts (colors and fonts are Phase 4).
- Saving edits across reloads.

## Approach (recommended)

1. **Pure geometry module.** Recommended. A new module `src/lib/measure.ts` takes two rects and returns redline segments with labels. It also finds the nearest siblings. Unit tests cover the side-by-side, stacked, nested and overlapping cases. The overlay component only draws the segments, and the panel section only lists them.
   A second pure module, `src/lib/style-edit.ts`, handles parsing and nudging values, records originals, and applies and resets overrides. It also builds the Copy CSS text, with shorthand collapse (for example 4 equal sides become `padding: 12px`). Unit tests cover it with a jsdom element. The box diagram component only displays values and sends edits.
2. **Compute inside the overlay component.** Fewer files, but the geometry would be hard to test. Rejected.

## Open before planning

- The owner must approve this design. After approval: record `.spine/frame-approved` on a new branch `feat/phase-2-measurement`, then write the plan.
- Then Phase 4 (Live edit: colors, fonts, font style), as reordered by the owner.
