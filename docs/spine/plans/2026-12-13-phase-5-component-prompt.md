# Phase 5: Component prompt and code copy Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use subagent-driven-dev (recommended) or executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Capture a locked element (or the whole page, split into sections) and turn it into a detailed markdown prompt for three targets and into ready-to-use HTML + CSS or React + CSS modules code, from a new "Copy UI" panel section.

**Architecture:** Three pure layers and one UI layer. `src/lib/capture/` walks the DOM through injected functions (`CaptureDeps`: computed style, rect, browser-default style, state rules, exclusions) and returns a plain `Capture` model (tree, kept styles, pseudo-elements, geometry, states, assets, style classes, tokens). `src/lib/codegen/` and `src/lib/prompt/` turn a `Capture` into text and never touch the DOM. `src/ui/` adds the Copy UI section, which runs one capture per selection (or per "Whole page" click) and copies or downloads the generated text. The only DOM-bound pieces are `openDefaultFrame` (a hidden, sandboxed, same-origin `srcdoc` iframe for browser defaults), `openCaptureSession` and `runCapture`.

**Tech Stack:** WXT 0.21, TypeScript 7 (`tsc`), React 19, Tailwind CSS 3.4, Vitest 5 + happy-dom + Testing Library. No new dependency.

Spec: `docs/spine/specs/2026-12-10-phase-5-component-prompt-design.md` (approved 2026-12-13, all of it in this one branch).

## Global Constraints

- Branch `feat/phase-5-component-prompt`. Single quotes. No new runtime or dev dependency.
- TypeScript settings in force (`.wxt/tsconfig.json`): `strict`, `noUncheckedIndexedAccess`, `verbatimModuleSyntax` (use `import type` for types), `allowImportingTsExtensions`. Indexed reads (`arr[0]`, `record[key]`) are `T | undefined`.
- Relative imports inside `src/lib` and `src/ui` (Vitest has no WXT plugin). `#imports` is only used by `src/lib/theme.ts`; every test that renders a component importing `theme.ts` mocks it (see `src/ui/App.test.tsx`).
- Tailwind 3.4 classes only, with a `dark:` variant for every new colour.
- The panel lives in a closed shadow root. Every pointer/keyboard/change handler that acts on user input checks `isTrusted(e.nativeEvent)` from `src/lib/trust.ts`. Tests mock `../lib/trust` (or `../../lib/trust`). Clipboard writes and downloads happen only from a trusted click.
- Copy buttons follow the panel convention: storage prefs are read with `.getValue()` and validated (`isX(v)`) before use; storage errors are swallowed with an `ignoreStorageError` no-op, as in `src/ui/App.tsx`.
- Spec rules, verbatim:
  - "No Agentation code is copied, adapted or vendored. All code is written from scratch."
  - "One detail level only: the most detailed."
  - "Element capture: maximum 5,000 elements. Above that, a warning suggests selecting a smaller part, and the actions stay disabled."
  - "Whole page: each section has the same 5,000 limit. A section over the limit is split into its children (repeated until each part fits)."
  - "Class names are deterministic: numbered in first-use order. For whole page, numbering is shared across all sections."
  - "File names: `<root-tag>-component-prompt.md`, `<root-tag>-component.html`, `Component.jsx`, `Component.module.css`. Whole page uses `page` in place of `<root-tag>`."
  - "Downloads use `Blob` + object URL. No network request is made, so the existing "no network requests" rule holds."
  - "No eval, `new Function` or `dangerouslySetInnerHTML`. Captured markup (including SVG) is handled as text only and never rendered by the extension."
  - "Extension permissions do not change."
- Out of scope (spec): MCP server, Claude skill, direct React + Tailwind code, media-query rules, screenshots, sending to an AI API, iframe content, closed shadow roots, JavaScript behaviour.
- Gates per task: `npx vitest run` green and `npx tsc --noEmit` clean. Task 13 also runs `npm run build`.
- Commits: conventional, normal English, ending with the line `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`.

**Security constraints** (security-standard section 1, the rules this code can touch, verbatim):

- **No secrets in code.** API keys, tokens, passwords, signing secrets and connection strings live only in git-ignored env files and the host's secret store. Never in source, tests, docs, fixtures, client bundles or commit history.
- **No production action without the owner's explicit OK.** Queries, writes, migrations, deploys and pushes included. Read-only is not a licence.
- **No claim without proof.** A security fix is reported as fixed only when a test demonstrates it.
- Section 2 item that applies: "No new dependency without need. Any new dependency has no known High/Critical advisory." (This plan adds none.)
- Project rules (stricter, from `.spine/global-constraints.md`): page data never leaves the device; no network request of the extension's own; no remote code, `eval`, `new Function` or `dangerouslySetInnerHTML`; page strings rendered only as React text; permissions stay exactly `storage`, `activeTab`, `<all_urls>`.
- Guards in this plan that get a mutation-proof step (break the guard, see the test go red, restore from a backup copy, never `git checkout`):
  - Task 3: `javascript:` URLs and `on*` handlers never reach the capture.
  - Task 4: SVG capture drops `<script>`, `on*` attributes and `javascript:` links.
  - Task 8: a `</style>` inside a captured value cannot close the download's `<style>` block; a section name cannot close an HTML comment.
  - Task 11 and Task 12: untrusted clicks and changes do nothing (no capture, no copy, no download, no saved pref).

---

## File structure and seams

| File | Responsibility | Seam (interface the rest of the code depends on) |
|---|---|---|
| `src/lib/capture/types.ts` | capture model and deps types | `CaptureNode`, `CaptureDeps`, `Capture`, `CaptureResult`, `StyleClass`, `DesignTokens`, `StateRule`, `DefaultStyles` |
| `src/lib/capture/properties.ts` | which computed properties are compared | `CAPTURE_PROPERTIES`, `SIZE_PROPERTIES`, `SVG_PAINT_PROPERTIES`, `DEFAULT_PROPERTIES` |
| `src/lib/capture/kept-styles.ts` | diff against defaults | `keptStyles(style, defaults, properties?): Declarations`, `snapshotStyle`, `pruneUndrawn` |
| `src/lib/capture/default-styles.ts` | browser defaults per tag | `createDefaultStyles(frame): DefaultStyles`, `openDefaultFrame(doc, timeoutMs?): Promise<DefaultFrame>` |
| `src/lib/css-rules.ts` (modify) | readable rules + blocked sheets | `walkRules(doc, visit, onBlocked?)`, `findBlockedSheets(doc): string[]` |
| `src/lib/capture/states.ts` | hover/focus/active rules | `collectStateRules(rules): StateRule[]`, `statesFor(el, rules, resolve)`, `resolveVars(value, style)` |
| `src/lib/capture/declared-size.ts` | which elements have an author width/height | `createDeclaredSize(rules): (el) => { width; height }` |
| `src/lib/capture/identity.ts` | tag, attributes, URLs, text | `tagOf`, `keptAttributes(el, baseUrl)`, `absoluteUrl`, `collapseWhitespace` |
| `src/lib/capture/walk.ts` | DOM walk, skipping, shadow roots, limit | `captureTree(root, deps, describe, limit?): WalkResult`, `countElements`, `visibleChildren`, `ELEMENT_LIMIT` |
| `src/lib/capture/round.ts` | 2-decimal rounding | `round2(n)` |
| `src/lib/capture/assets.ts` | SVG, image, background assets | `svgTree(el, deps)`, `imageInfo(img, rect, baseUrl)`, `backgroundUrls(value, baseUrl)` |
| `src/lib/capture/styles.ts` | one element's look | `describeElement(deps, root): Describe`, `sizeStyles(style, input, declared)` |
| `src/lib/capture/classes.ts` | shared style classes | `assignStyleClasses(roots): StyleClass[]`, `walkNodes(root, visit)` |
| `src/lib/capture/tokens.ts` | design tokens | `extractTokens(roots, lookups): DesignTokens`, `googleFontLink(family, weights)` |
| `src/lib/capture/sections.ts` | whole-page sections | `findSections(doc, deps): Element[]`, `fitSections(roots, deps, pinned, limit?): PageSection[]`, `sectionName`, `withPinnedExcluded` |
| `src/lib/capture/build.ts` | assemble a `Capture` | `captureElement(target, deps): CaptureResult`, `capturePage(doc, deps): Capture` |
| `src/lib/capture/dom-deps.ts` | real deps from a live page | `openCaptureSession(doc, host): Promise<CaptureSession>`, `readMeta`, `sourceLabel`, `pageBackground` |
| `src/lib/capture/run.ts` | one-call capture for the UI | `runCapture(target, host): Promise<CaptureResult>` |
| `src/lib/capture/test-deps.ts`, `test-fixtures.ts` | test helpers (not imported by app code) | `testDeps(overrides)`, `makeNode`, `el`, `txt`, `sampleCapture()`, `samplePageCapture()` |
| `src/lib/codegen/escape.ts` | HTML, comment and style-block escaping | `escapeText`, `escapeAttr`, `commentText`, `styleBlockSafe` |
| `src/lib/codegen/css.ts` | CSS rules from classes | `cssRule`, `classRules(cls)`, `stateRules(cls)`, `renderCss(classes)` |
| `src/lib/codegen/html.ts` | HTML tree and document | `renderHtmlTree(root, options?)`, `svgMarkup`, `renderHtmlBody(capture)`, `renderHtmlDocument(capture)`, `isInlineContent`, `VOID_TAGS` |
| `src/lib/codegen/files.ts` | file names | `fileNames(capture): FileNames` |
| `src/lib/codegen/jsx.ts` | React component(s) | `renderJsx(capture)`, `jsxTree`, `jsxAttrName`, `jsxAttrValue`, `jsxText`, `componentName` |
| `src/lib/codegen/css-module.ts` | CSS module | `renderCssModule(capture)` |
| `src/lib/codegen/formats.ts` | code format choice | `CodeFormat`, `CODE_FORMATS`, `CODE_FORMAT_LABELS`, `isCodeFormat` |
| `src/lib/codegen/outputs.ts` | button actions per tab | `OutputAction`, `promptActions(target)`, `codeActions(format)`, `confirmation(action, capture, text)` |
| `src/lib/prompt/targets.ts` | prompt target choice | `PromptTarget`, `PROMPT_TARGETS`, `PROMPT_TARGET_LABELS`, `isPromptTarget` |
| `src/lib/prompt/blocks.ts` | shared markdown sections | `goalBlock`, `overviewBlock`, `pageOverviewBlock`, `tokensBlock`, `fontsBlock`, `structureBlock`, `stylesBlock`, `statesBlock`, `assetsBlock`, `fidelityBlock`, `fence` |
| `src/lib/prompt/render.ts` | whole prompt | `renderPrompt(capture, target): string` |
| `src/lib/download.ts` | Blob download | `downloadText(filename, text, mime, container)` |
| `src/lib/theme.ts` (modify) | prefs | adds `promptTargetItem`, `codeFormatItem` |
| `src/ui/useCapture.ts` | capture lifecycle | `useCapture(scope, selected, host, editVersion, pageRequest, delayMs?): CaptureState` |
| `src/ui/sections/CopyUISection.tsx` | Copy UI section (collapsed by default; captures only while open) | `CopyUISection({ selected, host, editVersion, delayMs?, defaultOpen? })` |
| `src/ui/sections/CopyActions.tsx` | tabs, dropdowns, actions | `CopyActions({ capture: Capture \| null })` |
| `src/ui/App.tsx` (modify) | wiring | renders `<CopyUISection>` after `<Details>` |
| `test-pages/component-prompt.html` | manual QA page | n/a |

Data flow: `runCapture` → `openCaptureSession` (deps) → `captureElement` / `capturePage` → `Capture` → `promptActions` / `codeActions` → `copyText` / `downloadText`.

---

### Task 1: Capture model, kept styles and the default-style frame

**Files:**
- Create: `src/lib/capture/types.ts`
- Create: `src/lib/capture/properties.ts`
- Create: `src/lib/capture/kept-styles.ts`
- Create: `src/lib/capture/default-styles.ts`
- Test: `src/lib/capture/kept-styles.test.ts`, `src/lib/capture/default-styles.test.ts`

**Interfaces:**
- Consumes: `StyleLike` from `src/lib/types.ts`; `fakeStyle` from `src/lib/test-utils.ts`.
- Produces (every later task uses these exact names):
  - All types in `types.ts` below (`Declarations`, `PseudoKind`, `StateName`, `STATE_NAMES`, `Geometry`, `PseudoCapture`, `SvgNode`, `ImageInfo`, `NodeKind`, `CaptureChild`, `CaptureNode`, `StateRule`, `DefaultStyles`, `FontSourceLabel`, `CaptureMeta`, `CaptureDeps`, `CapturePart`, `StyleClass`, `ColorToken`, `FontToken`, `DesignTokens`, `Capture`, `CaptureResult`).
  - `CAPTURE_PROPERTIES: readonly string[]`, `SIZE_PROPERTIES`, `SVG_PAINT_PROPERTIES`, `DEFAULT_PROPERTIES`.
  - `keptStyles(style: StyleLike, defaults: StyleLike, properties?: readonly string[]): Declarations`
  - `snapshotStyle(style: StyleLike, properties: readonly string[]): StyleLike`
  - `pruneUndrawn(decl: Declarations, style: StyleLike): Declarations`
  - `interface DefaultFrame { styleFor(tag: string, svg: boolean): StyleLike; dispose(): void }`
  - `createDefaultStyles(frame: Pick<DefaultFrame, 'styleFor'>, properties?: readonly string[]): DefaultStyles` (cached per tag; HTML tags lower-cased; SVG tags keep their case)
  - `openDefaultFrame(doc: Document, timeoutMs?: number): Promise<DefaultFrame>` (rejects with `Error('Default style frame unavailable')` and removes the frame when it cannot load)

- [ ] **Step 1: Write the types (no test of their own; `tsc` and every later test check them)**

`src/lib/capture/types.ts`:

```ts
import type { StyleLike } from '../types';

/** CSS declarations, property name to value, in a fixed property order. */
export type Declarations = Record<string, string>;

export type PseudoKind = 'before' | 'after';
export type StateName = 'hover' | 'focus' | 'focus-visible' | 'active';
export const STATE_NAMES: readonly StateName[] = ['hover', 'focus', 'focus-visible', 'active'];

/** CSS px, rounded to 2 decimals. x and y are relative to the capture root (or section root). */
export interface Geometry {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface PseudoCapture {
  kind: PseudoKind;
  /** The computed `content` value, quotes included (for example `"★"`). */
  content: string;
  styles: Declarations;
}

/** An inline SVG copied from the DOM as data. It is never parsed from text and never rendered by the extension. */
export interface SvgNode {
  tag: string;
  attrs: [string, string][];
  children: (SvgNode | string)[];
}

export interface ImageInfo {
  src: string;
  naturalWidth: number;
  naturalHeight: number;
  width: number;
  height: number;
}

/** element: normal element. svg: inline <svg>, kept whole. img: image. placeholder: canvas, video or iframe. */
export type NodeKind = 'element' | 'svg' | 'img' | 'placeholder';

export type CaptureChild = { type: 'text'; text: string } | { type: 'element'; node: CaptureNode };

export interface CaptureNode {
  tag: string;
  kind: NodeKind;
  /** Kept attributes in KEPT_ATTRIBUTES order; URLs absolute. */
  attrs: [string, string][];
  /** Direct text, whitespace collapsed and trimmed. */
  text: string;
  /** Computed display starts with "inline" (decides whether whitespace around it renders). */
  inline: boolean;
  styles: Declarations;
  pseudo: PseudoCapture[];
  states: Partial<Record<StateName, Declarations>>;
  geometry: Geometry;
  svg: SvgNode | null;
  image: ImageInfo | null;
  backgroundUrls: string[];
  /** Rendered family and weight, only for elements with direct text. */
  font: { family: string; weight: string } | null;
  children: CaptureChild[];
  /** Style class name, set by assignStyleClasses. '' = nothing kept. */
  className: string;
}

/** One selector of a stylesheet rule that uses a state pseudo-class. */
export interface StateRule {
  state: StateName;
  /** The selector with the state pseudo-classes removed. */
  base: string;
  declarations: Declarations;
}

/** Browser-default computed style for a tag (svg = SVG namespace). */
export type DefaultStyles = (tag: string, svg: boolean) => StyleLike;

export type FontSourceLabel = 'google' | 'local' | 'other';

export interface CaptureMeta {
  origin: string;
  viewportWidth: number;
  pageWidth: number;
  pageHeight: number;
  /** HEX. */
  pageBackground: string;
}

/** Everything the capture reads from the page. Tests pass fakes; `openCaptureSession` builds the real one. */
export interface CaptureDeps {
  getStyle: (el: Element, pseudo?: '::before' | '::after') => StyleLike;
  getRect: (el: Element) => { x: number; y: number; width: number; height: number };
  defaults: DefaultStyles;
  stateRules: readonly StateRule[];
  hasDeclaredSize: (el: Element) => { width: boolean; height: boolean };
  /** The extension's own UI (and anything else the capture must not see). */
  isExcluded: (el: Element) => boolean;
  variableFor: (el: Element, property: string) => string | null;
  fontSource: (family: string) => FontSourceLabel;
  /** First family of a font-family stack that really renders. */
  renderedFamily: (stack: string) => string;
  baseUrl: string;
  blockedSheets: readonly string[];
  meta: CaptureMeta;
}

export interface CapturePart {
  name: string;
  root: CaptureNode;
  count: number;
}

export interface StyleClass {
  name: string;
  styles: Declarations;
  pseudo: PseudoCapture[];
  states: Partial<Record<StateName, Declarations>>;
  /** Index of the part that uses the class first. */
  part: number;
  uses: number;
}

export interface ColorToken {
  hex: string;
  oklch: string;
  variable: string | null;
  uses: number;
}

export interface FontToken {
  family: string;
  weights: string[];
  source: FontSourceLabel;
  googleHref: string | null;
  uses: number;
}

export interface DesignTokens {
  colors: ColorToken[];
  fonts: FontToken[];
  spacing: string[];
  radii: string[];
  shadows: string[];
}

export interface Capture {
  scope: 'element' | 'page';
  /** Root tag for an element capture; 'page' for a whole-page capture. */
  rootTag: string;
  meta: CaptureMeta;
  parts: CapturePart[];
  classes: StyleClass[];
  tokens: DesignTokens;
  blockedSheets: string[];
  count: number;
}

export type CaptureResult = { ok: true; capture: Capture } | { ok: false; reason: 'too-large'; count: number };
```

- [ ] **Step 2: Write the failing tests**

`src/lib/capture/kept-styles.test.ts`:

```ts
import { describe, expect, it } from 'vitest';
import { fakeStyle } from '../test-utils';
import { keptStyles, pruneUndrawn, snapshotStyle } from './kept-styles';
import { CAPTURE_PROPERTIES, DEFAULT_PROPERTIES, SVG_PAINT_PROPERTIES } from './properties';

describe('keptStyles', () => {
  it('keeps only values that differ from the default, in property-list order', () => {
    const style = fakeStyle({ color: 'rgb(26, 26, 26)', display: 'flex', 'padding-top': '12px', 'margin-top': '0px' });
    const defaults = fakeStyle({ display: 'block', color: 'rgb(0, 0, 0)', 'padding-top': '0px', 'margin-top': '0px' });
    const kept = keptStyles(style, defaults);
    expect(kept).toEqual({ display: 'flex', 'padding-top': '12px', color: 'rgb(26, 26, 26)' });
    expect(Object.keys(kept)).toEqual(['display', 'padding-top', 'color']);
  });

  it('skips properties the browser does not report', () => {
    expect(keptStyles(fakeStyle({}), fakeStyle({ display: 'block' }))).toEqual({});
  });

  it('accepts its own property list', () => {
    expect(keptStyles(fakeStyle({ fill: 'red', color: 'blue' }), fakeStyle({}), ['fill'])).toEqual({ fill: 'red' });
  });
});

describe('pruneUndrawn', () => {
  it('drops colours of lines that are not drawn', () => {
    const style = fakeStyle({
      'border-top-style': 'none',
      'border-left-style': 'solid',
      'outline-style': 'none',
      'text-decoration-line': 'none',
    });
    const decl = {
      'border-top-color': 'rgb(1, 2, 3)',
      'border-left-color': 'rgb(1, 2, 3)',
      'outline-color': 'red',
      'outline-offset': '2px',
      'text-decoration-color': 'red',
      'text-decoration-thickness': '2px',
    };
    expect(pruneUndrawn(decl, style)).toEqual({ 'border-left-color': 'rgb(1, 2, 3)' });
  });
});

describe('property lists', () => {
  it('have no duplicates and leave width and height to the size rule', () => {
    expect(new Set(CAPTURE_PROPERTIES).size).toBe(CAPTURE_PROPERTIES.length);
    expect(CAPTURE_PROPERTIES).not.toContain('width');
    expect(CAPTURE_PROPERTIES).not.toContain('height');
    expect(new Set(DEFAULT_PROPERTIES).size).toBe(DEFAULT_PROPERTIES.length);
    for (const p of [...CAPTURE_PROPERTIES, ...SVG_PAINT_PROPERTIES, 'width', 'height']) {
      expect(DEFAULT_PROPERTIES).toContain(p);
    }
  });
});

describe('snapshotStyle', () => {
  it('copies the values at call time', () => {
    const values: Record<string, string> = { color: 'red' };
    const snap = snapshotStyle({ getPropertyValue: (p) => values[p] ?? '' }, ['color']);
    values.color = 'blue';
    expect(snap.getPropertyValue('color')).toBe('red');
    expect(snap.getPropertyValue('display')).toBe('');
  });
});
```

`src/lib/capture/default-styles.test.ts`:

```ts
import { afterEach, describe, expect, it, vi } from 'vitest';
import { fakeStyle } from '../test-utils';
import type { StyleLike } from '../types';
import { createDefaultStyles, openDefaultFrame } from './default-styles';

const frames = () => Array.from(document.documentElement.children).filter((c) => c.localName === 'iframe');

describe('createDefaultStyles', () => {
  it('reads each tag once and keys SVG tags apart from HTML tags', () => {
    const styleFor = vi.fn(
      (tag: string, svg: boolean): StyleLike => fakeStyle({ display: !svg && tag === 'div' ? 'block' : 'inline' }),
    );
    const defaults = createDefaultStyles({ styleFor });
    expect(defaults('DIV', false).getPropertyValue('display')).toBe('block');
    defaults('div', false);
    defaults('a', true);
    defaults('a', false);
    defaults('linearGradient', true);
    expect(styleFor.mock.calls).toEqual([
      ['div', false],
      ['a', true],
      ['a', false],
      ['linearGradient', true],
    ]);
  });

  it('keeps the values read at first use', () => {
    const live: Record<string, string> = { display: 'block' };
    const defaults = createDefaultStyles({ styleFor: () => ({ getPropertyValue: (p) => live[p] ?? '' }) });
    defaults('p', false);
    live.display = 'flex';
    expect(defaults('p', false).getPropertyValue('display')).toBe('block');
  });
});

describe('openDefaultFrame', () => {
  afterEach(() => frames().forEach((f) => f.remove()));

  it('adds a hidden, sandboxed frame outside <body>, reads defaults from it, and removes it on dispose', async () => {
    const frame = await openDefaultFrame(document);
    const [iframe] = frames();
    expect(iframe?.getAttribute('aria-hidden')).toBe('true');
    expect(iframe?.getAttribute('sandbox')).toBe('allow-same-origin');
    expect(iframe?.getAttribute('srcdoc')).toContain('<!DOCTYPE html>');
    expect(document.body.contains(iframe ?? null)).toBe(false);
    expect(frame.styleFor('div', false).getPropertyValue('display')).toBe('block');
    expect(frame.styleFor('circle', true)).toBeTruthy();
    frame.dispose();
    expect(frames()).toHaveLength(0);
  });
});
```

(happy-dom loads `srcdoc` frames and gives them a document, so the success path runs in the test. The timeout path is covered by manual QA step 67.)

- [ ] **Step 3: Run the tests to verify they fail**

Run: `npx vitest run src/lib/capture`
Expected: FAIL, "Failed to resolve import "./kept-styles"" and the same for `./default-styles`.

- [ ] **Step 4: Implement**

`src/lib/capture/properties.ts`:

```ts
/** Computed properties the capture compares with browser defaults, in output order. */
export const CAPTURE_PROPERTIES: readonly string[] = [
  // Box and position
  'display', 'position', 'top', 'right', 'bottom', 'left', 'z-index', 'float', 'clear', 'box-sizing',
  'min-width', 'max-width', 'min-height', 'max-height', 'aspect-ratio',
  'margin-top', 'margin-right', 'margin-bottom', 'margin-left',
  'padding-top', 'padding-right', 'padding-bottom', 'padding-left',
  'border-top-width', 'border-right-width', 'border-bottom-width', 'border-left-width',
  'border-top-style', 'border-right-style', 'border-bottom-style', 'border-left-style',
  'border-top-color', 'border-right-color', 'border-bottom-color', 'border-left-color',
  'border-top-left-radius', 'border-top-right-radius', 'border-bottom-right-radius', 'border-bottom-left-radius',
  'outline-width', 'outline-style', 'outline-color', 'outline-offset',
  'overflow-x', 'overflow-y',
  // Flex and grid
  'flex-direction', 'flex-wrap', 'justify-content', 'align-items', 'align-content', 'justify-items',
  'align-self', 'justify-self', 'flex-grow', 'flex-shrink', 'flex-basis', 'order', 'row-gap', 'column-gap',
  'grid-template-columns', 'grid-template-rows', 'grid-template-areas', 'grid-auto-flow',
  'grid-auto-columns', 'grid-auto-rows', 'grid-column-start', 'grid-column-end', 'grid-row-start', 'grid-row-end',
  // Text
  'color', 'font-family', 'font-size', 'font-weight', 'font-style', 'font-stretch', 'font-variant',
  'line-height', 'letter-spacing', 'word-spacing', 'text-align', 'text-transform', 'text-indent',
  'text-decoration-line', 'text-decoration-style', 'text-decoration-color', 'text-decoration-thickness',
  'text-underline-offset', 'text-shadow', 'text-overflow', 'white-space', 'word-break', 'overflow-wrap',
  'vertical-align', 'list-style-type', 'list-style-position', 'list-style-image',
  // Paint
  'background-color', 'background-image', 'background-size', 'background-position', 'background-repeat',
  'background-clip', 'background-origin', 'background-attachment', 'box-shadow', 'opacity', 'transform',
  'filter', 'backdrop-filter', 'mix-blend-mode', 'visibility', 'cursor', 'object-fit', 'object-position',
  'fill', 'stroke', 'stroke-width',
  // Motion, so state changes animate the same way
  'transition-property', 'transition-duration', 'transition-timing-function', 'transition-delay',
  // Tables
  'border-collapse', 'border-spacing',
];

/** Kept only by the size rule (see styles.ts). */
export const SIZE_PROPERTIES: readonly string[] = ['width', 'height'];

/** Paint properties written onto inner SVG elements as attributes. */
export const SVG_PAINT_PROPERTIES: readonly string[] = [
  'fill', 'fill-opacity', 'fill-rule', 'stroke', 'stroke-width', 'stroke-opacity', 'stroke-linecap',
  'stroke-linejoin', 'stroke-dasharray', 'stroke-dashoffset', 'opacity', 'stop-color', 'stop-opacity',
];

/** Everything read from the default-style frame. */
export const DEFAULT_PROPERTIES: readonly string[] = Array.from(
  new Set([...CAPTURE_PROPERTIES, ...SIZE_PROPERTIES, ...SVG_PAINT_PROPERTIES]),
);
```

`src/lib/capture/kept-styles.ts`:

```ts
import type { StyleLike } from '../types';
import { CAPTURE_PROPERTIES } from './properties';
import type { Declarations } from './types';

const SIDES = ['top', 'right', 'bottom', 'left'] as const;
const NO_LINE = new Set(['', 'none', 'hidden']);

/** The style's values for these properties, copied so later DOM changes cannot alter them. */
export function snapshotStyle(style: StyleLike, properties: readonly string[]): StyleLike {
  const values = new Map(properties.map((p) => [p, style.getPropertyValue(p)] as const));
  return { getPropertyValue: (p) => values.get(p) ?? '' };
}

/** Drops colours of lines that are not drawn (a border with style none still reports a colour). */
export function pruneUndrawn(decl: Declarations, style: StyleLike): Declarations {
  const out: Declarations = { ...decl };
  const get = (p: string) => style.getPropertyValue(p).trim();
  for (const side of SIDES) {
    if (NO_LINE.has(get(`border-${side}-style`))) delete out[`border-${side}-color`];
  }
  if (NO_LINE.has(get('outline-style'))) {
    delete out['outline-color'];
    delete out['outline-offset'];
  }
  if (NO_LINE.has(get('text-decoration-line'))) {
    delete out['text-decoration-color'];
    delete out['text-decoration-style'];
    delete out['text-decoration-thickness'];
  }
  return out;
}

/** Properties whose computed value differs from the browser default for the same tag. */
export function keptStyles(
  style: StyleLike,
  defaults: StyleLike,
  properties: readonly string[] = CAPTURE_PROPERTIES,
): Declarations {
  const out: Declarations = {};
  for (const p of properties) {
    const value = style.getPropertyValue(p).trim();
    if (value !== '' && value !== defaults.getPropertyValue(p).trim()) out[p] = value;
  }
  return pruneUndrawn(out, style);
}
```

`src/lib/capture/default-styles.ts`:

```ts
import type { StyleLike } from '../types';
import { snapshotStyle } from './kept-styles';
import { DEFAULT_PROPERTIES } from './properties';
import type { DefaultStyles } from './types';

const SVG_NS = 'http://www.w3.org/2000/svg';
const FRAME_CSS = 'position:fixed;top:0;left:0;width:0;height:0;border:0;visibility:hidden;pointer-events:none;';
const FRAME_DOC = '<!DOCTYPE html><html><head></head><body></body></html>';

export interface DefaultFrame {
  /** Adds an element of this tag to the unstyled frame and returns its (live) computed style. */
  styleFor(tag: string, svg: boolean): StyleLike;
  dispose(): void;
}

/** Browser defaults per tag, read once per tag and copied. */
export function createDefaultStyles(
  frame: Pick<DefaultFrame, 'styleFor'>,
  properties: readonly string[] = DEFAULT_PROPERTIES,
): DefaultStyles {
  const cache = new Map<string, StyleLike>();
  return (tag, svg) => {
    const name = svg ? tag : tag.toLowerCase();
    const key = `${svg ? 'svg' : 'html'}:${name}`;
    let style = cache.get(key);
    if (!style) {
      style = snapshotStyle(frame.styleFor(name, svg), properties);
      cache.set(key, style);
    }
    return style;
  };
}

/**
 * A hidden, unstyled, same-origin frame (sandboxed: no scripts) in standards mode. It sits under
 * <html>, outside <body>, so a whole-page capture never sees it. Call dispose() when done.
 */
export function openDefaultFrame(doc: Document, timeoutMs = 2000): Promise<DefaultFrame> {
  const iframe = doc.createElement('iframe');
  iframe.setAttribute('aria-hidden', 'true');
  iframe.setAttribute('sandbox', 'allow-same-origin');
  iframe.setAttribute('tabindex', '-1');
  iframe.style.cssText = FRAME_CSS;
  iframe.srcdoc = FRAME_DOC;
  return new Promise<DefaultFrame>((resolve, reject) => {
    const finish = () => {
      clearTimeout(timer);
      iframe.removeEventListener('load', onLoad);
    };
    const fail = () => {
      finish();
      iframe.remove();
      reject(new Error('Default style frame unavailable'));
    };
    const onLoad = () => {
      const frameDoc = iframe.contentDocument;
      const view = iframe.contentWindow;
      if (!frameDoc || !frameDoc.body || !view) {
        fail();
        return;
      }
      // The first load can be the initial about:blank page (quirks mode). Wait for the srcdoc page.
      if (frameDoc.compatMode === 'BackCompat') return;
      finish();
      const body = frameDoc.body;
      resolve({
        styleFor(tag, svg) {
          let el: Element;
          if (svg) {
            const root = frameDoc.createElementNS(SVG_NS, 'svg');
            body.appendChild(root);
            el = tag === 'svg' ? root : root.appendChild(frameDoc.createElementNS(SVG_NS, tag));
          } else {
            el = body.appendChild(frameDoc.createElement(tag));
          }
          return view.getComputedStyle(el);
        },
        dispose: () => iframe.remove(),
      });
    };
    const timer = setTimeout(fail, timeoutMs);
    iframe.addEventListener('load', onLoad);
    doc.documentElement.appendChild(iframe);
  });
}
```

- [ ] **Step 5: Run the tests to verify they pass**

Run: `npx vitest run src/lib/capture`, then `npx vitest run`, then `npx tsc --noEmit`
Expected: all PASS, no type errors.

- [ ] **Step 6: Commit**

```bash
git add src/lib/capture/types.ts src/lib/capture/properties.ts src/lib/capture/kept-styles.ts src/lib/capture/kept-styles.test.ts src/lib/capture/default-styles.ts src/lib/capture/default-styles.test.ts
git commit -m "feat: capture model, kept styles and browser-default style frame" -m "Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 2: Stylesheet reading: blocked sheets, state rules and declared sizes

**Files:**
- Modify: `src/lib/css-rules.ts` (`walkRules` gains `onBlocked`; add `findBlockedSheets`)
- Create: `src/lib/capture/states.ts`
- Create: `src/lib/capture/declared-size.ts`
- Test: `src/lib/css-rules.test.ts` (add a describe), `src/lib/capture/states.test.ts`, `src/lib/capture/declared-size.test.ts`

**Interfaces:**
- Consumes: `collectStyleRules(doc): CSSStyleRule[]` (unchanged); `StateRule`, `StateName`, `STATE_NAMES`, `Declarations` from Task 1; `StyleLike`.
- Produces:
  - `walkRules(doc: Document, visit: (rule: CSSRule) => void, onBlocked?: (sheet: CSSStyleSheet) => void): void` (existing callers unchanged)
  - `findBlockedSheets(doc: Document): string[]` (hrefs in document order, once each; a sheet without href is `'inline stylesheet'`)
  - `splitSelectorList(selector: string): string[]`
  - `statesIn(selector: string): StateName[]`
  - `stripStates(selector: string): string`
  - `ruleDeclarations(style: CSSStyleDeclaration): Declarations`
  - `collectStateRules(rules: readonly CSSStyleRule[]): StateRule[]`
  - `resolveVars(value: string, style: StyleLike): string`
  - `statesFor(el: Element, rules: readonly StateRule[], resolve: (value: string) => string): Partial<Record<StateName, Declarations>>` (keys in `STATE_NAMES` order; later rules override earlier ones)
  - `createDeclaredSize(rules: readonly CSSStyleRule[]): (el: Element) => { width: boolean; height: boolean }`

- [ ] **Step 1: Write the failing tests**

Add to `src/lib/css-rules.test.ts` (add `findBlockedSheets` to the existing import from `./css-rules`; `docWith` and `readableSheet` already exist at the top of the file):

```ts
describe('findBlockedSheets', () => {
  const blocked = (href: string | null) =>
    ({
      disabled: false,
      media: undefined,
      href,
      get cssRules(): CSSRuleList {
        throw new DOMException('Blocked', 'SecurityError');
      },
    }) as unknown as CSSStyleSheet;

  it('lists sheets whose rules cannot be read, by href, once each, in order', () => {
    const doc = docWith([
      blocked('https://cdn.example.com/a.css'),
      readableSheet([]),
      blocked('https://cdn.example.com/a.css'),
      blocked('https://fonts.googleapis.com/css2?family=Inter'),
      blocked(null),
    ]);
    expect(findBlockedSheets(doc)).toEqual([
      'https://cdn.example.com/a.css',
      'https://fonts.googleapis.com/css2?family=Inter',
      'inline stylesheet',
    ]);
  });

  it('is empty when every sheet is readable', () => {
    expect(findBlockedSheets(docWith([readableSheet([])]))).toEqual([]);
  });
});
```

`src/lib/capture/states.test.ts`:

```ts
import { afterEach, describe, expect, it } from 'vitest';
import { collectStyleRules } from '../css-rules';
import { fakeStyle } from '../test-utils';
import { collectStateRules, resolveVars, splitSelectorList, statesFor, statesIn, stripStates } from './states';
import type { StateRule } from './types';

afterEach(() => {
  document.head.innerHTML = '';
  document.body.innerHTML = '';
});

describe('selector helpers', () => {
  it('splits selector lists only at top-level commas', () => {
    expect(splitSelectorList('.a:hover, :is(.b, .c):focus , [data-x="1,2"]')).toEqual([
      '.a:hover',
      ':is(.b, .c):focus',
      '[data-x="1,2"]',
    ]);
  });

  it('finds the states a selector uses, in a fixed order', () => {
    expect(statesIn('.btn:active:hover')).toEqual(['hover', 'active']);
    expect(statesIn('.a:focus-visible')).toEqual(['focus-visible']);
    expect(statesIn('.a:focus-within')).toEqual([]);
    expect(statesIn('.a')).toEqual([]);
  });

  it('removes states and keeps the selector matchable', () => {
    expect(stripStates('.btn:hover')).toBe('.btn');
    expect(stripStates('.card:hover .title')).toBe('.card .title');
    expect(stripStates(':hover')).toBe('*');
    expect(stripStates('a :focus-visible')).toBe('a *');
    expect(stripStates('.a:focus-within')).toBe('.a:focus-within');
    expect(stripStates('.btn:focus-visible:active')).toBe('.btn');
  });
});

describe('collectStateRules', () => {
  it('records one rule per state selector, with its declarations', () => {
    document.head.innerHTML = `<style>
      .btn:hover, .x { cursor: pointer; }
      .card:hover .title { opacity: 0.8; }
      .btn:active:hover { cursor: grab; }
      .plain { cursor: text; }
    </style>`;
    expect(collectStateRules(collectStyleRules(document))).toEqual([
      { state: 'hover', base: '.btn', declarations: { cursor: 'pointer' } },
      { state: 'hover', base: '.card .title', declarations: { opacity: '0.8' } },
      { state: 'hover', base: '.btn', declarations: { cursor: 'grab' } },
      { state: 'active', base: '.btn', declarations: { cursor: 'grab' } },
    ]);
  });
});

describe('resolveVars', () => {
  const style = fakeStyle({ '--brand': '#1d4ed8', '--ring': 'var(--brand)' });

  it('replaces variables with their computed value, then the fallback', () => {
    expect(resolveVars('var(--brand)', style)).toBe('#1d4ed8');
    expect(resolveVars('0 0 0 2px var(--ring)', style)).toBe('0 0 0 2px #1d4ed8');
    expect(resolveVars('var(--missing, rgb(1, 2, 3))', style)).toBe('rgb(1, 2, 3)');
    expect(resolveVars('var(--missing)', style)).toBe('var(--missing)');
    expect(resolveVars('red', style)).toBe('red');
  });
});

describe('statesFor', () => {
  it('collects declarations of every matching state rule, later rules winning', () => {
    document.body.innerHTML = '<div class="card"><a class="btn title">Go</a></div>';
    const a = document.querySelector('a')!;
    const rules: StateRule[] = [
      { state: 'focus', base: '.btn', declarations: { color: 'var(--brand)' } },
      { state: 'hover', base: '.btn', declarations: { color: 'red', cursor: 'pointer' } },
      { state: 'hover', base: '.card .btn', declarations: { color: 'blue' } },
      { state: 'active', base: '.nope', declarations: { color: 'green' } },
      { state: 'hover', base: '::-bad(', declarations: { color: 'black' } },
    ];
    const resolve = (v: string) => resolveVars(v, fakeStyle({ '--brand': '#123456' }));
    const states = statesFor(a, rules, resolve);
    expect(states).toEqual({ hover: { color: 'blue', cursor: 'pointer' }, focus: { color: '#123456' } });
    expect(Object.keys(states)).toEqual(['hover', 'focus']);
  });
});
```

`src/lib/capture/declared-size.test.ts`:

```ts
import { afterEach, describe, expect, it } from 'vitest';
import { collectStyleRules } from '../css-rules';
import { createDeclaredSize } from './declared-size';

afterEach(() => {
  document.head.innerHTML = '';
  document.body.innerHTML = '';
});

describe('createDeclaredSize', () => {
  it('reports width and height set by readable rules or inline styles, not auto', () => {
    document.head.innerHTML = '<style>.box { width: 40px; } .tall { height: 50%; } .auto { width: auto; }</style>';
    document.body.innerHTML =
      '<div id="a" class="box"></div><div id="b" class="tall auto" style="height: 10px"></div><div id="c"></div>';
    const declared = createDeclaredSize(collectStyleRules(document));
    expect(declared(document.getElementById('a')!)).toEqual({ width: true, height: false });
    expect(declared(document.getElementById('b')!)).toEqual({ width: false, height: true });
    expect(declared(document.getElementById('c')!)).toEqual({ width: false, height: false });
  });
});
```

- [ ] **Step 2: Run the tests to verify they fail**

Run: `npx vitest run src/lib/css-rules.test.ts src/lib/capture/states.test.ts src/lib/capture/declared-size.test.ts`
Expected: FAIL: `findBlockedSheets` is not exported; `./states` and `./declared-size` cannot be resolved.

- [ ] **Step 3: Implement**

`src/lib/css-rules.ts`: give `walkRules` a third parameter, call it in the existing `catch`, and add `findBlockedSheets` at the end. The rest of the file is unchanged.

```ts
export function walkRules(
  doc: Document,
  visit: (rule: CSSRule) => void,
  onBlocked?: (sheet: CSSStyleSheet) => void,
): void {
  const view = doc.defaultView;
  const mediaMatches = (mediaText: string) =>
    !mediaText || !view || view.matchMedia(mediaText).matches;

  const readSheet = (sheet: CSSStyleSheet): void => {
    if (sheet.disabled) return;
    if (sheet.media && !mediaMatches(sheet.media.mediaText)) return;
    let rules: CSSRuleList;
    try {
      rules = sheet.cssRules;
    } catch {
      onBlocked?.(sheet); // cross-origin stylesheet
      return;
    }
    walk(rules);
  };

  // `walk` and the final loop over doc.styleSheets stay exactly as they are.
}

/** Stylesheets whose rules cannot be read (cross-origin), by href, once each, in document order. */
export function findBlockedSheets(doc: Document): string[] {
  const hrefs = new Set<string>();
  walkRules(
    doc,
    () => {},
    (sheet) => hrefs.add(sheet.href ?? 'inline stylesheet'),
  );
  return Array.from(hrefs);
}
```

`src/lib/capture/states.ts`:

```ts
import type { StyleLike } from '../types';
import { STATE_NAMES, type Declarations, type StateName, type StateRule } from './types';

const STATE_PSEUDO = ':(?:hover|focus-visible|focus|active)(?![\\w-])';
const STATE_RE = new RegExp(STATE_PSEUDO, 'g');
/** A state pseudo-class that starts a compound (".a :hover", ":hover") needs a "*" once it is removed. */
const BARE_STATE_RE = new RegExp(`(^|[\\s>+~(])(?=${STATE_PSEUDO})`, 'g');
const VAR_RE = /var\(\s*(--[\w-]+)\s*(?:,\s*((?:[^()]|\([^()]*\))*))?\)/g;

/** Splits "a, b" at top-level commas (not inside parentheses, brackets or quotes). */
export function splitSelectorList(selector: string): string[] {
  const out: string[] = [];
  let depth = 0;
  let quote: string | null = null;
  let current = '';
  for (const ch of selector) {
    if (quote) {
      current += ch;
      if (ch === quote) quote = null;
      continue;
    }
    if (ch === '"' || ch === "'") quote = ch;
    else if (ch === '(' || ch === '[') depth += 1;
    else if (ch === ')' || ch === ']') depth -= 1;
    else if (ch === ',' && depth === 0) {
      out.push(current.trim());
      current = '';
      continue;
    }
    current += ch;
  }
  out.push(current.trim());
  return out.filter((s) => s !== '');
}

export function statesIn(selector: string): StateName[] {
  const found = new Set(Array.from(selector.matchAll(STATE_RE), (m) => m[0].slice(1)));
  return STATE_NAMES.filter((s) => found.has(s));
}

export function stripStates(selector: string): string {
  return selector.replace(BARE_STATE_RE, '$1*').replace(STATE_RE, '').trim();
}

export function ruleDeclarations(style: CSSStyleDeclaration): Declarations {
  const out: Declarations = {};
  for (let i = 0; i < style.length; i += 1) {
    const property = style.item(i);
    const value = style.getPropertyValue(property).trim();
    if (property === '' || value === '') continue;
    out[property] = style.getPropertyPriority(property) === 'important' ? `${value} !important` : value;
  }
  return out;
}

/** Every selector of every readable rule that uses :hover, :focus, :focus-visible or :active. */
export function collectStateRules(rules: readonly CSSStyleRule[]): StateRule[] {
  const out: StateRule[] = [];
  for (const rule of rules) {
    const declarations = ruleDeclarations(rule.style);
    if (Object.keys(declarations).length === 0) continue;
    for (const selector of splitSelectorList(rule.selectorText)) {
      const states = statesIn(selector);
      if (states.length === 0) continue;
      const base = stripStates(selector);
      for (const state of states) out.push({ state, base, declarations });
    }
  }
  return out;
}

/** Replaces var(--x[, fallback]) with the element's computed custom property (up to 5 levels deep). */
export function resolveVars(value: string, style: StyleLike): string {
  let out = value;
  for (let i = 0; i < 5 && out.includes('var('); i += 1) {
    const next = out.replace(VAR_RE, (whole: string, name: string, fallback: string | undefined) => {
      const resolved = style.getPropertyValue(name).trim();
      if (resolved !== '') return resolved;
      return fallback !== undefined ? fallback.trim() : whole;
    });
    if (next === out) break;
    out = next;
  }
  return out;
}

const safeMatches = (el: Element, selector: string): boolean => {
  try {
    return el.matches(selector);
  } catch {
    return false;
  }
};

/** A rule applies when its selector, with the state pseudo-classes removed, matches the element. */
export function statesFor(
  el: Element,
  rules: readonly StateRule[],
  resolve: (value: string) => string,
): Partial<Record<StateName, Declarations>> {
  const found: Partial<Record<StateName, Declarations>> = {};
  for (const rule of rules) {
    if (!safeMatches(el, rule.base)) continue;
    const target = (found[rule.state] ??= {});
    for (const [property, value] of Object.entries(rule.declarations)) target[property] = resolve(value);
  }
  const out: Partial<Record<StateName, Declarations>> = {};
  for (const state of STATE_NAMES) {
    const declarations = found[state];
    if (declarations) out[state] = declarations;
  }
  return out;
}
```

`src/lib/capture/declared-size.ts`:

```ts
const WIDTH = ['width', 'inline-size'];
const HEIGHT = ['height', 'block-size'];

type Readable = { getPropertyValue(property: string): string };

const isSet = (style: Readable, properties: readonly string[]) =>
  properties.some((p) => {
    const value = style.getPropertyValue(p).trim();
    return value !== '' && value !== 'auto';
  });

/**
 * Whether the page's readable CSS (or the inline style) sets the element's width or height.
 * Computed width is always a px value, so this is how a fixed size is told apart from "auto".
 */
export function createDeclaredSize(
  rules: readonly CSSStyleRule[],
): (el: Element) => { width: boolean; height: boolean } {
  const sized = rules.filter((r) => isSet(r.style, WIDTH) || isSet(r.style, HEIGHT));
  return (el) => {
    let width = false;
    let height = false;
    const inline = (el as HTMLElement).style as CSSStyleDeclaration | undefined;
    if (inline) {
      width = isSet(inline, WIDTH);
      height = isSet(inline, HEIGHT);
    }
    for (const rule of sized) {
      if (width && height) break;
      let matches = false;
      try {
        matches = el.matches(rule.selectorText);
      } catch {
        matches = false;
      }
      if (!matches) continue;
      width ||= isSet(rule.style, WIDTH);
      height ||= isSet(rule.style, HEIGHT);
    }
    return { width, height };
  };
}
```

- [ ] **Step 4: Run the tests to verify they pass**

Run: `npx vitest run`, then `npx tsc --noEmit`
Expected: all PASS (the existing users of `walkRules` in `css-rules`, `css-vars` and `font-dom` are unchanged), no type errors.

- [ ] **Step 5: Commit**

```bash
git add src/lib/css-rules.ts src/lib/css-rules.test.ts src/lib/capture/states.ts src/lib/capture/states.test.ts src/lib/capture/declared-size.ts src/lib/capture/declared-size.test.ts
git commit -m "feat: read state rules, blocked stylesheets and declared sizes for capture" -m "Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 3: Tree walk: identity, skipped elements, open shadow roots, placeholders and the limit

**Files:**
- Create: `src/lib/capture/identity.ts`
- Create: `src/lib/capture/walk.ts`
- Create: `src/lib/capture/test-deps.ts` (test helper, not imported by app code)
- Test: `src/lib/capture/identity.test.ts`, `src/lib/capture/walk.test.ts`

**Interfaces:**
- Consumes: `CaptureDeps`, `CaptureNode`, `CaptureChild`, `NodeKind` from Task 1; `fakeStyle` from `src/lib/test-utils.ts`.
- Produces:
  - `KEPT_ATTRIBUTES = ['alt', 'href', 'src', 'type', 'placeholder', 'role', 'aria-label', 'title'] as const`
  - `tagOf(el: Element): string` (the element's `localName`; SVG names keep their case)
  - `absoluteUrl(raw: string, base: string): string | null` (`null` for unparsable, `javascript:` and `vbscript:` URLs)
  - `collapseWhitespace(text: string): string`
  - `keptAttributes(el: Element, baseUrl: string): [string, string][]` (`<img>` src is `currentSrc` when set)
  - `ELEMENT_LIMIT = 5000`
  - `type WalkDeps = Pick<CaptureDeps, 'getStyle' | 'isExcluded' | 'baseUrl'>`
  - `type Look = Pick<CaptureNode, 'styles' | 'pseudo' | 'states' | 'geometry' | 'svg' | 'image' | 'backgroundUrls' | 'font'>`
  - `interface LookInput { kind: NodeKind; isRoot: boolean; hasChildren: boolean; hasText: boolean }`
  - `type Describe = (el: Element, input: LookInput) => Look` (Task 4 supplies the real one)
  - `type WalkResult = { ok: true; root: CaptureNode; count: number; elements: Map<CaptureNode, Element> } | { ok: false; count: number }`
  - `kindOf(el: Element): NodeKind`
  - `isSkipped(el: Element, deps: Pick<WalkDeps, 'getStyle' | 'isExcluded'>): boolean`
  - `renderedChildNodes(el: Element): Node[]` (open shadow root replaces light children; a slot shows its assigned nodes, else its fallback)
  - `visibleChildren(el: Element, deps: Pick<WalkDeps, 'getStyle' | 'isExcluded'>): Element[]`
  - `countElements(root: Element, deps: Pick<WalkDeps, 'getStyle' | 'isExcluded'>, limit?: number): number` (stops at `limit + 1`)
  - `captureTree(root: Element, deps: WalkDeps, describe: Describe, limit?: number): WalkResult` (`describe` runs after the element's children, so post-order)
  - test helper `testDeps(overrides?: Partial<CaptureDeps>): CaptureDeps` and `parseStyleAttr(text: string | null): Record<string, string>`: computed style comes from the `data-style` attribute (display defaults to `block`), pseudo-elements from `data-before` / `data-after`, rects from `data-rect="x,y,w,h"`; defaults are `{ display: 'block' }`; `baseUrl` is `document.baseURI`.

- [ ] **Step 1: Write the test helper**

`src/lib/capture/test-deps.ts`:

```ts
import { fakeStyle } from '../test-utils';
import type { CaptureDeps } from './types';

/** Parses "a: 1; b: 2" (the data-style, data-before and data-after test attributes). */
export function parseStyleAttr(text: string | null): Record<string, string> {
  const out: Record<string, string> = {};
  for (const part of (text ?? '').split(';')) {
    const i = part.indexOf(':');
    if (i > 0) out[part.slice(0, i).trim()] = part.slice(i + 1).trim();
  }
  return out;
}

/**
 * Capture deps for tests. Computed style comes from the element's data-style attribute (display
 * defaults to block), pseudo-elements from data-before / data-after, and rects from
 * data-rect="x,y,w,h". Browser defaults are { display: block }. Any field can be overridden.
 */
export function testDeps(overrides: Partial<CaptureDeps> = {}): CaptureDeps {
  return {
    getStyle: (el, pseudo) => {
      if (pseudo) {
        return fakeStyle(parseStyleAttr(el.getAttribute(pseudo === '::before' ? 'data-before' : 'data-after')));
      }
      return fakeStyle({ display: 'block', ...parseStyleAttr(el.getAttribute('data-style')) });
    },
    getRect: (el) => {
      const [x = 0, y = 0, width = 0, height = 0] = (el.getAttribute('data-rect') ?? '0,0,0,0').split(',').map(Number);
      return { x, y, width, height };
    },
    defaults: () => fakeStyle({ display: 'block' }),
    stateRules: [],
    hasDeclaredSize: () => ({ width: false, height: false }),
    isExcluded: () => false,
    variableFor: () => null,
    fontSource: () => 'other',
    renderedFamily: (stack) => (stack.split(',')[0] ?? '').trim().replace(/^["']|["']$/g, ''),
    baseUrl: document.baseURI,
    blockedSheets: [],
    meta: {
      origin: 'https://example.com',
      viewportWidth: 1280,
      pageWidth: 1280,
      pageHeight: 2000,
      pageBackground: '#ffffff',
    },
    ...overrides,
  };
}
```

- [ ] **Step 2: Write the failing tests**

`src/lib/capture/identity.test.ts`:

```ts
import { describe, expect, it } from 'vitest';
import { absoluteUrl, collapseWhitespace } from './identity';

describe('absoluteUrl', () => {
  it('resolves relative URLs and keeps data URLs', () => {
    expect(absoluteUrl('img/a.png', 'https://example.com/page/')).toBe('https://example.com/page/img/a.png');
    expect(absoluteUrl(' /a.png ', 'https://example.com/page/')).toBe('https://example.com/a.png');
    expect(absoluteUrl('data:image/png;base64,AAAA', 'https://example.com/')).toBe('data:image/png;base64,AAAA');
  });

  it('drops script URLs and unparsable values', () => {
    expect(absoluteUrl('javascript:alert(1)', 'https://example.com/')).toBeNull();
    expect(absoluteUrl(' JavaScript:alert(1)', 'https://example.com/')).toBeNull();
    expect(absoluteUrl('vbscript:x', 'https://example.com/')).toBeNull();
    expect(absoluteUrl('http://[bad', 'https://example.com/')).toBeNull();
  });
});

describe('collapseWhitespace', () => {
  it('turns every run of whitespace into one space', () => {
    expect(collapseWhitespace('  Hello\n\t world ')).toBe(' Hello world ');
  });
});
```

`src/lib/capture/walk.test.ts`:

```ts
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { testDeps } from './test-deps';
import type { CaptureDeps, CaptureNode } from './types';
import { captureTree, countElements, type Describe, type Look } from './walk';

const blank: Look = {
  styles: {},
  pseudo: [],
  states: {},
  geometry: { x: 0, y: 0, width: 0, height: 0 },
  svg: null,
  image: null,
  backgroundUrls: [],
  font: null,
};
const stub: Describe = () => ({ ...blank });
const byId = (id: string) => document.getElementById(id)!;
const abs = (path: string) => new URL(path, document.baseURI).href;
const kids = (node: CaptureNode) => node.children.map((c) => (c.type === 'text' ? `"${c.text}"` : c.node.tag));
const childNodes = (node: CaptureNode) => node.children.flatMap((c) => (c.type === 'element' ? [c.node] : []));

function capture(id: string, deps: CaptureDeps = testDeps(), describe: Describe = stub, limit?: number) {
  const result = captureTree(byId(id), deps, describe, limit);
  if (!result.ok) throw new Error(`expected a capture, got ${result.count} elements`);
  return result;
}

beforeEach(() => {
  document.body.innerHTML = '';
});

describe('captureTree', () => {
  it('records tag, collapsed text and kept attributes with absolute URLs', () => {
    document.body.innerHTML = `<article id="root"><h2 title="T">  Hello
      world </h2><a href="/go" onclick="x()" data-x="1" aria-label="Go now">Go</a><a href="javascript:alert(1)">Bad</a><img src="/a.png" alt="A" width="10"><input type="email" placeholder="you@example.com"></article>`;
    const { root } = capture('root');
    expect(root.tag).toBe('article');
    expect(kids(root)).toEqual(['h2', 'a', 'a', 'img', 'input']);
    const [h2, go, bad, img, input] = childNodes(root);
    expect(h2?.text).toBe('Hello world');
    expect(h2?.attrs).toEqual([['title', 'T']]);
    expect(go?.attrs).toEqual([
      ['href', abs('/go')],
      ['aria-label', 'Go now'],
    ]);
    expect(bad?.attrs).toEqual([]);
    expect(img?.kind).toBe('img');
    expect(img?.attrs).toEqual([
      ['alt', 'A'],
      ['src', abs('/a.png')],
    ]);
    expect(input?.attrs).toEqual([
      ['type', 'email'],
      ['placeholder', 'you@example.com'],
    ]);
  });

  it('skips script, style, template, noscript, hidden and excluded elements', () => {
    document.body.innerHTML =
      '<div id="root"><p>keep</p><script>x()</script><style>p{}</style><template><p>t</p></template><noscript>n</noscript><p data-style="display: none">hidden</p><aside id="own"><p>panel</p></aside></div>';
    const deps = testDeps({ isExcluded: (el) => el.id === 'own' });
    const { root, count } = capture('root', deps);
    expect(kids(root)).toEqual(['p']);
    expect(count).toBe(2);
    expect(countElements(byId('root'), deps)).toBe(2);
  });

  it('keeps an inline SVG and placeholders as single elements without children', () => {
    document.body.innerHTML =
      '<div id="root"><svg viewBox="0 0 4 4"><g><path d="M0 0"></path></g></svg><canvas></canvas><video><source src="a.mp4"></video><iframe src="https://example.org/"></iframe></div>';
    const { root, count } = capture('root');
    expect(childNodes(root).map((n) => [n.tag, n.kind, n.children.length])).toEqual([
      ['svg', 'svg', 0],
      ['canvas', 'placeholder', 0],
      ['video', 'placeholder', 0],
      ['iframe', 'placeholder', 0],
    ]);
    expect(count).toBe(5);
  });

  it('walks open shadow roots and shows slotted children in place of the slot', () => {
    document.body.innerHTML = '<x-card id="root"><span>light</span></x-card>';
    byId('root').attachShadow({ mode: 'open' }).innerHTML = '<div class="frame"><slot></slot></div><style>.frame{}</style>';
    const { root, count } = capture('root');
    expect(kids(root)).toEqual(['div']);
    expect(kids(childNodes(root)[0]!)).toEqual(['span']);
    expect(count).toBe(3);
  });

  it('shows slot fallback content when nothing is assigned', () => {
    document.body.innerHTML = '<x-empty id="root"></x-empty>';
    byId('root').attachShadow({ mode: 'open' }).innerHTML = '<slot><em>fallback</em></slot>';
    expect(kids(capture('root').root)).toEqual(['em']);
  });

  it('keeps whitespace only between inline content and marks inline elements', () => {
    document.body.innerHTML = `<nav id="root">
      <a data-style="display: inline">A</a> <a data-style="display: inline-block">B</a>
      <div>C</div>
    </nav>`;
    const { root } = capture('root');
    expect(kids(root)).toEqual(['a', '" "', 'a', 'div']);
    expect(childNodes(root).map((n) => n.inline)).toEqual([true, true, false]);
  });

  it('stops at the limit and reports a count just past it', () => {
    document.body.innerHTML = `<ul id="root">${'<li>x</li>'.repeat(20)}</ul>`;
    expect(captureTree(byId('root'), testDeps(), stub, 5)).toEqual({ ok: false, count: 6 });
    expect(countElements(byId('root'), testDeps(), 5)).toBe(6);
    expect(capture('root', testDeps(), stub, 21).count).toBe(21);
  });

  it('tells describe the kind, whether it is the root, and whether it has children or text', () => {
    document.body.innerHTML = '<div id="root"><span></span><p>t</p><img src="/a.png"></div>';
    const describe = vi.fn<Describe>(() => ({ ...blank }));
    const { elements, root } = capture('root', testDeps(), describe);
    expect(describe.mock.calls.map(([el, input]) => [el.localName, input])).toEqual([
      ['span', { kind: 'element', isRoot: false, hasChildren: false, hasText: false }],
      ['p', { kind: 'element', isRoot: false, hasChildren: false, hasText: true }],
      ['img', { kind: 'img', isRoot: false, hasChildren: false, hasText: false }],
      ['div', { kind: 'element', isRoot: true, hasChildren: true, hasText: false }],
    ]);
    expect(elements.get(root)).toBe(byId('root'));
    expect(elements.size).toBe(4);
  });
});
```

- [ ] **Step 3: Run the tests to verify they fail**

Run: `npx vitest run src/lib/capture/identity.test.ts src/lib/capture/walk.test.ts`
Expected: FAIL, `./identity` and `./walk` cannot be resolved.

- [ ] **Step 4: Implement**

`src/lib/capture/identity.ts`:

```ts
/** Attributes a capture keeps, in output order. Event handlers (on*) are never in this list. */
export const KEPT_ATTRIBUTES = ['alt', 'href', 'src', 'type', 'placeholder', 'role', 'aria-label', 'title'] as const;

const URL_ATTRIBUTES = new Set<string>(['href', 'src']);
const UNSAFE_SCHEMES = new Set(['javascript:', 'vbscript:']);

export const tagOf = (el: Element): string => el.localName;

/** Absolute URL, or null for an unparsable or script URL. */
export function absoluteUrl(raw: string, base: string): string | null {
  let url: URL;
  try {
    url = new URL(raw.trim(), base);
  } catch {
    return null;
  }
  return UNSAFE_SCHEMES.has(url.protocol) ? null : url.href;
}

export const collapseWhitespace = (text: string): string => text.replace(/\s+/g, ' ');

export function keptAttributes(el: Element, baseUrl: string): [string, string][] {
  const out: [string, string][] = [];
  for (const name of KEPT_ATTRIBUTES) {
    let raw = el.getAttribute(name);
    if (name === 'src' && el.localName === 'img') raw = (el as HTMLImageElement).currentSrc || raw;
    if (raw === null) continue;
    if (URL_ATTRIBUTES.has(name)) {
      const url = absoluteUrl(raw, baseUrl);
      if (url !== null) out.push([name, url]);
    } else {
      out.push([name, raw]);
    }
  }
  return out;
}
```

`src/lib/capture/walk.ts`:

```ts
import { collapseWhitespace, keptAttributes, tagOf } from './identity';
import type { CaptureChild, CaptureDeps, CaptureNode, NodeKind } from './types';

export const ELEMENT_LIMIT = 5000;

const SVG_NS = 'http://www.w3.org/2000/svg';
const TEXT_NODE = 3;
const ELEMENT_NODE = 1;
const SKIPPED_TAGS = new Set(['script', 'style', 'template', 'noscript', 'link', 'meta']);
const PLACEHOLDER_TAGS = new Set(['canvas', 'video', 'iframe']);

export type WalkDeps = Pick<CaptureDeps, 'getStyle' | 'isExcluded' | 'baseUrl'>;
type SkipDeps = Pick<WalkDeps, 'getStyle' | 'isExcluded'>;

export type Look = Pick<CaptureNode, 'styles' | 'pseudo' | 'states' | 'geometry' | 'svg' | 'image' | 'backgroundUrls' | 'font'>;

export interface LookInput {
  kind: NodeKind;
  isRoot: boolean;
  hasChildren: boolean;
  hasText: boolean;
}

export type Describe = (el: Element, input: LookInput) => Look;

export type WalkResult =
  | { ok: true; root: CaptureNode; count: number; elements: Map<CaptureNode, Element> }
  | { ok: false; count: number };

export function kindOf(el: Element): NodeKind {
  if (el.namespaceURI === SVG_NS) return 'svg';
  const tag = tagOf(el);
  if (tag === 'img') return 'img';
  if (PLACEHOLDER_TAGS.has(tag)) return 'placeholder';
  return 'element';
}

export function isSkipped(el: Element, deps: SkipDeps): boolean {
  if (SKIPPED_TAGS.has(tagOf(el)) || deps.isExcluded(el)) return true;
  return deps.getStyle(el).getPropertyValue('display').trim() === 'none';
}

/** Child nodes as rendered: an open shadow root replaces the light children; a slot shows what is assigned to it. */
export function renderedChildNodes(el: Element): Node[] {
  const source = el.shadowRoot ? Array.from(el.shadowRoot.childNodes) : Array.from(el.childNodes);
  return source.flatMap((node): Node[] => {
    if (node.nodeType === ELEMENT_NODE && (node as Element).localName === 'slot') {
      const slot = node as HTMLSlotElement;
      const assigned = slot.assignedNodes({ flatten: true });
      return assigned.length > 0 ? assigned : renderedChildNodes(slot);
    }
    return [node];
  });
}

export function visibleChildren(el: Element, deps: SkipDeps): Element[] {
  if (kindOf(el) !== 'element') return [];
  return renderedChildNodes(el).filter(
    (n): n is Element => n.nodeType === ELEMENT_NODE && !isSkipped(n as Element, deps),
  );
}

/** Elements a capture of root would hold. Counting stops at limit + 1. */
export function countElements(root: Element, deps: SkipDeps, limit = ELEMENT_LIMIT): number {
  let count = 0;
  const stack: Element[] = [root];
  while (stack.length > 0 && count <= limit) {
    const el = stack.pop();
    if (!el) break;
    count += 1;
    for (const child of visibleChildren(el, deps)) stack.push(child);
  }
  return count;
}

type Entry = { child: CaptureChild; inline: boolean };

/** Whitespace-only text renders only between two pieces of inline content. */
function keepSignificantSpace(entries: Entry[]): CaptureChild[] {
  return entries
    .filter((entry, i) => {
      if (entry.child.type !== 'text' || entry.child.text.trim() !== '') return true;
      const prev = entries[i - 1];
      const next = entries[i + 1];
      return prev !== undefined && next !== undefined && prev.inline && next.inline;
    })
    .map((entry) => entry.child);
}

export function captureTree(root: Element, deps: WalkDeps, describe: Describe, limit = ELEMENT_LIMIT): WalkResult {
  const count = countElements(root, deps, limit);
  if (count > limit) return { ok: false, count };
  const elements = new Map<CaptureNode, Element>();

  const visit = (el: Element, isRoot: boolean): CaptureNode => {
    const kind = kindOf(el);
    const entries: Entry[] = [];
    if (kind === 'element') {
      for (const child of renderedChildNodes(el)) {
        if (child.nodeType === TEXT_NODE) {
          const text = collapseWhitespace(child.textContent ?? '');
          if (text !== '') entries.push({ child: { type: 'text', text }, inline: true });
        } else if (child.nodeType === ELEMENT_NODE && !isSkipped(child as Element, deps)) {
          const node = visit(child as Element, false);
          entries.push({ child: { type: 'element', node }, inline: node.inline });
        }
      }
    }
    const children = keepSignificantSpace(entries);
    const text = children
      .flatMap((c) => (c.type === 'text' && c.text.trim() !== '' ? [c.text.trim()] : []))
      .join(' ');
    const look = describe(el, {
      kind,
      isRoot,
      hasChildren: children.some((c) => c.type === 'element'),
      hasText: text !== '',
    });
    const node: CaptureNode = {
      tag: tagOf(el),
      kind,
      attrs: keptAttributes(el, deps.baseUrl),
      text,
      inline: deps.getStyle(el).getPropertyValue('display').trim().startsWith('inline'),
      ...look,
      children,
      className: '',
    };
    elements.set(node, el);
    return node;
  };

  return { ok: true, root: visit(root, true), count, elements };
}
```

- [ ] **Step 5: Run the tests to verify they pass**

Run: `npx vitest run src/lib/capture`, then `npx vitest run`, then `npx tsc --noEmit`
Expected: all PASS, no type errors.

- [ ] **Step 6: Mutation proof for the URL guard**

Run: `cp src/lib/capture/identity.ts src/lib/capture/identity.ts.bak`
Edit `absoluteUrl` so its last line is `return url.href;` (guard removed).
Run: `npx vitest run src/lib/capture/identity.test.ts src/lib/capture/walk.test.ts`
Expected: FAIL in "drops script URLs" and in "records tag, collapsed text and kept attributes" (`bad.attrs` holds the `javascript:` link).
Run: `mv src/lib/capture/identity.ts.bak src/lib/capture/identity.ts`, then `npx vitest run src/lib/capture`
Expected: PASS. Record both runs in the task report.

- [ ] **Step 7: Commit**

```bash
git add src/lib/capture/identity.ts src/lib/capture/identity.test.ts src/lib/capture/walk.ts src/lib/capture/walk.test.ts src/lib/capture/test-deps.ts
git commit -m "feat: walk a captured subtree with shadow roots, placeholders and a 5,000 element limit" -m "Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 4: One element's look: kept styles, sizes, pseudo-elements, geometry, states and assets

**Files:**
- Create: `src/lib/capture/round.ts`
- Create: `src/lib/capture/assets.ts`
- Create: `src/lib/capture/styles.ts`
- Test: `src/lib/capture/assets.test.ts`, `src/lib/capture/styles.test.ts`

**Interfaces:**
- Consumes: `keptStyles` (Task 1); `SVG_PAINT_PROPERTIES` (Task 1); `statesFor`, `resolveVars` (Task 2); `absoluteUrl`, `collapseWhitespace`, `tagOf` (Task 3); `Describe`, `LookInput`, `captureTree` (Task 3); `extractUrls` from `src/lib/typography.ts`; `testDeps` (Task 3).
- Produces:
  - `round2(n: number): number`
  - `backgroundUrls(value: string, baseUrl: string): string[]`
  - `imageInfo(img: HTMLImageElement, rect: { width: number; height: number }, baseUrl: string): ImageInfo`
  - `type SvgDeps = Pick<CaptureDeps, 'getStyle' | 'defaults' | 'baseUrl'>`
  - `svgTree(el: Element, deps: SvgDeps, isRoot?: boolean): SvgNode` (drops `class`, `style`, `on*`, `<script>`, `<style>`, `<foreignObject>`, `javascript:` links; keeps `#id` references as-is; writes computed paint properties on inner elements that differ from the SVG default and have no attribute of their own)
  - `sizeStyles(style: StyleLike, input: LookInput, declared: { width: boolean; height: boolean }): Declarations` (width kept for the root; width and height kept for SVG, images, placeholders and empty boxes, and when the readable CSS sets them; only px values)
  - `describeElement(deps: CaptureDeps, root: Element): Describe` (geometry relative to `root`; placeholders compare with `div` defaults; pseudo-elements with `span` defaults; `font` only when the element has direct text and a non-empty family)

- [ ] **Step 1: Write the failing tests**

`src/lib/capture/assets.test.ts`:

```ts
import { afterEach, describe, expect, it } from 'vitest';
import { fakeStyle } from '../test-utils';
import { backgroundUrls, svgTree } from './assets';
import { testDeps } from './test-deps';

afterEach(() => {
  document.body.innerHTML = '';
});

describe('backgroundUrls', () => {
  it('returns the absolute url() values of a background-image', () => {
    expect(backgroundUrls('linear-gradient(red, blue), url("img/bg.png")', 'https://example.com/page/')).toEqual([
      'https://example.com/page/img/bg.png',
    ]);
    expect(backgroundUrls('none', 'https://example.com/')).toEqual([]);
    expect(backgroundUrls('url(javascript:alert(1))', 'https://example.com/')).toEqual([]);
  });
});

describe('svgTree', () => {
  it('copies an inline SVG as data without scripts, handlers or script links, with computed paints on inner shapes', () => {
    document.body.innerHTML =
      '<svg id="icon" viewBox="0 0 24 24" class="i" style="color: red" onclick="x()"><path d="M0 0h24" class="p"></path><script>alert(1)</script><a href="javascript:alert(1)"><text>Hi  there</text></a><use href="#a"></use><use href="sprite.svg#b"></use><foreignObject><p>html</p></foreignObject></svg>';
    const base = testDeps();
    const deps = testDeps({
      getStyle: (el, pseudo) => (el.localName === 'path' ? fakeStyle({ fill: 'rgb(255, 0, 0)' }) : base.getStyle(el, pseudo)),
    });
    expect(svgTree(document.getElementById('icon')!, deps)).toEqual({
      tag: 'svg',
      attrs: [
        ['id', 'icon'],
        ['viewBox', '0 0 24 24'],
      ],
      children: [
        { tag: 'path', attrs: [['d', 'M0 0h24'], ['fill', 'rgb(255, 0, 0)']], children: [] },
        { tag: 'a', attrs: [], children: [{ tag: 'text', attrs: [], children: ['Hi there'] }] },
        { tag: 'use', attrs: [['href', '#a']], children: [] },
        { tag: 'use', attrs: [['href', new URL('sprite.svg#b', document.baseURI).href]], children: [] },
      ],
    });
  });

  it('does not overwrite a paint attribute the element already has', () => {
    document.body.innerHTML = '<svg id="s"><circle r="2" fill="currentColor"></circle></svg>';
    const deps = testDeps({ getStyle: () => fakeStyle({ fill: 'rgb(1, 2, 3)' }) });
    expect(svgTree(document.getElementById('s')!, deps).children).toEqual([
      { tag: 'circle', attrs: [['r', '2'], ['fill', 'currentColor']], children: [] },
    ]);
  });
});
```

`src/lib/capture/styles.test.ts`:

```ts
import { afterEach, describe, expect, it } from 'vitest';
import { fakeStyle } from '../test-utils';
import { describeElement, sizeStyles } from './styles';
import { testDeps } from './test-deps';
import { captureTree } from './walk';

const byId = (id: string) => document.getElementById(id)!;
const page = `
<div id="root" data-rect="100,50,320,200" data-style="display: flex; color: rgb(26, 26, 26); width: 320px; height: 200px; background-image: url(img/bg.png)">
  <span id="empty" data-rect="110.123,60,40,40" data-style="width: 40px; height: 40px; background-color: rgb(255, 0, 0)"></span>
  <p id="text" data-rect="160,60,200,20" data-style="width: 200px; height: 20px; font-family: Inter, sans-serif; font-weight: 600; --x: blue" data-before='content: "★"; color: rgb(255, 0, 0)' data-after="content: none">Hi</p>
  <img id="pic" src="/a.png" data-rect="100,100,80,60" data-style="width: 80px; height: 60px">
  <canvas id="cv" data-rect="100,150,300,150" data-style="display: inline; width: 300px; height: 150px"></canvas>
</div>`;

afterEach(() => {
  document.body.innerHTML = '';
});

describe('describeElement', () => {
  it('keeps styles that differ from defaults, the root width, and the size of empty boxes', () => {
    document.body.innerHTML = page;
    const look = describeElement(testDeps(), byId('root'));
    const root = look(byId('root'), { kind: 'element', isRoot: true, hasChildren: true, hasText: false });
    expect(root.styles).toEqual({
      display: 'flex',
      color: 'rgb(26, 26, 26)',
      'background-image': 'url(img/bg.png)',
      width: '320px',
    });
    expect(root.geometry).toEqual({ x: 0, y: 0, width: 320, height: 200 });
    expect(root.backgroundUrls).toEqual([new URL('img/bg.png', document.baseURI).href]);
    const empty = look(byId('empty'), { kind: 'element', isRoot: false, hasChildren: false, hasText: false });
    expect(empty.styles).toEqual({ 'background-color': 'rgb(255, 0, 0)', width: '40px', height: '40px' });
    expect(empty.geometry).toEqual({ x: 10.12, y: 10, width: 40, height: 40 });
  });

  it('records pseudo-elements with content, the font of text, declared sizes and resolved states', () => {
    document.body.innerHTML = page;
    const deps = testDeps({
      hasDeclaredSize: (el) => ({ width: el.id === 'text', height: false }),
      stateRules: [{ state: 'hover', base: '#text', declarations: { color: 'var(--x, red)' } }],
    });
    const text = describeElement(deps, byId('root'))(byId('text'), {
      kind: 'element',
      isRoot: false,
      hasChildren: false,
      hasText: true,
    });
    expect(text.styles).toEqual({ 'font-family': 'Inter, sans-serif', 'font-weight': '600', width: '200px' });
    expect(text.pseudo).toEqual([{ kind: 'before', content: '"★"', styles: { color: 'rgb(255, 0, 0)' } }]);
    expect(text.font).toEqual({ family: 'Inter', weight: '600' });
    expect(text.states).toEqual({ hover: { color: 'blue' } });
  });

  it('records images and compares placeholders with a div', () => {
    document.body.innerHTML = page;
    const deps = testDeps({ defaults: (tag) => fakeStyle({ display: tag === 'canvas' ? 'inline' : 'block' }) });
    const look = describeElement(deps, byId('root'));
    const pic = look(byId('pic'), { kind: 'img', isRoot: false, hasChildren: false, hasText: false });
    expect(pic.image).toEqual({
      src: new URL('/a.png', document.baseURI).href,
      naturalWidth: 0,
      naturalHeight: 0,
      width: 80,
      height: 60,
    });
    expect(pic.styles).toEqual({ width: '80px', height: '60px' });
    const cv = look(byId('cv'), { kind: 'placeholder', isRoot: false, hasChildren: false, hasText: false });
    expect(cv.styles).toEqual({ display: 'inline', width: '300px', height: '150px' });
  });

  it('works as the describe function of captureTree', () => {
    document.body.innerHTML = page;
    const deps = testDeps();
    const result = captureTree(byId('root'), deps, describeElement(deps, byId('root')));
    if (!result.ok) throw new Error('expected a capture');
    expect(result.count).toBe(5);
    expect(result.root.styles.width).toBe('320px');
    expect(result.root.styles.height).toBeUndefined();
  });
});

describe('sizeStyles', () => {
  it('keeps px sizes only', () => {
    const style = fakeStyle({ width: 'auto', height: '20px' });
    const input = { kind: 'element' as const, isRoot: false, hasChildren: false, hasText: false };
    expect(sizeStyles(style, input, { width: true, height: false })).toEqual({ height: '20px' });
  });

  it('leaves content-sized elements alone', () => {
    const style = fakeStyle({ width: '200px', height: '20px' });
    const input = { kind: 'element' as const, isRoot: false, hasChildren: true, hasText: true };
    expect(sizeStyles(style, input, { width: false, height: false })).toEqual({});
  });
});
```

- [ ] **Step 2: Run the tests to verify they fail**

Run: `npx vitest run src/lib/capture/assets.test.ts src/lib/capture/styles.test.ts`
Expected: FAIL, `./assets` and `./styles` cannot be resolved.

- [ ] **Step 3: Implement**

`src/lib/capture/round.ts`:

```ts
export const round2 = (n: number): number => Math.round(n * 100) / 100;
```

`src/lib/capture/assets.ts`:

```ts
import { extractUrls } from '../typography';
import { absoluteUrl, collapseWhitespace } from './identity';
import { SVG_PAINT_PROPERTIES } from './properties';
import { round2 } from './round';
import type { CaptureDeps, ImageInfo, SvgNode } from './types';

const TEXT_NODE = 3;
const ELEMENT_NODE = 1;
const DROPPED_ATTRIBUTES = new Set(['class', 'style']);
const SKIPPED_SVG_TAGS = new Set(['script', 'style', 'foreignobject']);

export type SvgDeps = Pick<CaptureDeps, 'getStyle' | 'defaults' | 'baseUrl'>;

export function backgroundUrls(value: string, baseUrl: string): string[] {
  if (value === '' || value === 'none') return [];
  return extractUrls(value).flatMap((raw) => {
    const url = absoluteUrl(raw, baseUrl);
    return url === null ? [] : [url];
  });
}

export function imageInfo(img: HTMLImageElement, rect: { width: number; height: number }, baseUrl: string): ImageInfo {
  return {
    src: absoluteUrl(img.currentSrc || img.getAttribute('src') || '', baseUrl) ?? '',
    naturalWidth: img.naturalWidth,
    naturalHeight: img.naturalHeight,
    width: round2(rect.width),
    height: round2(rect.height),
  };
}

/**
 * The SVG as data. Class and style attributes are dropped (the page's CSS will not exist in the
 * output); instead each inner element gets its computed paint as presentation attributes.
 * Scripts, event handlers, foreignObject and javascript: links never enter the capture.
 */
export function svgTree(el: Element, deps: SvgDeps, isRoot = true): SvgNode {
  const attrs: [string, string][] = [];
  for (const attr of Array.from(el.attributes)) {
    const name = attr.name;
    if (DROPPED_ATTRIBUTES.has(name) || /^on/i.test(name)) continue;
    if (name === 'href' || name === 'xlink:href') {
      const value = attr.value.trim();
      if (value.startsWith('#')) {
        attrs.push([name, value]);
      } else {
        const url = absoluteUrl(value, deps.baseUrl);
        if (url !== null) attrs.push([name, url]);
      }
      continue;
    }
    attrs.push([name, attr.value]);
  }
  if (!isRoot) {
    const style = deps.getStyle(el);
    const defaults = deps.defaults(el.localName, true);
    for (const property of SVG_PAINT_PROPERTIES) {
      if (el.hasAttribute(property)) continue;
      const value = style.getPropertyValue(property).trim();
      if (value !== '' && value !== defaults.getPropertyValue(property).trim()) attrs.push([property, value]);
    }
  }
  const children: (SvgNode | string)[] = [];
  for (const child of Array.from(el.childNodes)) {
    if (child.nodeType === TEXT_NODE) {
      const text = collapseWhitespace(child.textContent ?? '');
      if (text.trim() !== '') children.push(text.trim());
    } else if (child.nodeType === ELEMENT_NODE && !SKIPPED_SVG_TAGS.has((child as Element).localName.toLowerCase())) {
      children.push(svgTree(child as Element, deps, false));
    }
  }
  return { tag: el.localName, attrs, children };
}
```

`src/lib/capture/styles.ts`:

```ts
import type { StyleLike } from '../types';
import { backgroundUrls, imageInfo, svgTree } from './assets';
import { tagOf } from './identity';
import { keptStyles } from './kept-styles';
import { round2 } from './round';
import { resolveVars, statesFor } from './states';
import type { CaptureDeps, Declarations, PseudoCapture } from './types';
import type { Describe, LookInput } from './walk';

const SVG_NS = 'http://www.w3.org/2000/svg';
const PSEUDOS = ['before', 'after'] as const;
const NO_CONTENT = new Set(['', 'none', 'normal']);

/**
 * Width and height are layout results, so they are kept only where they are part of the design:
 * the root's width (the capture width), SVG, images, placeholders and empty boxes, and any size
 * the readable CSS sets. Everything else sizes itself from its content, as on the page.
 */
export function sizeStyles(
  style: StyleLike,
  input: LookInput,
  declared: { width: boolean; height: boolean },
): Declarations {
  const fixed = input.kind !== 'element' || (!input.hasChildren && !input.hasText);
  const out: Declarations = {};
  const width = style.getPropertyValue('width').trim();
  const height = style.getPropertyValue('height').trim();
  if ((input.isRoot || fixed || declared.width) && width.endsWith('px')) out.width = width;
  if ((fixed || declared.height) && height.endsWith('px')) out.height = height;
  return out;
}

export function describeElement(deps: CaptureDeps, root: Element): Describe {
  const origin = deps.getRect(root);
  const pseudoDefaults = deps.defaults('span', false);
  return (el, input) => {
    const style = deps.getStyle(el);
    const svg = el.namespaceURI === SVG_NS;
    const defaults = deps.defaults(input.kind === 'placeholder' ? 'div' : tagOf(el), svg);
    const styles = { ...keptStyles(style, defaults), ...sizeStyles(style, input, deps.hasDeclaredSize(el)) };

    const pseudo: PseudoCapture[] = [];
    for (const kind of PSEUDOS) {
      const ps = deps.getStyle(el, `::${kind}`);
      const content = ps.getPropertyValue('content').trim();
      if (!NO_CONTENT.has(content)) pseudo.push({ kind, content, styles: keptStyles(ps, pseudoDefaults) });
    }

    const rect = deps.getRect(el);
    const family = input.hasText ? deps.renderedFamily(style.getPropertyValue('font-family')) : '';
    return {
      styles,
      pseudo,
      states: statesFor(el, deps.stateRules, (value) => resolveVars(value, style)),
      geometry: {
        x: round2(rect.x - origin.x),
        y: round2(rect.y - origin.y),
        width: round2(rect.width),
        height: round2(rect.height),
      },
      svg: input.kind === 'svg' ? svgTree(el, deps) : null,
      image: input.kind === 'img' ? imageInfo(el as HTMLImageElement, rect, deps.baseUrl) : null,
      backgroundUrls: backgroundUrls(style.getPropertyValue('background-image').trim(), deps.baseUrl),
      font: family !== '' ? { family, weight: style.getPropertyValue('font-weight').trim() } : null,
    };
  };
}
```

- [ ] **Step 4: Run the tests to verify they pass**

Run: `npx vitest run src/lib/capture`, then `npx vitest run`, then `npx tsc --noEmit`
Expected: all PASS, no type errors.

- [ ] **Step 5: Mutation proof for the SVG guard**

Run: `cp src/lib/capture/assets.ts src/lib/capture/assets.ts.bak`
Edit `svgTree`: change `if (DROPPED_ATTRIBUTES.has(name) || /^on/i.test(name)) continue;` to `if (DROPPED_ATTRIBUTES.has(name)) continue;` and change `SKIPPED_SVG_TAGS` to `new Set(['style', 'foreignobject'])`.
Run: `npx vitest run src/lib/capture/assets.test.ts`
Expected: FAIL (`onclick` attribute and the `script` element appear in the tree).
Run: `mv src/lib/capture/assets.ts.bak src/lib/capture/assets.ts`, then `npx vitest run src/lib/capture`
Expected: PASS. Record both runs in the task report.

- [ ] **Step 6: Commit**

```bash
git add src/lib/capture/round.ts src/lib/capture/assets.ts src/lib/capture/assets.test.ts src/lib/capture/styles.ts src/lib/capture/styles.test.ts
git commit -m "feat: capture each element's kept styles, size, pseudo-elements, geometry, states and assets" -m "Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 5: Style classes and design tokens

**Files:**
- Create: `src/lib/capture/classes.ts`
- Create: `src/lib/capture/tokens.ts`
- Create: `src/lib/capture/test-fixtures.ts` (test helper, not imported by app code; Task 8 adds the sample captures)
- Test: `src/lib/capture/classes.test.ts`, `src/lib/capture/tokens.test.ts`

**Interfaces:**
- Consumes: `CaptureNode`, `CaptureChild`, `StyleClass`, `DesignTokens`, `ColorToken`, `FontToken`, `FontSourceLabel`, `Declarations`, `STATE_NAMES` (Task 1); `extractColorTokens`, `parseCssColor`, `toHex`, `toOklchString` from `src/lib/color.ts`; `findGoogleFont` from `src/lib/google-fonts.ts`.
- Produces:
  - `walkNodes(root: CaptureNode, visit: (node: CaptureNode) => void): void` (depth-first, document order)
  - `styleKey(node: CaptureNode): string`
  - `assignStyleClasses(roots: readonly CaptureNode[]): StyleClass[]` (sets `node.className` on every node: `cN` numbered in first-use order across all roots, or `''` when nothing is kept; `StyleClass.part` = index of the first root that uses it)
  - `interface TokenLookups { variableFor: (node: CaptureNode, property: string) => string | null; fontSource: (family: string) => FontSourceLabel }`
  - `extractTokens(roots: readonly CaptureNode[], lookups: TokenLookups): DesignTokens` (colours from styles, pseudo-elements and states, transparent skipped, most used first, ties in first-seen order; `variableFor` called once per colour, only for a colour seen in an element's own styles; spacing, radii and shadows distinct and sorted; fonts with sorted weights, most used first)
  - `googleFontLink(family: string, weights: readonly string[]): string | null`
  - `sortLengths(values: Iterable<string>): string[]`
  - test helpers `makeNode(partial: Partial<CaptureNode> & { tag: string }): CaptureNode`, `el(node: CaptureNode): CaptureChild`, `txt(text: string): CaptureChild`

- [ ] **Step 1: Write the test helper**

`src/lib/capture/test-fixtures.ts`:

```ts
import type { CaptureChild, CaptureNode } from './types';

/** A capture node with empty defaults; pass only what a test needs. */
export function makeNode(partial: Partial<CaptureNode> & { tag: string }): CaptureNode {
  return {
    kind: 'element',
    attrs: [],
    text: '',
    inline: false,
    styles: {},
    pseudo: [],
    states: {},
    geometry: { x: 0, y: 0, width: 0, height: 0 },
    svg: null,
    image: null,
    backgroundUrls: [],
    font: null,
    children: [],
    className: '',
    ...partial,
  };
}

export const el = (node: CaptureNode): CaptureChild => ({ type: 'element', node });
export const txt = (text: string): CaptureChild => ({ type: 'text', text });
```

- [ ] **Step 2: Write the failing tests**

`src/lib/capture/classes.test.ts`:

```ts
import { describe, expect, it } from 'vitest';
import { assignStyleClasses, walkNodes } from './classes';
import { el, makeNode, txt } from './test-fixtures';

describe('assignStyleClasses', () => {
  it('gives identical style sets one class, numbered in first-use order', () => {
    const li = () => makeNode({ tag: 'li', styles: { 'padding-top': '6px' }, children: [txt('x')] });
    const a = li();
    const b = li();
    const plain = makeNode({ tag: 'span' });
    const root = makeNode({ tag: 'ul', styles: { 'margin-top': '0px' }, children: [el(a), el(plain), el(b)] });
    const classes = assignStyleClasses([root]);
    expect(classes.map((c) => [c.name, c.uses, c.part])).toEqual([
      ['c1', 1, 0],
      ['c2', 2, 0],
    ]);
    expect([root.className, a.className, b.className, plain.className]).toEqual(['c1', 'c2', 'c2', '']);
    expect(classes[1]?.styles).toEqual({ 'padding-top': '6px' });
  });

  it('keeps elements apart when their pseudo-elements or states differ', () => {
    const styles = { 'padding-top': '6px' };
    const one = makeNode({ tag: 'a', styles });
    const two = makeNode({ tag: 'a', styles, pseudo: [{ kind: 'before', content: '"→"', styles: {} }] });
    const three = makeNode({ tag: 'a', styles, states: { hover: { color: 'red' } } });
    assignStyleClasses([makeNode({ tag: 'div', children: [el(one), el(two), el(three)] })]);
    expect([one.className, two.className, three.className]).toEqual(['c1', 'c2', 'c3']);
  });

  it('shares numbering across parts and records the part that uses each class first', () => {
    const link = () => makeNode({ tag: 'a', styles: { color: 'rgb(29, 78, 216)' } });
    const header = makeNode({ tag: 'header', styles: { position: 'sticky' }, children: [el(link())] });
    const main = makeNode({ tag: 'main', styles: { 'padding-top': '48px' }, children: [el(link())] });
    expect(assignStyleClasses([header, main]).map((c) => [c.name, c.part, c.uses])).toEqual([
      ['c1', 0, 1],
      ['c2', 0, 2],
      ['c3', 1, 1],
    ]);
  });
});

describe('walkNodes', () => {
  it('visits depth-first in document order and skips text', () => {
    const tree = makeNode({
      tag: 'div',
      children: [el(makeNode({ tag: 'p', children: [txt('a'), el(makeNode({ tag: 'b' }))] })), el(makeNode({ tag: 'i' }))],
    });
    const seen: string[] = [];
    walkNodes(tree, (n) => seen.push(n.tag));
    expect(seen).toEqual(['div', 'p', 'b', 'i']);
  });
});
```

`src/lib/capture/tokens.test.ts`:

```ts
import { describe, expect, it, vi } from 'vitest';
import { toOklchString } from '../color';
import { el, makeNode } from './test-fixtures';
import { extractTokens, googleFontLink, sortLengths } from './tokens';
import type { CaptureNode } from './types';

const noLookups = { variableFor: () => null, fontSource: () => 'other' as const };

describe('extractTokens colours', () => {
  it('lists every colour once with HEX, OKLCH and variable, most used first', () => {
    const title = makeNode({ tag: 'h3', styles: { color: 'rgb(26, 26, 26)' } });
    const text = makeNode({ tag: 'p', styles: { color: 'rgb(26, 26, 26)' } });
    const card = makeNode({
      tag: 'div',
      styles: {
        'background-color': 'rgb(255, 255, 255)',
        'box-shadow': 'rgba(0, 0, 0, 0.1) 0px 1px 2px 0px',
        'border-top-color': 'rgba(0, 0, 0, 0)',
      },
      pseudo: [{ kind: 'before', content: '"★"', styles: { color: 'rgb(26, 26, 26)' } }],
      states: { hover: { color: '#1d4ed8 !important' } },
      children: [el(title), el(text)],
    });
    const variableFor = vi.fn((node: CaptureNode, property: string) => (node === title && property === 'color' ? '--ink' : null));
    const tokens = extractTokens([card], { variableFor, fontSource: () => 'other' });
    expect(tokens.colors.map((c) => [c.hex, c.uses, c.variable])).toEqual([
      ['#1a1a1a', 3, '--ink'],
      ['#ffffff', 1, null],
      ['#0000001a', 1, null],
      ['#1d4ed8', 1, null],
    ]);
    expect(tokens.colors[0]?.oklch).toBe(toOklchString({ r: 26, g: 26, b: 26, a: 1 }));
    // Once per colour seen in an element's own styles; never for a state-only colour.
    expect(variableFor).toHaveBeenCalledTimes(3);
  });
});

describe('extractTokens lengths', () => {
  it('lists spacing, radii and shadows as sorted distinct values', () => {
    const a = makeNode({
      tag: 'div',
      styles: {
        'padding-top': '16px',
        'padding-left': '4px',
        'margin-top': '0px',
        'row-gap': '8px',
        'margin-left': 'auto',
        'border-top-left-radius': '12px',
        'border-top-right-radius': '4px',
        'box-shadow': 'rgba(0, 0, 0, 0.1) 0px 1px 2px 0px',
        'text-shadow': 'none',
      },
    });
    const b = makeNode({ tag: 'div', styles: { 'padding-top': '16px', 'column-gap': '1.5rem', 'border-bottom-left-radius': '0px' } });
    const tokens = extractTokens([makeNode({ tag: 'section', children: [el(a), el(b)] })], noLookups);
    expect(tokens.spacing).toEqual(['1.5rem', '4px', '8px', '16px']);
    expect(tokens.radii).toEqual(['4px', '12px']);
    expect(tokens.shadows).toEqual(['rgba(0, 0, 0, 0.1) 0px 1px 2px 0px']);
  });

  it('sortLengths puts non-numbers last', () => {
    expect(sortLengths(['10px', 'calc(1px + 2%)', '2px', '10px'])).toEqual(['2px', '10px', 'calc(1px + 2%)']);
  });
});

describe('extractTokens fonts', () => {
  it('lists families with weights, source and a Google Fonts link, most used first', () => {
    const nodes = [
      makeNode({ tag: 'code', font: { family: 'Menlo', weight: '400' } }),
      makeNode({ tag: 'h1', font: { family: 'Inter', weight: '600' } }),
      makeNode({ tag: 'p', font: { family: 'Inter', weight: '400' } }),
      makeNode({ tag: 'p', font: { family: 'Inter', weight: '400' } }),
    ];
    const tokens = extractTokens([makeNode({ tag: 'div', children: nodes.map((n) => el(n)) })], {
      variableFor: () => null,
      fontSource: (family) => (family === 'Inter' ? 'google' : 'local'),
    });
    expect(tokens.fonts).toEqual([
      {
        family: 'Inter',
        weights: ['400', '600'],
        source: 'google',
        googleHref: 'https://fonts.googleapis.com/css2?family=Inter:wght@400;600&display=swap',
        uses: 3,
      },
      { family: 'Menlo', weights: ['400'], source: 'local', googleHref: null, uses: 1 },
    ]);
  });

  it('googleFontLink keeps only weights the font has, and all of them if none match', () => {
    expect(googleFontLink('Inter', ['450', '700'])).toBe('https://fonts.googleapis.com/css2?family=Inter:wght@700&display=swap');
    expect(googleFontLink('Inter', ['450'])).toBe(
      'https://fonts.googleapis.com/css2?family=Inter:wght@100;200;300;400;500;600;700;800;900&display=swap',
    );
    expect(googleFontLink('Not A Font', ['400'])).toBeNull();
  });
});
```

- [ ] **Step 3: Run the tests to verify they fail**

Run: `npx vitest run src/lib/capture/classes.test.ts src/lib/capture/tokens.test.ts`
Expected: FAIL, `./classes` and `./tokens` cannot be resolved.

- [ ] **Step 4: Implement**

`src/lib/capture/classes.ts`:

```ts
import { STATE_NAMES, type CaptureNode, type StyleClass } from './types';

export function walkNodes(root: CaptureNode, visit: (node: CaptureNode) => void): void {
  visit(root);
  for (const child of root.children) {
    if (child.type === 'element') walkNodes(child.node, visit);
  }
}

const hasLook = (node: CaptureNode) =>
  Object.keys(node.styles).length > 0 || node.pseudo.length > 0 || Object.keys(node.states).length > 0;

/** Two nodes share a class only when styles, pseudo-elements and states are all identical. */
export function styleKey(node: CaptureNode): string {
  return JSON.stringify([node.styles, node.pseudo, STATE_NAMES.map((s) => node.states[s] ?? null)]);
}

/**
 * Sets className on every node. Classes are numbered c1, c2, … in first-use order across all
 * roots (sections), so numbering is shared and deterministic.
 */
export function assignStyleClasses(roots: readonly CaptureNode[]): StyleClass[] {
  const byKey = new Map<string, StyleClass>();
  const classes: StyleClass[] = [];
  roots.forEach((root, part) => {
    walkNodes(root, (node) => {
      if (!hasLook(node)) {
        node.className = '';
        return;
      }
      const key = styleKey(node);
      let cls = byKey.get(key);
      if (!cls) {
        cls = { name: `c${classes.length + 1}`, styles: node.styles, pseudo: node.pseudo, states: node.states, part, uses: 0 };
        byKey.set(key, cls);
        classes.push(cls);
      }
      cls.uses += 1;
      node.className = cls.name;
    });
  });
  return classes;
}
```

`src/lib/capture/tokens.ts`:

```ts
import { extractColorTokens, parseCssColor, toHex, toOklchString } from '../color';
import { findGoogleFont } from '../google-fonts';
import { walkNodes } from './classes';
import type { CaptureNode, ColorToken, Declarations, DesignTokens, FontSourceLabel, FontToken } from './types';

export interface TokenLookups {
  variableFor: (node: CaptureNode, property: string) => string | null;
  fontSource: (family: string) => FontSourceLabel;
}

const SPACING = /^(?:(?:margin|padding)-(?:top|right|bottom|left)|row-gap|column-gap)$/;
const RADIUS = /^border-(?:top|bottom)-(?:left|right)-radius$/;
const SHADOWS = new Set(['box-shadow', 'text-shadow']);
const NOT_A_LENGTH = new Set(['', 'auto', 'normal', 'none']);
const isZero = (value: string) => /^0(?:px)?(?:\s+0(?:px)?)?$/.test(value);

/** Distinct values sorted by their number; values that are not numbers go last, alphabetically. */
export function sortLengths(values: Iterable<string>): string[] {
  const key = (v: string): [number, number] => {
    const n = parseFloat(v);
    return Number.isNaN(n) ? [1, 0] : [0, n];
  };
  return Array.from(new Set(values)).sort((a, b) => {
    const [ga, na] = key(a);
    const [gb, nb] = key(b);
    return ga - gb || na - nb || a.localeCompare(b);
  });
}

/** A Google Fonts stylesheet URL for a family in the bundled Google list, with the weights it has. */
export function googleFontLink(family: string, weights: readonly string[]): string | null {
  const font = findGoogleFont(family);
  if (!font) return null;
  const wanted = weights.map(Number).filter((w) => font.weights.includes(w));
  const list = Array.from(new Set(wanted.length > 0 ? wanted : font.weights)).sort((a, b) => a - b);
  return `https://fonts.googleapis.com/css2?family=${font.family.replace(/ /g, '+')}:wght@${list.join(';')}&display=swap`;
}

type ColorEntry = { oklch: string; uses: number; first: { node: CaptureNode; property: string } | null };

export function extractTokens(roots: readonly CaptureNode[], lookups: TokenLookups): DesignTokens {
  const colors = new Map<string, ColorEntry>();
  const spacing: string[] = [];
  const radii: string[] = [];
  const shadows: string[] = [];
  const fonts = new Map<string, { weights: Set<string>; uses: number }>();

  /** own: the element's own styles (a CSS variable lookup makes sense); false for pseudo and states. */
  const scan = (node: CaptureNode, decl: Declarations, own: boolean) => {
    for (const [property, raw] of Object.entries(decl)) {
      const value = raw.replace(/\s*!important$/, '');
      for (const token of extractColorTokens(value)) {
        const rgba = parseCssColor(token);
        if (!rgba || rgba.a === 0) continue;
        const hex = toHex(rgba);
        const entry = colors.get(hex) ?? { oklch: toOklchString(rgba), uses: 0, first: null };
        entry.uses += 1;
        if (own && entry.first === null) entry.first = { node, property };
        colors.set(hex, entry);
      }
      if (SPACING.test(property) && !NOT_A_LENGTH.has(value) && !isZero(value)) spacing.push(value);
      if (RADIUS.test(property) && !isZero(value)) radii.push(value);
      if (SHADOWS.has(property) && value !== 'none') shadows.push(value);
    }
  };

  for (const root of roots) {
    walkNodes(root, (node) => {
      scan(node, node.styles, true);
      for (const p of node.pseudo) scan(node, p.styles, false);
      for (const decl of Object.values(node.states)) if (decl) scan(node, decl, false);
      if (node.font) {
        const font = fonts.get(node.font.family) ?? { weights: new Set<string>(), uses: 0 };
        font.weights.add(node.font.weight);
        font.uses += 1;
        fonts.set(node.font.family, font);
      }
    });
  }

  const colorList: ColorToken[] = Array.from(colors, ([hex, c]) => ({
    hex,
    oklch: c.oklch,
    variable: c.first ? lookups.variableFor(c.first.node, c.first.property) : null,
    uses: c.uses,
  })).sort((a, b) => b.uses - a.uses);

  const fontList: FontToken[] = Array.from(fonts, ([family, f]) => {
    const weights = Array.from(f.weights).sort((a, b) => parseFloat(a) - parseFloat(b));
    return { family, weights, source: lookups.fontSource(family), googleHref: googleFontLink(family, weights), uses: f.uses };
  }).sort((a, b) => b.uses - a.uses);

  return {
    colors: colorList,
    fonts: fontList,
    spacing: sortLengths(spacing),
    radii: sortLengths(radii),
    shadows: Array.from(new Set(shadows)).sort(),
  };
}
```

(`Array.prototype.sort` is stable, so ties keep first-seen order.)

- [ ] **Step 5: Run the tests to verify they pass**

Run: `npx vitest run src/lib/capture`, then `npx vitest run`, then `npx tsc --noEmit`
Expected: all PASS, no type errors.

- [ ] **Step 6: Commit**

```bash
git add src/lib/capture/classes.ts src/lib/capture/classes.test.ts src/lib/capture/tokens.ts src/lib/capture/tokens.test.ts src/lib/capture/test-fixtures.ts
git commit -m "feat: shared style classes and design tokens for captures" -m "Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 6: Whole-page sections: find, name and split

**Files:**
- Create: `src/lib/capture/sections.ts`
- Test: `src/lib/capture/sections.test.ts`

**Interfaces:**
- Consumes: `visibleChildren`, `countElements`, `ELEMENT_LIMIT`, `WalkDeps` (Task 3); `collapseWhitespace`, `tagOf` (Task 3); `testDeps` (Task 3).
- Produces:
  - `LANDMARKS: ReadonlySet<string>` (`header`, `nav`, `main`, `section`, `footer`, `aside`)
  - `interface PageSection { root: Element; name: string }`
  - `sectionName(el: Element, fallback: string): string` (landmark tag capitalised, else first heading text (max 40 characters, then `…`), else `aria-label`, else `fallback`)
  - `uniqueNames(names: readonly string[]): string[]` (repeats become `Name 2`, `Name 3`)
  - `pinnedDescendants(el: Element, deps): Element[]` (outermost `position: fixed` or `sticky` descendants)
  - `findSections(doc: Document, deps: Pick<WalkDeps, 'getStyle' | 'isExcluded'>): Element[]` (descend through single-child wrappers from `<body>`; each visible child is a section; pinned descendants follow their section)
  - `withPinnedExcluded<D extends Pick<WalkDeps, 'getStyle' | 'isExcluded'>>(deps: D, root: Element, pinned: ReadonlySet<Element>): D`
  - `fitSections(roots: readonly Element[], deps, pinned: ReadonlySet<Element>, limit?: number): PageSection[]` (names `Section N` by position; a section over the limit is replaced by its visible children, named `<name> part N` when they have no name of their own, repeated until each fits; names made unique)

- [ ] **Step 1: Write the failing tests**

`src/lib/capture/sections.test.ts`:

```ts
import { afterEach, describe, expect, it } from 'vitest';
import { findSections, fitSections, sectionName, uniqueNames, withPinnedExcluded } from './sections';
import { testDeps } from './test-deps';

const byId = (id: string) => document.getElementById(id)!;
const page = `
<div id="app">
  <div id="wrap">
    <header id="top" data-style="position: sticky"><h1>Brand</h1></header>
    <div id="hero"><h2>  Big
      idea </h2><p>x</p><button id="chat" data-style="position: fixed">Chat</button></div>
    <div id="labelled" aria-label="Partners"><p>logos</p></div>
    <div id="plain"><p>a</p></div>
    <script></script>
    <div id="gone" data-style="display: none"><p>x</p></div>
    <footer id="foot"><p>c</p></footer>
  </div>
</div>
<div id="pl-host"><p>panel</p></div>`;
const deps = testDeps({ isExcluded: (el) => el.id === 'pl-host' });

afterEach(() => {
  document.body.innerHTML = '';
});

describe('findSections', () => {
  it('descends through single-child wrappers and lists pinned elements after their section', () => {
    document.body.innerHTML = page;
    expect(findSections(document, deps).map((s) => s.id)).toEqual(['top', 'hero', 'chat', 'labelled', 'plain', 'foot']);
  });

  it('stops at a lone element that has no children', () => {
    document.body.innerHTML = '<div id="w"><img id="pic" src="/a.png"></div>';
    expect(findSections(document, deps).map((s) => s.id)).toEqual(['pic']);
  });
});

describe('fitSections', () => {
  it('names sections by landmark, heading, aria-label, then position', () => {
    document.body.innerHTML = page;
    const roots = findSections(document, deps);
    expect(fitSections(roots, deps, new Set(roots)).map((s) => s.name)).toEqual([
      'Header',
      'Big idea',
      'Section 3',
      'Partners',
      'Section 5',
      'Footer',
    ]);
  });

  it('splits a section over the limit into its children, repeatedly', () => {
    document.body.innerHTML = page;
    expect(fitSections([byId('hero')], deps, new Set(), 3).map((s) => [s.root.localName, s.name])).toEqual([
      ['h2', 'Big idea part 1'],
      ['p', 'Big idea part 2'],
      ['button', 'Big idea part 3'],
    ]);
  });

  it('does not count pinned elements inside a section', () => {
    document.body.innerHTML = page;
    const pinned = new Set([byId('hero'), byId('chat')]);
    expect(fitSections([byId('hero')], deps, pinned, 3).map((s) => s.name)).toEqual(['Big idea']);
  });
});

describe('naming helpers', () => {
  it('sectionName shortens long headings', () => {
    document.body.innerHTML = `<div id="d"><h3>${'word '.repeat(12)}</h3></div>`;
    expect(sectionName(byId('d'), 'Section 1')).toBe(`${'word '.repeat(8).trim()}…`);
  });

  it('uniqueNames numbers repeats', () => {
    expect(uniqueNames(['Section', 'Section', 'Header', 'Section'])).toEqual(['Section', 'Section 2', 'Header', 'Section 3']);
  });

  it('withPinnedExcluded hides other sections but never the root itself', () => {
    document.body.innerHTML = page;
    const pinned = new Set([byId('hero'), byId('chat')]);
    const partDeps = withPinnedExcluded(deps, byId('hero'), pinned);
    expect(partDeps.isExcluded(byId('chat'))).toBe(true);
    expect(partDeps.isExcluded(byId('hero'))).toBe(false);
    expect(partDeps.isExcluded(byId('pl-host'))).toBe(true);
  });
});
```

(`'word '.repeat(12)` collapses to 59 characters; the first 40 are `word word word word word word word word ` → trimmed `word ×8` + `…`.)

- [ ] **Step 2: Run the test to verify it fails**

Run: `npx vitest run src/lib/capture/sections.test.ts`
Expected: FAIL, `./sections` cannot be resolved.

- [ ] **Step 3: Implement**

`src/lib/capture/sections.ts`:

```ts
import { collapseWhitespace, tagOf } from './identity';
import { countElements, ELEMENT_LIMIT, visibleChildren, type WalkDeps } from './walk';

type SectionDeps = Pick<WalkDeps, 'getStyle' | 'isExcluded'>;

export const LANDMARKS: ReadonlySet<string> = new Set(['header', 'nav', 'main', 'section', 'footer', 'aside']);
const MAX_NAME = 40;

export interface PageSection {
  root: Element;
  name: string;
}

const isPinned = (el: Element, deps: SectionDeps) => {
  const position = deps.getStyle(el).getPropertyValue('position').trim();
  return position === 'fixed' || position === 'sticky';
};

export function sectionName(el: Element, fallback: string): string {
  const tag = tagOf(el);
  if (LANDMARKS.has(tag)) return tag.charAt(0).toUpperCase() + tag.slice(1);
  const heading = el.querySelector('h1, h2, h3, h4, h5, h6');
  const text = collapseWhitespace(heading?.textContent ?? '').trim();
  if (text !== '') return text.length > MAX_NAME ? `${text.slice(0, MAX_NAME).trimEnd()}…` : text;
  const label = (el.getAttribute('aria-label') ?? '').trim();
  return label !== '' ? label : fallback;
}

export function uniqueNames(names: readonly string[]): string[] {
  const used = new Set<string>();
  return names.map((name) => {
    let candidate = name;
    let n = 2;
    while (used.has(candidate)) candidate = `${name} ${n++}`;
    used.add(candidate);
    return candidate;
  });
}

/** Outermost fixed or sticky descendants (not el itself), in document order. */
export function pinnedDescendants(el: Element, deps: SectionDeps): Element[] {
  const out: Element[] = [];
  const stack = visibleChildren(el, deps).reverse();
  while (stack.length > 0) {
    const current = stack.pop();
    if (!current) break;
    if (isPinned(current, deps)) {
      out.push(current);
      continue;
    }
    const kids = visibleChildren(current, deps);
    for (let i = kids.length - 1; i >= 0; i -= 1) {
      const kid = kids[i];
      if (kid) stack.push(kid);
    }
  }
  return out;
}

/** Section roots in order: below any single-child wrappers of <body>; fixed/sticky elements are their own sections. */
export function findSections(doc: Document, deps: SectionDeps): Element[] {
  let container: Element | null = doc.body;
  if (!container) return [];
  for (;;) {
    const kids = visibleChildren(container, deps);
    const only = kids.length === 1 ? kids[0] : undefined;
    if (!only || isPinned(only, deps) || visibleChildren(only, deps).length === 0) break;
    container = only;
  }
  return visibleChildren(container, deps).flatMap((top) => [top, ...pinnedDescendants(top, deps)]);
}

/** Deps for capturing one section: other section roots inside it are left out. */
export function withPinnedExcluded<D extends SectionDeps>(deps: D, root: Element, pinned: ReadonlySet<Element>): D {
  return { ...deps, isExcluded: (el: Element) => deps.isExcluded(el) || (el !== root && pinned.has(el)) };
}

export function fitSections(
  roots: readonly Element[],
  deps: SectionDeps,
  pinned: ReadonlySet<Element>,
  limit = ELEMENT_LIMIT,
): PageSection[] {
  const out: PageSection[] = [];
  const fit = (section: PageSection) => {
    const partDeps = withPinnedExcluded(deps, section.root, pinned);
    if (countElements(section.root, partDeps, limit) <= limit) {
      out.push(section);
      return;
    }
    visibleChildren(section.root, partDeps).forEach((child, i) =>
      fit({ root: child, name: sectionName(child, `${section.name} part ${i + 1}`) }),
    );
  };
  roots.forEach((root, i) => fit({ root, name: sectionName(root, `Section ${i + 1}`) }));
  const names = uniqueNames(out.map((s) => s.name));
  return out.map((s, i) => ({ root: s.root, name: names[i] ?? s.name }));
}
```

- [ ] **Step 4: Run the tests to verify they pass**

Run: `npx vitest run src/lib/capture`, then `npx vitest run`, then `npx tsc --noEmit`
Expected: all PASS, no type errors.

- [ ] **Step 5: Commit**

```bash
git add src/lib/capture/sections.ts src/lib/capture/sections.test.ts
git commit -m "feat: split the whole page into named sections within the element limit" -m "Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 7: Capture builders, the live-page session and runCapture

**Files:**
- Create: `src/lib/capture/build.ts`
- Create: `src/lib/capture/dom-deps.ts`
- Create: `src/lib/capture/run.ts`
- Test: `src/lib/capture/build.test.ts`, `src/lib/capture/dom-deps.test.ts`, `src/lib/capture/run.test.ts`

**Interfaces:**
- Consumes: everything in `src/lib/capture` from Tasks 1–6; `collectStyleRules`, `findBlockedSheets` (`src/lib/css-rules.ts`); `findColorVariable` (`src/lib/css-vars.ts`); `collectFontInputs`, `createFontAvailability` (`src/lib/font-dom.ts`); `detectRenderedFont`, `findFontSource`, `parseFontFamilyList` (`src/lib/typography.ts`); `parseCssColor`, `toHex` (`src/lib/color.ts`); `FontSourceKind`, `StyleLike` (`src/lib/types.ts`).
- Produces:
  - `captureElement(target: Element, deps: CaptureDeps): CaptureResult` (an SVG child target is replaced by its `<svg>`; one part named after the root tag; `{ ok: false, reason: 'too-large', count }` over 5,000)
  - `capturePage(doc: Document, deps: CaptureDeps): Capture` (`scope: 'page'`, `rootTag: 'page'`, one part per fitted section, class numbering and tokens shared)
  - `sourceLabel(kind: FontSourceKind): FontSourceLabel` (`google` → `google`, `system` → `local`, others → `other`)
  - `pageBackground(body: StyleLike | null, html: StyleLike | null): string` (first non-transparent background as HEX, else `#ffffff`)
  - `readMeta(doc: Document): CaptureMeta`
  - `interface CaptureSession { deps: CaptureDeps; dispose: () => void }`
  - `openCaptureSession(doc: Document, host: Element | null): Promise<CaptureSession>` (`isExcluded` = host and everything inside it)
  - `type CaptureTarget = { scope: 'element'; element: Element } | { scope: 'page'; doc: Document }`
  - `runCapture(target: CaptureTarget, host: Element | null): Promise<CaptureResult>` (always disposes the frame)

- [ ] **Step 1: Write the failing tests**

`src/lib/capture/build.test.ts`:

```ts
import { afterEach, describe, expect, it } from 'vitest';
import { captureElement, capturePage } from './build';
import { walkNodes } from './classes';
import { testDeps } from './test-deps';
import type { CaptureNode } from './types';

const byId = (id: string) => document.getElementById(id)!;
const nodes = (root: CaptureNode, tag: string) => {
  const out: CaptureNode[] = [];
  walkNodes(root, (n) => n.tag === tag && out.push(n));
  return out;
};

afterEach(() => {
  document.body.innerHTML = '';
});

describe('captureElement', () => {
  it('captures a card with shared classes and tokens', () => {
    document.body.innerHTML = `
      <article id="card" data-style="display: flex; color: rgb(17, 24, 39); background-color: rgb(255, 255, 255)">
        <h3 data-style="color: rgb(17, 24, 39); font-family: Inter; font-weight: 600">Starter</h3>
        <ul data-style="padding-left: 0px">
          <li data-style="padding-top: 6px; color: rgb(29, 78, 216)">One</li>
          <li data-style="padding-top: 6px; color: rgb(29, 78, 216)">Two</li>
        </ul>
      </article>`;
    const deps = testDeps({ variableFor: (el, p) => (el.localName === 'li' && p === 'color' ? '--brand' : null) });
    const result = captureElement(byId('card'), deps);
    if (!result.ok) throw new Error('expected a capture');
    const { capture } = result;
    expect(capture.scope).toBe('element');
    expect(capture.rootTag).toBe('article');
    expect(capture.count).toBe(5);
    expect(capture.parts.map((p) => [p.name, p.count])).toEqual([['article', 5]]);
    expect(capture.classes.map((c) => [c.name, c.uses])).toEqual([
      ['c1', 1],
      ['c2', 1],
      ['c3', 1],
      ['c4', 2],
    ]);
    const [one, two] = nodes(capture.parts[0]!.root, 'li');
    expect(one?.className).toBe('c4');
    expect(two?.className).toBe('c4');
    expect(capture.tokens.colors.map((c) => [c.hex, c.uses, c.variable])).toEqual([
      ['#111827', 2, null],
      ['#1d4ed8', 2, '--brand'],
      ['#ffffff', 1, null],
    ]);
    expect(capture.tokens.fonts.map((f) => [f.family, f.weights])).toEqual([['Inter', ['600']]]);
    expect(capture.meta).toEqual(deps.meta);
  });

  it('refuses an element over 5,000 elements', () => {
    document.body.innerHTML = `<div id="big">${'<i></i>'.repeat(5001)}</div>`;
    expect(captureElement(byId('big'), testDeps())).toEqual({ ok: false, reason: 'too-large', count: 5001 });
  });

  it('captures the whole <svg> when a shape inside it is selected', () => {
    document.body.innerHTML = '<svg id="s" viewBox="0 0 2 2"><path id="p" d="M0 0"></path></svg>';
    const result = captureElement(byId('p'), testDeps());
    expect(result.ok && result.capture.rootTag).toBe('svg');
  });
});

describe('capturePage', () => {
  it('captures each section once, leaves the panel out and shares classes and tokens', () => {
    document.body.innerHTML = `
      <header data-style="position: sticky; background-color: rgb(255, 255, 255)"><a data-style="color: rgb(29, 78, 216)">Home</a></header>
      <main><div data-style="position: fixed" aria-label="Chat"><a data-style="color: rgb(29, 78, 216)">Help</a></div><h1 data-style="color: rgb(17, 24, 39)">Hello</h1></main>
      <div id="pl-host"><p>panel</p></div>`;
    const capture = capturePage(document, testDeps({ isExcluded: (el) => el.id === 'pl-host' }));
    expect(capture.scope).toBe('page');
    expect(capture.rootTag).toBe('page');
    expect(capture.parts.map((p) => [p.name, p.count])).toEqual([
      ['Header', 2],
      ['Main', 2],
      ['Chat', 2],
    ]);
    expect(capture.count).toBe(6);
    expect(capture.classes.map((c) => [c.name, c.part])).toEqual([
      ['c1', 0],
      ['c2', 0],
      ['c3', 1],
      ['c4', 2],
    ]);
    expect(capture.tokens.colors.filter((c) => c.hex === '#1d4ed8')).toHaveLength(1);
  });
});
```

`src/lib/capture/dom-deps.test.ts`:

```ts
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { fakeStyle } from '../test-utils';
import { openCaptureSession, pageBackground, sourceLabel } from './dom-deps';

const frames = () => Array.from(document.documentElement.children).filter((c) => c.localName === 'iframe');

beforeEach(() => {
  // happy-dom has no FontFaceSet; real browsers do.
  Object.defineProperty(document, 'fonts', { value: { forEach: () => {} }, configurable: true });
});

afterEach(() => {
  document.head.innerHTML = '';
  document.body.innerHTML = '';
  frames().forEach((f) => f.remove());
});

describe('pure helpers', () => {
  it('sourceLabel maps font sources to Google, local or other', () => {
    expect(sourceLabel('google')).toBe('google');
    expect(sourceLabel('system')).toBe('local');
    expect(sourceLabel('adobe')).toBe('other');
    expect(sourceLabel('self-hosted')).toBe('other');
  });

  it('pageBackground takes the body colour, then the html colour, then white', () => {
    const clear = fakeStyle({ 'background-color': 'rgba(0, 0, 0, 0)' });
    expect(pageBackground(clear, fakeStyle({ 'background-color': 'rgb(249, 250, 251)' }))).toBe('#f9fafb');
    expect(pageBackground(fakeStyle({ 'background-color': 'rgb(1, 2, 3)' }), clear)).toBe('#010203');
    expect(pageBackground(clear, clear)).toBe('#ffffff');
    expect(pageBackground(null, null)).toBe('#ffffff');
  });
});

describe('openCaptureSession', () => {
  it('builds deps from the live page and removes the frame on dispose', async () => {
    document.head.innerHTML = '<style>.btn:hover { cursor: pointer; } .box { width: 40px; }</style>';
    document.body.innerHTML = '<div id="host"><p>panel</p></div><button class="btn box">Go</button>';
    const host = document.getElementById('host')!;
    const button = document.querySelector('button')!;
    const session = await openCaptureSession(document, host);
    const { deps } = session;
    expect(deps.isExcluded(host)).toBe(true);
    expect(deps.isExcluded(host.querySelector('p')!)).toBe(true);
    expect(deps.isExcluded(button)).toBe(false);
    expect(deps.stateRules).toEqual([{ state: 'hover', base: '.btn', declarations: { cursor: 'pointer' } }]);
    expect(deps.hasDeclaredSize(button)).toEqual({ width: true, height: false });
    expect(deps.fontSource('serif')).toBe('local');
    expect(deps.blockedSheets).toEqual([]);
    expect(deps.baseUrl).toBe(document.baseURI);
    expect(deps.defaults('div', false).getPropertyValue('display')).toBe('block');
    expect(frames()).toHaveLength(1);
    session.dispose();
    expect(frames()).toHaveLength(0);
  });
});
```

`src/lib/capture/run.test.ts`:

```ts
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { runCapture } from './run';

const frames = () => Array.from(document.documentElement.children).filter((c) => c.localName === 'iframe');

beforeEach(() => {
  Object.defineProperty(document, 'fonts', { value: { forEach: () => {} }, configurable: true });
});

afterEach(() => {
  document.body.innerHTML = '';
});

describe('runCapture', () => {
  it('captures the selected element and leaves no frame behind', async () => {
    document.body.innerHTML = '<article id="card"><h3>Title</h3></article>';
    const result = await runCapture({ scope: 'element', element: document.getElementById('card')! }, null);
    if (!result.ok) throw new Error('expected a capture');
    expect(result.capture.parts[0]?.root.tag).toBe('article');
    expect(result.capture.count).toBe(2);
    expect(frames()).toHaveLength(0);
  });

  it('captures the whole page without the panel host', async () => {
    document.body.innerHTML = '<header><p>a</p></header><footer><p>b</p></footer><div id="host"><p>panel</p></div>';
    const result = await runCapture({ scope: 'page', doc: document }, document.getElementById('host'));
    if (!result.ok) throw new Error('expected a capture');
    expect(result.capture.parts.map((p) => p.name)).toEqual(['Header', 'Footer']);
    expect(frames()).toHaveLength(0);
  });
});
```

- [ ] **Step 2: Run the tests to verify they fail**

Run: `npx vitest run src/lib/capture/build.test.ts src/lib/capture/dom-deps.test.ts src/lib/capture/run.test.ts`
Expected: FAIL, `./build`, `./dom-deps` and `./run` cannot be resolved.

- [ ] **Step 3: Implement**

`src/lib/capture/build.ts`:

```ts
import { assignStyleClasses } from './classes';
import { tagOf } from './identity';
import { findSections, fitSections, withPinnedExcluded } from './sections';
import { describeElement } from './styles';
import { extractTokens } from './tokens';
import type { Capture, CaptureDeps, CaptureNode, CapturePart, CaptureResult } from './types';
import { captureTree } from './walk';

const SVG_NS = 'http://www.w3.org/2000/svg';

function assemble(
  scope: Capture['scope'],
  rootTag: string,
  parts: CapturePart[],
  elements: Map<CaptureNode, Element>,
  deps: CaptureDeps,
): Capture {
  const roots = parts.map((p) => p.root);
  const classes = assignStyleClasses(roots);
  const tokens = extractTokens(roots, {
    variableFor: (node, property) => {
      const element = elements.get(node);
      return element ? deps.variableFor(element, property) : null;
    },
    fontSource: deps.fontSource,
  });
  return {
    scope,
    rootTag,
    meta: deps.meta,
    parts,
    classes,
    tokens,
    blockedSheets: [...deps.blockedSheets],
    count: parts.reduce((n, p) => n + p.count, 0),
  };
}

export function captureElement(target: Element, deps: CaptureDeps): CaptureResult {
  // A shape inside an SVG cannot stand alone: capture its <svg>.
  const root = target.namespaceURI === SVG_NS && target.localName !== 'svg' ? (target.closest('svg') ?? target) : target;
  const walked = captureTree(root, deps, describeElement(deps, root));
  if (!walked.ok) return { ok: false, reason: 'too-large', count: walked.count };
  const tag = tagOf(root);
  const part: CapturePart = { name: tag, root: walked.root, count: walked.count };
  return { ok: true, capture: assemble('element', tag, [part], walked.elements, deps) };
}

export function capturePage(doc: Document, deps: CaptureDeps): Capture {
  const sectionRoots = findSections(doc, deps);
  const pinned = new Set(sectionRoots);
  const parts: CapturePart[] = [];
  const elements = new Map<CaptureNode, Element>();
  for (const section of fitSections(sectionRoots, deps, pinned)) {
    const partDeps = withPinnedExcluded(deps, section.root, pinned);
    const walked = captureTree(section.root, partDeps, describeElement(partDeps, section.root));
    // fitSections only returns sections within the limit.
    if (!walked.ok) continue;
    parts.push({ name: section.name, root: walked.root, count: walked.count });
    for (const [node, element] of walked.elements) elements.set(node, element);
  }
  return assemble('page', 'page', parts, elements, deps);
}
```

`src/lib/capture/dom-deps.ts`:

```ts
import { parseCssColor, toHex } from '../color';
import { collectStyleRules, findBlockedSheets } from '../css-rules';
import { findColorVariable } from '../css-vars';
import { collectFontInputs, createFontAvailability } from '../font-dom';
import type { FontSourceKind, StyleLike } from '../types';
import { detectRenderedFont, findFontSource, parseFontFamilyList } from '../typography';
import { createDeclaredSize } from './declared-size';
import { createDefaultStyles, openDefaultFrame } from './default-styles';
import { collectStateRules } from './states';
import type { CaptureDeps, CaptureMeta, FontSourceLabel } from './types';

export function sourceLabel(kind: FontSourceKind): FontSourceLabel {
  if (kind === 'google') return 'google';
  return kind === 'system' ? 'local' : 'other';
}

export function pageBackground(body: StyleLike | null, html: StyleLike | null): string {
  for (const style of [body, html]) {
    const color = style ? parseCssColor(style.getPropertyValue('background-color') || 'transparent') : null;
    if (color && color.a > 0) return toHex(color);
  }
  return '#ffffff';
}

export function readMeta(doc: Document): CaptureMeta {
  const view = doc.defaultView ?? window;
  const root = doc.documentElement;
  return {
    origin: doc.location?.origin ?? '',
    viewportWidth: view.innerWidth,
    pageWidth: Math.max(root.scrollWidth, doc.body?.scrollWidth ?? 0),
    pageHeight: Math.max(root.scrollHeight, doc.body?.scrollHeight ?? 0),
    pageBackground: pageBackground(doc.body ? view.getComputedStyle(doc.body) : null, view.getComputedStyle(root)),
  };
}

export interface CaptureSession {
  deps: CaptureDeps;
  dispose: () => void;
}

/** Real deps for one capture. Opens the default-style frame; call dispose() when done. */
export async function openCaptureSession(doc: Document, host: Element | null): Promise<CaptureSession> {
  const frame = await openDefaultFrame(doc);
  const view = doc.defaultView ?? window;
  const rules = collectStyleRules(doc);
  const fontInputs = collectFontInputs(doc);
  const isFontAvailable = createFontAvailability(doc);
  const deps: CaptureDeps = {
    getStyle: (el, pseudo) => view.getComputedStyle(el, pseudo ?? null),
    getRect: (el) => el.getBoundingClientRect(),
    defaults: createDefaultStyles(frame),
    stateRules: collectStateRules(rules),
    hasDeclaredSize: createDeclaredSize(rules),
    isExcluded: (el) => host !== null && (el === host || host.contains(el)),
    variableFor: (el, property) => findColorVariable(el, property, rules),
    fontSource: (family) => sourceLabel(findFontSource(family, fontInputs).kind),
    renderedFamily: (stack) => detectRenderedFont(parseFontFamilyList(stack), isFontAvailable).rendered,
    baseUrl: doc.baseURI,
    blockedSheets: findBlockedSheets(doc),
    meta: readMeta(doc),
  };
  return { deps, dispose: () => frame.dispose() };
}
```

`src/lib/capture/run.ts`:

```ts
import { captureElement, capturePage } from './build';
import { openCaptureSession } from './dom-deps';
import type { CaptureResult } from './types';

export type CaptureTarget = { scope: 'element'; element: Element } | { scope: 'page'; doc: Document };

/** One capture: opens a session, captures, and always removes the default-style frame. */
export async function runCapture(target: CaptureTarget, host: Element | null): Promise<CaptureResult> {
  const doc = target.scope === 'element' ? target.element.ownerDocument : target.doc;
  const session = await openCaptureSession(doc, host);
  try {
    return target.scope === 'element'
      ? captureElement(target.element, session.deps)
      : { ok: true, capture: capturePage(doc, session.deps) };
  } finally {
    session.dispose();
  }
}
```

- [ ] **Step 4: Run the tests to verify they pass**

Run: `npx vitest run src/lib/capture`, then `npx vitest run`, then `npx tsc --noEmit`
Expected: all PASS, no type errors.

- [ ] **Step 5: Commit**

```bash
git add src/lib/capture/build.ts src/lib/capture/build.test.ts src/lib/capture/dom-deps.ts src/lib/capture/dom-deps.test.ts src/lib/capture/run.ts src/lib/capture/run.test.ts
git commit -m "feat: build element and whole-page captures from the live page" -m "Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 8: HTML + CSS code generator

**Files:**
- Modify: `src/lib/capture/test-fixtures.ts` (add `sampleCapture`, `samplePageCapture`)
- Create: `src/lib/codegen/escape.ts`
- Create: `src/lib/codegen/css.ts`
- Create: `src/lib/codegen/html.ts`
- Create: `src/lib/codegen/files.ts`
- Test: `src/lib/codegen/css.test.ts`, `src/lib/codegen/html.test.ts`, `src/lib/codegen/files.test.ts`

**Interfaces:**
- Consumes: `Capture`, `CaptureNode`, `SvgNode`, `StyleClass`, `Declarations`, `STATE_NAMES` (Task 1); `makeNode`, `el`, `txt` (Task 5).
- Produces:
  - fixtures `sampleCapture(): Capture` (a `div` card: `h3.c2`, `p.c3` with `{`, `&`, `<` in its text, `ul.c4 > li.c5 ×2`, `svg.c6`, `img.c7`, `canvas.c8` placeholder, `a.c9` with `::before`, `:hover` and `:focus-visible`; one blocked sheet; Inter (Google) and Georgia (local)) and `samplePageCapture(): Capture` (parts `Header` and `Hero: Big idea`; class `c2` used in both parts)
  - `escapeText(text: string): string`, `escapeAttr(text: string): string`, `commentText(text: string): string`, `styleBlockSafe(css: string): string`
  - `cssRule(selector: string, decl: Declarations, first?: [string, string][]): string`
  - `classRules(cls: StyleClass): string[]` (base rule if any styles, then `::before` / `::after` rules with `content` first)
  - `stateRules(cls: StyleClass): string[]` (`.cN:hover`, `:focus`, `:focus-visible`, `:active`, in that order)
  - `renderCss(classes: readonly StyleClass[]): string` (all class rules, then all state rules, separated by a blank line)
  - `VOID_TAGS: ReadonlySet<string>`, `isInlineContent(node: CaptureNode): boolean`
  - `interface HtmlOptions { annotate?: boolean; svgLabel?: (node: CaptureNode) => string }`
  - `svgMarkup(svg: SvgNode, className?: string): string`
  - `renderHtmlTree(root: CaptureNode, options?: HtmlOptions): string`
  - `renderHtmlBody(capture: Capture): string` (whole page: `<!-- Section: Name -->` before each part)
  - `renderHtmlDocument(capture: Capture): string` (doctype, `<link>` per Google font, `<style>` block, body)
  - `interface FileNames { prompt: string; html: string; jsx: string; cssModule: string }`, `fileNames(capture: Capture): FileNames`

- [ ] **Step 1: Add the sample captures to the test fixtures**

Append to `src/lib/capture/test-fixtures.ts` (and change its import line to `import type { Capture, CaptureChild, CaptureNode, Declarations, StyleClass, SvgNode } from './types';`):

```ts
const cls = (name: string, styles: Declarations, uses = 1, part = 0): StyleClass => ({
  name,
  styles,
  pseudo: [],
  states: {},
  part,
  uses,
});

/** An element capture of a small card, used by the code and prompt tests. */
export function sampleCapture(): Capture {
  const icon: SvgNode = {
    tag: 'svg',
    attrs: [
      ['viewBox', '0 0 24 24'],
      ['stroke-width', '2'],
    ],
    children: [{ tag: 'path', attrs: [['d', 'M4 12h16'], ['stroke-linecap', 'round']], children: [] }],
  };
  const title = makeNode({
    tag: 'h3',
    text: 'Starter plan',
    children: [txt('Starter plan')],
    className: 'c2',
    geometry: { x: 16, y: 16, width: 288, height: 28 },
    font: { family: 'Inter', weight: '600' },
  });
  const body = makeNode({
    tag: 'p',
    text: 'Use {props} & <tags>',
    children: [txt('Use {props} & <tags>')],
    className: 'c3',
    geometry: { x: 16, y: 52, width: 288, height: 20 },
    font: { family: 'Inter', weight: '400' },
  });
  const one = makeNode({ tag: 'li', text: 'One', children: [txt('One')], className: 'c5', geometry: { x: 16, y: 80, width: 288, height: 24 } });
  const two = makeNode({ tag: 'li', text: 'Two', children: [txt('Two')], className: 'c5', geometry: { x: 16, y: 104, width: 288, height: 24 } });
  const list = makeNode({ tag: 'ul', children: [el(one), el(two)], className: 'c4', geometry: { x: 16, y: 80, width: 288, height: 48 } });
  const svg = makeNode({ tag: 'svg', kind: 'svg', svg: icon, className: 'c6', geometry: { x: 16, y: 136, width: 24, height: 24 } });
  const img = makeNode({
    tag: 'img',
    kind: 'img',
    attrs: [
      ['alt', 'Preview'],
      ['src', 'https://example.com/a.png'],
    ],
    className: 'c7',
    geometry: { x: 16, y: 168, width: 288, height: 216 },
    image: { src: 'https://example.com/a.png', naturalWidth: 800, naturalHeight: 600, width: 288, height: 216 },
  });
  const canvas = makeNode({ tag: 'canvas', kind: 'placeholder', className: 'c8', geometry: { x: 16, y: 392, width: 300, height: 150 } });
  const link = makeNode({
    tag: 'a',
    attrs: [['href', 'https://example.com/buy']],
    text: 'Buy',
    children: [txt('Buy')],
    className: 'c9',
    geometry: { x: 16, y: 550, width: 288, height: 40 },
  });
  const root = makeNode({
    tag: 'div',
    className: 'c1',
    geometry: { x: 0, y: 0, width: 320, height: 600 },
    backgroundUrls: ['https://example.com/bg.png'],
    children: [el(title), el(body), el(list), el(svg), el(img), el(canvas), el(link)],
  });
  return {
    scope: 'element',
    rootTag: 'div',
    meta: { origin: 'https://example.com', viewportWidth: 1280, pageWidth: 1280, pageHeight: 3000, pageBackground: '#f9fafb' },
    parts: [{ name: 'div', root, count: 10 }],
    classes: [
      cls('c1', {
        display: 'flex',
        'flex-direction': 'column',
        'border-top-left-radius': '12px',
        'background-color': 'rgb(255, 255, 255)',
        'box-shadow': 'rgba(0, 0, 0, 0.1) 0px 1px 2px 0px',
        width: '320px',
      }),
      cls('c2', { color: 'rgb(26, 26, 26)', 'font-size': '20px', 'font-weight': '600' }),
      cls('c3', { color: 'rgb(75, 85, 99)' }),
      cls('c4', { 'padding-left': '0px' }),
      cls('c5', { 'padding-top': '4px' }, 2),
      cls('c6', { color: 'rgb(29, 78, 216)', width: '24px', height: '24px' }),
      cls('c7', { width: '288px', height: '216px' }),
      cls('c8', { display: 'inline', width: '300px', height: '150px' }),
      {
        name: 'c9',
        styles: { color: 'rgb(29, 78, 216)' },
        pseudo: [{ kind: 'before', content: '"→"', styles: { 'margin-right': '4px' } }],
        states: { hover: { color: 'rgb(30, 64, 175)' }, 'focus-visible': { 'outline-color': 'rgb(29, 78, 216)' } },
        part: 0,
        uses: 1,
      },
    ],
    tokens: {
      colors: [
        { hex: '#1d4ed8', oklch: 'oklch(48.8% 0.217 264.4)', variable: '--brand', uses: 3 },
        { hex: '#1a1a1a', oklch: 'oklch(21.8% 0 0)', variable: null, uses: 1 },
        { hex: '#4b5563', oklch: 'oklch(44.6% 0.026 256.8)', variable: null, uses: 1 },
        { hex: '#ffffff', oklch: 'oklch(100% 0 0)', variable: null, uses: 1 },
        { hex: '#1e40af', oklch: 'oklch(42.4% 0.181 265.6)', variable: null, uses: 1 },
        { hex: '#0000001a', oklch: 'oklch(0% 0 0 / 0.1)', variable: null, uses: 1 },
      ],
      fonts: [
        {
          family: 'Inter',
          weights: ['400', '600'],
          source: 'google',
          googleHref: 'https://fonts.googleapis.com/css2?family=Inter:wght@400;600&display=swap',
          uses: 2,
        },
        { family: 'Georgia', weights: ['400'], source: 'local', googleHref: null, uses: 1 },
      ],
      spacing: ['4px', '16px'],
      radii: ['12px'],
      shadows: ['rgba(0, 0, 0, 0.1) 0px 1px 2px 0px'],
    },
    blockedSheets: ['https://cdn.example.net/theme.css'],
    count: 10,
  };
}

/** A whole-page capture with two sections; class c2 is used in both. */
export function samplePageCapture(): Capture {
  const home = () =>
    makeNode({ tag: 'a', attrs: [['href', 'https://example.com/']], text: 'Home', children: [txt('Home')], className: 'c2' });
  const header = makeNode({ tag: 'header', className: 'c1', geometry: { x: 0, y: 0, width: 1280, height: 64 }, children: [el(home())] });
  const title = makeNode({ tag: 'h1', text: 'Hello', children: [txt('Hello')], className: 'c4', font: { family: 'Inter', weight: '600' } });
  const hero = makeNode({
    tag: 'section',
    className: 'c3',
    geometry: { x: 0, y: 0, width: 1280, height: 480 },
    children: [el(title), el(home())],
  });
  return {
    scope: 'page',
    rootTag: 'page',
    meta: { origin: 'https://example.com', viewportWidth: 1280, pageWidth: 1280, pageHeight: 544, pageBackground: '#f9fafb' },
    parts: [
      { name: 'Header', root: header, count: 2 },
      { name: 'Hero: Big idea', root: hero, count: 3 },
    ],
    classes: [
      cls('c1', { position: 'sticky', top: '0px', 'background-color': 'rgb(255, 255, 255)' }),
      { ...cls('c2', { color: 'rgb(29, 78, 216)' }, 2), states: { hover: { color: 'rgb(30, 64, 175)' } } },
      cls('c3', { 'padding-top': '48px' }, 1, 1),
      cls('c4', { 'font-size': '40px' }, 1, 1),
    ],
    tokens: {
      colors: [
        { hex: '#1d4ed8', oklch: 'oklch(48.8% 0.217 264.4)', variable: null, uses: 2 },
        { hex: '#ffffff', oklch: 'oklch(100% 0 0)', variable: null, uses: 1 },
      ],
      fonts: [
        {
          family: 'Inter',
          weights: ['600'],
          source: 'google',
          googleHref: 'https://fonts.googleapis.com/css2?family=Inter:wght@600&display=swap',
          uses: 1,
        },
      ],
      spacing: ['48px'],
      radii: [],
      shadows: [],
    },
    blockedSheets: [],
    count: 5,
  };
}
```

- [ ] **Step 2: Write the failing tests**

`src/lib/codegen/css.test.ts`:

```ts
import { describe, expect, it } from 'vitest';
import { sampleCapture } from '../capture/test-fixtures';
import type { StyleClass } from '../capture/types';
import { classRules, cssRule, renderCss, stateRules } from './css';

describe('CSS rules', () => {
  it('cssRule writes one declaration per line', () => {
    expect(cssRule('.c1', { color: 'red', 'padding-top': '4px' })).toBe('.c1 {\n  color: red;\n  padding-top: 4px;\n}');
  });

  it('renderCss writes class rules, pseudo-element rules with content first, then state rules', () => {
    const css = renderCss(sampleCapture().classes);
    expect(css).toContain('.c5 {\n  padding-top: 4px;\n}');
    expect(css).toContain('.c9::before {\n  content: "→";\n  margin-right: 4px;\n}');
    expect(css).toContain('.c9:hover {\n  color: rgb(30, 64, 175);\n}');
    expect(css).toContain('.c9:focus-visible {\n  outline-color: rgb(29, 78, 216);\n}');
    expect(css.indexOf('.c9:hover')).toBeGreaterThan(css.indexOf('.c8 {'));
    expect(css.split('\n\n')).toHaveLength(12);
  });

  it('skips the base rule of a class that only has a pseudo-element', () => {
    const only: StyleClass = {
      name: 'c1',
      styles: {},
      pseudo: [{ kind: 'after', content: '""', styles: { display: 'block' } }],
      states: {},
      part: 0,
      uses: 1,
    };
    expect(classRules(only)).toEqual(['.c1::after {\n  content: "";\n  display: block;\n}']);
    expect(stateRules(only)).toEqual([]);
  });
});
```

`src/lib/codegen/html.test.ts`:

```ts
import { describe, expect, it } from 'vitest';
import { el, makeNode, sampleCapture, samplePageCapture, txt } from '../capture/test-fixtures';
import { renderHtmlBody, renderHtmlDocument, renderHtmlTree } from './html';

const CARD = [
  '<div class="c1">',
  '  <h3 class="c2">Starter plan</h3>',
  '  <p class="c3">Use {props} &amp; &lt;tags&gt;</p>',
  '  <ul class="c4">',
  '    <li class="c5">One</li>',
  '    <li class="c5">Two</li>',
  '  </ul>',
  '  <svg class="c6" viewBox="0 0 24 24" stroke-width="2">',
  '    <path d="M4 12h16" stroke-linecap="round" />',
  '  </svg>',
  '  <img class="c7" alt="Preview" src="https://example.com/a.png">',
  '  <div class="c8" data-placeholder="canvas"><!-- canvas placeholder, 300×150 px --></div>',
  '  <a class="c9" href="https://example.com/buy">Buy</a>',
  '</div>',
].join('\n');

describe('renderHtmlTree', () => {
  it('writes the captured tree with class names, kept attributes, SVG and placeholders', () => {
    expect(renderHtmlTree(sampleCapture().parts[0]!.root)).toBe(CARD);
  });

  it('keeps inline content on one line so spacing stays exact', () => {
    const p = makeNode({
      tag: 'p',
      className: 'c1',
      children: [txt('Hi '), el(makeNode({ tag: 'b', inline: true, children: [txt('there')] })), txt(' now')],
    });
    expect(renderHtmlTree(p)).toBe('<p class="c1">Hi <b>there</b> now</p>');
  });

  it('adds geometry notes and SVG references for the prompt', () => {
    const p = makeNode({ tag: 'p', className: 'c1', children: [txt('Hi')], geometry: { x: 1.5, y: 2, width: 100, height: 20 } });
    expect(renderHtmlTree(p, { annotate: true })).toBe('<p class="c1">Hi</p> <!-- 100×20 @ 1.5,2 -->');
    expect(renderHtmlTree(sampleCapture().parts[0]!.root, { svgLabel: () => 'SVG 1, see Assets' })).toContain(
      '  <svg class="c6"><!-- SVG 1, see Assets --></svg>',
    );
  });
});

describe('renderHtmlDocument', () => {
  it('writes one file with font links, a style block and the tree', () => {
    const doc = renderHtmlDocument(sampleCapture());
    expect(doc.startsWith('<!DOCTYPE html>\n<html lang="en">\n<head>\n  <meta charset="utf-8">')).toBe(true);
    expect(doc).toContain('  <title>div component</title>');
    expect(doc).toContain(
      '  <link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Inter:wght@400;600&amp;display=swap">',
    );
    expect(doc).toContain('<style>\nbody {\n  margin: 0;\n}\n\n.c1 {');
    expect(doc).toContain('.c9:hover {');
    expect(doc).toContain(`<body>\n${CARD}\n</body>\n</html>\n`);
  });

  it('marks each section of a whole page and sets the page background', () => {
    const page = samplePageCapture();
    expect(renderHtmlBody(page)).toBe(
      [
        '<!-- Section: Header -->',
        '<header class="c1">',
        '  <a class="c2" href="https://example.com/">Home</a>',
        '</header>',
        '',
        '<!-- Section: Hero: Big idea -->',
        '<section class="c3">',
        '  <h1 class="c4">Hello</h1>',
        '  <a class="c2" href="https://example.com/">Home</a>',
        '</section>',
      ].join('\n'),
    );
    expect(renderHtmlDocument(page)).toContain('body {\n  margin: 0;\n  background-color: #f9fafb;\n}');
  });

  it('cannot be broken out of by captured values', () => {
    const capture = sampleCapture();
    capture.classes[8] = {
      ...capture.classes[8]!,
      pseudo: [{ kind: 'after', content: '"</style><script>alert(1)</script>"', styles: {} }],
    };
    capture.scope = 'page';
    capture.parts[0] = { ...capture.parts[0]!, name: 'Evil --><script>alert(1)</script>' };
    const doc = renderHtmlDocument(capture);
    expect(doc).not.toContain('</style><script>');
    expect(doc).not.toContain('--><script>');
    expect(doc.match(/<\/style>/g)).toHaveLength(1);
  });
});
```

`src/lib/codegen/files.test.ts`:

```ts
import { describe, expect, it } from 'vitest';
import { sampleCapture, samplePageCapture } from '../capture/test-fixtures';
import { fileNames } from './files';

describe('fileNames', () => {
  it('uses the root tag for an element and "page" for the whole page', () => {
    expect(fileNames(sampleCapture())).toEqual({
      prompt: 'div-component-prompt.md',
      html: 'div-component.html',
      jsx: 'Component.jsx',
      cssModule: 'Component.module.css',
    });
    expect(fileNames(samplePageCapture()).prompt).toBe('page-component-prompt.md');
    expect(fileNames(samplePageCapture()).html).toBe('page-component.html');
  });

  it('keeps only safe characters of the tag', () => {
    expect(fileNames({ ...sampleCapture(), rootTag: 'My:Card' }).html).toBe('mycard-component.html');
    expect(fileNames({ ...sampleCapture(), rootTag: '***' }).html).toBe('element-component.html');
  });
});
```

- [ ] **Step 3: Run the tests to verify they fail**

Run: `npx vitest run src/lib/codegen`
Expected: FAIL, `./css`, `./html` and `./files` cannot be resolved.

- [ ] **Step 4: Implement**

`src/lib/codegen/escape.ts`:

```ts
export const escapeText = (text: string): string =>
  text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

export const escapeAttr = (text: string): string => escapeText(text).replace(/"/g, '&quot;');

/** Text that is safe inside an HTML comment: no "--" and no angle brackets. */
export const commentText = (text: string): string => text.replace(/-{2,}/g, '-').replace(/[<>]/g, '');

/** CSS that cannot close the <style> element it sits in ("<\/style" means the same inside a CSS string). */
export const styleBlockSafe = (css: string): string => css.replace(/<\/(style)/gi, '<\\/$1');
```

`src/lib/codegen/css.ts`:

```ts
import { STATE_NAMES, type Declarations, type StyleClass } from '../capture/types';

export function cssRule(selector: string, decl: Declarations, first: [string, string][] = []): string {
  const lines = [...first, ...Object.entries(decl)].map(([property, value]) => `  ${property}: ${value};`);
  return [`${selector} {`, ...lines, '}'].join('\n');
}

/** The class rule (when it has styles) and its ::before / ::after rules, content first. */
export function classRules(cls: StyleClass): string[] {
  const out: string[] = [];
  if (Object.keys(cls.styles).length > 0) out.push(cssRule(`.${cls.name}`, cls.styles));
  for (const p of cls.pseudo) out.push(cssRule(`.${cls.name}::${p.kind}`, p.styles, [['content', p.content]]));
  return out;
}

export function stateRules(cls: StyleClass): string[] {
  return STATE_NAMES.flatMap((state) => {
    const decl = cls.states[state];
    return decl && Object.keys(decl).length > 0 ? [cssRule(`.${cls.name}:${state}`, decl)] : [];
  });
}

/** All class rules, then all state rules (so states win at equal specificity). */
export function renderCss(classes: readonly StyleClass[]): string {
  return [...classes.flatMap(classRules), ...classes.flatMap(stateRules)].join('\n\n');
}
```

`src/lib/codegen/html.ts`:

```ts
import type { Capture, CaptureNode, SvgNode } from '../capture/types';
import { renderCss } from './css';
import { commentText, escapeAttr, escapeText, styleBlockSafe } from './escape';

export const VOID_TAGS: ReadonlySet<string> = new Set([
  'area', 'base', 'br', 'col', 'embed', 'hr', 'img', 'input', 'link', 'meta', 'source', 'track', 'wbr',
]);

export interface HtmlOptions {
  /** Adds "<!-- W×H @ x,y -->" after each element (prompt Structure). */
  annotate?: boolean;
  /** Replaces SVG contents with a comment naming the asset (prompt Structure). */
  svgLabel?: (node: CaptureNode) => string;
}

const attrText = (attrs: readonly [string, string][]) =>
  attrs.map(([name, value]) => ` ${name}="${escapeAttr(value)}"`).join('');
const classAttr = (name: string): [string, string][] => (name ? [['class', name]] : []);
const geometryNote = (node: CaptureNode) =>
  ` <!-- ${node.geometry.width}×${node.geometry.height} @ ${node.geometry.x},${node.geometry.y} -->`;

/** Children stay on one line when there is text or an inline element (line breaks there would render as spaces). */
export const isInlineContent = (node: CaptureNode): boolean =>
  node.children.some((c) => c.type === 'text' || c.node.inline);

function svgLines(node: SvgNode, extra: [string, string][], depth: number): string[] {
  const pad = '  '.repeat(depth);
  const open = `${pad}<${node.tag}${attrText([...extra, ...node.attrs])}`;
  if (node.children.length === 0) return [`${open} />`];
  if (node.children.every((c) => typeof c === 'string')) {
    return [`${open}>${node.children.map((c) => (typeof c === 'string' ? escapeText(c) : '')).join('')}</${node.tag}>`];
  }
  return [
    `${open}>`,
    ...node.children.flatMap((c) => (typeof c === 'string' ? [`${pad}  ${escapeText(c)}`] : svgLines(c, [], depth + 1))),
    `${pad}</${node.tag}>`,
  ];
}

export function svgMarkup(svg: SvgNode, className = ''): string {
  return svgLines(svg, classAttr(className), 0).join('\n');
}

function nodeLines(node: CaptureNode, depth: number, options: HtmlOptions): string[] {
  const pad = '  '.repeat(depth);
  const note = options.annotate ? geometryNote(node) : '';
  if (node.kind === 'svg' && node.svg) {
    if (options.svgLabel) {
      return [`${pad}<svg${attrText(classAttr(node.className))}><!-- ${commentText(options.svgLabel(node))} --></svg>${note}`];
    }
    const [first = '', ...rest] = svgLines(node.svg, classAttr(node.className), depth);
    return [first + note, ...rest];
  }
  if (node.kind === 'placeholder') {
    const attrs = attrText([...classAttr(node.className), ['data-placeholder', node.tag]]);
    return [`${pad}<div${attrs}><!-- ${node.tag} placeholder, ${node.geometry.width}×${node.geometry.height} px --></div>${note}`];
  }
  const open = `${pad}<${node.tag}${attrText([...classAttr(node.className), ...node.attrs])}>`;
  const close = `</${node.tag}>`;
  if (VOID_TAGS.has(node.tag)) return [open + note];
  if (node.children.length === 0) return [open + close + note];
  if (isInlineContent(node)) {
    const inner = node.children
      .map((c) => (c.type === 'text' ? escapeText(c.text) : inlineMarkup(c.node, options)))
      .join('');
    return [open + inner + close + note];
  }
  return [
    open + note,
    ...node.children.flatMap((c) => (c.type === 'element' ? nodeLines(c.node, depth + 1, options) : [])),
    pad + close,
  ];
}

/** One element on one line, for use inside inline content. */
function inlineMarkup(node: CaptureNode, options: HtmlOptions): string {
  return nodeLines(node, 0, { ...options, annotate: false })
    .map((line) => line.trim())
    .join('');
}

export function renderHtmlTree(root: CaptureNode, options: HtmlOptions = {}): string {
  return nodeLines(root, 0, options).join('\n');
}

export function renderHtmlBody(capture: Capture): string {
  if (capture.scope === 'element') return capture.parts.map((p) => renderHtmlTree(p.root)).join('\n');
  return capture.parts.map((p) => `<!-- Section: ${commentText(p.name)} -->\n${renderHtmlTree(p.root)}`).join('\n\n');
}

/** The single downloadable .html file: font links, one <style> block, the captured tree. */
export function renderHtmlDocument(capture: Capture): string {
  const title = capture.scope === 'page' ? 'Page' : `${capture.rootTag} component`;
  const links = capture.tokens.fonts.flatMap((f) =>
    f.googleHref ? [`  <link rel="stylesheet" href="${escapeAttr(f.googleHref)}">`] : [],
  );
  const body =
    capture.scope === 'page'
      ? `body {\n  margin: 0;\n  background-color: ${capture.meta.pageBackground};\n}`
      : 'body {\n  margin: 0;\n}';
  const css = styleBlockSafe([body, renderCss(capture.classes)].filter((s) => s !== '').join('\n\n'));
  return [
    '<!DOCTYPE html>',
    '<html lang="en">',
    '<head>',
    '  <meta charset="utf-8">',
    '  <meta name="viewport" content="width=device-width, initial-scale=1">',
    `  <title>${escapeText(title)}</title>`,
    ...links,
    '  <style>',
    css,
    '  </style>',
    '</head>',
    '<body>',
    renderHtmlBody(capture),
    '</body>',
    '</html>',
    '',
  ].join('\n');
}
```

The test expects `'<style>\nbody {'`: the line before `css` is `'  <style>'`, so the joined text contains `  <style>\nbody {\n  margin: 0;\n}\n\n.c1 {`.

`src/lib/codegen/files.ts`:

```ts
import type { Capture } from '../capture/types';

export interface FileNames {
  prompt: string;
  html: string;
  jsx: string;
  cssModule: string;
}

export function fileNames(capture: Capture): FileNames {
  const tag = capture.rootTag.toLowerCase().replace(/[^a-z0-9-]/g, '');
  const base = capture.scope === 'page' ? 'page' : tag === '' ? 'element' : tag;
  return {
    prompt: `${base}-component-prompt.md`,
    html: `${base}-component.html`,
    jsx: 'Component.jsx',
    cssModule: 'Component.module.css',
  };
}
```

- [ ] **Step 5: Run the tests to verify they pass**

Run: `npx vitest run src/lib/codegen`, then `npx vitest run`, then `npx tsc --noEmit`
Expected: all PASS, no type errors.

- [ ] **Step 6: Mutation proof for the output escaping**

Run: `cp src/lib/codegen/escape.ts src/lib/codegen/escape.ts.bak`
Edit `escape.ts`: make `styleBlockSafe` return `css` unchanged and `commentText` return `text` unchanged.
Run: `npx vitest run src/lib/codegen/html.test.ts`
Expected: FAIL in "cannot be broken out of by captured values".
Run: `mv src/lib/codegen/escape.ts.bak src/lib/codegen/escape.ts`, then `npx vitest run src/lib/codegen`
Expected: PASS. Record both runs in the task report.

- [ ] **Step 7: Commit**

```bash
git add src/lib/capture/test-fixtures.ts src/lib/codegen/escape.ts src/lib/codegen/css.ts src/lib/codegen/css.test.ts src/lib/codegen/html.ts src/lib/codegen/html.test.ts src/lib/codegen/files.ts src/lib/codegen/files.test.ts
git commit -m "feat: generate HTML + CSS from a capture, with a single-file download" -m "Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 9: React + CSS modules generator and the compile check

**Files:**
- Create: `src/lib/codegen/jsx.ts`
- Create: `src/lib/codegen/css-module.ts`
- Test: `src/lib/codegen/jsx.test.ts`, `src/lib/codegen/jsx-compile.test.ts`

**Interfaces:**
- Consumes: `renderCss` (Task 8); `VOID_TAGS`, `isInlineContent` (Task 8); `sampleCapture`, `samplePageCapture`, `makeNode`, `el`, `txt` (Tasks 5 and 8).
- Produces:
  - `jsxAttrName(name: string, svg: boolean): string | null` (`class` → `className`, `for` → `htmlFor`, `aria-*` / `data-*` unchanged, SVG names camelCase, `xlink:href` → `xlinkHref`, `xml:space` → `xmlSpace`, `xmlns:xlink` → `xmlnsXlink`, other namespaced names → `null`)
  - `jsxAttrValue(value: string): string`
  - `jsxText(text: string): string` (plain text, or `{"…"}` when it holds `{ } < > &` or starts/ends with a space)
  - `componentName(name: string, taken: Set<string>): string` (PascalCase, unique, never `Page` or `Component`)
  - `jsxTree(root: CaptureNode, depth?: number): string`
  - `renderJsx(capture: Capture): string` (element: `export default function Component()`; page: `export function <Section>()` per part plus `export default function Page()`; one `import styles from './Component.module.css';`)
  - `renderCssModule(capture: Capture): string` (Google font `@import` lines in a comment at the top, then `renderCss`)

- [ ] **Step 1: Write the failing tests**

`src/lib/codegen/jsx.test.ts`:

```ts
import { describe, expect, it } from 'vitest';
import { el, makeNode, sampleCapture, samplePageCapture, txt } from '../capture/test-fixtures';
import { renderCssModule } from './css-module';
import { componentName, jsxAttrName, jsxAttrValue, jsxText, jsxTree, renderJsx } from './jsx';

describe('JSX conversion rules', () => {
  it('maps HTML and SVG attribute names', () => {
    expect(jsxAttrName('class', false)).toBe('className');
    expect(jsxAttrName('for', false)).toBe('htmlFor');
    expect(jsxAttrName('aria-label', false)).toBe('aria-label');
    expect(jsxAttrName('href', false)).toBe('href');
    expect(jsxAttrName('stroke-width', true)).toBe('strokeWidth');
    expect(jsxAttrName('fill-rule', true)).toBe('fillRule');
    expect(jsxAttrName('viewBox', true)).toBe('viewBox');
    expect(jsxAttrName('data-name', true)).toBe('data-name');
    expect(jsxAttrName('xlink:href', true)).toBe('xlinkHref');
    expect(jsxAttrName('xml:space', true)).toBe('xmlSpace');
    expect(jsxAttrName('inkscape:label', true)).toBeNull();
  });

  it('escapes text and attribute values that JSX would misread', () => {
    expect(jsxText('Buy now')).toBe('Buy now');
    expect(jsxText('Use {props}')).toBe('{"Use {props}"}');
    expect(jsxText('a < b')).toBe('{"a < b"}');
    expect(jsxText('Hi ')).toBe('{"Hi "}');
    expect(jsxText(' ')).toBe('{" "}');
    expect(jsxAttrValue('Preview')).toBe('"Preview"');
    expect(jsxAttrValue('https://example.com/?a=1&b=2')).toBe('{"https://example.com/?a=1&b=2"}');
    expect(jsxAttrValue('Say "hi"')).toBe('{"Say \\"hi\\""}');
  });

  it('names components in PascalCase, uniquely', () => {
    const taken = new Set<string>();
    expect(componentName('Hero: Big idea', taken)).toBe('HeroBigIdea');
    expect(componentName('header', taken)).toBe('Header');
    expect(componentName('Header', taken)).toBe('Header2');
    expect(componentName('3 plans', taken)).toBe('Section3Plans');
    expect(componentName('Page', taken)).toBe('PageSection');
    expect(componentName('★', taken)).toBe('Section');
  });

  it('keeps inline content on one line', () => {
    const p = makeNode({
      tag: 'p',
      className: 'c1',
      children: [txt('Hi '), el(makeNode({ tag: 'b', inline: true, children: [txt('there')] })), txt(' now')],
    });
    expect(jsxTree(p)).toBe('<p className={styles.c1}>{"Hi "}<b>there</b>{" now"}</p>');
  });
});

describe('renderJsx', () => {
  it('writes one Component for an element capture', () => {
    expect(renderJsx(sampleCapture())).toBe(
      [
        "import styles from './Component.module.css';",
        '',
        'export default function Component() {',
        '  return (',
        '    <div className={styles.c1}>',
        '      <h3 className={styles.c2}>Starter plan</h3>',
        '      <p className={styles.c3}>{"Use {props} & <tags>"}</p>',
        '      <ul className={styles.c4}>',
        '        <li className={styles.c5}>One</li>',
        '        <li className={styles.c5}>Two</li>',
        '      </ul>',
        '      <svg className={styles.c6} viewBox="0 0 24 24" strokeWidth="2">',
        '        <path d="M4 12h16" strokeLinecap="round" />',
        '      </svg>',
        '      <img className={styles.c7} alt="Preview" src="https://example.com/a.png" />',
        '      <div className={styles.c8} data-placeholder="canvas">{/* canvas placeholder, 300×150 px */}</div>',
        '      <a className={styles.c9} href="https://example.com/buy">Buy</a>',
        '    </div>',
        '  );',
        '}',
        '',
      ].join('\n'),
    );
  });

  it('writes one component per section and a Page that renders them in order', () => {
    expect(renderJsx(samplePageCapture())).toBe(
      [
        "import styles from './Component.module.css';",
        '',
        'export function Header() {',
        '  return (',
        '    <header className={styles.c1}>',
        '      <a className={styles.c2} href="https://example.com/">Home</a>',
        '    </header>',
        '  );',
        '}',
        '',
        'export function HeroBigIdea() {',
        '  return (',
        '    <section className={styles.c3}>',
        '      <h1 className={styles.c4}>Hello</h1>',
        '      <a className={styles.c2} href="https://example.com/">Home</a>',
        '    </section>',
        '  );',
        '}',
        '',
        'export default function Page() {',
        '  return (',
        '    <>',
        '      <Header />',
        '      <HeroBigIdea />',
        '    </>',
        '  );',
        '}',
        '',
      ].join('\n'),
    );
  });
});

describe('renderCssModule', () => {
  it('lists Google fonts in a comment at the top, then the rules', () => {
    const css = renderCssModule(sampleCapture());
    expect(
      css.startsWith(
        "/*\n  Google fonts used here. Add these lines to your global CSS:\n  @import url('https://fonts.googleapis.com/css2?family=Inter:wght@400;600&display=swap');\n*/\n\n.c1 {",
      ),
    ).toBe(true);
    expect(css).toContain('.c9:hover {');
    expect(css.endsWith('}\n')).toBe(true);
  });

  it('has no comment when there is no Google font', () => {
    const capture = sampleCapture();
    capture.tokens.fonts = [];
    expect(renderCssModule(capture).startsWith('.c1 {')).toBe(true);
  });
});
```

`src/lib/codegen/jsx-compile.test.ts`:

```ts
// @vitest-environment node
import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { afterAll, describe, expect, it } from 'vitest';
import { sampleCapture, samplePageCapture } from '../capture/test-fixtures';
import { renderCssModule } from './css-module';
import { renderJsx } from './jsx';

// Inside node_modules so "react" resolves to the repo's own @types/react; outside src so `npm run compile` never sees it.
const cacheRoot = resolve('node_modules/.cache/pixel-lens-jsx-check');
mkdirSync(cacheRoot, { recursive: true });
const dirs: string[] = [];
afterAll(() => dirs.forEach((dir) => rmSync(dir, { recursive: true, force: true })));

/** Type-checks generated JSX as a .tsx file with the repo's TypeScript compiler. Returns '' when clean, else tsc's output. */
function typeCheck(jsx: string, css: string): string {
  const dir = mkdtempSync(join(cacheRoot, 'case-'));
  dirs.push(dir);
  writeFileSync(join(dir, 'Component.tsx'), jsx);
  writeFileSync(join(dir, 'Component.module.css'), css);
  writeFileSync(
    join(dir, 'css-modules.d.ts'),
    "declare module '*.module.css' {\n  const classes: Record<string, string>;\n  export default classes;\n}\n",
  );
  writeFileSync(
    join(dir, 'tsconfig.json'),
    JSON.stringify({
      compilerOptions: {
        strict: true,
        jsx: 'react-jsx',
        noEmit: true,
        target: 'ES2022',
        module: 'ESNext',
        moduleResolution: 'Bundler',
        lib: ['ES2022', 'DOM'],
        types: [],
        skipLibCheck: true,
      },
      files: ['Component.tsx', 'css-modules.d.ts'],
    }),
  );
  try {
    execFileSync(process.execPath, [resolve('node_modules/typescript/bin/tsc'), '-p', join(dir, 'tsconfig.json')], {
      encoding: 'utf8',
      stdio: 'pipe',
    });
    return '';
  } catch (error) {
    const e = error as { stdout?: string; stderr?: string };
    return `${e.stdout ?? ''}${e.stderr ?? ''}` || 'tsc failed';
  }
}

describe('generated React code compiles', () => {
  it('element capture', () => {
    const capture = sampleCapture();
    expect(typeCheck(renderJsx(capture), renderCssModule(capture))).toBe('');
  }, 60_000);

  it('whole-page capture', () => {
    const capture = samplePageCapture();
    expect(typeCheck(renderJsx(capture), renderCssModule(capture))).toBe('');
  }, 60_000);

  it('control: the check fails on JSX that does not compile', () => {
    const broken = 'export default function Component() {\n  return <div class="x">{\'a\'</div>;\n}\n';
    expect(typeCheck(broken, '')).not.toBe('');
  }, 60_000);
});
```

(TypeScript 7's package has no in-process `transpileModule`; the test runs the repo's own `tsc` binary in a child process instead. It needs no new dependency and no network.)

- [ ] **Step 2: Run the tests to verify they fail**

Run: `npx vitest run src/lib/codegen/jsx.test.ts src/lib/codegen/jsx-compile.test.ts`
Expected: FAIL, `./jsx` and `./css-module` cannot be resolved.

- [ ] **Step 3: Implement**

`src/lib/codegen/jsx.ts`:

```ts
import type { Capture, CaptureNode, SvgNode } from '../capture/types';
import { isInlineContent, VOID_TAGS } from './html';

const SVG_SPECIAL: Record<string, string> = {
  'xlink:href': 'xlinkHref',
  'xml:space': 'xmlSpace',
  'xmlns:xlink': 'xmlnsXlink',
};

/** The JSX name of an HTML or SVG attribute, or null when JSX has none. */
export function jsxAttrName(name: string, svg: boolean): string | null {
  if (name === 'class') return 'className';
  if (name === 'for') return 'htmlFor';
  if (name.startsWith('aria-') || name.startsWith('data-')) return name;
  if (!svg) return name;
  const special = SVG_SPECIAL[name];
  if (special) return special;
  if (name.includes(':')) return null;
  return name.replace(/-([a-z])/g, (_match: string, letter: string) => letter.toUpperCase());
}

/** A plain string attribute when safe; else a JS string expression (JSX decodes "&" entities in plain strings). */
export function jsxAttrValue(value: string): string {
  return /["&\n]/.test(value) ? `{${JSON.stringify(value)}}` : `"${value}"`;
}

/** Plain JSX text when it has no { } < > & and no space at either end; else a JS string expression. */
export function jsxText(text: string): string {
  return /^[^{}<>&\s](?:[^{}<>&]*[^{}<>&\s])?$/.test(text) ? text : `{${JSON.stringify(text)}}`;
}

export function componentName(name: string, taken: Set<string>): string {
  const words = name.replace(/[^A-Za-z0-9]+/g, ' ').trim().split(' ').filter((w) => w !== '');
  let base = words.map((w) => w.charAt(0).toUpperCase() + w.slice(1)).join('');
  if (base === '') base = 'Section';
  if (/^[0-9]/.test(base)) base = `Section${base}`;
  if (base === 'Page' || base === 'Component') base = `${base}Section`;
  let candidate = base;
  let n = 2;
  while (taken.has(candidate)) candidate = `${base}${n++}`;
  taken.add(candidate);
  return candidate;
}

const classProp = (className: string) => (className ? ` className={styles.${className}}` : '');
const attrsJsx = (attrs: readonly [string, string][], svg: boolean) =>
  attrs
    .flatMap(([n, v]) => {
      const name = jsxAttrName(n, svg);
      return name === null ? [] : [` ${name}=${jsxAttrValue(v)}`];
    })
    .join('');

function svgJsx(node: SvgNode, className: string, depth: number): string[] {
  const pad = '  '.repeat(depth);
  const open = `${pad}<${node.tag}${classProp(className)}${attrsJsx(node.attrs, true)}`;
  if (node.children.length === 0) return [`${open} />`];
  if (node.children.every((c) => typeof c === 'string')) {
    return [`${open}>${node.children.map((c) => (typeof c === 'string' ? jsxText(c) : '')).join('')}</${node.tag}>`];
  }
  return [
    `${open}>`,
    ...node.children.flatMap((c) => (typeof c === 'string' ? [`${pad}  ${jsxText(c)}`] : svgJsx(c, '', depth + 1))),
    `${pad}</${node.tag}>`,
  ];
}

function nodeJsx(node: CaptureNode, depth: number): string[] {
  const pad = '  '.repeat(depth);
  if (node.kind === 'svg' && node.svg) return svgJsx(node.svg, node.className, depth);
  if (node.kind === 'placeholder') {
    return [
      `${pad}<div${classProp(node.className)} data-placeholder="${node.tag}">{/* ${node.tag} placeholder, ${node.geometry.width}×${node.geometry.height} px */}</div>`,
    ];
  }
  const open = `${pad}<${node.tag}${classProp(node.className)}${attrsJsx(node.attrs, false)}`;
  if (VOID_TAGS.has(node.tag) || node.children.length === 0) return [`${open} />`];
  if (isInlineContent(node)) {
    const inner = node.children
      .map((c) => (c.type === 'text' ? jsxText(c.text) : nodeJsx(c.node, 0).map((l) => l.trim()).join('')))
      .join('');
    return [`${open}>${inner}</${node.tag}>`];
  }
  return [
    `${open}>`,
    ...node.children.flatMap((c) => (c.type === 'element' ? nodeJsx(c.node, depth + 1) : [])),
    `${pad}</${node.tag}>`,
  ];
}

export function jsxTree(root: CaptureNode, depth = 0): string {
  return nodeJsx(root, depth).join('\n');
}

const IMPORT = "import styles from './Component.module.css';";
const body = (root: CaptureNode) => ['  return (', jsxTree(root, 2), '  );'];

export function renderJsx(capture: Capture): string {
  if (capture.scope === 'element') {
    const root = capture.parts[0]?.root;
    return [IMPORT, '', 'export default function Component() {', ...(root ? body(root) : ['  return null;']), '}', ''].join('\n');
  }
  const taken = new Set<string>();
  const names = capture.parts.map((p) => componentName(p.name, taken));
  const sections = capture.parts.flatMap((p, i) => [`export function ${names[i] ?? 'Section'}() {`, ...body(p.root), '}', '']);
  return [
    IMPORT,
    '',
    ...sections,
    'export default function Page() {',
    '  return (',
    '    <>',
    ...names.map((n) => `      <${n} />`),
    '    </>',
    '  );',
    '}',
    '',
  ].join('\n');
}
```

`src/lib/codegen/css-module.ts`:

```ts
import type { Capture } from '../capture/types';
import { renderCss } from './css';

export function renderCssModule(capture: Capture): string {
  const fonts = capture.tokens.fonts.filter((f) => f.googleHref !== null);
  const header =
    fonts.length === 0
      ? ''
      : [
          '/*',
          '  Google fonts used here. Add these lines to your global CSS:',
          ...fonts.map((f) => `  @import url('${f.googleHref}');`),
          '*/',
          '',
          '',
        ].join('\n');
  return `${header}${renderCss(capture.classes)}\n`;
}
```

- [ ] **Step 4: Run the tests to verify they pass**

Run: `npx vitest run src/lib/codegen`, then `npx vitest run`, then `npx tsc --noEmit`
Expected: all PASS (the compile check takes a few seconds), no type errors. `git status` shows nothing under `node_modules/.cache` (ignored with `node_modules`).

- [ ] **Step 5: Commit**

```bash
git add src/lib/codegen/jsx.ts src/lib/codegen/jsx.test.ts src/lib/codegen/jsx-compile.test.ts src/lib/codegen/css-module.ts
git commit -m "feat: generate React + CSS modules from a capture and check that it compiles" -m "Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 10: Prompt renderer for three targets (element and whole page)

**Files:**
- Create: `src/lib/prompt/targets.ts`
- Create: `src/lib/prompt/blocks.ts`
- Create: `src/lib/prompt/render.ts`
- Test: `src/lib/prompt/targets.test.ts`, `src/lib/prompt/render.test.ts`

**Interfaces:**
- Consumes: `walkNodes` (Task 5); `classRules`, `stateRules` (Task 8); `renderHtmlTree`, `svgMarkup` (Task 8); `Capture`, `CaptureNode`, `CapturePart`, `DesignTokens`, `FontToken`, `StyleClass`, `SvgNode` (Task 1); fixtures (Task 8).
- Produces:
  - `type PromptTarget = 'html-css' | 'react-tailwind' | 'react-css-modules'`, `PROMPT_TARGETS`, `PROMPT_TARGET_LABELS: Record<PromptTarget, string>` (`HTML + CSS`, `React + Tailwind`, `React + CSS modules`), `isPromptTarget(v: unknown): v is PromptTarget`
  - `formatNumber(n: number): string` (`en-US` grouping), `formatSize(w: number, h: number): string` (`1,280 × 480 px`)
  - `fence(content: string, lang: string): string` (a fence longer than any backtick run inside)
  - `TARGET_RULES`, `goalBlock(capture, target, heading)`, `overviewBlock(capture, heading)`, `pageOverviewBlock(capture, heading)`, `tokensBlock(tokens, heading)`, `fontsBlock(fonts, heading)`, `svgAssets(root)`, `structureBlock(part, heading)`, `stylesBlock(classes, heading)`, `statesBlock(classes, heading)`, `assetsBlock(part, heading)`, `fidelityBlock(capture, heading)`: each returns one markdown block starting with `heading`
  - `renderPrompt(capture: Capture, target: PromptTarget): string` (element: `# Recreate a \`<tag>\` component` then sections 1–9; page: `# Recreate a page`, sections 1–4, one `## N. Section i: Name` per part with Structure / Styles (classes first used there) / States / Assets, then the fidelity section)

- [ ] **Step 1: Write the failing tests**

`src/lib/prompt/targets.test.ts`:

```ts
import { describe, expect, it } from 'vitest';
import { isPromptTarget, PROMPT_TARGET_LABELS, PROMPT_TARGETS } from './targets';

describe('prompt targets', () => {
  it('lists the three targets with labels and validates stored values', () => {
    expect(PROMPT_TARGETS).toEqual(['html-css', 'react-tailwind', 'react-css-modules']);
    expect(PROMPT_TARGETS.map((t) => PROMPT_TARGET_LABELS[t])).toEqual(['HTML + CSS', 'React + Tailwind', 'React + CSS modules']);
    expect(isPromptTarget('react-tailwind')).toBe(true);
    expect(isPromptTarget('vue')).toBe(false);
    expect(isPromptTarget(undefined)).toBe(false);
  });
});
```

`src/lib/prompt/render.test.ts`:

```ts
import { describe, expect, it } from 'vitest';
import { sampleCapture, samplePageCapture } from '../capture/test-fixtures';
import { fence } from './blocks';
import { renderPrompt } from './render';

const headings = (md: string) => md.match(/^## .+$/gm);

describe('element prompt', () => {
  const prompt = renderPrompt(sampleCapture(), 'html-css');

  it('has the nine sections in order', () => {
    expect(headings(prompt)).toEqual([
      '## 1. Goal',
      '## 2. Overview',
      '## 3. Design tokens',
      '## 4. Fonts',
      '## 5. Structure',
      '## 6. Styles',
      '## 7. States',
      '## 8. Assets',
      '## 9. Fidelity checklist and limits',
    ]);
    expect(prompt.startsWith('# Recreate a `<div>` component\n\n## 1. Goal\n\nRecreate this component pixel-perfect in HTML + CSS.')).toBe(true);
    expect(prompt.endsWith('\n')).toBe(true);
  });

  it('gives the overview', () => {
    expect(prompt).toContain('- Root element: `<div>`');
    expect(prompt).toContain('- Root size: 320 × 600 px');
    expect(prompt).toContain('- Viewport width at capture: 1,280 px');
    expect(prompt).toContain('- Elements: 10');
    expect(prompt).toContain('- Page: https://example.com');
  });

  it('lists every colour with HEX, OKLCH and CSS variable', () => {
    for (const color of sampleCapture().tokens.colors) expect(prompt).toContain(`| \`${color.hex}\` | \`${color.oklch}\` |`);
    expect(prompt).toContain('| `#1d4ed8` | `oklch(48.8% 0.217 264.4)` | `--brand` | 3 |');
    expect(prompt).toContain('### Spacing\n\n`4px`, `16px`');
    expect(prompt).toContain('### Radii\n\n`12px`');
  });

  it('lists fonts with source and Google Fonts link', () => {
    expect(prompt).toContain('- **Inter**: weights 400, 600; source: Google Fonts');
    expect(prompt).toContain(
      '`<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Inter:wght@400;600&display=swap">`',
    );
    expect(prompt).toContain('- **Georgia**: weights 400; source: Local (installed on the device)');
  });

  it('shows structure with geometry, styles, states and assets', () => {
    expect(prompt).toContain('<div class="c1"> <!-- 320×600 @ 0,0 -->');
    expect(prompt).toContain('<svg class="c6"><!-- SVG 1, see Assets --></svg> <!-- 24×24 @ 16,136 -->');
    expect(prompt).toContain('.c9::before {\n  content: "→";\n  margin-right: 4px;\n}');
    expect(prompt).toContain('.c9:hover {\n  color: rgb(30, 64, 175);\n}');
    expect(prompt).toContain('### SVG 1');
    expect(prompt).toContain('<path d="M4 12h16" stroke-linecap="round" />');
    expect(prompt).toContain('- https://example.com/a.png: natural 800 × 600 px, shown at 288 × 216 px (`.c7`), alt "Preview"');
    expect(prompt).toContain('- https://example.com/bg.png');
    expect(prompt).toContain('use a placeholder of the same size');
  });

  it('states the fidelity rules and lists blocked stylesheets', () => {
    expect(prompt).toContain('- Match every value exactly. Do not approximate');
    expect(prompt).toContain('viewport width of 1,280 px');
    expect(prompt).toContain('hover and focus states are missing');
    expect(prompt).toContain('  - https://cdn.example.net/theme.css');
  });
});

describe('target rules', () => {
  it('HTML + CSS asks for one HTML and one CSS file with the given class names', () => {
    const p = renderPrompt(sampleCapture(), 'html-css');
    expect(p).toContain('- Write one HTML file and one CSS file.');
    expect(p).toContain('- Use the class names given below (c1, c2, …) exactly as written.');
  });

  it('React + Tailwind asks for exact arbitrary values', () => {
    const p = renderPrompt(sampleCapture(), 'react-tailwind');
    expect(p).toContain('Recreate this component pixel-perfect in React + Tailwind.');
    expect(p).toContain('`p-[13px]`');
    expect(p).toContain('`text-[#1A1A1A]`');
    expect(p).toContain('Never round a value to the nearest Tailwind scale step.');
  });

  it('React + CSS modules asks for one component and one .module.css', () => {
    expect(renderPrompt(sampleCapture(), 'react-css-modules')).toContain(
      '- Write one React function component and one `.module.css` file.',
    );
  });
});

describe('whole-page prompt', () => {
  const prompt = renderPrompt(samplePageCapture(), 'react-css-modules');

  it('has shared sections once and one part per section', () => {
    expect(headings(prompt)).toEqual([
      '## 1. Goal',
      '## 2. Page overview',
      '## 3. Design tokens',
      '## 4. Fonts',
      '## 5. Section 1: Header',
      '## 6. Section 2: Hero: Big idea',
      '## 7. Fidelity checklist and limits',
    ]);
    expect(prompt.startsWith('# Recreate a page\n')).toBe(true);
    expect(prompt).toContain('Recreate this page pixel-perfect in React + CSS modules, section by section.');
    expect(prompt).toContain('Build each section as its own React component');
  });

  it('gives the page overview with the section list', () => {
    expect(prompt).toContain('- Page size: 1,280 × 544 px');
    expect(prompt).toContain('- Page background: #f9fafb');
    expect(prompt).toContain('| 1 | Header | 1,280 × 64 px | 2 |');
    expect(prompt).toContain('| 2 | Hero: Big idea | 1,280 × 480 px | 3 |');
  });

  it('puts each class in the section that uses it first and names reused ones', () => {
    const first = prompt.slice(prompt.indexOf('## 5.'), prompt.indexOf('## 6.'));
    const second = prompt.slice(prompt.indexOf('## 6.'), prompt.indexOf('## 7.'));
    expect(first).toContain('.c2 {');
    expect(first).toContain('.c2:hover {');
    expect(second).toContain('.c3 {');
    expect(second).toContain('.c4 {');
    expect(second).not.toContain('.c2 {');
    expect(second).toContain('Also uses classes defined in earlier sections: `.c2`.');
    expect(prompt).toContain('- Every stylesheet was readable.');
  });
});

describe('fence', () => {
  it('uses a fence longer than any backtick run in the content', () => {
    expect(fence('plain', 'css')).toBe('```css\nplain\n```');
    expect(fence('a ``` b', 'md')).toBe('````md\na ``` b\n````');
  });
});
```

- [ ] **Step 2: Run the tests to verify they fail**

Run: `npx vitest run src/lib/prompt`
Expected: FAIL, `./targets`, `./blocks` and `./render` cannot be resolved.

- [ ] **Step 3: Implement**

`src/lib/prompt/targets.ts`:

```ts
export type PromptTarget = 'html-css' | 'react-tailwind' | 'react-css-modules';

export const PROMPT_TARGETS: readonly PromptTarget[] = ['html-css', 'react-tailwind', 'react-css-modules'];

export const PROMPT_TARGET_LABELS: Record<PromptTarget, string> = {
  'html-css': 'HTML + CSS',
  'react-tailwind': 'React + Tailwind',
  'react-css-modules': 'React + CSS modules',
};

/** Guards values read back from storage. */
export const isPromptTarget = (v: unknown): v is PromptTarget =>
  typeof v === 'string' && (PROMPT_TARGETS as readonly string[]).includes(v);
```

`src/lib/prompt/blocks.ts`:

```ts
import { walkNodes } from '../capture/classes';
import type { Capture, CaptureNode, CapturePart, DesignTokens, FontToken, ImageInfo, StyleClass, SvgNode } from '../capture/types';
import { classRules, stateRules } from '../codegen/css';
import { renderHtmlTree, svgMarkup } from '../codegen/html';
import { PROMPT_TARGET_LABELS, type PromptTarget } from './targets';

export const formatNumber = (n: number): string => n.toLocaleString('en-US');
export const formatSize = (width: number, height: number): string => `${formatNumber(width)} × ${formatNumber(height)} px`;
const cell = (text: string) => text.replace(/\|/g, '\\|');
const list = (values: readonly string[]) => (values.length === 0 ? 'None.' : values.map((v) => `\`${v}\``).join(', '));

/** A fenced code block whose fence is longer than any backtick run inside. */
export function fence(content: string, lang: string): string {
  const runs = Array.from(content.matchAll(/`+/g), (m) => m[0].length + 1);
  const ticks = '`'.repeat(Math.max(3, ...runs));
  return `${ticks}${lang}\n${content}\n${ticks}`;
}

export const TARGET_RULES: Record<PromptTarget, readonly string[]> = {
  'html-css': ['Write one HTML file and one CSS file.', 'Use the class names given below (c1, c2, …) exactly as written.'],
  'react-tailwind': [
    'Write one React function component styled with Tailwind CSS utility classes.',
    'Use exact arbitrary values, for example `p-[13px]` and `text-[#1A1A1A]`. Never round a value to the nearest Tailwind scale step.',
    'The class names below (c1, c2, …) only group the styles. Turn each one into Tailwind utilities on the matching elements.',
  ],
  'react-css-modules': [
    'Write one React function component and one `.module.css` file.',
    'Use the class names given below (c1, c2, …) as the CSS module class names (`className={styles.c1}`).',
  ],
};

const PAGE_RULE: Record<PromptTarget, string> = {
  'html-css': 'Build each section as its own block in the HTML file, in the order given.',
  'react-tailwind': 'Build each section as its own React component, then a `Page` component that renders them in order.',
  'react-css-modules':
    'Build each section as its own React component, then a `Page` component that renders them in order. All sections share one `.module.css` file.',
};

export function goalBlock(capture: Capture, target: PromptTarget, heading: string): string {
  const label = PROMPT_TARGET_LABELS[target];
  const page = capture.scope === 'page';
  const goal = page
    ? `Recreate this page pixel-perfect in ${label}, section by section.`
    : `Recreate this component pixel-perfect in ${label}.`;
  const rules = page ? [...TARGET_RULES[target], PAGE_RULE[target]] : TARGET_RULES[target];
  return [heading, '', goal, '', ...rules.map((r) => `- ${r}`)].join('\n');
}

export function overviewBlock(capture: Capture, heading: string): string {
  const root = capture.parts[0]?.root;
  return [
    heading,
    '',
    `- Root element: \`<${capture.rootTag}>\``,
    `- Root size: ${root ? formatSize(root.geometry.width, root.geometry.height) : 'unknown'}`,
    `- Viewport width at capture: ${formatNumber(capture.meta.viewportWidth)} px`,
    `- Elements: ${formatNumber(capture.count)}`,
    `- Page: ${capture.meta.origin}`,
  ].join('\n');
}

export function pageOverviewBlock(capture: Capture, heading: string): string {
  return [
    heading,
    '',
    `- Viewport width at capture: ${formatNumber(capture.meta.viewportWidth)} px`,
    `- Page size: ${formatSize(capture.meta.pageWidth, capture.meta.pageHeight)}`,
    `- Page background: ${capture.meta.pageBackground}`,
    `- Page: ${capture.meta.origin}`,
    `- Elements: ${formatNumber(capture.count)} in ${capture.parts.length} sections`,
    '',
    '| # | Section | Size | Elements |',
    '| --- | --- | --- | --- |',
    ...capture.parts.map(
      (p, i) => `| ${i + 1} | ${cell(p.name)} | ${formatSize(p.root.geometry.width, p.root.geometry.height)} | ${formatNumber(p.count)} |`,
    ),
  ].join('\n');
}

export function tokensBlock(tokens: DesignTokens, heading: string): string {
  const colors =
    tokens.colors.length === 0
      ? ['None.']
      : [
          '| HEX | OKLCH | CSS variable | Uses |',
          '| --- | --- | --- | --- |',
          ...tokens.colors.map(
            (c) => `| \`${c.hex}\` | \`${c.oklch}\` | ${c.variable ? `\`${c.variable}\`` : '—'} | ${c.uses} |`,
          ),
        ];
  const fonts = tokens.fonts.length === 0 ? ['None.'] : tokens.fonts.map((f) => `- ${f.family}: ${f.weights.join(', ')}`);
  return [
    heading, '', '### Colors', '', ...colors, '', '### Fonts', '', ...fonts, '',
    '### Spacing', '', list(tokens.spacing), '', '### Radii', '', list(tokens.radii), '', '### Shadows', '', list(tokens.shadows),
  ].join('\n');
}

const SOURCE_LABELS: Record<FontToken['source'], string> = {
  google: 'Google Fonts',
  local: 'Local (installed on the device)',
  other: 'Other (self-hosted or a font service)',
};

export function fontsBlock(fonts: readonly FontToken[], heading: string): string {
  if (fonts.length === 0) return [heading, '', 'No text in this capture.'].join('\n');
  return [
    heading,
    '',
    ...fonts.flatMap((f) => [
      `- **${f.family}**: weights ${f.weights.join(', ')}; source: ${SOURCE_LABELS[f.source]}`,
      ...(f.googleHref ? [`  - Google Fonts: \`<link rel="stylesheet" href="${f.googleHref}">\``] : []),
    ]),
  ].join('\n');
}

export function svgAssets(root: CaptureNode): { node: CaptureNode; svg: SvgNode }[] {
  const out: { node: CaptureNode; svg: SvgNode }[] = [];
  walkNodes(root, (node) => {
    if (node.kind === 'svg' && node.svg) out.push({ node, svg: node.svg });
  });
  return out;
}

export function structureBlock(part: CapturePart, heading: string): string {
  const svgs = svgAssets(part.root).map((a) => a.node);
  const html = renderHtmlTree(part.root, {
    annotate: true,
    svgLabel: (node) => `SVG ${svgs.indexOf(node) + 1}, see Assets`,
  });
  return [
    heading,
    '',
    "Each comment gives the element's size and position relative to the root: `<!-- width×height @ x,y -->`.",
    '',
    fence(html, 'html'),
  ].join('\n');
}

export function stylesBlock(classes: readonly StyleClass[], heading: string): string {
  const css = classes.flatMap(classRules).join('\n\n');
  return [heading, '', css === '' ? 'No styles.' : fence(css, 'css')].join('\n');
}

export function statesBlock(classes: readonly StyleClass[], heading: string): string {
  const css = classes.flatMap(stateRules).join('\n\n');
  return [
    heading,
    '',
    css === '' ? 'No hover, focus, focus-visible or active rules apply to these elements in the readable stylesheets.' : fence(css, 'css'),
  ].join('\n');
}

export function assetsBlock(part: CapturePart, heading: string): string {
  const svgs = svgAssets(part.root);
  const images: { node: CaptureNode; image: ImageInfo }[] = [];
  const backgrounds = new Set<string>();
  walkNodes(part.root, (node) => {
    if (node.image) images.push({ node, image: node.image });
    for (const url of node.backgroundUrls) backgrounds.add(url);
  });
  if (svgs.length + images.length + backgrounds.size === 0) return [heading, '', 'No SVGs or images.'].join('\n');
  const lines = [heading, ''];
  svgs.forEach(({ node, svg }, i) => {
    const where = node.className ? `.${node.className}` : node.tag;
    lines.push(
      `### SVG ${i + 1}`,
      '',
      `Inline SVG on \`${where}\`, ${formatSize(node.geometry.width, node.geometry.height)}.`,
      '',
      fence(svgMarkup(svg, node.className), 'svg'),
      '',
    );
  });
  if (images.length > 0) {
    lines.push('### Images', '');
    for (const { node, image } of images) {
      const alt = node.attrs.find(([name]) => name === 'alt')?.[1];
      const where = node.className ? ` (\`.${node.className}\`)` : '';
      lines.push(
        `- ${image.src}: natural ${formatSize(image.naturalWidth, image.naturalHeight)}, shown at ${formatSize(image.width, image.height)}${where}${alt ? `, alt "${alt}"` : ''}`,
      );
    }
    lines.push('');
  }
  if (backgrounds.size > 0) lines.push('### Background images', '', ...Array.from(backgrounds, (url) => `- ${url}`), '');
  lines.push('If an image URL cannot be loaded, use a placeholder of the same size.');
  return lines.join('\n');
}

export function fidelityBlock(capture: Capture, heading: string): string {
  const lines = [
    heading,
    '',
    '- Match every value exactly. Do not approximate, round, or swap in a "close enough" value.',
    `- The capture was taken at a viewport width of ${formatNumber(capture.meta.viewportWidth)} px. Responsive (media query) rules were not captured.`,
    '- Sizes and spacing are computed px values; colours are computed sRGB values.',
    '- JavaScript behaviour (menus, sliders, script-driven animation) was not captured, only HTML structure, CSS and CSS states.',
  ];
  if (capture.blockedSheets.length > 0) {
    lines.push(
      '- These stylesheets could not be read (cross-origin). Their hover and focus states are missing and must be inferred from the design:',
      ...capture.blockedSheets.map((href) => `  - ${href}`),
    );
  } else {
    lines.push('- Every stylesheet was readable.');
  }
  return lines.join('\n');
}
```

`src/lib/prompt/render.ts`:

```ts
import { walkNodes } from '../capture/classes';
import type { Capture } from '../capture/types';
import {
  assetsBlock,
  fidelityBlock,
  fontsBlock,
  formatNumber,
  formatSize,
  goalBlock,
  overviewBlock,
  pageOverviewBlock,
  statesBlock,
  structureBlock,
  stylesBlock,
  tokensBlock,
} from './blocks';
import type { PromptTarget } from './targets';

function elementPrompt(capture: Capture, target: PromptTarget): string {
  const part = capture.parts[0];
  return [
    `# Recreate a \`<${capture.rootTag}>\` component`,
    goalBlock(capture, target, '## 1. Goal'),
    overviewBlock(capture, '## 2. Overview'),
    tokensBlock(capture.tokens, '## 3. Design tokens'),
    fontsBlock(capture.tokens.fonts, '## 4. Fonts'),
    part ? structureBlock(part, '## 5. Structure') : '## 5. Structure\n\nNothing was captured.',
    stylesBlock(capture.classes, '## 6. Styles'),
    statesBlock(capture.classes, '## 7. States'),
    part ? assetsBlock(part, '## 8. Assets') : '## 8. Assets\n\nNo SVGs or images.',
    fidelityBlock(capture, '## 9. Fidelity checklist and limits'),
  ].join('\n\n');
}

function pagePrompt(capture: Capture, target: PromptTarget): string {
  const sections = capture.parts.map((part, i) => {
    const own = capture.classes.filter((c) => c.part === i);
    const used = new Set<string>();
    walkNodes(part.root, (node) => {
      if (node.className) used.add(node.className);
    });
    const reused = Array.from(used).filter((name) => !own.some((c) => c.name === name));
    const intro = [
      `Elements: ${formatNumber(part.count)}. Size: ${formatSize(part.root.geometry.width, part.root.geometry.height)}.`,
      ...(reused.length > 0 ? [`Also uses classes defined in earlier sections: ${reused.map((n) => `\`.${n}\``).join(', ')}.`] : []),
    ].join(' ');
    return [
      `## ${i + 5}. Section ${i + 1}: ${part.name}`,
      intro,
      structureBlock(part, '### Structure'),
      stylesBlock(own, '### Styles'),
      statesBlock(own, '### States'),
      assetsBlock(part, '### Assets'),
    ].join('\n\n');
  });
  return [
    '# Recreate a page',
    goalBlock(capture, target, '## 1. Goal'),
    pageOverviewBlock(capture, '## 2. Page overview'),
    tokensBlock(capture.tokens, '## 3. Design tokens'),
    fontsBlock(capture.tokens.fonts, '## 4. Fonts'),
    ...sections,
    fidelityBlock(capture, `## ${capture.parts.length + 5}. Fidelity checklist and limits`),
  ].join('\n\n');
}

/** The component prompt as markdown. One detail level: the most detailed. */
export function renderPrompt(capture: Capture, target: PromptTarget): string {
  return `${capture.scope === 'page' ? pagePrompt(capture, target) : elementPrompt(capture, target)}\n`;
}
```

- [ ] **Step 4: Run the tests to verify they pass**

Run: `npx vitest run src/lib/prompt`, then `npx vitest run`, then `npx tsc --noEmit`
Expected: all PASS, no type errors.

- [ ] **Step 5: Commit**

```bash
git add src/lib/prompt/targets.ts src/lib/prompt/targets.test.ts src/lib/prompt/blocks.ts src/lib/prompt/render.ts src/lib/prompt/render.test.ts
git commit -m "feat: render the component prompt for three targets, element and whole page" -m "Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 11: useCapture hook and the Copy UI section (scope and status)

**Files:**
- Create: `src/ui/useCapture.ts`
- Create: `src/ui/sections/CopyUISection.tsx`
- Test: `src/ui/useCapture.test.ts`, `src/ui/sections/CopyUISection.test.tsx`

**Interfaces:**
- Consumes: `runCapture`, `CaptureTarget` (Task 7); `Capture` (Task 1); `ELEMENT_LIMIT` (Task 3); `formatNumber` (Task 10); `Section` (`src/ui/Section.tsx`); `isTrusted` (`src/lib/trust.ts`); fixtures `sampleCapture`, `samplePageCapture` (Task 8).
- Produces:
  - `type CaptureScope = 'element' | 'page'`
  - `type CaptureState = { status: 'idle' } | { status: 'working' } | { status: 'done'; capture: Capture } | { status: 'too-large'; count: number } | { status: 'error' }`
  - `useCapture(scope: CaptureScope, selected: Element | null, host: HTMLElement, editVersion: number, pageRequest: number, delayMs?: number): CaptureState` (element scope: captures the selection `delayMs` (default 300) after it or an edit changes; page scope: captures `host.ownerDocument` each time `pageRequest` goes up; a stale result is ignored)
  - `interface CopyUISectionProps { selected: Element | null; host: HTMLElement; editVersion: number; delayMs?: number; defaultOpen?: boolean }`
  - `CopyUISection(props: CopyUISectionProps)`: a `Section` titled "Copy UI" that starts **collapsed** (owner decision 2026-12-13: nothing is captured while it is closed). A header button "Show" / "Hide" (`aria-expanded`) opens it. Open, it has a "Capture scope" group ("Selected element", "Whole page", `aria-pressed`) and one status line (Task 12 adds the actions under it)

- [ ] **Step 1: Write the failing tests**

`src/ui/useCapture.test.ts`:

```ts
import { act, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('../lib/capture/run', () => ({ runCapture: vi.fn() }));

import { runCapture } from '../lib/capture/run';
import { sampleCapture, samplePageCapture } from '../lib/capture/test-fixtures';
import type { CaptureResult } from '../lib/capture/types';
import { useCapture, type CaptureScope } from './useCapture';

function deferred<T>() {
  let resolve!: (value: T) => void;
  let reject!: (error: unknown) => void;
  const promise = new Promise<T>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

type Props = { scope: CaptureScope; selected: Element | null; editVersion: number; pageRequest: number };
let host: HTMLElement;
let a: HTMLElement;
let b: HTMLElement;

const renderCapture = (initial: Props, delayMs = 300) =>
  renderHook((p: Props) => useCapture(p.scope, p.selected, host, p.editVersion, p.pageRequest, delayMs), {
    initialProps: initial,
  });

beforeEach(() => {
  vi.useFakeTimers();
  vi.mocked(runCapture).mockReset();
  document.body.innerHTML = '<div id="host"></div><div id="a"></div><div id="b"></div>';
  host = document.getElementById('host')!;
  a = document.getElementById('a')!;
  b = document.getElementById('b')!;
});

afterEach(() => {
  vi.useRealTimers();
  document.body.innerHTML = '';
});

describe('useCapture', () => {
  it('is idle with no selection', () => {
    const { result } = renderCapture({ scope: 'element', selected: null, editVersion: 0, pageRequest: 0 });
    expect(result.current).toEqual({ status: 'idle' });
    expect(runCapture).not.toHaveBeenCalled();
  });

  it('captures the selection after the delay', async () => {
    const capture = sampleCapture();
    vi.mocked(runCapture).mockResolvedValue({ ok: true, capture });
    const { result } = renderCapture({ scope: 'element', selected: a, editVersion: 0, pageRequest: 0 });
    expect(result.current).toEqual({ status: 'working' });
    await act(() => vi.advanceTimersByTimeAsync(299));
    expect(runCapture).not.toHaveBeenCalled();
    await act(() => vi.advanceTimersByTimeAsync(1));
    expect(runCapture).toHaveBeenCalledWith({ scope: 'element', element: a }, host);
    expect(result.current).toEqual({ status: 'done', capture });
  });

  it('reports a capture over the limit and a failed capture', async () => {
    vi.mocked(runCapture).mockResolvedValueOnce({ ok: false, reason: 'too-large', count: 5001 });
    const { result, rerender } = renderCapture({ scope: 'element', selected: a, editVersion: 0, pageRequest: 0 }, 0);
    await act(() => vi.advanceTimersByTimeAsync(0));
    expect(result.current).toEqual({ status: 'too-large', count: 5001 });
    vi.mocked(runCapture).mockRejectedValueOnce(new Error('boom'));
    rerender({ scope: 'element', selected: b, editVersion: 0, pageRequest: 0 });
    await act(() => vi.advanceTimersByTimeAsync(0));
    expect(result.current).toEqual({ status: 'error' });
  });

  it('ignores a result that arrives after the selection changed', async () => {
    const first = deferred<CaptureResult>();
    const second = deferred<CaptureResult>();
    vi.mocked(runCapture).mockReturnValueOnce(first.promise).mockReturnValueOnce(second.promise);
    const { result, rerender } = renderCapture({ scope: 'element', selected: a, editVersion: 0, pageRequest: 0 }, 0);
    await act(() => vi.advanceTimersByTimeAsync(0));
    rerender({ scope: 'element', selected: b, editVersion: 0, pageRequest: 0 });
    await act(() => vi.advanceTimersByTimeAsync(0));
    const latest = sampleCapture();
    await act(async () => second.resolve({ ok: true, capture: latest }));
    await act(async () => first.resolve({ ok: true, capture: samplePageCapture() }));
    expect(result.current).toEqual({ status: 'done', capture: latest });
  });

  it('captures again after an edit in element scope', async () => {
    vi.mocked(runCapture).mockResolvedValue({ ok: true, capture: sampleCapture() });
    const { rerender } = renderCapture({ scope: 'element', selected: a, editVersion: 0, pageRequest: 0 }, 0);
    await act(() => vi.advanceTimersByTimeAsync(0));
    rerender({ scope: 'element', selected: a, editVersion: 1, pageRequest: 0 });
    await act(() => vi.advanceTimersByTimeAsync(0));
    expect(runCapture).toHaveBeenCalledTimes(2);
  });

  it('in page scope captures the document once per request and ignores selection and edits', async () => {
    vi.mocked(runCapture).mockResolvedValue({ ok: true, capture: samplePageCapture() });
    const { rerender } = renderCapture({ scope: 'page', selected: null, editVersion: 0, pageRequest: 1 });
    await act(() => vi.advanceTimersByTimeAsync(0));
    expect(runCapture).toHaveBeenCalledWith({ scope: 'page', doc: document }, host);
    rerender({ scope: 'page', selected: a, editVersion: 3, pageRequest: 1 });
    await act(() => vi.advanceTimersByTimeAsync(300));
    expect(runCapture).toHaveBeenCalledTimes(1);
    rerender({ scope: 'page', selected: a, editVersion: 3, pageRequest: 2 });
    await act(() => vi.advanceTimersByTimeAsync(0));
    expect(runCapture).toHaveBeenCalledTimes(2);
  });
});
```

`src/ui/sections/CopyUISection.test.tsx`:

```tsx
import { act, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('../../lib/trust', () => ({ isTrusted: vi.fn(() => true) }));
vi.mock('../../lib/capture/run', () => ({ runCapture: vi.fn() }));

import { runCapture } from '../../lib/capture/run';
import { sampleCapture, samplePageCapture } from '../../lib/capture/test-fixtures';
import { isTrusted } from '../../lib/trust';
import { CopyUISection } from './CopyUISection';

let host: HTMLElement;
let card: HTMLElement;

beforeEach(() => {
  vi.mocked(isTrusted).mockReturnValue(true);
  vi.mocked(runCapture).mockReset();
  document.body.innerHTML = '<div id="host"></div><article id="card"></article>';
  host = document.getElementById('host')!;
  card = document.getElementById('card')!;
});

afterEach(() => {
  document.body.innerHTML = '';
});

const scopeButton = (name: string) => screen.getByRole('button', { name });

describe('CopyUISection', () => {
  it('starts collapsed and captures nothing until opened with a trusted click', async () => {
    vi.mocked(runCapture).mockResolvedValue({ ok: true, capture: sampleCapture() });
    render(<CopyUISection selected={card} host={host} editVersion={0} delayMs={0} />);
    const toggle = screen.getByRole('button', { name: 'Show' });
    expect(toggle.getAttribute('aria-expanded')).toBe('false');
    expect(screen.queryByRole('group', { name: 'Capture scope' })).toBeNull();
    await act(async () => {});
    expect(runCapture).not.toHaveBeenCalled();
    vi.mocked(isTrusted).mockReturnValueOnce(false);
    fireEvent.click(toggle);
    expect(screen.queryByRole('group', { name: 'Capture scope' })).toBeNull();
    fireEvent.click(toggle);
    expect(screen.getByRole('button', { name: 'Hide' }).getAttribute('aria-expanded')).toBe('true');
    expect(await screen.findByText('10 elements')).toBeTruthy();
  });

  it('stops capturing when closed again', async () => {
    vi.mocked(runCapture).mockResolvedValue({ ok: true, capture: sampleCapture() });
    const { rerender } = render(<CopyUISection selected={card} host={host} editVersion={0} delayMs={0} defaultOpen />);
    expect(await screen.findByText('10 elements')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Hide' }));
    vi.mocked(runCapture).mockClear();
    rerender(<CopyUISection selected={card} host={host} editVersion={1} delayMs={0} />);
    await act(async () => {});
    expect(runCapture).not.toHaveBeenCalled();
  });

  it('shows a hint until something is selected', () => {
    render(<CopyUISection selected={null} host={host} editVersion={0} delayMs={0} defaultOpen />);
    expect(screen.getByRole('heading', { name: 'Copy UI' })).toBeTruthy();
    expect(scopeButton('Selected element').getAttribute('aria-pressed')).toBe('true');
    expect(scopeButton('Whole page').getAttribute('aria-pressed')).toBe('false');
    expect(screen.getByText('Select an element (↑ / ↓ moves to the parent or child), or capture the whole page.')).toBeTruthy();
  });

  it('shows the element count of the selected element', async () => {
    vi.mocked(runCapture).mockResolvedValue({ ok: true, capture: sampleCapture() });
    render(<CopyUISection selected={card} host={host} editVersion={0} delayMs={0} defaultOpen />);
    expect(screen.getByText('Capturing…')).toBeTruthy();
    expect(await screen.findByText('10 elements')).toBeTruthy();
  });

  it('warns when the element is over the limit', async () => {
    vi.mocked(runCapture).mockResolvedValue({ ok: false, reason: 'too-large', count: 5001 });
    render(<CopyUISection selected={card} host={host} editVersion={0} delayMs={0} defaultOpen />);
    expect((await screen.findByRole('alert')).textContent).toBe(
      'Over 5,000 elements. Select a smaller part (↓ moves to a child).',
    );
  });

  it('says when the capture failed', async () => {
    vi.mocked(runCapture).mockRejectedValue(new Error('boom'));
    render(<CopyUISection selected={card} host={host} editVersion={0} delayMs={0} defaultOpen />);
    expect(await screen.findByText('Could not capture this page.')).toBeTruthy();
  });

  it('captures the whole page on a trusted click and shows elements and sections', async () => {
    vi.mocked(runCapture).mockResolvedValue({ ok: true, capture: samplePageCapture() });
    render(<CopyUISection selected={null} host={host} editVersion={0} delayMs={0} defaultOpen />);
    fireEvent.click(scopeButton('Whole page'));
    expect(scopeButton('Whole page').getAttribute('aria-pressed')).toBe('true');
    expect(await screen.findByText('5 elements · 2 sections')).toBeTruthy();
    expect(runCapture).toHaveBeenCalledWith({ scope: 'page', doc: document }, host);
  });

  it('ignores untrusted clicks', async () => {
    vi.mocked(isTrusted).mockReturnValue(false);
    render(<CopyUISection selected={null} host={host} editVersion={0} delayMs={0} defaultOpen />);
    fireEvent.click(scopeButton('Whole page'));
    await act(async () => {});
    expect(scopeButton('Whole page').getAttribute('aria-pressed')).toBe('false');
    expect(runCapture).not.toHaveBeenCalled();
  });

  it('goes back to the selected element', async () => {
    vi.mocked(runCapture).mockImplementation(async (target) =>
      ({ ok: true, capture: target.scope === 'page' ? samplePageCapture() : sampleCapture() }),
    );
    render(<CopyUISection selected={card} host={host} editVersion={0} delayMs={0} defaultOpen />);
    fireEvent.click(scopeButton('Whole page'));
    expect(await screen.findByText('5 elements · 2 sections')).toBeTruthy();
    fireEvent.click(scopeButton('Selected element'));
    expect(await screen.findByText('10 elements')).toBeTruthy();
  });
});
```

- [ ] **Step 2: Run the tests to verify they fail**

Run: `npx vitest run src/ui/useCapture.test.ts src/ui/sections/CopyUISection.test.tsx`
Expected: FAIL, `./useCapture` and `./CopyUISection` cannot be resolved.

- [ ] **Step 3: Implement**

`src/ui/useCapture.ts`:

```ts
import { useEffect, useState } from 'react';
import { runCapture, type CaptureTarget } from '../lib/capture/run';
import type { Capture } from '../lib/capture/types';

export type CaptureScope = 'element' | 'page';

export type CaptureState =
  | { status: 'idle' }
  | { status: 'working' }
  | { status: 'done'; capture: Capture }
  | { status: 'too-large'; count: number }
  | { status: 'error' };

/**
 * Element scope: captures the selection a short delay after it (or an edit) changes, so moving
 * through the tree with ↑ / ↓ does not capture every step. Page scope: captures the document each
 * time pageRequest goes up. A result that arrives after the inputs changed is dropped.
 */
export function useCapture(
  scope: CaptureScope,
  selected: Element | null,
  host: HTMLElement,
  editVersion: number,
  pageRequest: number,
  delayMs = 300,
): CaptureState {
  const [state, setState] = useState<CaptureState>({ status: 'idle' });
  // Only the inputs of the current scope can start a capture.
  const element = scope === 'element' ? selected : null;
  const version = scope === 'element' ? editVersion : 0;
  const request = scope === 'page' ? pageRequest : 0;

  useEffect(() => {
    let target: CaptureTarget | null = null;
    if (scope === 'element' && element) target = { scope: 'element', element };
    if (scope === 'page' && request > 0) target = { scope: 'page', doc: host.ownerDocument };
    if (!target) {
      setState({ status: 'idle' });
      return;
    }
    const chosen = target;
    let live = true;
    setState({ status: 'working' });
    const timer = setTimeout(
      () => {
        runCapture(chosen, host).then(
          (result) => {
            if (!live) return;
            setState(result.ok ? { status: 'done', capture: result.capture } : { status: 'too-large', count: result.count });
          },
          () => {
            if (live) setState({ status: 'error' });
          },
        );
      },
      scope === 'element' ? delayMs : 0,
    );
    return () => {
      live = false;
      clearTimeout(timer);
    };
  }, [scope, element, version, request, host, delayMs]);

  return state;
}
```

`src/ui/sections/CopyUISection.tsx`:

```tsx
import { useState, type MouseEvent, type ReactNode } from 'react';
import { ELEMENT_LIMIT } from '../../lib/capture/walk';
import { formatNumber } from '../../lib/prompt/blocks';
import { isTrusted } from '../../lib/trust';
import { Section } from '../Section';
import { useCapture, type CaptureScope, type CaptureState } from '../useCapture';

export interface CopyUISectionProps {
  selected: Element | null;
  host: HTMLElement;
  editVersion: number;
  /** Delay before an element capture, in ms. Tests pass 0. */
  delayMs?: number;
  /** Starts open. The panel leaves it closed, so nothing is captured until the user opens it. */
  defaultOpen?: boolean;
}

const counted = (n: number, one: string, many: string) => `${formatNumber(n)} ${n === 1 ? one : many}`;

function statusLine(state: CaptureState): ReactNode {
  const muted = 'text-[11px] text-neutral-500 dark:text-neutral-400';
  switch (state.status) {
    case 'idle':
      return <p className={muted}>Select an element (↑ / ↓ moves to the parent or child), or capture the whole page.</p>;
    case 'working':
      return <p className={muted}>Capturing…</p>;
    case 'error':
      return <p className="text-[11px] text-red-600 dark:text-red-400">Could not capture this page.</p>;
    case 'too-large':
      return (
        <p role="alert" className="text-[11px] text-amber-700 dark:text-amber-400">
          {`Over ${formatNumber(ELEMENT_LIMIT)} elements. Select a smaller part (↓ moves to a child).`}
        </p>
      );
    case 'done': {
      const { capture } = state;
      const elements = counted(capture.count, 'element', 'elements');
      const text = capture.scope === 'page' ? `${elements} · ${counted(capture.parts.length, 'section', 'sections')}` : elements;
      return <p className="text-[11px] text-neutral-700 dark:text-neutral-300">{text}</p>;
    }
  }
}

function ScopeButton({ pressed, onClick, children }: { pressed: boolean; onClick: (e: MouseEvent) => void; children: ReactNode }) {
  return (
    <button
      type="button"
      aria-pressed={pressed}
      onClick={onClick}
      className={`flex-1 rounded px-2 py-1 text-[11px] font-medium ${
        pressed
          ? 'bg-white text-neutral-900 shadow-sm dark:bg-neutral-700 dark:text-neutral-100'
          : 'text-neutral-500 hover:text-neutral-800 dark:text-neutral-400 dark:hover:text-neutral-200'
      }`}
    >
      {children}
    </button>
  );
}

export function CopyUISection({ selected, host, editVersion, delayMs, defaultOpen = false }: CopyUISectionProps) {
  const [open, setOpen] = useState(defaultOpen);
  const [scope, setScope] = useState<CaptureScope>('element');
  const [pageRequest, setPageRequest] = useState(0);
  // Closed: no selection and no page request reach the hook, so nothing is captured.
  const state = useCapture(scope, open ? selected : null, host, editVersion, open ? pageRequest : 0, delayMs);

  const toggle = (e: MouseEvent) => {
    if (isTrusted(e.nativeEvent)) setOpen((v) => !v);
  };
  const toggleButton = (
    <button
      type="button"
      aria-expanded={open}
      onClick={toggle}
      className="rounded px-1.5 py-0.5 text-[11px] font-medium text-sky-600 hover:bg-neutral-100 dark:text-sky-400 dark:hover:bg-neutral-800"
    >
      {open ? 'Hide' : 'Show'}
    </button>
  );

  const chooseElement = (e: MouseEvent) => {
    if (isTrusted(e.nativeEvent)) setScope('element');
  };
  // Each click on Whole page captures the page again (it may have changed).
  const choosePage = (e: MouseEvent) => {
    if (!isTrusted(e.nativeEvent)) return;
    setScope('page');
    setPageRequest((n) => n + 1);
  };

  return (
    <Section title="Copy UI" action={toggleButton}>
      {open && (
      <>
      <div role="group" aria-label="Capture scope" className="mb-2 flex gap-1 rounded-md bg-neutral-100 p-0.5 dark:bg-neutral-800">
        <ScopeButton pressed={scope === 'element'} onClick={chooseElement}>
          Selected element
        </ScopeButton>
        <ScopeButton pressed={scope === 'page'} onClick={choosePage}>
          Whole page
        </ScopeButton>
      </div>
      {statusLine(state)}
      </>
      )}
    </Section>
  );
}
```

- [ ] **Step 4: Run the tests to verify they pass**

Run: `npx vitest run src/ui`, then `npx vitest run`, then `npx tsc --noEmit`
Expected: all PASS, no type errors.

- [ ] **Step 5: Mutation proof for the trust check**

Run: `cp src/ui/sections/CopyUISection.tsx src/ui/sections/CopyUISection.tsx.bak`
Edit `choosePage`: delete the line `if (!isTrusted(e.nativeEvent)) return;`.
Run: `npx vitest run src/ui/sections/CopyUISection.test.tsx`
Expected: FAIL in "ignores untrusted clicks".
Run: `mv src/ui/sections/CopyUISection.tsx.bak src/ui/sections/CopyUISection.tsx`, then `npx vitest run src/ui`
Expected: PASS. Record both runs in the task report.

- [ ] **Step 6: Commit**

```bash
git add src/ui/useCapture.ts src/ui/useCapture.test.ts src/ui/sections/CopyUISection.tsx src/ui/sections/CopyUISection.test.tsx
git commit -m "feat: Copy UI section with element and whole-page capture status" -m "Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 12: Prompt and Code tabs: dropdowns, copy, download and saved choices

**Files:**
- Create: `src/lib/codegen/formats.ts`
- Create: `src/lib/codegen/outputs.ts`
- Create: `src/lib/download.ts`
- Modify: `src/lib/theme.ts`
- Create: `src/ui/sections/CopyActions.tsx`
- Modify: `src/ui/sections/CopyUISection.tsx`
- Modify: `src/ui/sections/CopyUISection.test.tsx` (mock `../../lib/theme`)
- Test: `src/lib/codegen/outputs.test.ts`, `src/lib/download.test.ts`, `src/ui/sections/CopyActions.test.tsx`

**Interfaces:**
- Consumes: `renderPrompt`, `PromptTarget`, `PROMPT_TARGETS`, `PROMPT_TARGET_LABELS`, `isPromptTarget`, `formatNumber` (Task 10); `renderHtmlBody`, `renderHtmlDocument`, `renderCss`, `fileNames` (Task 8); `renderJsx`, `renderCssModule` (Task 9); `copyText` (`src/lib/clipboard.ts`); `isTrusted`; `Capture`.
- Produces:
  - `type CodeFormat = 'html-css' | 'react-css-modules'`, `CODE_FORMATS`, `CODE_FORMAT_LABELS: Record<CodeFormat, string>` (`HTML + CSS`, `React + CSS modules`), `isCodeFormat(v: unknown): v is CodeFormat`
  - `interface OutputAction { label: string; kind: 'copy' | 'download'; what: string; mime: string; filename: (capture: Capture) => string; text: (capture: Capture) => string }`
  - `promptActions(target: PromptTarget): OutputAction[]` ("Copy prompt", "Download .md")
  - `codeActions(format: CodeFormat): OutputAction[]` (HTML + CSS: "Copy HTML", "Copy CSS", "Download .html"; React + CSS modules: "Copy JSX", "Copy CSS module", "Download .jsx", "Download .module.css")
  - `confirmation(action: OutputAction, capture: Capture, text: string): string` (`Copied prompt · 4,321 characters`, `Downloaded div-component.html · 2,048 characters`)
  - `downloadText(filename: string, text: string, mime: string, container?: Node): void` (Blob + object URL, a hidden `<a download>` inside `container`, URL revoked after 1000 ms)
  - `promptTargetItem` (`local:pixelLens.promptTarget`, fallback `html-css`) and `codeFormatItem` (`local:pixelLens.codeFormat`, fallback `html-css`) in `src/lib/theme.ts`
  - `CopyActions({ capture }: { capture: Capture | null })`: Prompt / Code tabs, "Prompt target" and "Code format" dropdowns (saved), prompt size line, action buttons (disabled without a capture), a status line shown for 2500 ms

- [ ] **Step 1: Write the failing tests**

`src/lib/codegen/outputs.test.ts`:

```ts
import { describe, expect, it } from 'vitest';
import { sampleCapture, samplePageCapture } from '../capture/test-fixtures';
import { renderPrompt } from '../prompt/render';
import { renderCss } from './css';
import { renderCssModule } from './css-module';
import { CODE_FORMAT_LABELS, CODE_FORMATS, isCodeFormat } from './formats';
import { renderHtmlBody, renderHtmlDocument } from './html';
import { renderJsx } from './jsx';
import { codeActions, confirmation, promptActions } from './outputs';

const card = sampleCapture();

describe('code formats', () => {
  it('lists two formats and validates stored values', () => {
    expect(CODE_FORMATS.map((f) => CODE_FORMAT_LABELS[f])).toEqual(['HTML + CSS', 'React + CSS modules']);
    expect(isCodeFormat('react-css-modules')).toBe(true);
    expect(isCodeFormat('react-tailwind')).toBe(false);
  });
});

describe('output actions', () => {
  it('prompt: copy and download the prompt for the chosen target', () => {
    const [copy, download] = promptActions('react-tailwind');
    expect([copy?.label, download?.label]).toEqual(['Copy prompt', 'Download .md']);
    expect(copy?.text(card)).toBe(renderPrompt(card, 'react-tailwind'));
    expect(download?.filename(card)).toBe('div-component-prompt.md');
    expect(download?.mime).toBe('text/markdown');
    expect(download?.filename(samplePageCapture())).toBe('page-component-prompt.md');
  });

  it('HTML + CSS: copy HTML, copy CSS, download one .html file', () => {
    const actions = codeActions('html-css');
    expect(actions.map((a) => [a.label, a.kind])).toEqual([
      ['Copy HTML', 'copy'],
      ['Copy CSS', 'copy'],
      ['Download .html', 'download'],
    ]);
    expect(actions[0]?.text(card)).toBe(`${renderHtmlBody(card)}\n`);
    expect(actions[1]?.text(card)).toBe(`${renderCss(card.classes)}\n`);
    expect(actions[2]?.text(card)).toBe(renderHtmlDocument(card));
    expect(actions[2]?.filename(card)).toBe('div-component.html');
  });

  it('React + CSS modules: copy and download each file', () => {
    const actions = codeActions('react-css-modules');
    expect(actions.map((a) => a.label)).toEqual(['Copy JSX', 'Copy CSS module', 'Download .jsx', 'Download .module.css']);
    expect(actions[0]?.text(card)).toBe(renderJsx(card));
    expect(actions[1]?.text(card)).toBe(renderCssModule(card));
    expect(actions[2]?.filename(card)).toBe('Component.jsx');
    expect(actions[3]?.filename(card)).toBe('Component.module.css');
    expect(actions[3]?.mime).toBe('text/css');
  });

  it('confirmation names what was copied or the file, with the character count', () => {
    const [copy, download] = promptActions('html-css');
    expect(confirmation(copy!, card, 'x'.repeat(4321))).toBe('Copied prompt · 4,321 characters');
    expect(confirmation(download!, card, 'x')).toBe('Downloaded div-component-prompt.md · 1 character');
  });
});
```

`src/lib/download.test.ts`:

```ts
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { downloadText } from './download';

const original = { create: URL.createObjectURL, revoke: URL.revokeObjectURL };
const create = vi.fn((_blob: Blob) => 'blob:pixel-lens/1');
const revoke = vi.fn((_url: string) => {});
let clicked: { href: string; download: string; connected: boolean; inside: boolean }[];
let container: HTMLElement;

beforeEach(() => {
  vi.useFakeTimers();
  create.mockClear();
  revoke.mockClear();
  Object.assign(URL, { createObjectURL: create, revokeObjectURL: revoke });
  document.body.innerHTML = '<div id="panel"></div>';
  container = document.getElementById('panel')!;
  clicked = [];
  vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (this: HTMLAnchorElement) {
    clicked.push({
      href: this.getAttribute('href') ?? '',
      download: this.download,
      connected: this.isConnected,
      inside: container.contains(this),
    });
  });
});

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
  Object.assign(URL, { createObjectURL: original.create, revokeObjectURL: original.revoke });
  document.body.innerHTML = '';
});

describe('downloadText', () => {
  it('saves the text through a Blob URL without any network request', async () => {
    downloadText('div-component.html', '<p>Hi</p>', 'text/html', container);
    expect(clicked).toEqual([{ href: 'blob:pixel-lens/1', download: 'div-component.html', connected: true, inside: true }]);
    const blob = create.mock.calls[0]?.[0];
    expect(blob?.type).toBe('text/html;charset=utf-8');
    expect(await blob?.text()).toBe('<p>Hi</p>');
    expect(container.children).toHaveLength(0);
  });

  it('frees the Blob URL a second later', () => {
    downloadText('a.md', 'x', 'text/markdown', container);
    vi.advanceTimersByTime(999);
    expect(revoke).not.toHaveBeenCalled();
    vi.advanceTimersByTime(1);
    expect(revoke).toHaveBeenCalledWith('blob:pixel-lens/1');
  });
});
```

`src/ui/sections/CopyActions.test.tsx`:

```tsx
import { act, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const prefs = vi.hoisted(() => ({ target: 'html-css' as unknown, format: 'html-css' as unknown, saved: [] as string[], fail: false }));
const stored = <T,>(value: () => T) => (prefs.fail ? Promise.reject(new Error('Extension context invalidated.')) : Promise.resolve(value()));
vi.mock('../../lib/theme', () => ({
  promptTargetItem: { getValue: () => stored(() => prefs.target), setValue: (v: string) => stored(() => void prefs.saved.push(v)) },
  codeFormatItem: { getValue: () => stored(() => prefs.format), setValue: (v: string) => stored(() => void prefs.saved.push(v)) },
}));
vi.mock('../../lib/trust', () => ({ isTrusted: vi.fn(() => true) }));
vi.mock('../../lib/clipboard', () => ({ copyText: vi.fn(async () => true) }));
vi.mock('../../lib/download', () => ({ downloadText: vi.fn() }));

import { sampleCapture } from '../../lib/capture/test-fixtures';
import { copyText } from '../../lib/clipboard';
import { renderJsx } from '../../lib/codegen/jsx';
import { renderHtmlDocument } from '../../lib/codegen/html';
import { downloadText } from '../../lib/download';
import { renderPrompt } from '../../lib/prompt/render';
import { isTrusted } from '../../lib/trust';
import { CopyActions } from './CopyActions';

const card = sampleCapture();
const button = (name: string) => screen.getByRole('button', { name });

beforeEach(() => {
  vi.mocked(isTrusted).mockReturnValue(true);
  vi.mocked(copyText).mockClear();
  vi.mocked(copyText).mockResolvedValue(true);
  vi.mocked(downloadText).mockClear();
  prefs.target = 'html-css';
  prefs.format = 'html-css';
  prefs.saved = [];
  prefs.fail = false;
});

afterEach(() => {
  vi.useRealTimers();
});

describe('CopyActions', () => {
  it('disables every action until there is a capture', () => {
    render(<CopyActions capture={null} />);
    expect((button('Copy prompt') as HTMLButtonElement).disabled).toBe(true);
    expect((button('Download .md') as HTMLButtonElement).disabled).toBe(true);
    expect(screen.queryByText(/^Prompt size/)).toBeNull();
  });

  it('copies the prompt for the saved target and confirms with its size', async () => {
    prefs.target = 'react-tailwind';
    render(<CopyActions capture={card} />);
    const select = screen.getByRole('combobox', { name: 'Prompt target' }) as HTMLSelectElement;
    await act(async () => {});
    expect(select.value).toBe('react-tailwind');
    const prompt = renderPrompt(card, 'react-tailwind');
    expect(screen.getByText(`Prompt size: ${prompt.length.toLocaleString('en-US')} characters`)).toBeTruthy();
    await act(async () => {
      fireEvent.click(button('Copy prompt'));
    });
    expect(copyText).toHaveBeenCalledWith(prompt);
    expect(screen.getByRole('status').textContent).toBe(`Copied prompt · ${prompt.length.toLocaleString('en-US')} characters`);
  });

  it('ignores a stored target that is not valid', async () => {
    prefs.target = 'vue';
    render(<CopyActions capture={card} />);
    await act(async () => {});
    expect((screen.getByRole('combobox', { name: 'Prompt target' }) as HTMLSelectElement).value).toBe('html-css');
  });

  it('saves a new target and keeps working when storage fails', async () => {
    render(<CopyActions capture={card} />);
    fireEvent.change(screen.getByRole('combobox', { name: 'Prompt target' }), { target: { value: 'react-css-modules' } });
    await act(async () => {});
    expect(prefs.saved).toEqual(['react-css-modules']);
    prefs.fail = true;
    fireEvent.change(screen.getByRole('combobox', { name: 'Prompt target' }), { target: { value: 'html-css' } });
    await act(async () => {});
    expect((screen.getByRole('combobox', { name: 'Prompt target' }) as HTMLSelectElement).value).toBe('html-css');
  });

  it('downloads the .md file from the Prompt tab', async () => {
    render(<CopyActions capture={card} />);
    await act(async () => {
      fireEvent.click(button('Download .md'));
    });
    const call = vi.mocked(downloadText).mock.calls[0];
    expect(call?.slice(0, 3)).toEqual(['div-component-prompt.md', renderPrompt(card, 'html-css'), 'text/markdown']);
    expect(screen.getByRole('status').textContent).toMatch(/^Downloaded div-component-prompt\.md · /);
  });

  it('Code tab: HTML + CSS actions, then React + CSS modules (saved)', async () => {
    render(<CopyActions capture={card} />);
    fireEvent.click(screen.getByRole('tab', { name: 'Code' }));
    expect(screen.getByRole('tab', { name: 'Code' }).getAttribute('aria-selected')).toBe('true');
    const panel = screen.getByRole('tabpanel');
    expect(within(panel).getAllByRole('button').map((b) => b.textContent)).toEqual(['Copy HTML', 'Copy CSS', 'Download .html']);
    await act(async () => {
      fireEvent.click(button('Download .html'));
    });
    expect(vi.mocked(downloadText).mock.calls[0]?.slice(0, 3)).toEqual(['div-component.html', renderHtmlDocument(card), 'text/html']);
    fireEvent.change(screen.getByRole('combobox', { name: 'Code format' }), { target: { value: 'react-css-modules' } });
    await act(async () => {});
    expect(prefs.saved).toEqual(['react-css-modules']);
    expect(within(screen.getByRole('tabpanel')).getAllByRole('button').map((b) => b.textContent)).toEqual([
      'Copy JSX',
      'Copy CSS module',
      'Download .jsx',
      'Download .module.css',
    ]);
    await act(async () => {
      fireEvent.click(button('Copy JSX'));
    });
    expect(copyText).toHaveBeenCalledWith(renderJsx(card));
  });

  it('hides the confirmation after 2.5 seconds', async () => {
    vi.useFakeTimers();
    render(<CopyActions capture={card} />);
    await act(async () => {
      fireEvent.click(button('Copy prompt'));
    });
    expect(screen.getByRole('status').textContent).toMatch(/^Copied prompt/);
    await act(() => vi.advanceTimersByTimeAsync(2500));
    expect(screen.getByRole('status').textContent).toBe('');
  });

  it('says when the copy failed', async () => {
    vi.mocked(copyText).mockResolvedValue(false);
    render(<CopyActions capture={card} />);
    await act(async () => {
      fireEvent.click(button('Copy prompt'));
    });
    expect(screen.getByRole('status').textContent).toBe('Copy failed');
  });

  it('untrusted clicks and changes do nothing', async () => {
    vi.mocked(isTrusted).mockReturnValue(false);
    render(<CopyActions capture={card} />);
    await act(async () => {
      fireEvent.click(button('Copy prompt'));
      fireEvent.click(button('Download .md'));
      fireEvent.click(screen.getByRole('tab', { name: 'Code' }));
      fireEvent.change(screen.getByRole('combobox', { name: 'Prompt target' }), { target: { value: 'react-tailwind' } });
    });
    expect(copyText).not.toHaveBeenCalled();
    expect(downloadText).not.toHaveBeenCalled();
    expect(screen.getByRole('tab', { name: 'Prompt' }).getAttribute('aria-selected')).toBe('true');
    expect(prefs.saved).toEqual([]);
    expect((screen.getByRole('combobox', { name: 'Prompt target' }) as HTMLSelectElement).value).toBe('html-css');
  });
});
```

(Testing Library's `fireEvent.change` sets the DOM value before React sees the event; for the untrusted case the component puts the controlled value back on the next render, so `value` reads `html-css`.)

- [ ] **Step 2: Run the tests to verify they fail**

Run: `npx vitest run src/lib/codegen/outputs.test.ts src/lib/download.test.ts src/ui/sections/CopyActions.test.tsx`
Expected: FAIL, `./formats`, `./outputs`, `./download` and `./CopyActions` cannot be resolved.

- [ ] **Step 3: Implement the pure parts**

`src/lib/codegen/formats.ts`:

```ts
export type CodeFormat = 'html-css' | 'react-css-modules';

export const CODE_FORMATS: readonly CodeFormat[] = ['html-css', 'react-css-modules'];

export const CODE_FORMAT_LABELS: Record<CodeFormat, string> = {
  'html-css': 'HTML + CSS',
  'react-css-modules': 'React + CSS modules',
};

export const isCodeFormat = (v: unknown): v is CodeFormat =>
  typeof v === 'string' && (CODE_FORMATS as readonly string[]).includes(v);
```

`src/lib/codegen/outputs.ts`:

```ts
import type { Capture } from '../capture/types';
import { formatNumber } from '../prompt/blocks';
import { renderPrompt } from '../prompt/render';
import type { PromptTarget } from '../prompt/targets';
import { renderCss } from './css';
import { renderCssModule } from './css-module';
import { fileNames } from './files';
import type { CodeFormat } from './formats';
import { renderHtmlBody, renderHtmlDocument } from './html';
import { renderJsx } from './jsx';

export interface OutputAction {
  label: string;
  kind: 'copy' | 'download';
  /** What a copy confirmation names, e.g. "prompt". */
  what: string;
  mime: string;
  filename: (capture: Capture) => string;
  text: (capture: Capture) => string;
}

export function promptActions(target: PromptTarget): OutputAction[] {
  const text = (capture: Capture) => renderPrompt(capture, target);
  const filename = (capture: Capture) => fileNames(capture).prompt;
  return [
    { label: 'Copy prompt', kind: 'copy', what: 'prompt', mime: 'text/markdown', filename, text },
    { label: 'Download .md', kind: 'download', what: 'prompt', mime: 'text/markdown', filename, text },
  ];
}

export function codeActions(format: CodeFormat): OutputAction[] {
  if (format === 'html-css') {
    return [
      {
        label: 'Copy HTML',
        kind: 'copy',
        what: 'HTML',
        mime: 'text/html',
        filename: (c) => fileNames(c).html,
        text: (c) => `${renderHtmlBody(c)}\n`,
      },
      {
        label: 'Copy CSS',
        kind: 'copy',
        what: 'CSS',
        mime: 'text/css',
        filename: (c) => fileNames(c).html,
        text: (c) => `${renderCss(c.classes)}\n`,
      },
      {
        label: 'Download .html',
        kind: 'download',
        what: 'HTML',
        mime: 'text/html',
        filename: (c) => fileNames(c).html,
        text: renderHtmlDocument,
      },
    ];
  }
  return [
    { label: 'Copy JSX', kind: 'copy', what: 'JSX', mime: 'text/javascript', filename: (c) => fileNames(c).jsx, text: renderJsx },
    {
      label: 'Copy CSS module',
      kind: 'copy',
      what: 'CSS module',
      mime: 'text/css',
      filename: (c) => fileNames(c).cssModule,
      text: renderCssModule,
    },
    { label: 'Download .jsx', kind: 'download', what: 'JSX', mime: 'text/javascript', filename: (c) => fileNames(c).jsx, text: renderJsx },
    {
      label: 'Download .module.css',
      kind: 'download',
      what: 'CSS module',
      mime: 'text/css',
      filename: (c) => fileNames(c).cssModule,
      text: renderCssModule,
    },
  ];
}

export function confirmation(action: OutputAction, capture: Capture, text: string): string {
  const size = `${formatNumber(text.length)} ${text.length === 1 ? 'character' : 'characters'}`;
  return action.kind === 'copy' ? `Copied ${action.what} · ${size}` : `Downloaded ${action.filename(capture)} · ${size}`;
}
```

`src/lib/download.ts`:

```ts
/**
 * Saves text as a file with a Blob and an object URL: nothing is sent over the network.
 * The link is placed in `container` (the panel), clicked, and removed; the URL is freed a
 * second later, after the browser has started the download.
 */
export function downloadText(filename: string, text: string, mime: string, container: Node = document.body): void {
  const url = URL.createObjectURL(new Blob([text], { type: `${mime};charset=utf-8` }));
  const doc = container.ownerDocument ?? document;
  const link = doc.createElement('a');
  link.href = url;
  link.download = filename;
  link.rel = 'noopener';
  link.style.display = 'none';
  container.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
```

`src/lib/theme.ts`: add after the existing items (and the two type imports at the top):

```ts
import type { CodeFormat } from './codegen/formats';
import type { PromptTarget } from './prompt/targets';

export const promptTargetItem = storage.defineItem<PromptTarget>('local:pixelLens.promptTarget', {
  fallback: 'html-css',
});

export const codeFormatItem = storage.defineItem<CodeFormat>('local:pixelLens.codeFormat', {
  fallback: 'html-css',
});
```

- [ ] **Step 4: Implement the UI**

`src/ui/sections/CopyActions.tsx`:

```tsx
import { useEffect, useMemo, useRef, useState, type ChangeEvent, type MouseEvent } from 'react';
import type { Capture } from '../../lib/capture/types';
import { copyText } from '../../lib/clipboard';
import { CODE_FORMAT_LABELS, CODE_FORMATS, isCodeFormat, type CodeFormat } from '../../lib/codegen/formats';
import { codeActions, confirmation, promptActions, type OutputAction } from '../../lib/codegen/outputs';
import { downloadText } from '../../lib/download';
import { formatNumber } from '../../lib/prompt/blocks';
import { renderPrompt } from '../../lib/prompt/render';
import { isPromptTarget, PROMPT_TARGET_LABELS, PROMPT_TARGETS, type PromptTarget } from '../../lib/prompt/targets';
import { codeFormatItem, promptTargetItem } from '../../lib/theme';
import { isTrusted } from '../../lib/trust';

// Storage errors (old content script after an extension reload) only mean the choice is not saved.
const ignoreStorageError = () => {};
const STATUS_MS = 2500;
type Tab = 'prompt' | 'code';

const selectClass =
  'w-full rounded border border-neutral-200 bg-white px-1.5 py-1 text-[11px] text-neutral-800 dark:border-neutral-700 dark:bg-neutral-900 dark:text-neutral-200';
const actionClass =
  'rounded border border-neutral-200 px-2 py-1 text-[11px] font-medium text-neutral-800 hover:bg-neutral-100 disabled:cursor-not-allowed disabled:opacity-40 dark:border-neutral-700 dark:text-neutral-200 dark:hover:bg-neutral-800';

export function CopyActions({ capture }: { capture: Capture | null }) {
  const [tab, setTab] = useState<Tab>('prompt');
  const [target, setTarget] = useState<PromptTarget>('html-css');
  const [format, setFormat] = useState<CodeFormat>('html-css');
  const [status, setStatus] = useState('');
  const linkHost = useRef<HTMLDivElement>(null);

  useEffect(() => {
    void promptTargetItem.getValue().then((v) => {
      if (isPromptTarget(v)) setTarget(v);
    }, ignoreStorageError);
    void codeFormatItem.getValue().then((v) => {
      if (isCodeFormat(v)) setFormat(v);
    }, ignoreStorageError);
  }, []);

  useEffect(() => {
    if (status === '') return;
    const timer = setTimeout(() => setStatus(''), STATUS_MS);
    return () => clearTimeout(timer);
  }, [status]);

  const promptSize = useMemo(() => (capture ? renderPrompt(capture, target).length : null), [capture, target]);
  const actions = tab === 'prompt' ? promptActions(target) : codeActions(format);

  const chooseTab = (e: MouseEvent, next: Tab) => {
    if (isTrusted(e.nativeEvent)) setTab(next);
  };
  const chooseTarget = (e: ChangeEvent<HTMLSelectElement>) => {
    const v = e.target.value;
    if (!isTrusted(e.nativeEvent) || !isPromptTarget(v)) return;
    setTarget(v);
    void promptTargetItem.setValue(v).catch(ignoreStorageError);
  };
  const chooseFormat = (e: ChangeEvent<HTMLSelectElement>) => {
    const v = e.target.value;
    if (!isTrusted(e.nativeEvent) || !isCodeFormat(v)) return;
    setFormat(v);
    void codeFormatItem.setValue(v).catch(ignoreStorageError);
  };
  const run = async (e: MouseEvent, action: OutputAction) => {
    if (!isTrusted(e.nativeEvent) || !capture) return;
    const text = action.text(capture);
    if (action.kind === 'copy') {
      setStatus((await copyText(text)) ? confirmation(action, capture, text) : 'Copy failed');
    } else {
      downloadText(action.filename(capture), text, action.mime, linkHost.current ?? undefined);
      setStatus(confirmation(action, capture, text));
    }
  };

  const tabClass = (on: boolean) =>
    `flex-1 border-b-2 px-2 py-1 text-[11px] font-medium ${
      on
        ? 'border-blue-600 text-neutral-900 dark:border-blue-400 dark:text-neutral-100'
        : 'border-transparent text-neutral-500 hover:text-neutral-800 dark:text-neutral-400 dark:hover:text-neutral-200'
    }`;

  return (
    <div className="mt-2">
      <div role="tablist" aria-label="Output" className="mb-2 flex border-b border-neutral-200 dark:border-neutral-800">
        <button type="button" role="tab" id="pl-copy-tab-prompt" aria-selected={tab === 'prompt'} aria-controls="pl-copy-panel" className={tabClass(tab === 'prompt')} onClick={(e) => chooseTab(e, 'prompt')}>
          Prompt
        </button>
        <button type="button" role="tab" id="pl-copy-tab-code" aria-selected={tab === 'code'} aria-controls="pl-copy-panel" className={tabClass(tab === 'code')} onClick={(e) => chooseTab(e, 'code')}>
          Code
        </button>
      </div>
      <div role="tabpanel" id="pl-copy-panel" aria-labelledby={tab === 'prompt' ? 'pl-copy-tab-prompt' : 'pl-copy-tab-code'}>
        {tab === 'prompt' ? (
          <select aria-label="Prompt target" className={selectClass} value={target} onChange={chooseTarget}>
            {PROMPT_TARGETS.map((t) => (
              <option key={t} value={t}>
                {PROMPT_TARGET_LABELS[t]}
              </option>
            ))}
          </select>
        ) : (
          <select aria-label="Code format" className={selectClass} value={format} onChange={chooseFormat}>
            {CODE_FORMATS.map((f) => (
              <option key={f} value={f}>
                {CODE_FORMAT_LABELS[f]}
              </option>
            ))}
          </select>
        )}
        {tab === 'prompt' && promptSize !== null && (
          <p className="mt-1.5 text-[11px] text-neutral-500 dark:text-neutral-400">{`Prompt size: ${formatNumber(promptSize)} characters`}</p>
        )}
        <div className="mt-2 flex flex-wrap gap-1.5">
          {actions.map((action) => (
            <button key={action.label} type="button" disabled={capture === null} className={actionClass} onClick={(e) => void run(e, action)}>
              {action.label}
            </button>
          ))}
        </div>
      </div>
      <p role="status" aria-live="polite" className="mt-1.5 min-h-[16px] text-[11px] text-neutral-600 dark:text-neutral-300">
        {status}
      </p>
      <div ref={linkHost} hidden />
    </div>
  );
}
```

`src/ui/sections/CopyUISection.tsx`: add `import { CopyActions } from './CopyActions';` and, after `{statusLine(state)}`, the line:

```tsx
      <CopyActions capture={state.status === 'done' ? state.capture : null} />
```

`src/ui/sections/CopyUISection.test.tsx`: `CopyActions` now imports `theme.ts` (which imports `#imports`), so add this mock under the other two `vi.mock` lines:

```tsx
vi.mock('../../lib/theme', () => ({
  promptTargetItem: { getValue: async () => 'html-css', setValue: async () => {} },
  codeFormatItem: { getValue: async () => 'html-css', setValue: async () => {} },
}));
```

and add this test to its `describe`:

```tsx
  it('keeps the actions disabled while the element is over the limit', async () => {
    vi.mocked(runCapture).mockResolvedValue({ ok: false, reason: 'too-large', count: 5001 });
    render(<CopyUISection selected={card} host={host} editVersion={0} delayMs={0} defaultOpen />);
    await screen.findByRole('alert');
    expect((screen.getByRole('button', { name: 'Copy prompt' }) as HTMLButtonElement).disabled).toBe(true);
    expect((screen.getByRole('button', { name: 'Download .md' }) as HTMLButtonElement).disabled).toBe(true);
  });
```

- [ ] **Step 5: Run the tests to verify they pass**

Run: `npx vitest run src/lib/codegen src/lib/download.test.ts src/ui`, then `npx vitest run`, then `npx tsc --noEmit`
Expected: all PASS, no type errors.

- [ ] **Step 6: Mutation proof for the trust checks**

Run: `cp src/ui/sections/CopyActions.tsx src/ui/sections/CopyActions.tsx.bak`
Edit `run`: change `if (!isTrusted(e.nativeEvent) || !capture) return;` to `if (!capture) return;`.
Run: `npx vitest run src/ui/sections/CopyActions.test.tsx`
Expected: FAIL in "untrusted clicks and changes do nothing" (`copyText` was called).
Run: `mv src/ui/sections/CopyActions.tsx.bak src/ui/sections/CopyActions.tsx`, then `npx vitest run src/ui`
Expected: PASS. Record both runs in the task report.

- [ ] **Step 7: Commit**

```bash
git add src/lib/codegen/formats.ts src/lib/codegen/outputs.ts src/lib/codegen/outputs.test.ts src/lib/download.ts src/lib/download.test.ts src/lib/theme.ts src/ui/sections/CopyActions.tsx src/ui/sections/CopyActions.test.tsx src/ui/sections/CopyUISection.tsx src/ui/sections/CopyUISection.test.tsx
git commit -m "feat: copy and download the prompt and code, with saved target and format" -m "Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 13: Wire Copy UI into the panel, QA page, README and build

**Files:**
- Modify: `src/ui/App.tsx`
- Modify: `src/ui/App.test.tsx`
- Create: `test-pages/component-prompt.html`
- Modify: `README.md`

**Interfaces:**
- Consumes: `CopyUISection` (Tasks 11–12); `promptTargetItem`, `codeFormatItem` (Task 12); `runCapture` (Task 7).
- Produces: the Copy UI section in the panel, after the element details; the manual QA page; README section and QA steps 54–68.

- [ ] **Step 1: Write the failing test**

In `src/ui/App.test.tsx`, extend the theme mock so the new prefs go through the same `stored` helper (they reject when `prefs.invalidated` is set, which the existing "storage after the extension is reloaded" test then covers too):

```tsx
vi.mock('../lib/theme', () => ({
  themeItem: { getValue: () => stored(() => 'dark'), setValue: () => stored(() => undefined) },
  colorFormatItem: {
    getValue: () => stored(() => prefs.format),
    setValue: (v: string) => stored(() => void prefs.saved.push(v)),
  },
  promptTargetItem: { getValue: () => stored(() => 'html-css'), setValue: () => stored(() => undefined) },
  codeFormatItem: { getValue: () => stored(() => 'html-css'), setValue: () => stored(() => undefined) },
}));
```

Add under the existing `vi.mock('../lib/trust', …)` line (App tests must not open the real default-style frame; a capture that never ends keeps the section in "Capturing…"):

```tsx
vi.mock('../lib/capture/run', () => ({ runCapture: vi.fn(() => new Promise(() => {})) }));
```

Add this `describe` block at the end of the file:

```tsx
describe('App Copy UI', () => {
  it('shows the Copy UI section with both scopes and disabled actions', async () => {
    await act(async () => {
      render(<App host={host} edits={createEditStore()} onClose={onClose} />);
    });
    expect(screen.getByRole('heading', { name: 'Copy UI' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Selected element' }).getAttribute('aria-pressed')).toBe('true');
    expect(screen.getByRole('button', { name: 'Whole page' })).toBeTruthy();
    expect((screen.getByRole('button', { name: 'Copy prompt' }) as HTMLButtonElement).disabled).toBe(true);
  });
});
```

- [ ] **Step 2: Run the test to verify it fails**

Run: `npx vitest run src/ui/App.test.tsx`
Expected: FAIL in "shows the Copy UI section" (no heading "Copy UI"); every other App test still passes.

- [ ] **Step 3: Wire the section into App**

In `src/ui/App.tsx` add the import:

```tsx
import { CopyUISection } from './sections/CopyUISection';
```

and render it right after `<Details … />` inside `<Panel>`:

```tsx
            <CopyUISection selected={selected} host={host} editVersion={editVersion} />
```

- [ ] **Step 4: Run the tests to verify they pass**

Run: `npx vitest run`, then `npx tsc --noEmit`
Expected: all PASS, no type errors.

- [ ] **Step 5: Write the QA page**

`test-pages/component-prompt.html`:

```html
<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>Pixel Lens: Copy UI test page</title>
  <!-- Cross-origin stylesheet without crossorigin: its rules cannot be read, so it must be listed under limits. -->
  <link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Inter:wght@400;600;700&display=swap">
  <style>
    :root { --brand: #1d4ed8; --ink: #111827; --muted: #4b5563; --line: #e5e7eb; }
    body { margin: 0; font-family: Inter, system-ui, sans-serif; color: var(--ink); background: #f9fafb; }
    .site-header { position: sticky; top: 0; z-index: 10; display: flex; align-items: center; justify-content: space-between; padding: 12px 32px; background: #ffffff; border-bottom: 1px solid var(--line); }
    .logo { font-weight: 700; font-size: 18px; }
    .site-header nav a { margin-left: 16px; color: var(--brand); text-decoration: none; font-size: 14px; }
    .site-header nav a:hover { text-decoration: underline; }
    .hero { padding: 64px 32px; text-align: center; }
    .hero h1 { margin: 0 0 12px; font-size: 48px; font-weight: 700; letter-spacing: -0.02em; }
    .hero p { margin: 0; color: var(--muted); font-size: 18px; }
    .pricing { display: flex; justify-content: center; padding: 32px; }
    .card { position: relative; width: 320px; padding: 24px; background: #ffffff; border: 1px solid var(--line); border-radius: 16px; box-shadow: 0 1px 2px rgba(0, 0, 0, 0.06), 0 8px 24px rgba(17, 24, 39, 0.08); }
    .card::before { content: "★ Popular"; position: absolute; top: -12px; left: 24px; padding: 2px 10px; border-radius: 999px; background: var(--brand); color: #ffffff; font-size: 12px; font-weight: 600; }
    .card img { display: block; width: 100%; height: 160px; object-fit: cover; border-radius: 12px; }
    .card h3 { margin: 16px 0 4px; font-size: 20px; font-weight: 600; }
    .price { margin: 0 0 16px; color: var(--muted); font-size: 14px; }
    .features { list-style: none; margin: 0 0 20px; padding: 0; }
    .features li { display: flex; align-items: center; gap: 8px; padding: 6px 0; font-size: 14px; }
    .features li::after { content: ""; flex: 1; border-bottom: 1px dashed var(--line); }
    .features svg { flex: none; width: 16px; height: 16px; color: var(--brand); }
    .btn { display: flex; align-items: center; justify-content: center; width: 100%; padding: 12px 20px; border: 0; border-radius: 10px; background: var(--brand); color: #ffffff; font: 600 15px/1.2 Inter, sans-serif; cursor: pointer; }
    .btn:hover { background: #1e40af; }
    .btn:focus-visible { outline: 3px solid #93c5fd; outline-offset: 2px; }
    .btn:active { transform: translateY(1px); }
    .spark { display: block; width: 100%; height: 48px; margin-top: 16px; border-radius: 8px; background: #eef2ff; }
    .faq { max-width: 720px; margin: 0 auto; padding: 32px; }
    .faq h2 { margin: 0 0 12px; font-size: 28px; }
    .faq p { color: var(--muted); line-height: 1.6; }
    .big-grid { padding: 32px; }
    .big-grid > div { display: grid; grid-template-columns: repeat(50, 1fr); gap: 2px; margin-bottom: 8px; }
    .big-grid span { height: 6px; background: #c7d2fe; }
    .site-footer { padding: 24px 32px; border-top: 1px solid var(--line); color: var(--muted); font-size: 13px; }
  </style>
</head>
<body>
  <header class="site-header">
    <span class="logo">Acme</span>
    <nav aria-label="Main"><a href="#pricing">Pricing</a><a href="#faq">FAQ</a><a href="/docs">Docs</a></nav>
  </header>

  <div class="hero">
    <h1>Copy any UI</h1>
    <p>A test page for Pixel Lens Copy UI.</p>
  </div>

  <main class="pricing" id="pricing">
    <article class="card">
      <img alt="Preview" width="640" height="320" src="data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='640' height='320'%3E%3Crect width='640' height='320' fill='%23c7d2fe'/%3E%3Ccircle cx='320' cy='160' r='80' fill='%231d4ed8'/%3E%3C/svg%3E">
      <h3>Starter plan</h3>
      <p class="price">$12 / month, billed {yearly} &amp; &lt;cancel anytime&gt;</p>
      <ul class="features">
        <li><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M5 12l5 5L20 7"></path></svg>Unlimited projects</li>
        <li><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M5 12l5 5L20 7"></path></svg>Unlimited projects</li>
        <li><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M5 12l5 5L20 7"></path></svg>Unlimited projects</li>
      </ul>
      <button class="btn" type="button">Get started</button>
      <canvas class="spark" width="272" height="48"></canvas>
    </article>
  </main>

  <div class="faq" id="faq">
    <h2>Questions</h2>
    <p>Can I cancel? Yes, any time. <pl-badge>New</pl-badge></p>
  </div>

  <div class="big-grid" aria-label="Big grid">
    <div></div>
    <div></div>
    <div></div>
  </div>

  <footer class="site-footer">© Acme. Test content only.</footer>

  <script>
    // 3 × 1,750 cells: the grid is over 5,000 elements, each part is not.
    for (const part of document.querySelectorAll('.big-grid > div')) {
      for (let i = 0; i < 1750; i += 1) part.appendChild(document.createElement('span'));
    }
    // A custom element with an open shadow root and a slot.
    customElements.define('pl-badge', class extends HTMLElement {
      constructor() {
        super();
        const root = this.attachShadow({ mode: 'open' });
        const style = document.createElement('style');
        style.textContent = '.b { display: inline-block; padding: 2px 8px; border-radius: 6px; background: #ecfdf5; color: #047857; font: 600 12px Inter, sans-serif; }';
        const span = document.createElement('span');
        span.className = 'b';
        span.appendChild(document.createElement('slot'));
        root.append(style, span);
      }
    });
    // Canvas content is not captured; it becomes a placeholder of the same size.
    const ctx = document.querySelector('.spark').getContext('2d');
    ctx.strokeStyle = '#1d4ed8';
    ctx.lineWidth = 2;
    ctx.beginPath();
    [30, 18, 26, 10, 22, 6, 14].forEach((y, i) => (i === 0 ? ctx.moveTo(0, y) : ctx.lineTo(i * 45, y)));
    ctx.stroke();
  </script>
</body>
</html>
```

(The card holds 13 captured elements: `article`, `img`, `h3`, `p`, `ul`, 3 × `li`, 3 × `svg`, `button`, `canvas`. The page sections are, in order: Header, Copy any UI, Main, Questions, Big grid part 1, Big grid part 2, Big grid part 3, Footer.)

- [ ] **Step 6: Update the README**

Insert this section after the "Live edit (Phase 4a)" section (before "## Manual QA checklist"):

```markdown
## Copy UI (Phase 5)

The **Copy UI** section turns part of a page into a prompt for an AI, or into code, with exact values.

- Scope: **Selected element** captures the locked element and everything inside it (use `↑` / `↓` to pick the whole component or section). **Whole page** captures the page split into its sections (sticky and fixed elements are their own sections). The section shows the element count (and the section count for a whole page).
- Prompt tab: pick the target (HTML + CSS, React + Tailwind, React + CSS modules), then **Copy prompt** or **Download .md**. The prompt has the goal and target rules, overview, design tokens (every colour in HEX and OKLCH with its CSS variable), fonts with Google Fonts links, structure with sizes and positions, styles, hover/focus/active states, assets (SVG markup, image URLs) and a fidelity checklist. A whole-page prompt has one part per section.
- Code tab: **HTML + CSS** (Copy HTML, Copy CSS, Download .html as one file with a `<style>` block and font links) or **React + CSS modules** (Copy JSX, Copy CSS module, Download .jsx, Download .module.css). Elements with identical styles share one class (`c1`, `c2`, …).
- Each copy or download shows what it was and its size in characters. The chosen target and format are remembered.
- Limit: 5,000 elements per element capture (and per whole-page section; larger sections are split). Over the limit the actions are disabled: select a smaller part.
- Downloads are made in the browser from a Blob; nothing is sent anywhere. Captured page content is only turned into text, never run.

The manual QA page for this phase is `test-pages/component-prompt.html` (`http://localhost:4321/component-prompt`). It loads Inter from Google Fonts, which is also its unreadable cross-origin stylesheet.
```

Append these steps after step 53 in the Manual QA checklist:

```markdown
- [ ] 54. On `test-pages/component-prompt.html`, click "Starter plan" and press `↑` until the breadcrumb shows `article.card`. Copy UI says "13 elements".
- [ ] 55. Prompt tab, target HTML + CSS, Copy prompt: the confirmation reads "Copied prompt · N characters" with the same N as "Prompt size". The pasted prompt has the sections "1. Goal" to "9. Fidelity checklist and limits".
- [ ] 56. In the prompt, Design tokens lists `#1d4ed8` with `--brand`, `#111827` with `--ink` and `#4b5563` with `--muted`, and `#ffffff`; Fonts lists Inter with a Google Fonts link.
- [ ] 57. In the prompt, the three `<li>` in Structure have the same class; Styles has a `::before` rule with `content: "★ Popular"`; States has `:hover`, `:focus-visible` and `:active` rules for the button's class.
- [ ] 58. The fidelity section lists the `fonts.googleapis.com` stylesheet as unreadable.
- [ ] 59. Switch the target to React + Tailwind and copy again: the Goal asks for exact arbitrary values such as `p-[13px]`. Close and reopen the panel: the target is still React + Tailwind.
- [ ] 60. Code tab, HTML + CSS: Copy HTML and Copy CSS paste the markup and rules. Download .html saves `article-component.html`. Open it at the same window width: it looks like the card (badge, image, ticks, button colour on hover; the chart is an empty box of the same size).
- [ ] 61. Code format React + CSS modules: Download .jsx saves `Component.jsx` and Download .module.css saves `Component.module.css`; the JSX starts with `import styles from './Component.module.css';`. The format is remembered after reopening the panel.
- [ ] 62. Select the "Big grid" block (the light blue cells, then `↑` until the breadcrumb shows `div.big-grid`): the warning "Over 5,000 elements…" shows and every Copy UI action is disabled. Press `↓`: one part shows "1,751 elements" and the actions work.
- [ ] 63. Click Whole page: the status shows the element count and "8 sections". Copy prompt: the Page overview lists Header, Copy any UI, Main, Questions, Big grid part 1, Big grid part 2, Big grid part 3, Footer in that order, and Design tokens appears once.
- [ ] 64. Whole page, Code tab, React + CSS modules, Copy JSX: one component per section (`Header`, `CopyAnyUI`, `Main`, …) and `export default function Page()` rendering them in order.
- [ ] 65. Select the card again, change its padding in Layout, wait a moment and copy the prompt: Styles shows the new padding.
- [ ] 66. In the whole-page prompt, the Questions section contains the `pl-badge` with the text "New" (open shadow root and slot).
- [ ] 67. Repeat 54–56 in the light theme: the scope buttons, tabs, dropdowns and confirmation are readable.
- [ ] 68. Repeat 54–63 in Firefox (each download saves the named file).
```

Append to "## Known limits":

```markdown
- Copy UI: hover, focus and active states come only from readable stylesheets of the page itself (not cross-origin sheets, which are listed in the prompt, and not styles inside shadow roots). Media queries, JavaScript behaviour, closed shadow roots and iframe content are not captured. Canvas, video and iframe become placeholders of the same size. Images are referenced by URL, not embedded. The capture is for the current window width.
- Copy UI: width and height are kept only for the captured root (width), images, SVG, empty boxes and sizes set by readable CSS; other elements size to their content, as on the page.
```

- [ ] **Step 7: Run every gate**

Run: `npx vitest run`
Expected: all test files PASS.
Run: `npx tsc --noEmit`
Expected: no output, exit 0.
Run: `npm run build`
Expected: WXT build finishes without errors; `.output/chrome-mv3/manifest.json` has the same `permissions` and `host_permissions` as on `main` (`storage`, `activeTab`, `<all_urls>`). Check with `git diff main --stat -- wxt.config.ts` (no change).

- [ ] **Step 8: Commit**

```bash
git add src/ui/App.tsx src/ui/App.test.tsx test-pages/component-prompt.html README.md
git commit -m "feat: add Copy UI to the panel, with QA page and README" -m "Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

## Self-review

### Spec coverage

| Spec item | Task |
|---|---|
| Goal: prompt for any AI, ready code with no AI | 10 (prompt), 8–9 (code), 12 (actions) |
| Relation to Agentation: no code copied | Global Constraints (all tasks written from scratch) |
| Scope: element capture | 3, 4, 7 (`captureElement`) |
| Scope: whole page capture | 6, 7 (`capturePage`) |
| Scope: one detail level, the most detailed | 10 (`renderPrompt` has no level option) |
| Scope: prompt targets and actions | 10 (targets), 12 (dropdown, Copy prompt, Download .md) |
| Scope: code formats and actions | 8, 9, 12 |
| Out of scope | Global Constraints; 13 (Known limits) |
| User flow 1: Copy UI section with two scopes | 11, 13 |
| User flow 2: element count, section count | 11 |
| User flow 3–4: Prompt and Code tabs, dropdowns, buttons | 12 |
| User flow 5: confirmation with character count | 12 (`confirmation`) |
| User flow 6: target and format remembered | 12 (`promptTargetItem`, `codeFormatItem`) |
| User flow 7: file names | 8 (`fileNames`), 12 |
| Capture: identity (tag, direct text, kept attributes) | 3 |
| Capture: styles differing from browser defaults, hidden same-origin frame, cached per tag | 1 |
| Capture: `::before` / `::after` | 4 |
| Capture: geometry relative to root, 2 decimals | 4 |
| Capture: assets (inline SVG, img currentSrc and sizes, background URLs, absolute URLs) | 3, 4 |
| Capture: states from readable stylesheets | 2, 4 |
| Capture: blocked stylesheets | 2, 7, 10 |
| Capture: open shadow roots | 3 |
| Capture: placeholders | 3, 8, 9 |
| Capture: skipped elements and the extension's own UI | 3, 7 (`isExcluded` = panel host) |
| Limits: 5,000 per element capture, warning, actions disabled | 3, 7, 11, 12 |
| Limits: per-section limit and split; total count and prompt size shown | 6, 11, 12 (Prompt size line) |
| Whole page sections: wrappers, order, fixed/sticky, naming | 6 |
| Style classes: shared, deterministic, shared numbering | 5 |
| Design tokens: colours HEX/OKLCH/variable by use; fonts with source; spacing, radii, shadows | 5, 7 |
| Prompt layout: element sections 1–9 and target rules | 10 |
| Prompt layout: whole page | 10 |
| Code: HTML + CSS (tree, rules, states, one-file download with font links) | 8 |
| Code: React + CSS modules (conversion rules, font comment, per-section components and Page) | 9 |
| Code layout (`src/lib/capture`, `prompt`, `codegen`, `src/ui`) | File structure table |
| Downloads via Blob + object URL, no network | 12 (`downloadText`) |
| Constraints: no eval / new Function / dangerouslySetInnerHTML; markup as text only; permissions unchanged | Global Constraints; 3, 4, 8 (escaping and guards); 13 (build check) |
| Acceptance: card prompt with nine sections, target rules, every colour | 10 (tests), 13 (QA 54–59) |
| Acceptance: identical siblings share a class | 5, 7 (tests), 13 (QA 57) |
| Acceptance: cross-origin stylesheet listed | 2, 10, 13 (QA 58) |
| Acceptance: over 5,000 shows warning, actions disabled | 7, 11, 12, 13 (QA 62) |
| Acceptance: whole page sections in order, named, tokens once | 6, 7, 10, 13 (QA 63) |
| Acceptance: downloaded .html looks like the card | 8, 13 (QA 60) |
| Acceptance: JSX and CSS module compile (TypeScript compiler test) | 9 (`jsx-compile.test.ts`) |
| Acceptance: `npm test` and `npm run compile` pass | every task's gates; 13 |

### Placeholder scan

No "TBD", "TODO", "similar to Task N" or "add error handling" steps. Every test and implementation step has its full code; every run step has the command and the expected result.

### Type consistency

- `CaptureDeps`, `CaptureNode`, `Capture`, `CaptureResult`, `StyleClass`, `DesignTokens` are defined once in Task 1 and only consumed after.
- `Describe` / `LookInput` / `Look` (Task 3) are what `describeElement` (Task 4) returns and what `captureTree` takes.
- `TokenLookups.variableFor` takes a `CaptureNode`; `assemble` (Task 7) maps it to the live element with the `elements` map from `captureTree`.
- `PromptTarget` (Task 10) and `CodeFormat` (Task 12) are the stored types of `promptTargetItem` / `codeFormatItem`; values read back are checked with `isPromptTarget` / `isCodeFormat`.
- Button labels come from `OutputAction` (`promptActions` / `codeActions`, Task 12); there are no separate label constants.
- The file table lists every export the tasks produce, including `styleBlockSafe` (Task 8) and `jsxAttrValue` / `jsxTree` (Task 9).

### Interpretations of the spec (for the owner)

- States are read from the document's readable stylesheets only, not from stylesheets inside open shadow roots; pseudo-element states (`.a:hover::before`) are not captured.
- Whitespace-only text is kept only between two inline items, so the output has the same spaces as the page.
- Width and height are kept only for the root (width), images, SVG, placeholders, empty boxes and sizes set by readable CSS; everything else sizes to its content. Without this, every element would get a fixed px size and text could not reflow.
- Pseudo-element styles are compared with the defaults of a `<span>`.
- Inline SVG: `class` and `style` are dropped and the computed paint (fill, stroke, …) is written as attributes on inner shapes, so the SVG looks the same without the page's CSS.
- Fixed and sticky elements inside a section become their own section, listed right after the section that contains them.
- A split section's parts are named "<section> part N" (unless a part has its own name); the split section's own box styles are not in the output.
- Colours in state rules are taken as written in the stylesheet; a named colour (`red`) or `var()` that cannot be resolved stays as text and is not a token.
- A whole-page part lists only the classes first used in it; a part that reuses earlier classes says so ("Also uses classes defined in earlier sections").
- Element capture runs 300 ms after a selection or edit, so the actions are ready for a trusted click (clipboard and downloads need the click's user activation). Owner decision 2026-12-13: Copy UI starts collapsed and captures only while it is open, so normal inspecting costs nothing extra.
- The confirmation stays 2.5 s (longer than the 1.2 s "Copied" of a single value, because it carries a count).
- Custom element tags (`pl-badge`) are kept as-is in HTML and JSX.
- Firefox download behaviour and the default-style frame are confirmed only in manual QA (step 68).
