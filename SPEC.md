# Pixel Lens — Browser Extension Spec

> Status: design agreed on 2026-12-02 (grilling session). Next step: write a Phase 1 build plan.
> Name "Pixel Lens" is a placeholder.

## Goal

A browser extension for UI/UX designers. It runs on any website and lets the user:
- detect and inspect UI colors and build a palette,
- inspect and live-edit typography,
- measure components in pixels, Figma-style.

Main focus: **color** and **typography**, plus **measurement**.

## Audience and distribution

- Personal tool for now (loaded unpacked, not published).
- Keep code clean enough to publish to the Chrome Web Store later.

## Platform and stack

- Browsers: **Chrome** and **Firefox**.
- Framework: **WXT** (one codebase, builds both browsers, Manifest V3).
- Language: **TypeScript**.
- UI: **React + Tailwind CSS**.
- Package manager: **npm**.
- Panel is rendered inside a **Shadow DOM** so site CSS never breaks it.
- The user vibe codes, so prefer common, AI-friendly patterns.

## UI surface

- **Floating, draggable panel** drawn on top of the page (same code path in both browsers).
- Default dark theme, Figma Dev Mode feel, with a **light/dark toggle**. The user will restyle it later.
- Open via toolbar icon or keyboard shortcut **Alt+Shift+I**.
- Single-key shortcuts while panel is open: `I` = inspect, `M` = measure, `Esc` = exit.

## Modes

### Inspect mode (one element)
- Hover outlines the element; click locks the selection.
- Arrow keys / scroll move selection to parent or child.
- Breadcrumb path in panel (e.g. `body > main > section > button`).
- Automatically skip invisible wrappers (no padding, no background, no border).

### Page scan (whole page)
- Scans the whole loaded page and shows a progress indicator.
- **Rescan** button for content loaded after scrolling / infinite scroll.
- Output: palette, type styles, spacing scale.

## Color

- Sources:
  - CSS: text, background, border, shadow, gradient, SVG fill/stroke.
  - Pixel picking inside images/canvas/video:
    - Chrome: EyeDropper API.
    - Firefox: fallback — capture visible tab screenshot and read the pixel.
- Formats: HEX, RGB, HSL, OKLCH, plus the **CSS variable name** when the site uses one.
- Nice-to-have: nearest Tailwind color class.
- Palette:
  - Group by role: text / background / border / accent.
  - Sort by usage count.
  - Merge near-duplicates (default ΔE < 2, user-adjustable); expand to see variants.
  - Contrast checker between any two picked colors.

## Typography

- Per text element show:
  - Declared font family **vs actually rendered font** (detect fallbacks).
  - Size, weight, line-height, letter-spacing, text-transform, color.
  - Font source (Google Fonts, Adobe Fonts, self-hosted) with link.
  - Contrast ratio vs background (WCAG AA/AAA pass/fail).
- Page scan lists all type styles (e.g. `H1 48/56 Bold`, `Body 16/24 Regular`).

## Live edit (temporary, on the page)

- Typography sliders: size, weight, line-height, letter-spacing.
- Font swap: Google Fonts list and local fonts.
  - Local font list (Local Font Access API) is Chrome only. Firefox fallback: user types a font name.
- Apply scope: one element / all elements with the same style / whole page.
- **Global swap**: replace one color everywhere (e.g. `#3B82F6` → `#E11D48`), replace one font everywhere.
- **Before/after toggle** to compare original vs edited page.

## Measurement (Figma-like)

- All values in **CSS px, corrected for browser zoom**, with **rem** shown beside px for type and spacing.
- Element **W×H** on hover.
- **Padding/margin overlay** (DevTools box model style).
- **A-to-B distance redlines**: select element A, hover element B (Alt-hover like Figma).
- Spacing between sibling components.
- **Grid / spacing check**:
  - User sets base unit (4px or 8px); off-grid values are flagged.
  - Auto-detect the spacing scale used on the page (e.g. 4, 8, 16, 24, 40).
  - Optional column grid overlay (e.g. 12-column).

## Saved edits

- Saved in **local browser storage** only (no sync).
- Scope: per domain by default, option to limit to one exact URL.
- Reapplied on next visit, with an on/off toggle.

## Export

- Click-to-copy any single value.
- CSS custom properties (variables).
- Tailwind config (`theme.extend`).
- JSON design tokens (W3C format, works with Figma Tokens Studio).
- PNG/SVG style-guide image.

## Known limits (accepted)

- Extensions cannot run on `chrome://` pages, browser settings pages or the Web Store.
- Cannot inspect inside cross-origin iframes (embedded YouTube, Stripe widgets, etc.).
- EyeDropper and Local Font Access are Chrome-only; Firefox uses the fallbacks above.

## Build order (each phase usable on its own)

1. **Inspect** — hover/click, W×H, box model, color + typography info, click-to-copy.
2. **Measurement** — A-to-B redlines, sibling spacing.
3. **Page scan** — palette, type styles, spacing scale.
4. **Live edit** — type sliders, font swap, global color/font swap, before/after toggle.
5. **Grid tools, saved edits, export** — grid check + column overlay, per-site saved edits, all export formats.

## Next session

- Write the Phase 1 build plan from this spec.
- Scaffold the WXT + React + Tailwind + TypeScript project.
