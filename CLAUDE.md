# Pixel Lens — project guide for Claude

Read this file first in every session. It records what has been built, what the owner has decided, and how work is done here.

## What this is

Pixel Lens (a placeholder name) is a browser extension for UI/UX designers. It runs on any website. It can:
- inspect colours and typography,
- measure spacing between elements,
- live-edit spacing, size, radius, colours and fonts,
- copy a component or a whole page as an AI prompt or as code.

The owner is a UI/UX designer who vibe codes, so prefer common, AI-friendly patterns. The full original design is in `SPEC.md`. Most phases have a spec in `docs/spine/specs/` and a build plan in `docs/spine/plans/`. Phase 1 has only a plan, and Phase 4b has neither yet. Do not re-ask decisions that a spec already settles.

- Repo: https://github.com/hossainsadril12-bot/UIUX-Design-extension (default branch `main`).
- The owner's `Design Approach/` folder (screenshots) stays local and untracked. Never commit or push it.

## Stack and commands

- **Tooling:** WXT 0.21 (Manifest V3, one codebase for Chrome and Firefox), TypeScript 7, React 19, Tailwind CSS 3.4 and npm.
- **Tests:** Vitest 5 with happy-dom and @testing-library/react.

| Task | Command |
| --- | --- |
| Install | `npm install` (runs `wxt prepare`) |
| Tests | `npm test` (or `npx vitest run`); 652 tests at the last merge |
| Type check | `npm run compile` (or `npx tsc --noEmit`) |
| Build | `npm run build` (Chrome) or `npm run build:firefox` |
| Dev | `npm run dev` or `npm run dev:firefox` |

**Load in Chrome:** open `chrome://extensions`, turn on Developer mode, choose "Load unpacked" and pick `.output/chrome-mv3`. Refresh open tabs after loading or reloading. If the extension "does nothing", the cause is almost always a missing tab refresh or the wrong folder.

**Manual QA pages:** `test-pages/` holds `demo.html`, `component-prompt.html` and others. The README's way to serve them is `npx --yes serve test-pages -l 4321`, then open http://localhost:4321/component-prompt. As an alternative, run `python -m http.server 5173 --bind 127.0.0.1` from inside `test-pages` and open http://127.0.0.1:5173/component-prompt.html. The QA checklist is in `README.md`, steps 1–69.

## Code layout

- `src/entrypoints/`: the background service worker and the content script, which mounts the panel.
- `src/lib/`: pure logic. Each file has its own unit test. Imports are relative.
  - `capture/`: Copy UI capture. It walks the DOM and keeps only styles that differ from browser defaults. Defaults come from a hidden, sandboxed `srcdoc` iframe. It also collects states, assets, SVG, tokens and page sections.
  - `codegen/`: generates HTML + CSS, JSX, and CSS modules from a capture.
  - `prompt/`: renders the markdown AI prompt.
  - `backdrop.ts`, `contrast.ts`: contrast checks, including contrast over gradients.
  - `style-edit.ts`, `element-css.ts`: the live-edit engine and Copy styles.
  - `messages.ts`: the message types used between the background worker and the content script, for example `toggle-panel` and screen capture. `capture-handler.ts` is the background side of the pixel-picker screen capture.
  - `types.ts`: shared types.
- `src/ui/`: React panel. `App.tsx` is the root, `sections/` holds the panel sections, and `useCapture.ts` drives Copy UI.

## Hard rules (never break these)

- The panel lives in a **closed shadow root**. Every event handler checks `isTrusted(e.nativeEvent)` from `src/lib/trust.ts`. Tests mock `../lib/trust`.
- Clipboard writes and downloads happen only inside a trusted click. Downloads use a Blob and an object URL, which is revoked afterwards.
- **No network requests** from extension code. There is one exception: picking or hovering a font from the bundled Google Fonts list adds one stylesheet `<link>` to fonts.googleapis.com. This never happens for page or local fonts.
- **Never use** `eval`, `new Function` or `dangerouslySetInnerHTML`. Captured page markup is only ever text.
- Permissions are exactly `storage`, `activeTab` and host `<all_urls>`. Do not add any.
- Page text is untrusted. All codegen and prompt output escapes it:
  - HTML text, attributes, comments and the style block.
  - JSX text and values.
  - Markdown fences, which grow longer than any backtick run in the content.
  - Prompt prose, which is reduced to one line, with `<` and `>` escaped.
  - SVG capture uses an element allowlist and lowercases attribute names before checking them.
- Tailwind stays on 3.4, because v4's `@property` rules break inside a shadow DOM. A rem-to-px PostCSS plugin stops a site's root font size from resizing the panel.
- Do **not** run `npx prettier --write`. The project has no prettier config, and prettier rewrites the code to double quotes. Edit by hand and keep existing line endings. Python on Windows writes CRLF, so use `newline=''`.
- Every commit message ends with a `Co-Authored-By:` line. Past commits use `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`. If the session gives a different attribution line, use that one.
- `.gitattributes` sets the line endings.

## How work is done (Spine process)

The owner uses the Spine plugin workflow:
1. **Frame:** align with the owner and approve a spec in `docs/spine/specs/`.
2. **Plan:** write a plan in `docs/spine/plans/`.
3. **Build:** a feature branch, one implementer subagent per task with TDD, and a task review after each task.
4. **Final review:** a whole-branch review.
5. **Browser QA.**
6. **Finish:** push, open a PR into `main`, and merge after the owner says so.

- The `.spine/` folder is git-ignored local scratch (progress ledger, review receipts, task briefs). It does **not** travel between machines. Known open minor findings are therefore copied into `docs/known-minor-findings.md`.
- Spine is a Claude Code plugin (`spine@spine-marketplace`), and it is not part of this repo. On a machine without it, the gates below do not exist; follow the same steps by hand.
- The Spine merge-gate hook blocks `git push` and `git merge` unless `.spine/review-receipt` matches the branch tip. Run `git push` as a standalone command, never chained with `&&` and never mixed with `$(...)`.
- The owner speaks briefly, often in caveman style. Write code, commits, docs and PR text in normal prose.

## History (all merged to `main`)

| Phase | What | Merged |
| --- | --- | --- |
| 1 Inspect | Hover and lock elements, breadcrumb, colours in HEX/RGB/HSL/OKLCH with CSS variable names, typography, contrast, pixel picker | 2026-12-03 (`348960a`) |
| 2 Measurement | Gap redlines, Figma-style box model, live edit of padding, margin and gap, with Reset and Copy CSS | 2026-12-07 |
| 4a Live edit | Typography and colour editing on one element or on every element with the same style, font picker, drawer UI | PR #1, 2026-12-12 |
| Panel boxes | Colour and type boxes, four radius boxes, W/H size boxes, overlay hidden while editing, Copy styles | PR #2, 2026-12-13 |
| Gradient contrast | Contrast over a gradient uses the lowest point | PR #3, 2026-12-13 |
| 5 Copy UI | Selected element or whole page, copied as an AI prompt (HTML+CSS, React+Tailwind, React+CSS modules) or as code (HTML+CSS download, React+CSS modules) | PR #4, 2026-12-13 (`2b4f34e`) |

**Chrome first (owner decision, 2026-12-15):** finish the whole product for Chrome before any Firefox work. Firefox QA and Firefox-only fixes wait until then. Keep the code Firefox-compatible (no Chrome-only API without a fallback), but run QA in Chrome only.

## Current work: Phase 3 Page scan (ready to build)

Framing is done and the owner approved the spec, the plan and the wireframe on 2026-12-15 (PR #6). Do not re-frame or re-ask these decisions.

- Spec: `docs/spine/specs/2026-12-15-phase-3-page-scan-design.md`
- Plan: `docs/spine/plans/2026-12-15-phase-3-page-scan.md` (12 tasks, test-first, with the exact code and tests)
- Wireframe: https://claude.ai/artifact/33NhDzrr2GEbWd6PfhC2Gb
- Summary: a new **Page** tab beside the existing sections (now the **Element** tab). It scans every rendered element and shows the palette (Accent = colourful colours from any role, plus neutral Text / Background / Border; near-duplicates merged at ΔE2000 < 2, adjustable), type styles, and spacing and radius scales. Hovering a row outlines the matching elements, clicking copies the value, shift-clicking two colours compares their contrast, and one button copies everything as CSS variables.
- Next step: build it with the subagent build (one implementer per task, a review after each task), on a fresh branch from `main` such as `feat/phase-3-page-scan-build`. Then do the whole-branch review, Chrome QA (README steps 70–83, added by Task 12), a PR and a merge after the owner's OK.
- On a new machine, `.spine/` is missing. Recreate `.spine/config.md` with the same stack and conventions as this file, and point its boot assertion at the build branch and the spec above. Record the frame approval for the build branch, because the owner has already approved the design.
- The time estimate given to the owner was about one working session (4–6 hours of agent time) plus the owner's Chrome check.

Build order after Phase 3: Phase 4b (global colour and font swap, whole-page scope) comes next. Confirm with the owner before starting it. An MCP server and a Claude skill come in a later phase. Agentation is licensed PolyForm Shield, so copy no code from it, only general ideas.

## Open items (as of 2026-12-15)

- **Owner QA in Chrome** of Copy UI: README steps 54–69, using `test-pages/component-prompt.html`. Copy UI starts collapsed, so press **Show** first.
- **Firefox QA** is deferred until the Chrome product is complete (see "Chrome first"). Pending Firefox steps: README 43, 47, 53 and 69, plus the 4a steps.
- **Hover wait:** after an element click, Copy UI waits until the pointer leaves the element before capturing, so the page's hover styles are not copied. Claude made this choice, not the owner. Ask whether it feels clumsy.
- **Owner decision pending:** whole-page capture has no total size limit, only a limit per section. 5,285 elements froze the page for about 0.6 s, and the suggestion is to leave it.
- **Untested in a browser:** the strict-CSP error path. Chrome still allows the `srcdoc` frame under `frame-src 'none'`.
- Minor findings that can wait are listed in `docs/known-minor-findings.md`.
