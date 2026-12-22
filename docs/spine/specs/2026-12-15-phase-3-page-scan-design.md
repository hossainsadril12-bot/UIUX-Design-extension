# Phase 3: Page scan — design

> Status: design approved by the owner on 2026-12-15 (framing session). Wireframe approved: https://claude.ai/artifact/33NhDzrr2GEbWd6PfhC2Gb
> Branch: `feat/phase-3-page-scan` (from `main` at 73d731c). Chrome first: Firefox QA is deferred until the Chrome product is complete.

## Goal

Scan the whole loaded page and show its design system as a designer would write it down:

1. a **palette**, grouped by role and sorted by usage, with near-duplicate colours merged,
2. the **type styles** in use (for example `H1 · Inter 48/56 Bold`),
3. the **spacing scale** and the **radius scale**.

Each value can be copied, highlighted on the page, and the whole scan can be copied as CSS custom properties.

## Scope

### In scope

- A tab bar at the top of the panel: **Element** (every section the panel has today) and **Page** (new).
- A chunked whole-page scan with a progress bar, Cancel and Rescan.
- Palette with the roles Accent, Text, Background and Border; near-duplicate merge with an adjustable ΔE limit; merged variants shown on expand; CSS variable names.
- Type styles list.
- Spacing scale (padding, margin, gap) and radius scale (border-radius), each with usage counts.
- Hover a row or chip: outline every element on the page that uses it.
- Click a row or chip: copy its value.
- Shift-click two palette colours: contrast box with the ratio, AA / AA large / AAA results and Swap.
- One **Copy as CSS variables** button for the whole scan.

### Out of scope (later phases)

- Global colour and font swap, whole-page edit scope (Phase 4b).
- Off-grid flags for a base unit (4 / 8 px) and the column grid overlay (grid-tools phase).
- Tailwind config and W3C JSON token export (export phase).
- An automatic list of failing text / background pairs.
- Saving scans between visits or comparing two scans.
- Content inside iframes and closed shadow roots.
- Pixel colours inside images, canvas and video.
- Firefox QA (deferred; the code stays Firefox-compatible through WXT).

## User flow

1. Open the panel. It opens on the **Element** tab, as today. The active tab is not remembered between panel opens.
2. Click **Page**. The first time, the scan starts at once: "Scanning page…", a progress bar, "N of M elements" and **Cancel**. The page stays usable during the scan.
3. When the scan ends the tab shows, top to bottom:
   - a status line: element count and scan time, and a **Rescan** button,
   - the colour format bar (HEX / RGB / HSL / OKLCH). It is the same setting as the Element tab's format bar and is saved in the same storage item,
   - **Palette**: a "Merge ΔE" number box, then the groups Accent, Text, Background, Border,
   - **Type styles**,
   - **Spacing** chips and **Radius** chips,
   - the **Copy as CSS variables** button.
4. Cancel stops the scan after the current chunk and shows the partial results with the note "Scan cancelled: partial results". Rescan runs a full scan again and replaces the results.
5. Switching back to the Element tab keeps the scan results until the panel closes. Closing the panel discards them.
6. Opening the Page tab stops inspect mode (as `Esc` does). Pressing `I` while on the Page tab switches to the Element tab and starts inspect mode. `M` does nothing on the Page tab, because measuring needs a locked element.

## Scan

### Elements walked

- Every element under `document.body`, in document order, including the contents of open shadow roots.
- Also `<html>` and `<body>` themselves, for their colours only (the page background usually sits there). Their spacing, radius and text styles are ignored. Added after Chrome QA, 2026-12-19.
- The extension's own shadow host and its subtree are skipped.
- `script`, `style`, `template`, `noscript`, `link`, `meta` and `head` content are skipped.
- An element with `display: none` is skipped with its whole subtree.
- An element that does not render by itself still has its children walked. Its own values are skipped when any of these is true: `visibility` is `hidden` or `collapse`; `opacity` is `0`; its border box is 0 × 0 (this includes `display: contents`).
- Content outside the viewport (below the fold) is included.

### Chunking and progress

- A first fast pass counts the elements to walk; that count is the "M" in the progress text.
- The scan then processes elements in chunks (about 200 per chunk) and yields to the page between chunks, so a 5,000-element page does not freeze.
- There is no total element limit.

### Values read per element (`getComputedStyle`)

Colours, by role:

| Role | Source |
| --- | --- |
| Text | `color`, only for elements with a direct, non-whitespace text node, and for `input`, `textarea`, `select` and `button`. |
| Background | `background-color`; every colour inside `background-image` gradients; SVG `fill` on SVG shape and text elements when it is not `none`. |
| Border | `border-*-color` for each side whose width is above 0 and whose style is not `none` or `hidden`; `outline-color` when the outline is drawn; SVG `stroke` when not `none` and the stroke width is above 0. |
| Shadow | colours in `box-shadow` and `text-shadow`. Used only for Accent (see Palette). |

- Fully transparent colours (alpha 0) are ignored.
- Translucent colours keep their alpha and are shown as 8-digit HEX (or with alpha in the other formats).
- Usage count: one element counts once per colour per role.

Type styles (only for elements with a direct, non-whitespace text node):

- Rendered font family (the first family in the `font-family` list that the browser can use, the same detection the Element tab uses; cached per `font-family` value), `font-size`, `font-weight`, `line-height`, `letter-spacing`, and the element's tag.

Spacing:

- `padding-*` (4 sides), `margin-*` (4 sides) and, on flex and grid containers only, `row-gap` and `column-gap`.
- Only values above 0 px. Negative margins are skipped.
- Horizontal auto-centring is filtered out: when an element's `margin-left` equals its `margin-right`, both are above 0 and the element is block-level, both horizontal margins are skipped (the browser reports auto margins as used pixel values).

Radius:

- `border-*-radius` for the four corners. Pixel values above 0 are kept. Percentage values are kept as written (for example `50%`). For an elliptical corner only the horizontal radius is used.

Values are rounded to the nearest 0.5 px for spacing, radius, font size and line-height. Letter-spacing is often a fraction of a pixel, so it keeps 0.001 px.

### CSS variable names

- Custom properties declared in readable style rules whose selector is `:root` or `html` are collected (blocked cross-origin sheets are skipped).
- Each is resolved with `getComputedStyle(document.documentElement)` and parsed as a colour. Values that are not colours are ignored.
- A palette row shows the first variable name (in declaration order) whose colour exactly equals the row's lead colour.

## Palette

### Groups

- **Accent**: every colourful colour, from every role including Shadow. Colourful means OKLCH chroma ≥ 0.06 (one named constant, so it is easy to tune). One accent colour is one row; its count is the sum across roles, and the row's tooltip lists the count per role.
- **Text**, **Background**, **Border**: the neutral colours (chroma below 0.06) of that role. A neutral colour used in two roles appears in both groups.
- Neutral shadow colours are not shown.
- Each group is sorted by usage count, highest first.

### Near-duplicate merge

- Colour difference is ΔE CIEDE2000, computed in CIE Lab (D65) from sRGB.
- Merge runs per group. Colours are taken in usage order; each colour joins the first existing cluster whose lead colour is closer than the limit and has the same alpha (difference below 0.01), otherwise it starts a new cluster. The lead of a cluster is its most used colour. The cluster count is the sum of its members.
- The "Merge ΔE" box: 0 to 10, step 0.5, default 2. 0 turns merging off. The value is saved in extension storage. Changing it re-merges at once without a rescan.
- A merged row shows a chevron. Expanding it lists each variant with its own value, its ΔE to the lead and its own count.

### Row content

Swatch, the value in the current colour format, the CSS variable name (when there is one), the usage count, and the chevron for a merged row.

## Type styles

- One row per distinct text style (rendered family, size, weight, line-height, letter-spacing). Text colour is not part of the style.
- Row label: the most used tag among its elements, upper case (ties: the tag seen first). Then `Family size/line-height Weight`, for example `Inter 16/24 Regular`, plus the letter-spacing when it is not `normal` (for example `+0.5px`). A `normal` line-height is shown as `normal`. Weight names: 100 Thin, 200 Extra Light, 300 Light, 400 Regular, 500 Medium, 600 Semibold, 700 Bold, 800 Extra Bold, 900 Black; other weights show the number.
- Sorted by font size (largest first), then weight (heaviest first), then usage count.
- No merging of type styles.

## Spacing and radius

- Spacing chips: each distinct value with its count, sorted ascending (for example `4 · 8 · 16 · 24 · 40`). The count is the number of sides (or gaps) using the value.
- Radius chips: the same for corner radii, with percentage values after the pixel values.

## Row actions

### Hover highlight

- Hovering a palette row, a variant, a type-style row or a chip draws an outline (the overlay's sky colour) on every element that uses that value. For a merged row this means the elements of all its variants; for an Accent row, all roles.
- At most 300 outlines are drawn. When there are more, the row shows "+N more" while hovered.
- Outlines follow scroll and resize, as the existing overlay does. Elements removed from the page since the scan are skipped.
- Element references are held only by the current scan and are released on Rescan and on panel close.

### Click to copy

- Palette row or variant: the value in the current colour format.
- Type-style row: a CSS block with `font-family` (the rendered family, quoted when needed, then the generic fallback), `font-size`, `font-weight`, `line-height` and, when not `normal`, `letter-spacing`.
- Spacing or radius chip: the value with its unit (for example `16px`, `50%`).
- The existing copy confirmation is shown. The clipboard write happens inside the trusted click.

### Contrast compare

- Shift-click a palette row (or variant) to select it for comparing. Selected rows get a sky ring. A third shift-click replaces the oldest selection. Shift-click on a selected row unselects it.
- With two colours selected, a **Contrast** box opens under the palette: an "Aa" preview, the ratio (two decimals, for example `5.17 : 1`), "first on second", and three results: AA (4.5), AA large (3) and AAA (7), each pass or fail.
- The first selected colour is the text colour and the second is the background. A translucent background is composited over white; a translucent text colour is composited over the background.
- **Swap** exchanges the two. The **×** button closes the box and clears the selection.

## Copy as CSS variables

One button. It copies a `:root { … }` block:

```css
:root {
  /* Pixel Lens page scan: example.com, 2026-12-15 */
  --accent-1: #2563eb;
  --text-1: #111827;
  --bg-1: #ffffff;
  --border-1: #e5e7eb;
  --font-h1-family: "Inter", sans-serif;
  --font-h1-size: 48px;
  --font-h1-line-height: 56px;
  --font-h1-weight: 700;
  --space-1: 4px;
  --radius-1: 4px;
}
```

- Colours use the merged lead colours, numbered by usage within each group (1 = most used), in the current colour format.
- Type styles use the row's tag in lower case. A second style with the same tag gets `-2`, `-3` and so on (`--font-p-2-size`). `letter-spacing` is added only when it is not `normal`.
- Spacing and radius are numbered in ascending order.
- Page-derived text is escaped: the host name in the comment has `*/` and line breaks removed; font family names are written as CSS strings with `"`, `\` and line breaks escaped; tag names are kept only if they match `[a-z][a-z0-9-]*`, otherwise `text` is used.

## Code layout

- `src/lib/scan/`: pure logic, unit tested with happy-dom and injectable style reading.
  - the chunked walker (element filter, chunking, progress, cancel),
  - per-element value collection (colours by role, text style, spacing, radius),
  - `delta-e.ts` (CIEDE2000),
  - palette building (roles, accent split, merge, variable names),
  - type styles, spacing and radius scales,
  - the CSS variables export.
- `src/ui/`: the tab bar in the panel; a Page tab with Palette, Type styles, Spacing and Contrast parts; a `usePageScan` hook that runs the scan and holds the results; the overlay draws many outlines for a hover highlight.
- Existing code is reused: colour parsing and formatting (`color.ts`, `color-format.ts`), contrast (`contrast.ts`), CSS rule walking (`css-rules.ts`), rendered-font detection (`typography.ts`), clipboard (`clipboard.ts`), trusted events (`trust.ts`) and the saved colour format (`theme.ts`).

## Constraints (from config contract)

- No network requests. The scan reads only the page that is already loaded.
- No `eval`, `new Function` or `dangerouslySetInnerHTML`. Page text is shown as React text only.
- Every event handler checks `isTrusted(e.nativeEvent)`. Clipboard writes happen only inside a trusted click.
- Permissions do not change.
- Tailwind 3.4 inside the closed shadow root, as today.

## Assumptions (stated, not grilled)

- Chroma 0.06 as the accent threshold, 200 elements per chunk and 300 outlines are starting values in named constants and can be tuned after QA.
- The Merge ΔE value is saved; the active tab is not.

## Acceptance

- On a new QA page `test-pages/page-scan.html` with known colours, type styles and spacing:
  - the palette shows the expected Accent, Text, Background and Border rows with the right counts,
  - two colours that differ by ΔE below 2 show as one row with two variants; setting Merge ΔE to 0 splits them,
  - a colour declared as a `:root` variable shows its variable name,
  - hidden elements (`display: none`, `visibility: hidden`, `opacity: 0`) add nothing,
  - type styles, spacing values (without auto-centring margins) and radius values match the page.
- A page with 5,000 elements scans with a moving progress bar and the page stays responsive; Cancel stops the scan and shows partial results.
- Hovering a row outlines exactly the elements that use it; more than 300 shows "+N more".
- Shift-clicking `#2563eb` and `#ffffff` shows `5.17 : 1`, AA pass, AA large pass, AAA fail.
- Copy as CSS variables produces the block above for the QA page, and a host name or font family name containing `*/`, `"` or a line break cannot break out of the comment or string.
- README gains Chrome QA steps for the Page tab.
- `npm test` and `npm run compile` pass.
