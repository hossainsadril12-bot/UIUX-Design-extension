# Phase 5: Component prompt and code copy — design

> Status: design approved by the owner on 2026-12-10 (framing session). Spec approved as written by the owner on 2026-12-13; built in one branch (not split).
> Prerequisite: Phase 4a final-review fixes are done and merged. Phase 5 starts on branch `feat/phase-5-component-prompt`.

## Goal

Select a component, a section or the whole page on any website and get:

1. a detailed markdown **prompt** that any AI (Claude, ChatGPT, Gemini, v0 and others) can use to recreate the same UI pixel-perfect in a chosen target stack, and
2. ready-to-use **code** (HTML + CSS, or React + CSS modules) built directly from the page, with no AI needed.

## Relation to Agentation

Agentation (benjitaylor/agentation) is a related tool for annotating your own React app for AI agents. It is licensed under PolyForm Shield 1.0.0, which forbids using its software to build a competing product. Rules for this phase:

- No Agentation code is copied, adapted or vendored. All code is written from scratch.
- Only general ideas may be reused (for example, structured markdown output for agents).

## Scope

### In scope

- **Element capture**: the locked element and all its descendants. This covers a single component or a whole section (lock a parent with `↑`).
- **Whole page capture**: the page split into its top-level sections, in one output.
- One detail level only: the most detailed.
- **Prompt** with a target dropdown: HTML + CSS, React + Tailwind, React + CSS modules. Actions: "Copy prompt", "Download .md".
- **Code** in two formats: HTML + CSS, React + CSS modules. Actions: copy each file, download each file.

### Out of scope (later phases)

- MCP server and Claude skill.
- Direct React + Tailwind code (prompt only, because an AI writes cleaner Tailwind than a converter).
- Responsive breakpoints (media-query rules). The capture uses the current viewport width only.
- Screenshots in the prompt.
- Sending the prompt to any AI API.
- Content inside iframes.
- Closed shadow roots.
- JavaScript behavior (menus, sliders, animations driven by scripts). Only HTML structure, CSS and CSS states are captured.

## User flow

1. Open the panel. A new **Copy UI** section has two scopes:
   - **Selected element**: lock an element in inspect mode; use `↑` / `↓` to move to the parent or child until the whole component or section is selected.
   - **Whole page**: one button, no selection needed.
2. The section shows the element count of the capture (and, for whole page, the section count).
3. **Prompt** tab: target dropdown, "Copy prompt", "Download .md".
4. **Code** tab: format dropdown (HTML + CSS, React + CSS modules), then:
   - HTML + CSS: "Copy HTML", "Copy CSS", "Download .html" (one file with a `<style>` block and the font `<link>` tags).
   - React + CSS modules: "Copy JSX", "Copy CSS module", "Download .jsx", "Download .module.css".
5. A short confirmation shows what was copied and its character count.
6. The chosen prompt target and code format are remembered in extension storage.
7. File names: `<root-tag>-component-prompt.md`, `<root-tag>-component.html`, `Component.jsx`, `Component.module.css`. Whole page uses `page` in place of `<root-tag>`.

## Capture

For the root element and each descendant element (depth-first, document order):

- **Identity**: tag, text content (direct text nodes, whitespace collapsed), and these attributes when present: `alt`, `href`, `src`, `type`, `placeholder`, `role`, `aria-label`, `title`.
- **Styles**: computed styles, keeping only properties whose value differs from the browser default for that tag. Defaults are read from an element of the same tag in a hidden, unstyled, same-origin frame created by the extension. Results are cached per tag.
- **Pseudo-elements**: `::before` and `::after` when `content` is not `none`, with their kept styles and content value.
- **Geometry**: width, height and offset (x, y) relative to the root element, in pixels, rounded to 2 decimals.
- **Assets**: inline `<svg>` elements are kept as their markup. `<img>` elements record `currentSrc`, natural width and height, and rendered size. CSS `background-image` URLs are recorded. URLs are made absolute.
- **States**: rules with `:hover`, `:focus`, `:focus-visible` or `:active` from readable stylesheets. A rule applies when its selector, with those pseudo-classes removed, matches the element. Declarations are recorded per state.
- **Blocked stylesheets**: any stylesheet whose `cssRules` throws a security error is recorded by its `href` and skipped.
- **Open shadow roots**: descendants inside open shadow roots are included.
- **Placeholders**: `<canvas>`, `<video>` and `<iframe>` elements are recorded as placeholders with their size; their content is not captured.
- **Skipped**: `<script>`, `<style>`, `<template>`, `<noscript>`, elements with `display: none`, and the extension's own UI.

### Limits

- **Element capture**: maximum 5,000 elements. Above that, a warning suggests selecting a smaller part, and the actions stay disabled.
- **Whole page**: each section has the same 5,000 limit. A section over the limit is split into its children (repeated until each part fits). The page has no total limit, but the panel shows the total element count and the prompt size before copying.

### Whole page sections

- Start at `<body>`. While the current container has exactly one visible element child (a wrapper), descend into it.
- Each visible element child of the final container is one section, in document order.
- `position: fixed` or `sticky` elements (for example a sticky header) are separate sections and keep their position styles.
- Each section is named from, in order: its landmark tag (`header`, `nav`, `main`, `section`, `footer`, `aside`), its first heading text, its `aria-label`, or `Section N`.

### Style classes

- Elements whose kept style sets are identical share one generated class name (for example `c1`, `c2`). This shortens the output without changing any value.
- Class names are deterministic: numbered in first-use order. For whole page, numbering is shared across all sections.

### Design tokens

Extracted from the kept styles of all captured elements:

- Colors: every distinct color, with HEX and OKLCH (reusing the existing color library) and its CSS variable name when one is known, sorted by use count.
- Font families with weights used, and font source (Google, local, other) reusing the existing typography detection.
- Spacing values (margin, padding, gap), radii and shadows, each as a sorted distinct list.

## Prompt layout (markdown)

### Element capture

1. **Goal**: "Recreate this component pixel-perfect in <target>." Then target rules:
   - HTML + CSS: one HTML file and one CSS file; use the given class names.
   - React + Tailwind: one component; use exact arbitrary values (for example `p-[13px]`, `text-[#1A1A1A]`); never round to the nearest Tailwind scale step.
   - React + CSS modules: one component plus one `.module.css`; use the given class names.
2. **Overview**: root tag, root size, viewport width at capture, element count, page URL origin.
3. **Design tokens**: colors, fonts, spacing, radii, shadows.
4. **Fonts**: family, weights, source; Google Fonts link where the font is a Google font.
5. **Structure**: simplified HTML tree with style class names and kept attributes.
6. **Styles**: CSS for every style class, including pseudo-elements.
7. **States**: hover, focus, focus-visible and active declarations per style class.
8. **Assets**: SVG markup and image URLs with sizes. The AI is told to use a same-size placeholder if a URL cannot be loaded.
9. **Fidelity checklist and limits**: "match every value exactly, do not approximate"; capture width; list of blocked stylesheets with a note that their hover/focus states are missing and must be inferred.

### Whole page

1. **Goal**: "Recreate this page pixel-perfect in <target>, section by section." Target rules as above, plus: build each section as its own component (React targets) or block (HTML + CSS).
2. **Page overview**: viewport width, page width and height, section list in order (name, size, element count), page background.
3. **Design tokens** and **Fonts**: once, shared by all sections.
4. **One part per section**, each with its own heading and: Structure, Styles (only style classes first used in this section), States, Assets. Each part is self-contained enough to paste on its own if a chat limit is hit.
5. **Fidelity checklist and limits**: as above.

## Code output

Generated directly from the capture model. Values are exact; no AI is involved.

### HTML + CSS

- HTML: the captured tree with style class names and kept attributes; text content; inline SVG markup; `<img>` with absolute URLs; placeholders as empty `<div>` with the captured size and a comment.
- CSS: one rule per style class, pseudo-element rules, and state rules (`.c3:hover { ... }`).
- The download is one `.html` file with the CSS in a `<style>` block and a `<link>` per Google font.

### React + CSS modules

- JSX: one function component `Component` that returns the captured tree. Conversion rules: `class` becomes `className={styles.cN}`; `for` becomes `htmlFor`; SVG attributes become camelCase (`stroke-width` to `strokeWidth`, and so on); void elements self-close; text with `{`, `}`, `<` or `>` is escaped; `style` attributes are not used (all styles live in the module).
- CSS module: the same rules as the HTML + CSS output.
- Google fonts are listed in a comment at the top of the CSS module with their `@import` line.
- Whole page: one `Component` per section (named from the section name, in PascalCase) plus a `Page` component that renders them in order, all in one `.jsx` file; one shared `.module.css`.

## Code layout

- `src/lib/capture/`: pure logic that turns a DOM subtree into a capture model (tree, kept styles, pseudo-elements, geometry, states, assets, tokens, style classes), plus whole-page section splitting. Unit tested with happy-dom.
- `src/lib/prompt/`: renders a capture model into markdown, one renderer per target sharing common sections. Snapshot tested.
- `src/lib/codegen/`: renders a capture model into HTML + CSS and into React + CSS modules. Snapshot tested.
- `src/ui/`: the Copy UI section of the panel.
- Downloads use `Blob` + object URL. No network request is made, so the existing "no network requests" rule holds.

## Constraints (from config contract)

- No eval, `new Function` or `dangerouslySetInnerHTML`. Captured markup (including SVG) is handled as text only and never rendered by the extension.
- Extension permissions do not change.

## Acceptance

- On the QA test page, capturing a sample card produces a prompt with all nine sections, the correct target rules, and every color of the card in the tokens.
- Identical sibling elements (for example list items) share one style class.
- A page with a cross-origin stylesheet lists it under limits.
- An element capture over 5,000 elements shows the warning and disables the actions.
- Whole page on the QA page finds the expected sections in order, names them, and puts shared tokens once.
- The downloaded `.html` file opened in a browser looks the same as the captured card at the same width.
- The generated JSX and CSS module compile (checked by a test that parses the JSX with the TypeScript compiler).
- `npm test` and `npm run compile` pass.
