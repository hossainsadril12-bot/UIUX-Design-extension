# Pixel Lens

A browser extension for UI/UX designers. Inspect colors, typography and measurements on any website.

Phase 1 (this build): Inspect mode. Hover and click elements to see:
- the size and box model,
- colors in HEX, RGB, HSL and OKLCH, with CSS variable names,
- typography: declared vs rendered font, font source and WCAG contrast,
- a pixel picker.

Click any value to copy it.

## Stack

WXT 0.21, TypeScript 7, React 19, Tailwind CSS 3.4, Vitest 5 (with happy-dom and Testing Library). Manifest V3, Chrome and Firefox.

## Setup

```bash
npm install
```

## Run in development

```bash
npm run dev           # Chrome
npm run dev:firefox   # Firefox
```

## Build and load unpacked

```bash
npm run build           # .output/chrome-mv3
npm run build:firefox   # .output/firefox-mv3
```

- **Chrome:** open `chrome://extensions`, turn on Developer mode, click "Load unpacked" and pick `.output/chrome-mv3`.
- **Firefox:** open `about:debugging#/runtime/this-firefox`, click "Load Temporary Add-on" and pick `.output/firefox-mv3/manifest.json`. Then open `about:addons`, select Pixel Lens, open Permissions, and allow access to all websites.

## Use

- Open or close the panel: toolbar icon or **Alt+Shift+I**.
- `I`: toggle inspect mode.
- `Esc`: leave inspect mode (press again to close the panel).
- Click: lock the element under the pointer.
- `↑` / `↓`: move the locked selection to the parent or child. Scrolling over the breadcrumb does the same.
- Pixel picker: Chrome uses the EyeDropper. Firefox takes a screenshot of the tab and reads the pixel you click.

## Test

```bash
npm test
npm run compile
```

Manual test page: `npx --yes serve test-pages -l 4321`, then open `http://localhost:4321/inspect`. The page loads Inter from Google Fonts, so it needs internet access. The extension itself makes no network requests, with one exception: see Live edit below.
Phase 2 page: open `http://localhost:4321/measure` with the same server.

## Live edit (Phase 4a)

Select an element. In the Typography section, edit Size, Weight, Line height and Letter spacing right in their boxes; click the Font box to open the font list in a drawer beside the panel. In the Colors section, click a colour's swatch (text, background, border) to open the colour drawer. Click a colour's value box to copy it in the format picked on the Colors header (HEX, RGB, HSL or OKLCH; the panel remembers your choice).

- The page updates live. Type a value, press ↑/↓ (±1, Shift ±10; letter spacing ±0.1), or drag a field's label to scrub.
- Line height: a number below 5 is unitless (`1.5`); 5 or more, `px` or `rem` is px; `normal` works too. Letter spacing takes px or em.
- Font: search fonts on this page, 300 popular Google Fonts, or type a local font name. In Chrome, "Show local fonts" lists installed fonts (Chrome asks once per site). Hovering a font previews it. Hovering or picking a row from the Google Fonts list adds one stylesheet from `fonts.googleapis.com` to the page (sent with no referrer). Page fonts and local fonts never load anything, even when their name matches a Google font.
- Weight: in the font drawer, ● marks weights the font really has; other weights are faked by the browser. The Weight box in the panel lists 100–900 by name (for example 600 Semi Bold).
- Text color works on any element with visible text, including text inside child elements (for example a link whose text sits in a `<span>`). Children inherit it unless they set their own color. A transparent background shows as "Background · none" and can be edited too.
- Apply to: "This element" or "Same style", on the Typography header (it also sets the font list's scope) and in the colour drawer. It starts on "This element" for each new selection. Same style means the same font, size, weight, line height and letter spacing for typography and text color, and the same tag and classes for background and border. A same-style edit is one edit: resetting it on any element resets all of them.
- Before / After in the panel header compares the original page; hold `B` to peek. Editing is locked in Before.
- Layout: W and H set the element's on-screen size in px (padding and border are allowed for, so the typed number is the rendered size). Plain inline elements and `display: contents` ignore size, so the boxes are disabled for them; images, buttons, form controls and SVG shapes can be sized. Radius has one box per corner. Layout Reset clears size, padding, margin and radius.
- Copy styles, under the element path, copies the selected element's look as one CSS rule: text, colours (in the chosen format, also inside gradients and shadows), padding, margin, border, radius, shadow, opacity and flex/grid layout. Default values and width/height are left out. Copy CSS in the footer copies only your edits.
- The inspect overlay hides while the mouse is on the panel or you type in a panel box, and comes back when you move over the page.
- Edits · N lists every edit with its own reset. Reset all and Copy CSS sit in the panel footer. Esc closes the drawer (or first closes an open font list or Edits list).
- Edits are temporary: a reload removes them.

The manual QA page for this phase is `test-pages/live-edit.html`.

## Copy UI (Phase 5)

The **Copy UI** section turns part of a page into a prompt for an AI, or into code, with exact values. It starts collapsed: press **Show** in its header to open it. Nothing is captured while it is closed.

- Scope: **Selected element** captures the locked element and everything inside it (use `↑` / `↓` to pick the whole component or section). **Whole page** captures the page split into its sections (sticky and fixed elements are their own sections). The section shows the element count (and the section count for a whole page).
- Prompt tab: pick the target (HTML + CSS, React + Tailwind, React + CSS modules), then **Copy prompt** or **Download .md**. The prompt has the goal and target rules, overview, design tokens (every colour in HEX and OKLCH with its CSS variable), fonts with Google Fonts links, structure with sizes and positions, styles, hover/focus/active states, assets (SVG markup, image URLs) and a fidelity checklist. A whole-page prompt has one part per section.
- Code tab: **HTML + CSS** (Copy HTML, Copy CSS, Download .html as one file with a `<style>` block and font links) or **React + CSS modules** (Copy JSX, Copy CSS module, Download .jsx, Download .module.css). Elements with identical styles share one class (`c1`, `c2`, …).
- Each copy or download shows what it was and its size in characters. The chosen target and format are remembered.
- Limit: 5,000 elements per element capture (and per whole-page section; larger sections are split). Over the limit the actions are disabled: select a smaller part.
- Downloads are made in the browser from a Blob; nothing is sent anywhere. Captured page content is only turned into text, never run.

The manual QA page for this phase is `test-pages/component-prompt.html` (`http://localhost:4321/component-prompt`). It loads Inter from Google Fonts, which is also its unreadable cross-origin stylesheet.

## Page scan (Phase 3)

The panel has two tabs: **Element** (everything above) and **Page**. It always opens on Element. Page scans every rendered element once when you open it, with a progress bar, a Cancel button and a Rescan button.

- Palette: Accent (colourful colours from any role) plus Text, Background and Border, with CSS variable names. Near-duplicates merge at the Merge ΔE value (default 2, 0 turns it off, saved); the chevron on a row lists the merged variants.
- Type styles, Spacing and Radius: one row per style or value, with usage counts. Auto-centring margins are not counted.
- Hover a row to outline the matching elements on the page (at most 300, then "+N more"). Click a value to copy it. Shift-click two colours to compare their contrast.
- Copy as CSS variables copies one `:root` block with the palette, type styles, spacing and radius.
- Hidden elements (`display: none`, `visibility: hidden`, `opacity: 0`) add nothing. The scan makes no network requests.

The manual QA page for this phase is `test-pages/page-scan.html` (`http://localhost:4321/page-scan`).

## Manual QA checklist

Run each item on the test page in Chrome (`npm run dev`) and again in Firefox (`npm run dev:firefox`). In Firefox, grant all-sites access first. Record pass or fail per browser.

### Core checks

- [ ] 1. Alt+Shift+I opens the panel, and the toolbar icon toggles it.
- [ ] 2. Hovering shows the box model overlay with a W×H label. Zoom the browser to 150%: the W×H values stay the same as at 100%.
- [ ] 3. Lock the **Primary action** button:
  - Background shows `#3b82f6` with `var(--brand)`, and text shows `#ffffff`.
  - Font is Inter with source "Google Fonts", linked to `https://fonts.google.com/specimen/Inter`.
  - Contrast is about 3.68:1. The text is 16px bold, so it is not large text, and the result is AA fail.
- [ ] 4. Press ↑ on the button: the selection goes straight to `main` (the two wrapper divs are skipped).
- [ ] 5. Lock the card `section`: border `#d1d5db` with `var(--line)`, and two shadow colors.
- [ ] 6. Lock the low-contrast paragraph: AA fail.
- [ ] 7. Lock the gradient text: contrast is the lowest across the two gradient colours and is marked "(lowest point of gradient)". Lock the `.hero` div: two gradient colors.
- [ ] 8. Lock the fallback paragraph:
  - Declared family `NotARealFont`, rendered `Georgia` (or `serif`), with the Fallback warning.
  - 20px / 1.25rem, line height 30px, letter spacing 0.4px, transform uppercase.
- [ ] 9. Lock the `.rem` paragraph: size 20px / 1.25rem, and margin shows `16px 0px` with `1rem 0rem`.
- [ ] 10. Lock the SVG circle: fill `#10b981` and stroke `#065f46`.
- [ ] 11. Pixel picker. Chrome: pick the orange half of the canvas, and get `#f59e0b`. Firefox: click "Pick a pixel", then click the purple half, and get `#7c3aed`. While Firefox samples, the panel must hide and then come back.
- [ ] 12. Clicking the example.com link while inspecting does not navigate.
- [ ] 13. Typing `i` in the page input does not toggle inspect.
- [ ] 14. Click-to-copy works for a HEX value and a rem value, and pasting gives the value shown.
- [ ] 15. The Light/Dark toggle works.
- [ ] 16. On `https://github.com` and one heavy site of your choice, the panel looks correct (site CSS does not leak in).

### Edge-case checks

- [ ] 17. Typing `i` in an `<input>` that lives inside a page's own shadow DOM does not toggle inspect (use the "Shadow input (checklist item 17)" element on `test-pages/inspect.html`).
- [ ] 18. On `test-pages/root-62.html` (`html { font-size: 62.5% }`), panel text and spacing still look correct (rem in the panel is not affected by the site root size), and rem values shown for page elements use the page's root size.
- [ ] 19. Theme persistence: switch theme, close the panel, reopen it (and reload the page): the chosen theme is kept. Check a light-theme user does not see a long dark flash.
- [ ] 20. Drag: the panel moves with the pointer and stays inside the viewport on every edge. Resize the window smaller and drag again.
- [ ] 21. Scroll the mouse wheel over the breadcrumb: the selection moves to the parent or child, and the page does not scroll at the same time. Check the first wheel notch is not swallowed.
- [ ] 22. Chrome EyeDropper: "Pick a pixel" opens the native dropper, a pick returns the right HEX, and Esc cancels cleanly.
- [ ] 23. Firefox screenshot fallback: the result is correct at 100% zoom and on a hiDPI screen (or browser zoom 200%), and the panel and overlays are not in the captured image.
- [ ] 24. Esc during a pick (while waiting for the click): the pick is cancelled, and the panel state is sane. Press Esc again and check what closes.
- [ ] 25. A strict-CSP page with the Firefox picker (for example `github.com`): the pick works, or fails without breaking the panel.
- [ ] 26. A self-hosted copy of a Google font (for example Inter served from the site's own domain): note whether the font source is wrongly labelled "Google Fonts".
- [ ] 27. Inspect mode: rings and W×H label follow the element, a click is blocked from the page and locks the element, `I` toggles, ↑/↓ move the selection, Esc exits inspect and a second Esc closes the panel.
- [ ] 28. Scroll the page while an element is locked: the overlay keeps tracking it.
- [ ] 29. While inspecting, the panel's own buttons (theme, copy, picker, close) still work.
- [ ] 30. Breadcrumb: clicking a crumb selects that ancestor. Every section of the details view renders for a normal element.
- [ ] 31. Open a tab that was loaded before the extension was installed: it needs a reload (expected, see known limits).
- [ ] 32. On `measure.html`, select the button: redlines show ↑ 24 and ↓ 16 on the page, and the Layout section cards show `↑ h2.title 24px` and `↓ p.note 16px` (the hidden div is skipped). The → and ← cards say "none".
- [ ] 33. With the button selected, hold Alt and hover `#r2`: A-to-B redlines replace the sibling redlines. Release Alt: the sibling redlines return.
- [ ] 34. Press M (no Alt): the "Measuring" pill shows, and plain hover measures from the button. Press M again: the pill goes. Press M, then Esc: measuring ends, but inspect stays on. Esc again exits inspect, and Esc again closes the panel.
- [ ] 35. Hover a parent of the selected element in measure mode: 4 nested redlines (inner edges to outer edges).
- [ ] 36. Type 32 in "padding horizontal" and press Enter: the page updates live, both sides change, the field turns blue, and the header says "edited". Redlines and W × H update.
- [ ] 37. In a field, ↑ adds 1px, Shift+↑ adds 10px, and typing `1.5rem` gives 24px. Typing `abc` reverts. Padding cannot go below 0, and margin can.
- [ ] 38. Typing `i`, `m` or Esc in a panel field does not toggle inspect, start measuring or close the panel.
- [ ] 39. Gap fields show for `.cta` (flex) and `.grid` (grid, 12 and 20), and not for `.note` (block).
- [ ] 40. Copy CSS after step 36 copies `padding: 12px 32px;` (paste it to check). The preview above the buttons shows the same text.
- [ ] 41. On the `.important` box, edit padding top, then press Reset: the inline `padding-top: 4px !important` is back (check in DevTools).
- [ ] 42. Edit two elements, close the panel (Esc ×2 or ✕), and reopen it: the edits are still on the page. Reset all restores both. A page reload also removes edits.
- [ ] 43. Repeat 32, 36 and 41 in Firefox.
- [ ] 44. Typography boxes: typing a size and pressing Enter, ↑/↓, and dragging the "Size" label all change the page; with "Same style · N" on the Typography header, all matches change.
- [ ] 45. Colors: the HEX/RGB/HSL/OKLCH tabs switch every colour; the choice is kept after closing and reopening the panel; the swatch opens the colour drawer; the value box copies.
- [ ] 46. With Before on, every Typography box, the Weight list, the Font box, the scope switch and the colour swatches are disabled and show the original values.
- [ ] 47. Repeat 44–46 in the light theme. On an element with a transparent background, the "Background · none" box opens the colour drawer.
- [ ] 48. On `test-pages/demo.html`, select "Get started": type 220 in W and the button is 220px wide; ↑ on H adds 1px; Layout Reset restores 125 × 40.
- [ ] 49. Select an image or a button: W and H are enabled. Select a link inside a sentence: they are disabled with "inline elements ignore width and height".
- [ ] 50. Set each Radius corner on a card; the Layout preview shows one `border-radius` line.
- [ ] 51. Copy styles on "Get started" pastes a `.btn { … }` rule with `padding: 12px 20px;` and `border-radius: 12px;`. Switch to RGB and copy again: colours are `rgb(…)`. Select another element: the button reads "Copy styles" again.
- [ ] 52. With the mouse on the panel the overlay is hidden; moving back over the page shows it again. Reloading the extension, then using the old tab, shows no "Extension context invalidated" error.
- [ ] 53. Repeat 48–51 in Firefox.
- [ ] 54. On `test-pages/component-prompt.html`, open Copy UI with its "Show" button (it starts collapsed), click "Starter plan" and press `↑` until the breadcrumb shows `article.card`. Copy UI says "16 elements" (shapes inside SVG icons count too). While the pointer is still over the element, Copy UI first says "Move the pointer off the element to capture."; move the pointer away and the capture runs.
- [ ] 55. Prompt tab, target HTML + CSS, Copy prompt: the confirmation reads "Copied prompt · N characters" with the same N as "Prompt size". The pasted prompt has the sections "1. Goal" to "9. Fidelity checklist and limits".
- [ ] 56. In the prompt, Design tokens lists `#1d4ed8` with `--brand`, `#111827` with `--ink` and `#4b5563` with `--muted`, and `#ffffff`; Fonts lists Inter with a Google Fonts link.
- [ ] 57. In the prompt, the three `<li>` in Structure have the same class; Styles has a `::before` rule with `content: "★ Popular"`; States has `:hover`, `:focus-visible` and `:active` rules for the button's class.
- [ ] 58. The fidelity section lists the `fonts.googleapis.com` stylesheet as unreadable.
- [ ] 59. Switch the target to React + Tailwind and copy again: the Goal asks for exact arbitrary values such as `p-[13px]`. Close and reopen the panel: Copy UI is collapsed again, so press "Show" before checking that the target is still React + Tailwind.
- [ ] 60. Code tab, HTML + CSS: Copy HTML and Copy CSS paste the markup and rules. Download .html saves `article-component.html`. Open it at the same window width: it looks like the card (badge, image, ticks, button colour on hover; the chart is an empty box of the same size).
- [ ] 61. Code format React + CSS modules: Download .jsx saves `Component.jsx` and Download .module.css saves `Component.module.css`; the JSX starts with `import styles from './Component.module.css';`. After reopening the panel, Copy UI is collapsed again, so press "Show" and open the Code tab before checking that the format is remembered.
- [ ] 62. Select the "Big grid" block (the light blue cells, then `↑` until the breadcrumb shows `div.big-grid`): the warning "Over 5,000 elements…" shows and every Copy UI action is disabled. Press `↓`: one part shows "1,751 elements" and the actions work.
- [ ] 63. Click Whole page: the status shows the element count and "8 sections". Copy prompt: the Page overview lists Header, Copy any UI, Main, Questions, Big grid part 1, Big grid part 2, Big grid part 3, Footer in that order, and Design tokens appears once.
- [ ] 64. Whole page, Code tab, React + CSS modules, Copy JSX: one component per section (`Header`, `CopyAnyUI`, `Main`, …) and `export default function Page()` rendering them in order.
- [ ] 65. Select the card again, change its padding in Layout, wait a moment and copy the prompt: Styles shows the new padding.
- [ ] 66. In the whole-page prompt, the Questions section contains the `pl-badge` with the text "New" (open shadow root and slot).
- [ ] 67. Repeat 54–56 in the light theme: the scope buttons, tabs, dropdowns and confirmation are readable.
- [ ] 68. On a page where capture fails (for example a site with a strict Content-Security-Policy), open Copy UI and select an element: the section shows "Could not capture this page." within about 2 seconds, never an endless "Capturing…". Hide the section and nothing is captured again until it is shown.
- [ ] 69. Repeat 54–63 in Firefox (each download saves the named file).
- [ ] 70. On `test-pages/page-scan.html`, open the panel: it opens on the Element tab. Click Page: "Scanning page…" shows with a moving bar, and the page still scrolls during the scan. In a short window, scroll the panel: the Element and Page tabs stay under the header, and switching tabs starts at the top.
- [ ] 71. Click Rescan, then Cancel at once: "Scan cancelled: partial results" shows with partial counts. Click Rescan and let it finish.
- [ ] 72. Accent shows `#2563eb` with `--brand` first, and `#f97316`. Open the chevron on `#2563eb`: `#2564ea` is a variant with ΔE below 1.
- [ ] 73. Set Merge ΔE to 0: `#2564ea` becomes its own row. Close and reopen the panel, open Page: Merge ΔE is still 0. Set it back to 2.
- [ ] 74. Text shows `#111827` with `--ink`; Background shows `#ffffff` with `--surface`; Border shows `#e5e7eb` with `--line`. `#ff00ff`, `#00ff00` and `#ff0000` appear nowhere.
- [ ] 75. Type styles list H1 `Arial 48/56 Bold`, H2 `Arial 24/32 Semibold` and the paragraph and list styles (the rendered family is whatever Arial resolves to on this machine). On a site with fractional letter-spacing (for example `-0.2px`), the row shows that value, not `0px` or `-0.5px`.
- [ ] 76. Spacing includes 4, 8, 12, 16 and 24 (the list's default padding adds 40) and no value from the 600px wrapper's auto margins. Radius shows 4, 8, 9999 and 50%.
- [ ] 77. Hover the `#2563eb` row: every brand button is outlined on the page, also while the pointer stays on the panel. Hover a big-list type style: 300 outlines and "+N more".
- [ ] 78. Click `#2563eb`: it copies `#2563eb`. Switch the format bar to RGB and click again: `rgb(37 99 235)` pastes. Click the H1 row: the CSS block pastes. Click the `16` chip: `16px` pastes.
- [ ] 79. Shift-click `#2563eb`, then `#ffffff`: the Contrast box shows `5.17 : 1`, AA pass, AA large pass, AAA fail. Press Swap, then ×.
- [ ] 80. Copy as CSS variables and paste: a `:root` block with the `localhost` comment, `--accent-1: #2563eb;`, `--font-h1-size: 48px;`, `--space-1: 4px;` and `--radius-1: 4px;`.
- [ ] 81. Press `I` on the Page tab: the panel returns to the Element tab with inspect on. Press `Esc` twice: the panel closes as before.
- [ ] 82. Repeat 70, 72 and 77 in the light theme: tabs, rows, chips and the Contrast box are readable.
- [ ] 83. On a large real site (for example a news home page), the scan finishes, the page stays responsive, and Rescan after scrolling adds newly loaded content.

## Known limits

- Extensions cannot run on `chrome://` pages, browser settings pages or the Web Store.
- Elements inside cross-origin iframes cannot be inspected.
- CSS variable names come from readable (same-origin) stylesheets only. Specificity is not computed, so the last matching rule wins.
- The panel's sibling cards and W × H refresh when you select or edit, not on window resize or page layout changes (the page redlines stay live).
- Keys typed in a page's own closed shadow-root input can still trigger the I/M shortcuts.
- Tabs that were open before the extension was installed need a reload.
- Contrast over a gradient is the lowest point of the gradient. With a photo, several gradients, a gradient using `color-mix()` or a non-sRGB colour space (`in oklch`, `in hsl`), or a gradient the panel cannot read, it is an estimate marked "(approx., image or pattern behind)". Gradient text (`background-clip: text`) and background size, position and repeat are not taken into account.
- A site with a strict Content Security Policy can block Google fonts; the drawer then says "Font blocked by site".
- Chrome asks for local font permission once per site, not once for the extension.
- Same-style edits do not reach elements the site adds later (for example with infinite scroll).
- The drawer's eyedropper uses the EyeDropper in Chrome. In Firefox it uses the same screenshot pick as the Pixel picker: click the eyedropper, then click the page.
- Copy UI: hover, focus and active states come only from readable stylesheets of the page itself (not cross-origin sheets, which are listed in the prompt, and not styles inside shadow roots). Media queries, JavaScript behaviour, closed shadow roots and iframe content are not captured. Canvas, video and iframe become placeholders of the same size. Images are referenced by URL, not embedded. The capture is for the current window width.
- Copy UI: width and height are kept only for the captured root (width), images, SVG, empty boxes and sizes set by readable CSS; other elements size to their content, as on the page.
