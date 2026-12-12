# Phase 4a: Live edit (typography and element colors) — design

> Status: design APPROVED by the owner on 2026-12-09 (framing session). The next step is to write the build plan.
> Branch: `feat/phase-4a-live-edit`. Wireframes: https://claude.ai/artifact/TPEuFpywyDQtda9zGjy2k5 (the owner chose layout C, "Edit drawer").

## Goal

Let the user change the fonts, the font style and the colors of elements on any page, live and temporarily, so they can try design changes without touching code. The edit engine from Phase 2 (spacing edits) is reused.

## Owner decisions (2026-12-09)

1. The SPEC's Phase 4 is split in two. **Phase 4a** (this design) covers edits on one element or on elements with the same style. **Phase 4b** covers global color and font swap and the "whole page" scope. Phase 4b comes after Phase 3 Page scan, so that it can reuse the page-wide scan.
2. Google Fonts: the extension ships a bundled list of about 300 popular Google font names. When the user picks one, the extension adds one stylesheet `<link>` to `fonts.googleapis.com` in the page. The page loads the font. The extension itself makes no network requests.
3. The color edit control is a custom picker in the style of Figma (see section 3).
4. The "Same style" scope uses a rule per kind of edit (see section 4).
5. Local fonts: a typed font name works in both browsers. In Chrome, a "Show local fonts" button calls the Local Font Access API, but only when the user clicks it.
6. Before/After: a toggle in the panel header, plus "hold `B` to peek" at the original page.
7. Typography controls are field rows (like the Phase 2 Layout section) with label scrubbing, not sliders.
8. A "Same style" edit is one edit group. Reset on any of its elements resets the whole group for that property. Elements that the site adds later are not changed.
9. Panel layout: wireframe C, "Edit drawer".
10. The Phase 2 Layout section keeps its inline spacing fields. It does not move into a drawer.
11. One drawer per group: a typography drawer with all of the type fields, and one drawer for each color role.

## Scope

**In scope**
- Typography edits: font family, size, weight, line-height, letter-spacing.
- Color edits on the selected element: text color, background color, border color.
- Scope toggle: "This element" or "Same style".
- Before/After toggle and hold-`B` peek.
- An edits list with a reset button on each edit, Reset in each drawer, plus Copy CSS and Reset all in the panel footer.

**Out of scope**
- Global color and font swap, and the "whole page" scope (Phase 4b).
- Applying a group edit to matching elements that the site adds after the edit.
- Saving edits across reloads (Phase 5).
- Undo history (Ctrl+Z).
- Edits to gradients, shadows, SVG fill/stroke, outline and text-transform.
- Moving the Phase 2 Layout section into a drawer.

## 1. Panel (layout C)

- In the Typography and Colors sections, each value row is read-only and has a pencil (✎) button. An edited value shows in blue.
- The pencil on any typography row opens the **Edit typography** drawer. It holds font, size, weight, line-height and letter-spacing, and the field the user clicked gets focus.
- The pencil on a color row opens the **Edit text color**, **Edit background color** or **Edit border color** drawer, which holds the color picker.
- The drawer opens on the side of the panel that has more screen space. It shows the scope toggle once, at its bottom, with the number of matched elements ("Same style · 12").
- The page updates live while the user edits. **Done** or Esc closes the drawer and keeps the edits. **Reset** in the drawer resets only the properties of that drawer. A change of selection closes the drawer.
- The Layout section (Phase 2) does not change.
- Panel footer: **Edits · N** (opens the list of edits, each with its own reset ↺), **Reset all** and **Copy CSS**.
- Panel header: a **Before / After** toggle. Holding `B` shows Before until the key is released. In Before, every field is read-only and the pencil buttons are disabled.

## 2. Typography controls

- They use field rows like Phase 2: click and type, ↑/↓ for ±1, Shift+↑/↓ for ±10. Dragging a field's label left or right scrubs the value.
- **Weight** is a menu of 100–900. The weights that the font really has are marked. Other weights are synthesized by the browser.
- **Line-height** accepts px, a unitless number (for example `1.5`) or `normal`.
- **Letter-spacing** accepts px or em.
- **Font picker** (popover): a search field, then three groups of results: "On this page" (fonts that the page already uses), "Google Fonts" (the bundled list) and "Local" (the typed name). Hovering a row previews that font on the page, and Enter or a click applies it.
- In Chrome, a **Show local fonts** button calls the Local Font Access API. Chrome then asks for permission for the site, so the button never runs without a click.
- When the user picks a Google font, one `<link>` is added to the page for that family. The link is removed when no edit uses that family any more.
- If the font does not load (for example, the site's CSP blocks it), the panel shows "Font blocked by site". If a typed font is not installed, the panel shows "Not installed, fallback used". This reuses the Phase 1 fallback detection.

## 3. Color picker

- A saturation/brightness square, a hue slider and an alpha slider.
- One text field that accepts HEX, RGB, HSL or OKLCH, and a format menu that changes the display format.
- An eyedropper button that reuses the Phase 1 pixel pick.
- A row of the colors that are already on this element.
- The page updates live while the user drags. The picker looks the same in Chrome and Firefox.

## 4. Scope rules ("Same style")

- **Typography edits and text color** match elements that have the same text style: the same rendered font family, size, weight, line-height and letter-spacing.
- **Background and border color** match elements with the same tag and the same class list.
- The toggle shows the number of matched elements before the user applies the edit.
- A group edit is one unit in the edits list ("Size 18px · 40 elements"). Reset on any element of the group resets the group for that property.
- Elements added after the edit are not changed.

## 5. Engine and rules

- The engine extends `src/lib/style-edit.ts` (the Phase 2 edit store). It adds edit groups, a suspend/resume pass for Before/After, and tracking of the Google font links.
- Each edit is still an inline style override with `!important` on each element, and the engine records each original inline value and its priority. So Reset and Before/After restore the page exactly.
- Matching logic and parsing are pure modules in `src/lib`, with unit tests. The drawer, the pickers and the edits list are in `src/ui`.
- The `B` key follows the same rules as I and M: it is not captured in editable targets, and only trusted events count.
- Copy CSS uses the Phase 2 format and lists each changed property once.
- The bundled Google font list is a static JSON file in the repo (family names and their available weights).
- Config rule (updated): extension code makes no network requests. The only exception is that a Google font picked or hovered in the font picker (a row from the bundled Google list only, never a page or local font) adds a stylesheet `<link>` to the page. (Owner decision 2026-12-09, after final review.)

## Approaches considered

1. **Inline overrides per element plus a group layer (chosen).** This reuses the Phase 2 edit store. Reset and Before/After stay exact.
2. **An injected stylesheet** with generated attributes on matched elements. It writes fewer styles, but it adds attributes to the page DOM and must compete with the site's `!important` rules.
3. **Rewriting rules with the site's own selectors.** This is the closest to real CSS, but it is fragile: shared selectors reach elements outside the group, and cross-origin stylesheets cannot be read.

## Known limits (accepted)

- A site with a strict CSP can block Google fonts.
- Chrome asks for local font permission once for each site, not once for the extension.
- Group edits do not reach elements that the site adds later (for example, with infinite scroll).
- A reload removes all edits.
