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

Manual test page: `npx --yes serve test-pages -l 4321`, then open `http://localhost:4321/inspect`. The page loads Inter from Google Fonts, so it needs internet access. The extension itself makes no network requests.

## Manual QA checklist

Run each item on the test page in Chrome (`npm run dev`) and again in Firefox (`npm run dev:firefox`). In Firefox, grant all-sites access first. Record pass or fail per browser.

### Core checks (from the plan)

- [ ] 1. Alt+Shift+I opens the panel, and the toolbar icon toggles it.
- [ ] 2. Hovering shows the box model overlay with a W×H label. Zoom the browser to 150%: the W×H values stay the same as at 100%.
- [ ] 3. Lock the **Primary action** button:
  - Background shows `#3b82f6` with `var(--brand)`, and text shows `#ffffff`.
  - Font is Inter with source "Google Fonts", linked to `https://fonts.google.com/specimen/Inter`.
  - Contrast is about 3.68:1. The text is 16px bold, so it is not large text, and the result is AA fail.
- [ ] 4. Press ↑ on the button: the selection goes straight to `main` (the two wrapper divs are skipped).
- [ ] 5. Lock the card `section`: border `#d1d5db` with `var(--line)`, and two shadow colors.
- [ ] 6. Lock the low-contrast paragraph: AA fail.
- [ ] 7. Lock the gradient text: contrast marked "(approx., image behind)". Lock the `.hero` div: two gradient colors.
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

### Deferred checks from earlier tasks

- [ ] 17. Typing `i` in an `<input>` that lives inside a page's own shadow DOM does not toggle inspect (the test page input is in the light DOM, so use a site or a small page with an open shadow root).
- [ ] 18. On a page with `html { font-size: 62.5% }`, panel text and spacing still look correct (rem in the panel is not affected by the site root size), and rem values shown for page elements use the page's root size.
- [ ] 19. Theme persistence: switch theme, close the panel, reopen it (and reload the page): the chosen theme is kept. Check a light-theme user does not see a long dark flash.
- [ ] 20. Drag: the panel moves with the pointer and stays inside the viewport on every edge. Resize the window smaller and drag again.
- [ ] 21. Scroll the mouse wheel over the breadcrumb: the selection moves to the parent or child, and the page does not scroll at the same time. Check the first wheel notch is not swallowed.
- [ ] 22. Chrome EyeDropper: "Pick a pixel" opens the native dropper, a pick returns the right HEX, and Esc cancels cleanly.
- [ ] 23. Firefox screenshot fallback: the result is correct at 100% zoom and on a hiDPI screen (or browser zoom 200%), and the panel and overlays are not in the captured image.
- [ ] 24. Esc during a pick (while waiting for the click): the pick is cancelled, and the panel state is sane. Press Esc again and check what closes.
- [ ] 25. A strict-CSP page with the Firefox picker (for example `github.com`): the pick works, or fails without breaking the panel.
- [ ] 26. A self-hosted copy of a Google font (for example Inter served from the site's own domain): note whether the font source is wrongly labelled "Google Fonts".
- [ ] 27. Inspect mode: rings and W×H label follow the element, a click is blocked from the page and locks the element, `I` toggles, Esc exits inspect and a second Esc closes the panel.
- [ ] 28. Scroll the page while an element is locked: the overlay keeps tracking it.
- [ ] 29. While inspecting, the panel's own buttons (theme, copy, picker, close) still work.
- [ ] 30. Breadcrumb: clicking a crumb selects that ancestor. Every section of the details view renders for a normal element.
- [ ] 31. Open a tab that was loaded before the extension was installed: it needs a reload (expected, see known limits).

## Known limits

- Extensions cannot run on `chrome://` pages, browser settings pages or the Web Store.
- Elements inside cross-origin iframes cannot be inspected.
- CSS variable names come from readable (same-origin) stylesheets only. Specificity is not computed, so the last matching rule wins.
- Tabs that were open before the extension was installed need a reload.
