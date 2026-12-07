# Pixel Lens Phase 2 (Measurement + Live Spacing Edit) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use subagent-driven-dev (recommended) or executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add Figma-like measurement (sibling gap redlines, A-to-B redlines with Alt-hover or the sticky M mode) and a "Layout" panel section (wireframe B) that live-edits padding, margin and flex/grid gap, with Reset, Reset all and Copy CSS.

**Architecture:** Two new pure modules hold the logic. `src/lib/measure.ts` turns rects into redline segments and finds the nearest sibling on each side. `src/lib/style-edit.ts` parses and nudges values, keeps an edit store that records each element's original inline value and priority, and builds the Copy CSS text. The edit store is created once per content script (outside React), so closing the panel keeps the edits. React components only draw: `Overlay` draws redlines, and the new `LayoutSection` (replacing `BoxSection`) shows the fields and sends edits to the store.

**Tech Stack:** WXT 0.21.x, TypeScript 7, React 19, Tailwind CSS 3.4 (PostCSS), Vitest 5 + happy-dom + @testing-library/react, npm.

**Spec:** `docs/spine/specs/2026-12-03-phase-2-measurement-design.md` (approved 2026-12-07). Wireframe B: https://claude.ai/artifact/KiPgJGD9U3Wd1B86U4w1Ja

## Global Constraints

Copied from `SPEC.md`, the Phase 1 plan and the Phase 2 spec. Every task must respect them.

- Browsers: **Chrome** and **Firefox**. Framework: **WXT** (Manifest V3). Language: **TypeScript**. UI: **React + Tailwind CSS 3.4**. Package manager: **npm**.
- Tech stack (owner ruling 2026-12-03): WXT 0.21.x, TypeScript 7, React 19, Tailwind CSS 3.4, Vitest 5. `npm audit` must stay at 0 High/Critical.
- Panel is rendered inside a **closed Shadow DOM** so site CSS never breaks it. Panel handlers accept only trusted events (`isTrusted` from `src/lib/trust.ts`).
- All values in **CSS px, corrected for browser zoom**, with **rem** shown beside px (or in a tooltip) for spacing. Use only `getBoundingClientRect()` and `getComputedStyle()` for sizes.
- Single-key shortcuts while the panel is open: `I` = inspect, **`M` = measure mode (new in this phase)**, `Esc` = exit. Single keys are never captured when the real target is an editable element.
- **Esc order:** cancel pick, then exit measure mode, then exit inspect mode, then close the panel.
- Measurement and the overlay never change the page DOM. The only page change is a user's spacing edit: an inline style set with `setProperty(prop, value, 'important')` on that one element. Reset restores the original inline value and its priority exactly.
- Typed input accepts `px`, `rem` and a bare number (= px). Negative values are allowed for margin only. ↑/↓ = ±1px, Shift+↑/↓ = ±10px.
- Gap fields (`row-gap`, `column-gap`) appear only when computed `display` is `flex`, `inline-flex`, `grid` or `inline-grid`.
- Edits are temporary: a reload removes them. Closing the panel or changing the selection keeps them. No undo history beyond Reset.
- Out of scope: grid/4px/8px checks, column overlay, spacing-scale detection, distance to viewport edges, cross-origin iframes, editing width/height/border/colors/fonts, saving edits across reloads.
- Source files use relative imports inside `src/lib` and `src/ui`. Entrypoints may use `@/` and `#imports`.
- Every commit message ends with the trailer `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`.

**Security constraints** (from the `security-standard` skill, section 1 and 2, as they apply to a client-only extension):

- **No secrets in code.** API keys, tokens, passwords, signing secrets and connection strings live only in git-ignored env files and the host's secret store. Never in source, tests, docs, fixtures, client bundles or commit history.
- **No claim without proof.** A security fix is reported as fixed only when a test demonstrates it.
- No new dependency. This phase adds none. `npm audit` stays at 0 High/Critical (checked in Task 12).
- Project rules for this extension (stricter, allowed by the standard):
  - Page data never leaves the device. The extension makes **no network requests** of its own.
  - No remote code, no `eval`, no `new Function`, no `dangerouslySetInnerHTML`. Page strings (selectors, class names) are rendered only as React text.
  - Permissions stay exactly `storage`, `activeTab` and host permission `<all_urls>`.
  - Values written to the page come only from `parseLength` output formatted as `<number>px`. Never write raw user text into a style.
- Task 7 changes keyboard handling: its tests must prove that untrusted keydown events and keys typed in the panel's own inputs do not trigger shortcuts (mutation proof: remove the guard and a test fails).

---

## File Structure and Seams

| File | Responsibility | Seam (exports) |
|---|---|---|
| `src/lib/measure.ts` (new) | Redline geometry and nearest siblings | `Axis`, `Segment`, `Side`, `SIDE_ORDER`, `Candidate<T>`, `Nearest<T>`, `SiblingGap`, `contains`, `measureBetween`, `nearestOnEachSide`, `siblingGaps` |
| `src/lib/style-edit.ts` (new) | Parse/nudge values, edit store, Copy CSS text | `SpacingProp`, `SPACING_PROPS`, `parseLength`, `allowsNegative`, `clampSpacing`, `nudge`, `EditStore`, `createEditStore`, `buildCss` |
| `src/lib/types.ts` | Shared types | adds `LayoutKind`, `LayoutInfo`; `InspectData` gains `layout: LayoutInfo` |
| `src/lib/box-model.ts` | Box model math | adds `getLayoutInfo` |
| `src/lib/inspect.ts` | Inspect one element | fills `InspectData.layout` |
| `src/lib/keyboard.ts` | Key mapping | `KeyAction` gains `'toggle-measure'`; adds `ExitState`, `ExitStep`, `exitStep`, `keyTarget` |
| `src/ui/Redlines.tsx` (new) | Draw segments with px labels | `Redlines` |
| `src/ui/Overlay.tsx` | Page overlay | `OverlayProps` gains `measureTo: Element \| null` |
| `src/ui/SpacingField.tsx` (new) | One editable px field | `SpacingField`, `SpacingFieldProps` |
| `src/ui/sections/LayoutSection.tsx` (new) | Wireframe B section | `LayoutSection`, `LayoutSectionProps` |
| `src/ui/sections/BoxSection.tsx` + test | Removed (replaced by LayoutSection) | — |
| `src/ui/Details.tsx` | Panel details | `DetailsProps` gains `edits`, `editVersion` |
| `src/ui/Panel.tsx` | Panel chrome | `PanelProps` gains `measuring: boolean` |
| `src/ui/App.tsx` | Wiring | `AppProps` gains `edits: EditStore` |
| `src/entrypoints/content/index.tsx` | Content script | creates one `EditStore` per page |
| `test-pages/measure.html` (new), `README.md` | Manual QA | — |

---

### Task 1: Redline geometry (`measureBetween`)

**Files:**
- Create: `src/lib/measure.ts`
- Test: `src/lib/measure.test.ts`

**Interfaces:**
- Consumes: `RectLike` from `src/lib/types.ts`.
- Produces:
  - `type Axis = 'x' | 'y'`
  - `interface Segment { axis: Axis; x1: number; y1: number; x2: number; y2: number; length: number }` (viewport CSS px; `x1 <= x2`, `y1 <= y2`)
  - `contains(outer: RectLike, inner: RectLike): boolean`
  - `measureBetween(a: RectLike, b: RectLike): Segment[]` (zero-length segments removed)

- [ ] **Step 1: Write the failing test**

```ts
// src/lib/measure.test.ts
import { describe, expect, it } from 'vitest';
import { contains, measureBetween } from './measure';

const r = (left: number, top: number, width: number, height: number) => ({ left, top, width, height });
const lengths = (a: ReturnType<typeof r>, b: ReturnType<typeof r>) =>
  measureBetween(a, b).map((s) => [s.axis, s.length]);

describe('measureBetween', () => {
  it('side by side: one horizontal segment at the middle of the vertical overlap', () => {
    const segs = measureBetween(r(0, 0, 100, 50), r(140, 10, 60, 20));
    expect(segs).toEqual([{ axis: 'x', x1: 100, y1: 20, x2: 140, y2: 20, length: 40 }]);
  });

  it('same result when B is left of A', () => {
    expect(lengths(r(140, 10, 60, 20), r(0, 0, 100, 50))).toEqual([['x', 40]]);
  });

  it('stacked: one vertical segment at the middle of the horizontal overlap', () => {
    const segs = measureBetween(r(0, 0, 100, 50), r(20, 74, 40, 10));
    expect(segs).toEqual([{ axis: 'y', x1: 40, y1: 50, x2: 40, y2: 74, length: 24 }]);
  });

  it('diagonal: one segment on each axis', () => {
    expect(lengths(r(0, 0, 50, 50), r(90, 80, 10, 10))).toEqual([
      ['x', 40],
      ['y', 30],
    ]);
  });

  it('nested: four segments from inner edges to outer edges, either order', () => {
    const outer = r(0, 0, 200, 100);
    const inner = r(20, 10, 100, 50);
    const expected = [
      ['y', 10],
      ['y', 40],
      ['x', 20],
      ['x', 80],
    ];
    expect(lengths(inner, outer)).toEqual(expected);
    expect(lengths(outer, inner)).toEqual(expected);
  });

  it('nested: drops zero-length sides', () => {
    expect(lengths(r(0, 0, 100, 50), r(0, 0, 100, 60))).toEqual([['y', 10]]);
  });

  it('partial overlap: offsets between corresponding edges', () => {
    expect(lengths(r(0, 0, 100, 100), r(30, 50, 100, 100))).toEqual([
      ['x', 30],
      ['x', 30],
      ['y', 50],
      ['y', 50],
    ]);
  });

  it('touching elements give no segments', () => {
    expect(measureBetween(r(0, 0, 100, 50), r(100, 0, 50, 50))).toEqual([]);
  });
});

describe('contains', () => {
  it('is true for equal and inner rects, false otherwise', () => {
    expect(contains(r(0, 0, 10, 10), r(0, 0, 10, 10))).toBe(true);
    expect(contains(r(0, 0, 10, 10), r(2, 2, 5, 5))).toBe(true);
    expect(contains(r(2, 2, 5, 5), r(0, 0, 10, 10))).toBe(false);
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npx vitest run src/lib/measure.test.ts`
Expected: FAIL with "Failed to resolve import './measure'"

- [ ] **Step 3: Write minimal implementation**

```ts
// src/lib/measure.ts
import type { RectLike } from './types';

export type Axis = 'x' | 'y';

/** A redline in viewport CSS px. x1 <= x2 and y1 <= y2. */
export interface Segment {
  axis: Axis;
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  length: number;
}

const right = (r: RectLike) => r.left + r.width;
const bottom = (r: RectLike) => r.top + r.height;

export function hSeg(xa: number, xb: number, y: number): Segment {
  const x1 = Math.min(xa, xb);
  const x2 = Math.max(xa, xb);
  return { axis: 'x', x1, y1: y, x2, y2: y, length: x2 - x1 };
}

export function vSeg(ya: number, yb: number, x: number): Segment {
  const y1 = Math.min(ya, yb);
  const y2 = Math.max(ya, yb);
  return { axis: 'y', x1: x, y1, x2: x, y2, length: y2 - y1 };
}

/** Midpoint of the overlap of [a1, a2] and [b1, b2], or null when they do not overlap. */
export function overlapMid(a1: number, a2: number, b1: number, b2: number): number | null {
  const lo = Math.max(a1, b1);
  const hi = Math.min(a2, b2);
  return hi > lo ? (lo + hi) / 2 : null;
}

export function contains(outer: RectLike, inner: RectLike): boolean {
  return (
    outer.left <= inner.left &&
    outer.top <= inner.top &&
    right(inner) <= right(outer) &&
    bottom(inner) <= bottom(outer)
  );
}

const nonZero = (segments: Segment[]) => segments.filter((s) => s.length > 0);

export function measureBetween(a: RectLike, b: RectLike): Segment[] {
  if (contains(b, a) || contains(a, b)) {
    const [inner, outer] = contains(b, a) ? [a, b] : [b, a];
    const cx = inner.left + inner.width / 2;
    const cy = inner.top + inner.height / 2;
    return nonZero([
      vSeg(outer.top, inner.top, cx),
      vSeg(bottom(inner), bottom(outer), cx),
      hSeg(outer.left, inner.left, cy),
      hSeg(right(inner), right(outer), cy),
    ]);
  }

  const yMid = overlapMid(a.top, bottom(a), b.top, bottom(b)) ?? a.top + a.height / 2;
  const xMid = overlapMid(a.left, right(a), b.left, right(b)) ?? a.left + a.width / 2;
  const xSeparated = right(a) <= b.left || right(b) <= a.left;
  const ySeparated = bottom(a) <= b.top || bottom(b) <= a.top;
  const segments: Segment[] = [];

  if (xSeparated) {
    segments.push(right(a) <= b.left ? hSeg(right(a), b.left, yMid) : hSeg(right(b), a.left, yMid));
  }
  if (ySeparated) {
    segments.push(bottom(a) <= b.top ? vSeg(bottom(a), b.top, xMid) : vSeg(bottom(b), a.top, xMid));
  }
  if (!xSeparated && !ySeparated) {
    segments.push(
      hSeg(a.left, b.left, yMid),
      hSeg(right(a), right(b), yMid),
      vSeg(a.top, b.top, xMid),
      vSeg(bottom(a), bottom(b), xMid),
    );
  }
  return nonZero(segments);
}
```

- [ ] **Step 4: Run test to verify it passes**

Run: `npx vitest run src/lib/measure.test.ts`
Expected: PASS (9 tests)

- [ ] **Step 5: Commit**

```bash
git add src/lib/measure.ts src/lib/measure.test.ts
git commit -m "feat: redline geometry between two rects

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 2: Nearest siblings (`nearestOnEachSide`, `siblingGaps`)

**Files:**
- Modify: `src/lib/measure.ts`
- Test: `src/lib/measure.test.ts`

**Interfaces:**
- Consumes: Task 1 `Segment`, `hSeg`, `vSeg`, `overlapMid`; `elementLabel`, `GetStyle` from `src/lib/element-tree.ts`; `fakeStyle` from `src/lib/test-utils.ts`.
- Produces:
  - `type Side = 'top' | 'bottom' | 'right' | 'left'`
  - `const SIDE_ORDER: readonly Side[]` = `['top', 'bottom', 'right', 'left']`
  - `interface Candidate<T> { item: T; rect: RectLike }`
  - `interface Nearest<T> { side: Side; item: T; rect: RectLike; gap: number; segment: Segment }`
  - `nearestOnEachSide<T>(rect: RectLike, candidates: Candidate<T>[]): Nearest<T>[]` (at most one per side, in `SIDE_ORDER`)
  - `interface SiblingGap { side: Side; element: Element; label: string; gap: number; segment: Segment }`
  - `siblingGaps(el: Element, getStyle?: GetStyle): SiblingGap[]`

A candidate is on a side only if its projection overlaps the element's projection on the other axis (a sibling to the right must share some vertical range). The nearest per side wins.

- [ ] **Step 1: Write the failing test** (append to `src/lib/measure.test.ts`; merge the new names into the existing import line)

```ts
import { nearestOnEachSide, siblingGaps, SIDE_ORDER } from './measure';
import { fakeStyle } from './test-utils';

describe('nearestOnEachSide', () => {
  const me = r(100, 100, 100, 50);

  it('finds the nearest candidate on each side, in SIDE_ORDER', () => {
    const found = nearestOnEachSide(me, [
      { item: 'far-above', rect: r(100, 0, 100, 20) },
      { item: 'above', rect: r(120, 60, 50, 16) },
      { item: 'below', rect: r(100, 166, 100, 20) },
      { item: 'right', rect: r(208, 110, 40, 20) },
      { item: 'left', rect: r(40, 100, 50, 50) },
    ]);
    expect(found.map((f) => [f.side, f.item, f.gap])).toEqual([
      ['top', 'above', 24],
      ['bottom', 'below', 16],
      ['right', 'right', 8],
      ['left', 'left', 10],
    ]);
    expect(SIDE_ORDER).toEqual(['top', 'bottom', 'right', 'left']);
  });

  it('ignores candidates whose projection does not overlap (diagonal)', () => {
    expect(nearestOnEachSide(me, [{ item: 'diag', rect: r(300, 0, 20, 20) }])).toEqual([]);
  });

  it('gives a segment that spans the gap', () => {
    const [top] = nearestOnEachSide(me, [{ item: 'above', rect: r(100, 60, 100, 16) }]);
    expect(top.segment).toEqual({ axis: 'y', x1: 150, y1: 76, x2: 150, y2: 100, length: 24 });
  });
});

describe('siblingGaps', () => {
  const rect = (el: Element, left: number, top: number, width: number, height: number) => {
    el.getBoundingClientRect = () =>
      ({ left, top, width, height, right: left + width, bottom: top + height, x: left, y: top, toJSON: () => ({}) }) as DOMRect;
  };

  it('measures visible element siblings and skips hidden, zero-size and non-visual ones', () => {
    document.body.innerHTML = `
      <div id="p">
        <h2 class="title" id="a"></h2>
        <button class="cta" id="me"></button>
        <p class="note" id="b"></p>
        <span id="hidden"></span>
        <span id="empty"></span>
        <script id="s"></script>
      </div>`;
    const $ = (id: string) => document.getElementById(id)!;
    rect($('a'), 0, 0, 200, 40);
    rect($('me'), 0, 64, 200, 40);
    rect($('b'), 0, 120, 200, 20);
    rect($('hidden'), 0, 106, 200, 10);
    rect($('empty'), 0, 105, 0, 0);
    rect($('s'), 0, 105, 200, 10);
    const getStyle = (el: Element) =>
      fakeStyle(el.id === 'hidden' ? { display: 'block', visibility: 'hidden' } : { display: 'block', visibility: 'visible' });

    const gaps = siblingGaps($('me'), getStyle);
    expect(gaps.map((g) => [g.side, g.label, g.gap])).toEqual([
      ['top', 'h2#a', 24],
      ['bottom', 'p#b', 16],
    ]);
  });

  it('returns [] for an element without a parent element', () => {
    expect(siblingGaps(document.documentElement)).toEqual([]);
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npx vitest run src/lib/measure.test.ts`
Expected: FAIL with "nearestOnEachSide is not a function" (or a missing export error)

- [ ] **Step 3: Write minimal implementation** (append to `src/lib/measure.ts`; add the import at the top)

```ts
import { elementLabel, type GetStyle } from './element-tree';

export type Side = 'top' | 'bottom' | 'right' | 'left';
export const SIDE_ORDER: readonly Side[] = ['top', 'bottom', 'right', 'left'];

export interface Candidate<T> {
  item: T;
  rect: RectLike;
}

export interface Nearest<T> {
  side: Side;
  item: T;
  rect: RectLike;
  gap: number;
  segment: Segment;
}

export function nearestOnEachSide<T>(rect: RectLike, candidates: Candidate<T>[]): Nearest<T>[] {
  const best = new Map<Side, Nearest<T>>();
  for (const { item, rect: c } of candidates) {
    const xMid = overlapMid(rect.left, right(rect), c.left, right(c));
    const yMid = overlapMid(rect.top, bottom(rect), c.top, bottom(c));
    let found: Nearest<T> | null = null;
    if (xMid !== null && bottom(c) <= rect.top) {
      found = { side: 'top', item, rect: c, gap: rect.top - bottom(c), segment: vSeg(bottom(c), rect.top, xMid) };
    } else if (xMid !== null && c.top >= bottom(rect)) {
      found = { side: 'bottom', item, rect: c, gap: c.top - bottom(rect), segment: vSeg(bottom(rect), c.top, xMid) };
    } else if (yMid !== null && c.left >= right(rect)) {
      found = { side: 'right', item, rect: c, gap: c.left - right(rect), segment: hSeg(right(rect), c.left, yMid) };
    } else if (yMid !== null && right(c) <= rect.left) {
      found = { side: 'left', item, rect: c, gap: rect.left - right(c), segment: hSeg(right(c), rect.left, yMid) };
    }
    if (!found) continue;
    const current = best.get(found.side);
    if (!current || found.gap < current.gap) best.set(found.side, found);
  }
  return SIDE_ORDER.flatMap((side) => best.get(side) ?? []);
}

export interface SiblingGap {
  side: Side;
  element: Element;
  label: string;
  gap: number;
  segment: Segment;
}

const NON_VISUAL = new Set(['SCRIPT', 'STYLE', 'TEMPLATE', 'NOSCRIPT', 'LINK', 'META']);

const defaultGetStyle: GetStyle = (el) => (el.ownerDocument.defaultView ?? window).getComputedStyle(el);

const toRect = (r: DOMRect): RectLike => ({ top: r.top, left: r.left, width: r.width, height: r.height });

export function siblingGaps(el: Element, getStyle: GetStyle = defaultGetStyle): SiblingGap[] {
  const parent = el.parentElement;
  if (!parent) return [];
  const candidates: Candidate<Element>[] = [];
  for (const child of Array.from(parent.children)) {
    if (child === el || NON_VISUAL.has(child.tagName.toUpperCase())) continue;
    const style = getStyle(child);
    if (style.getPropertyValue('display') === 'none') continue;
    if (style.getPropertyValue('visibility') === 'hidden') continue;
    const rect = child.getBoundingClientRect();
    if (rect.width === 0 || rect.height === 0) continue;
    candidates.push({ item: child, rect: toRect(rect) });
  }
  return nearestOnEachSide(toRect(el.getBoundingClientRect()), candidates).map((n) => ({
    side: n.side,
    element: n.item,
    label: elementLabel(n.item),
    gap: n.gap,
    segment: n.segment,
  }));
}
```

- [ ] **Step 4: Run test to verify it passes**

Run: `npx vitest run src/lib/measure.test.ts`
Expected: PASS (all tests in the file)

- [ ] **Step 5: Commit**

```bash
git add src/lib/measure.ts src/lib/measure.test.ts
git commit -m "feat: nearest sibling gaps on each side

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 3: Value parsing and nudging

**Files:**
- Create: `src/lib/style-edit.ts`
- Test: `src/lib/style-edit.test.ts`

**Interfaces:**
- Consumes: nothing.
- Produces:
  - `type SpacingProp = 'padding-top' | 'padding-right' | 'padding-bottom' | 'padding-left' | 'margin-top' | 'margin-right' | 'margin-bottom' | 'margin-left' | 'row-gap' | 'column-gap'`
  - `const SPACING_PROPS: readonly SpacingProp[]`
  - `parseLength(input: string, rootFontSize: number): number | null` (px; `null` when invalid)
  - `allowsNegative(prop: SpacingProp): boolean`
  - `clampSpacing(prop: SpacingProp, px: number): number` (min 0 unless margin; rounded to 2 decimals)
  - `nudge(px: number, direction: 1 | -1, shift: boolean): number`

- [ ] **Step 1: Write the failing test**

```ts
// src/lib/style-edit.test.ts
import { describe, expect, it } from 'vitest';
import { allowsNegative, clampSpacing, nudge, parseLength, SPACING_PROPS } from './style-edit';

describe('parseLength', () => {
  it('reads bare numbers and px as px', () => {
    expect(parseLength('12', 16)).toBe(12);
    expect(parseLength(' 12.5px ', 16)).toBe(12.5);
    expect(parseLength('12PX', 16)).toBe(12);
    expect(parseLength('.5', 16)).toBe(0.5);
  });
  it('converts rem with the page root font size', () => {
    expect(parseLength('1.5rem', 16)).toBe(24);
    expect(parseLength('2rem', 10)).toBe(20);
  });
  it('accepts negative numbers (clamping is separate)', () => {
    expect(parseLength('-8', 16)).toBe(-8);
  });
  it('rejects anything else', () => {
    for (const bad of ['', 'abc', '12em', '12 px px', '1e3', 'calc(1px)', '12;color:red', '--1']) {
      expect(parseLength(bad, 16)).toBeNull();
    }
  });
});

describe('clampSpacing and allowsNegative', () => {
  it('allows negative values for margin only', () => {
    expect(allowsNegative('margin-left')).toBe(true);
    expect(allowsNegative('padding-left')).toBe(false);
    expect(allowsNegative('row-gap')).toBe(false);
    expect(clampSpacing('margin-top', -8)).toBe(-8);
    expect(clampSpacing('padding-top', -8)).toBe(0);
    expect(clampSpacing('column-gap', -1)).toBe(0);
  });
  it('rounds to 2 decimals', () => {
    expect(clampSpacing('padding-top', 1.23456)).toBe(1.23);
  });
});

describe('nudge', () => {
  it('steps 1px, or 10px with shift', () => {
    expect(nudge(12, 1, false)).toBe(13);
    expect(nudge(12, -1, false)).toBe(11);
    expect(nudge(12, 1, true)).toBe(22);
    expect(nudge(12, -1, true)).toBe(2);
  });
});

it('lists the ten spacing properties', () => {
  expect(SPACING_PROPS).toHaveLength(10);
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npx vitest run src/lib/style-edit.test.ts`
Expected: FAIL with "Failed to resolve import './style-edit'"

- [ ] **Step 3: Write minimal implementation**

```ts
// src/lib/style-edit.ts
export type SpacingProp =
  | 'padding-top'
  | 'padding-right'
  | 'padding-bottom'
  | 'padding-left'
  | 'margin-top'
  | 'margin-right'
  | 'margin-bottom'
  | 'margin-left'
  | 'row-gap'
  | 'column-gap';

export const SPACING_PROPS: readonly SpacingProp[] = [
  'padding-top',
  'padding-right',
  'padding-bottom',
  'padding-left',
  'margin-top',
  'margin-right',
  'margin-bottom',
  'margin-left',
  'row-gap',
  'column-gap',
];

const LENGTH = /^\s*(-?(?:\d+\.?\d*|\.\d+))\s*(px|rem)?\s*$/i;

/** Parse "12", "12px" or "1.5rem" into CSS px. Returns null for anything else. */
export function parseLength(input: string, rootFontSize: number): number | null {
  const match = LENGTH.exec(input);
  if (!match) return null;
  const n = parseFloat(match[1]);
  if (!Number.isFinite(n)) return null;
  return match[2]?.toLowerCase() === 'rem' ? n * rootFontSize : n;
}

export function allowsNegative(prop: SpacingProp): boolean {
  return prop.startsWith('margin-');
}

export function clampSpacing(prop: SpacingProp, px: number): number {
  const value = allowsNegative(prop) ? px : Math.max(0, px);
  return Math.round(value * 100) / 100;
}

export function nudge(px: number, direction: 1 | -1, shift: boolean): number {
  return px + direction * (shift ? 10 : 1);
}
```

- [ ] **Step 4: Run test to verify it passes**

Run: `npx vitest run src/lib/style-edit.test.ts`
Expected: PASS

- [ ] **Step 5: Commit**

```bash
git add src/lib/style-edit.ts src/lib/style-edit.test.ts
git commit -m "feat: parse and nudge spacing values

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 4: Edit store (apply, reset, reset all, subscribe)

**Files:**
- Modify: `src/lib/style-edit.ts`
- Test: `src/lib/style-edit.test.ts`

**Interfaces:**
- Consumes: nothing new.
- Produces (generic over CSS property names so Phase 4 can reuse it for colors and fonts):

```ts
export interface EditStore {
  /** Set an inline !important override. The first apply per property records the original inline value and priority. */
  apply(el: Element, property: string, value: string): void;
  /** Restore every property edited on el, exactly as it was. */
  reset(el: Element): void;
  resetAll(): void;
  /** property -> current edited value, for el only. */
  changes(el: Element): Record<string, string>;
  isEdited(el: Element, property?: string): boolean;
  /** Number of elements with at least one edit. */
  editedCount(): number;
  /** Bumps on every change. Stable between changes (for useSyncExternalStore). */
  version(): number;
  subscribe(listener: () => void): () => void;
}
export function createEditStore(): EditStore;
```

- [ ] **Step 1: Write the failing test** (append; merge `createEditStore` into the import)

```ts
import { createEditStore } from './style-edit';

describe('createEditStore', () => {
  const make = (style = '') => {
    const el = document.createElement('div');
    el.setAttribute('style', style);
    document.body.appendChild(el);
    return el;
  };

  it('applies an !important inline override and reports the change', () => {
    const store = createEditStore();
    const el = make();
    store.apply(el, 'padding-left', '32px');
    expect(el.style.getPropertyValue('padding-left')).toBe('32px');
    expect(el.style.getPropertyPriority('padding-left')).toBe('important');
    expect(store.changes(el)).toEqual({ 'padding-left': '32px' });
    expect(store.isEdited(el)).toBe(true);
    expect(store.isEdited(el, 'padding-left')).toBe(true);
    expect(store.isEdited(el, 'padding-top')).toBe(false);
    expect(store.editedCount()).toBe(1);
  });

  it('reset removes a property that had no inline value', () => {
    const store = createEditStore();
    const el = make();
    store.apply(el, 'padding-left', '32px');
    store.reset(el);
    expect(el.style.getPropertyValue('padding-left')).toBe('');
    expect(store.isEdited(el)).toBe(false);
    expect(store.editedCount()).toBe(0);
  });

  it('reset restores the original inline value and its priority, even after several applies', () => {
    const store = createEditStore();
    const el = make('margin-top: 4px !important; padding-top: 2px');
    store.apply(el, 'margin-top', '10px');
    store.apply(el, 'margin-top', '20px');
    store.apply(el, 'padding-top', '8px');
    expect(store.changes(el)).toEqual({ 'margin-top': '20px', 'padding-top': '8px' });
    store.reset(el);
    expect(el.style.getPropertyValue('margin-top')).toBe('4px');
    expect(el.style.getPropertyPriority('margin-top')).toBe('important');
    expect(el.style.getPropertyValue('padding-top')).toBe('2px');
    expect(el.style.getPropertyPriority('padding-top')).toBe('');
  });

  it('resetAll restores every element', () => {
    const store = createEditStore();
    const a = make();
    const b = make('row-gap: 3px');
    store.apply(a, 'padding-top', '1px');
    store.apply(b, 'row-gap', '9px');
    store.resetAll();
    expect(a.style.getPropertyValue('padding-top')).toBe('');
    expect(b.style.getPropertyValue('row-gap')).toBe('3px');
    expect(store.editedCount()).toBe(0);
  });

  it('notifies subscribers and bumps the version on each change; unsubscribe stops it', () => {
    const store = createEditStore();
    const el = make();
    let calls = 0;
    const off = store.subscribe(() => calls++);
    const v0 = store.version();
    store.apply(el, 'padding-top', '1px');
    expect(store.version()).toBe(v0 + 1);
    store.reset(el);
    expect(calls).toBe(2);
    store.reset(el); // nothing to reset: no notification
    store.resetAll(); // nothing to reset: no notification
    expect(calls).toBe(2);
    off();
    store.apply(el, 'padding-top', '2px');
    expect(calls).toBe(2);
  });

  it('changes() of an unedited element is empty', () => {
    expect(createEditStore().changes(make())).toEqual({});
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npx vitest run src/lib/style-edit.test.ts`
Expected: FAIL with "createEditStore is not a function" (or a missing export error)

- [ ] **Step 3: Write minimal implementation** (append to `src/lib/style-edit.ts`)

```ts
export interface EditStore {
  apply(el: Element, property: string, value: string): void;
  reset(el: Element): void;
  resetAll(): void;
  changes(el: Element): Record<string, string>;
  isEdited(el: Element, property?: string): boolean;
  editedCount(): number;
  version(): number;
  subscribe(listener: () => void): () => void;
}

type Styled = Element & ElementCSSInlineStyle;

interface Entry {
  original: string;
  priority: string;
  value: string;
}

const hasInlineStyle = (el: Element): el is Styled =>
  'style' in el && typeof (el as Styled).style?.setProperty === 'function';

function restore(el: Element, props: Map<string, Entry>): void {
  if (!hasInlineStyle(el)) return;
  for (const [property, entry] of props) {
    if (entry.original === '') el.style.removeProperty(property);
    else el.style.setProperty(property, entry.original, entry.priority);
  }
}

export function createEditStore(): EditStore {
  const edits = new Map<Element, Map<string, Entry>>();
  const listeners = new Set<() => void>();
  let version = 0;
  const emit = () => {
    version += 1;
    for (const listener of listeners) listener();
  };

  return {
    apply(el, property, value) {
      if (!hasInlineStyle(el)) return;
      let props = edits.get(el);
      if (!props) {
        props = new Map();
        edits.set(el, props);
      }
      const entry = props.get(property) ?? {
        original: el.style.getPropertyValue(property),
        priority: el.style.getPropertyPriority(property),
        value,
      };
      entry.value = value;
      props.set(property, entry);
      el.style.setProperty(property, value, 'important');
      emit();
    },
    reset(el) {
      const props = edits.get(el);
      if (!props) return;
      restore(el, props);
      edits.delete(el);
      emit();
    },
    resetAll() {
      if (edits.size === 0) return;
      for (const [el, props] of edits) restore(el, props);
      edits.clear();
      emit();
    },
    changes(el) {
      const out: Record<string, string> = {};
      for (const [property, entry] of edits.get(el) ?? []) out[property] = entry.value;
      return out;
    },
    isEdited(el, property) {
      const props = edits.get(el);
      if (!props) return false;
      return property === undefined ? props.size > 0 : props.has(property);
    },
    editedCount: () => edits.size,
    version: () => version,
    subscribe(listener) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
  };
}
```

- [ ] **Step 4: Run test to verify it passes**

Run: `npx vitest run src/lib/style-edit.test.ts`
Expected: PASS

- [ ] **Step 5: Commit**

```bash
git add src/lib/style-edit.ts src/lib/style-edit.test.ts
git commit -m "feat: edit store with exact reset of inline styles

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 5: Copy CSS text (`buildCss`)

**Files:**
- Modify: `src/lib/style-edit.ts`
- Test: `src/lib/style-edit.test.ts`

**Interfaces:**
- Consumes: nothing new.
- Produces: `buildCss(changes: Record<string, string>, current: (property: string) => string): string`. One declaration per line. If any padding side changed, emit the full `padding` shorthand, using `current()` for the sides that did not change, and the same for `margin`. If any gap changed, emit `gap: <row>;` when row equals column, else `gap: <row> <column>;`. Other properties are emitted as they are, in insertion order. Returns `''` when there are no changes.

- [ ] **Step 1: Write the failing test** (append; merge `buildCss` into the import)

```ts
import { buildCss } from './style-edit';

describe('buildCss', () => {
  const computed: Record<string, string> = {
    'padding-top': '12px',
    'padding-right': '24px',
    'padding-bottom': '12px',
    'padding-left': '24px',
    'margin-top': '16px',
    'margin-right': '0px',
    'margin-bottom': '16px',
    'margin-left': '0px',
    'row-gap': '8px',
    'column-gap': '8px',
  };
  const current = (p: string) => computed[p] ?? '';

  it('is empty without changes', () => {
    expect(buildCss({}, current)).toBe('');
  });

  it('collapses padding with current values for unchanged sides (spec example)', () => {
    expect(
      buildCss({ 'padding-left': '32px', 'padding-right': '32px', 'row-gap': '16px', 'column-gap': '16px' }, current),
    ).toBe('padding: 12px 32px;\ngap: 16px;');
  });

  it('uses the shortest shorthand', () => {
    expect(buildCss({ 'padding-top': '24px', 'padding-bottom': '24px' }, current)).toBe('padding: 24px;');
    expect(buildCss({ 'margin-top': '4px' }, current)).toBe('margin: 4px 0px 16px;');
    expect(buildCss({ 'margin-left': '8px' }, current)).toBe('margin: 16px 0px 16px 8px;');
  });

  it('writes two gap values when row and column differ', () => {
    expect(buildCss({ 'column-gap': '20px' }, current)).toBe('gap: 8px 20px;');
  });

  it('keeps other properties as they are (Phase 4 reuse)', () => {
    expect(buildCss({ color: 'red' }, current)).toBe('color: red;');
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npx vitest run src/lib/style-edit.test.ts`
Expected: FAIL with "buildCss is not a function" (or a missing export error)

- [ ] **Step 3: Write minimal implementation** (append to `src/lib/style-edit.ts`)

```ts
const SIDES = ['top', 'right', 'bottom', 'left'] as const;

function collapseSides([t, r, b, l]: string[]): string {
  if (t === r && r === b && b === l) return t;
  if (t === b && r === l) return `${t} ${r}`;
  if (r === l) return `${t} ${r} ${b}`;
  return `${t} ${r} ${b} ${l}`;
}

export function buildCss(changes: Record<string, string>, current: (property: string) => string): string {
  const lines: string[] = [];
  const done = new Set<string>();
  const valueOf = (p: string) => changes[p] ?? current(p);

  for (const box of ['padding', 'margin']) {
    const sides = SIDES.map((s) => `${box}-${s}`);
    if (!sides.some((p) => p in changes)) continue;
    lines.push(`${box}: ${collapseSides(sides.map(valueOf))};`);
    for (const p of sides) done.add(p);
  }

  if ('row-gap' in changes || 'column-gap' in changes) {
    const row = valueOf('row-gap');
    const column = valueOf('column-gap');
    lines.push(row === column ? `gap: ${row};` : `gap: ${row} ${column};`);
    done.add('row-gap');
    done.add('column-gap');
  }

  for (const [property, value] of Object.entries(changes)) {
    if (!done.has(property)) lines.push(`${property}: ${value};`);
  }
  return lines.join('\n');
}
```

- [ ] **Step 4: Run test to verify it passes**

Run: `npx vitest run src/lib/style-edit.test.ts`
Expected: PASS

- [ ] **Step 5: Commit**

```bash
git add src/lib/style-edit.ts src/lib/style-edit.test.ts
git commit -m "feat: build Copy CSS text with shorthand collapse

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 6: Layout info (display kind, label, gaps)

**Files:**
- Modify: `src/lib/types.ts`, `src/lib/box-model.ts`, `src/lib/inspect.ts`
- Test: `src/lib/box-model.test.ts`

**Interfaces:**
- Consumes: `StyleLike`, `fakeStyle`.
- Produces:

```ts
// src/lib/types.ts
export type LayoutKind = 'flex' | 'grid' | 'other';
export interface LayoutInfo {
  display: string;
  kind: LayoutKind;
  /** "flex row", "flex column", "grid", or the display value ("block", "inline", …). */
  label: string;
  /** CSS px; 0 for "normal". */
  rowGap: number;
  columnGap: number;
}
// InspectData gains:  layout: LayoutInfo;

// src/lib/box-model.ts
export function getLayoutInfo(style: StyleLike): LayoutInfo;
```

- [ ] **Step 1: Write the failing test** (append to `src/lib/box-model.test.ts`; merge imports)

```ts
import { getLayoutInfo } from './box-model';
import { fakeStyle } from './test-utils';

describe('getLayoutInfo', () => {
  it('reads flex row and column, with gaps', () => {
    expect(
      getLayoutInfo(fakeStyle({ display: 'flex', 'flex-direction': 'row', 'row-gap': '8px', 'column-gap': '16px' })),
    ).toEqual({ display: 'flex', kind: 'flex', label: 'flex row', rowGap: 8, columnGap: 16 });
    expect(getLayoutInfo(fakeStyle({ display: 'inline-flex', 'flex-direction': 'column-reverse' })).label).toBe(
      'flex column',
    );
  });

  it('reads grid and inline-grid', () => {
    expect(getLayoutInfo(fakeStyle({ display: 'grid', 'row-gap': 'normal' }))).toEqual({
      display: 'grid',
      kind: 'grid',
      label: 'grid',
      rowGap: 0,
      columnGap: 0,
    });
    expect(getLayoutInfo(fakeStyle({ display: 'inline-grid' })).kind).toBe('grid');
  });

  it('labels other displays with their value', () => {
    expect(getLayoutInfo(fakeStyle({ display: 'block' }))).toMatchObject({ kind: 'other', label: 'block' });
    expect(getLayoutInfo(fakeStyle({})).label).toBe('inline');
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npx vitest run src/lib/box-model.test.ts`
Expected: FAIL with "getLayoutInfo is not a function" (or a missing export error)

- [ ] **Step 3: Write minimal implementation**

Add `LayoutKind` and `LayoutInfo` (above) to `src/lib/types.ts`, and add `layout: LayoutInfo;` to `InspectData` after `box: BoxModel;`.

Append to `src/lib/box-model.ts` (add `LayoutInfo` to its type import):

```ts
export function getLayoutInfo(style: StyleLike): LayoutInfo {
  const display = style.getPropertyValue('display') || 'inline';
  const kind = display === 'flex' || display === 'inline-flex'
    ? 'flex'
    : display === 'grid' || display === 'inline-grid'
      ? 'grid'
      : 'other';
  const direction = style.getPropertyValue('flex-direction');
  const label =
    kind === 'flex' ? `flex ${direction.startsWith('column') ? 'column' : 'row'}` : kind === 'grid' ? 'grid' : display;
  return { display, kind, label, rowGap: px(style, 'row-gap'), columnGap: px(style, 'column-gap') };
}
```

In `src/lib/inspect.ts`, import `getLayoutInfo` beside `getBoxModel`, and in `inspectElement` add `layout: getLayoutInfo(style),` after `box: getBoxModel(style, rect),`.

- [ ] **Step 4: Run tests and type check**

Run: `npx vitest run src/lib && npm run compile`
Expected: PASS, no type errors

- [ ] **Step 5: Commit**

```bash
git add src/lib/types.ts src/lib/box-model.ts src/lib/box-model.test.ts src/lib/inspect.ts
git commit -m "feat: layout info (flex/grid label and gaps) in inspect data

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 7: Keyboard: M key, Esc order, real target inside the closed shadow root

**Files:**
- Modify: `src/lib/keyboard.ts`
- Test: `src/lib/keyboard.test.ts`

**Interfaces:**
- Consumes: nothing new.
- Produces:
  - `KeyAction` gains `'toggle-measure'`. `mapKey` returns it for `m`/`M` only when `state.inspecting && state.hasSelection`.
  - `interface ExitState { picking: boolean; busy: boolean; measuring: boolean; inspecting: boolean }`
  - `type ExitStep = 'cancel-pick' | 'ignore' | 'exit-measure' | 'exit-inspect' | 'close'`
  - `exitStep(s: ExitState): ExitStep`. `picking` = the picker waits for a click; `busy` = the picker is capturing.
  - `keyTarget(path: EventTarget[], fallback: EventTarget | null, host: Element, uiRoot: Node | null): EventTarget | null`. The panel's shadow root is closed, so a window listener sees the host as `composedPath()[0]` for keys typed in panel inputs. When the first path item is the host and `uiRoot` has an `activeElement`, return that element. Otherwise return `path[0] ?? fallback`.

- [ ] **Step 1: Write the failing test** (edit `src/lib/keyboard.test.ts`)

In the existing test "ignores modified keys, editable targets and unbound keys", replace `expect(mapKey(key('m'), state)).toBeNull();` with `expect(mapKey(key('x'), state)).toBeNull();`. Then append:

```ts
import { exitStep, keyTarget } from './keyboard';

describe('M key', () => {
  it('maps m/M to toggle-measure only while inspecting with a selection', () => {
    expect(mapKey(key('m'), state)).toBe('toggle-measure');
    expect(mapKey(key('M'), state)).toBe('toggle-measure');
    expect(mapKey(key('m'), { inspecting: true, hasSelection: false })).toBeNull();
    expect(mapKey(key('m'), { inspecting: false, hasSelection: true })).toBeNull();
    expect(mapKey(key('m', { targetIsEditable: true }), state)).toBeNull();
    expect(mapKey(key('m', { altKey: true }), state)).toBeNull();
  });
});

describe('exitStep', () => {
  const base = { picking: false, busy: false, measuring: false, inspecting: false };
  it('follows: cancel pick, then measure, then inspect, then close', () => {
    expect(exitStep({ ...base, picking: true, measuring: true, inspecting: true })).toBe('cancel-pick');
    expect(exitStep({ ...base, busy: true, measuring: true })).toBe('ignore');
    expect(exitStep({ ...base, measuring: true, inspecting: true })).toBe('exit-measure');
    expect(exitStep({ ...base, inspecting: true })).toBe('exit-inspect');
    expect(exitStep(base)).toBe('close');
  });
});

describe('keyTarget', () => {
  it('returns the focused element inside our shadow root when the path starts at the host', () => {
    const host = document.createElement('div');
    const root = host.attachShadow({ mode: 'open' });
    const input = document.createElement('input');
    root.appendChild(input);
    document.body.appendChild(host);
    input.focus();
    expect(keyTarget([host, document.body], host, host, root)).toBe(input);
  });

  it('returns path[0] for page targets, or the fallback for an empty path', () => {
    const host = document.createElement('div');
    const page = document.createElement('p');
    expect(keyTarget([page], page, host, null)).toBe(page);
    expect(keyTarget([], page, host, null)).toBe(page);
  });

  it('returns the host when our root has nothing focused', () => {
    const host = document.createElement('div');
    const root = host.attachShadow({ mode: 'open' });
    expect(keyTarget([host], host, host, root)).toBe(host);
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npx vitest run src/lib/keyboard.test.ts`
Expected: FAIL ("exitStep is not a function", and the M key test fails)

- [ ] **Step 3: Write minimal implementation** (edit `src/lib/keyboard.ts`)

Change the `KeyAction` type and add the `m` case to `mapKey`:

```ts
export type KeyAction = 'toggle-inspect' | 'toggle-measure' | 'exit' | 'select-parent' | 'select-child';
```

```ts
    case 'm':
    case 'M':
      return state.inspecting && state.hasSelection ? 'toggle-measure' : null;
```

Append:

```ts
export interface ExitState {
  picking: boolean;
  busy: boolean;
  measuring: boolean;
  inspecting: boolean;
}

export type ExitStep = 'cancel-pick' | 'ignore' | 'exit-measure' | 'exit-inspect' | 'close';

export function exitStep(s: ExitState): ExitStep {
  if (s.picking) return 'cancel-pick';
  if (s.busy) return 'ignore';
  if (s.measuring) return 'exit-measure';
  if (s.inspecting) return 'exit-inspect';
  return 'close';
}

export function keyTarget(
  path: EventTarget[],
  fallback: EventTarget | null,
  host: Element,
  uiRoot: Node | null,
): EventTarget | null {
  const first = path[0] ?? fallback;
  if (first === host && uiRoot && 'activeElement' in uiRoot) {
    const active = (uiRoot as DocumentOrShadowRoot).activeElement;
    if (active) return active;
  }
  return first;
}
```

- [ ] **Step 4: Run test to verify it passes**

Run: `npx vitest run src/lib/keyboard.test.ts`
Expected: PASS

- [ ] **Step 5: Commit**

```bash
git add src/lib/keyboard.ts src/lib/keyboard.test.ts
git commit -m "feat: M key, Esc order and real key target in closed shadow root

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 8: Redlines on the page overlay

**Files:**
- Create: `src/ui/Redlines.tsx`
- Modify: `src/ui/Overlay.tsx`
- Test: `src/ui/Overlay.test.tsx`

**Interfaces:**
- Consumes: Task 1 `Segment`, `measureBetween`; Task 2 `siblingGaps`; `formatNumber`.
- Produces:
  - `Redlines({ segments }: { segments: Segment[] })`: draws each segment with `length > 0` as a 1px rose line (`data-testid="redline"`) with a px label.
  - `OverlayProps` gains `measureTo: Element | null`. When `selected` and `measureTo` are both set, the overlay draws `measureBetween(selected, measureTo)` and a dashed outline around `measureTo`. When only `selected` is set, it draws the sibling gap segments of `selected`. Hover-only shows no redlines.

- [ ] **Step 1: Write the failing test** (replace `src/ui/Overlay.test.tsx`)

```tsx
import { render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { Overlay } from './Overlay';

const place = (el: Element, left: number, top: number, width: number, height: number) => {
  el.getBoundingClientRect = () =>
    ({ left, top, width, height, right: left + width, bottom: top + height, x: left, y: top, toJSON: () => ({}) }) as DOMRect;
};

afterEach(() => {
  document.body.innerHTML = '';
});

describe('Overlay', () => {
  it('shows the W × H label of the target element', () => {
    const el = document.createElement('div');
    document.body.appendChild(el);
    place(el, 20, 10, 100.5, 40);
    render(<Overlay hovered={el} selected={null} measureTo={null} />);
    expect(screen.getByText('100.5 × 40')).toBeTruthy();
    expect(screen.queryAllByTestId('redline')).toHaveLength(0);
  });

  it('renders nothing without a target', () => {
    const { container } = render(<Overlay hovered={null} selected={null} measureTo={null} />);
    expect(container.textContent).toBe('');
  });

  it('draws sibling gap redlines for the selected element', () => {
    document.body.innerHTML = '<div><h2 id="a"></h2><button id="me"></button></div>';
    place(document.getElementById('a')!, 0, 0, 200, 40);
    place(document.getElementById('me')!, 0, 64, 200, 40);
    render(<Overlay hovered={null} selected={document.getElementById('me')} measureTo={null} />);
    expect(screen.getAllByTestId('redline')).toHaveLength(1);
    expect(screen.getByText('24')).toBeTruthy();
  });

  it('draws A-to-B redlines instead of sibling gaps while measuring', () => {
    document.body.innerHTML = '<div><h2 id="a"></h2><button id="me"></button></div><p id="b"></p>';
    place(document.getElementById('a')!, 0, 0, 200, 40);
    place(document.getElementById('me')!, 0, 64, 100, 50);
    place(document.getElementById('b')!, 140, 74, 60, 20);
    render(
      <Overlay hovered={null} selected={document.getElementById('me')} measureTo={document.getElementById('b')} />,
    );
    expect(screen.getAllByTestId('redline')).toHaveLength(1);
    expect(screen.getByText('40')).toBeTruthy();
    expect(screen.queryByText('24')).toBeNull();
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npx vitest run src/ui/Overlay.test.tsx`
Expected: FAIL (no element with `data-testid="redline"`)

- [ ] **Step 3: Write minimal implementation**

```tsx
// src/ui/Redlines.tsx
import type { Segment } from '../lib/measure';
import { formatNumber } from '../lib/units';

const RED = 'rgb(244, 63, 94)';

export function Redlines({ segments }: { segments: Segment[] }) {
  return (
    <>
      {segments
        .filter((s) => s.length > 0)
        .map((s, i) => {
          const horizontal = s.axis === 'x';
          return (
            <div key={i}>
              <div
                data-testid="redline"
                className="absolute"
                style={{
                  left: s.x1,
                  top: s.y1,
                  width: horizontal ? s.length : 1,
                  height: horizontal ? 1 : s.length,
                  backgroundColor: RED,
                }}
              />
              <div
                className="absolute whitespace-nowrap rounded px-1 font-mono text-[10px] font-semibold text-white"
                style={{
                  backgroundColor: RED,
                  left: horizontal ? s.x1 + s.length / 2 : s.x1 + 4,
                  top: horizontal ? s.y1 + 4 : s.y1 + s.length / 2,
                  transform: horizontal ? 'translateX(-50%)' : 'translateY(-50%)',
                }}
              >
                {formatNumber(s.length)}
              </div>
            </div>
          );
        })}
    </>
  );
}
```

In `src/ui/Overlay.tsx`:
- Import `measureBetween`, `siblingGaps` from `../lib/measure` and `Redlines` from `./Redlines`.
- Change `OverlayProps` and `Overlay` to:

```tsx
export interface OverlayProps {
  hovered: Element | null;
  selected: Element | null;
  measureTo: Element | null;
}

const rectOf = (el: Element) => {
  const r = el.getBoundingClientRect();
  return { top: r.top, left: r.left, width: r.width, height: r.height };
};

export function Overlay({ hovered, selected, measureTo }: OverlayProps) {
  useViewportTick(hovered !== null || selected !== null);
  const target = selected ?? hovered;
  const measuring = selected !== null && selected.isConnected && measureTo !== null && measureTo.isConnected;
  const segments = measuring
    ? measureBetween(rectOf(selected), rectOf(measureTo))
    : selected && selected.isConnected
      ? siblingGaps(selected).map((g) => g.segment)
      : [];
  const outlined = measuring ? measureTo : hovered;
  const showOutline =
    selected !== null && outlined !== null && outlined !== selected && outlined.isConnected;
  return (
    <>
      {target && <BoxOverlay element={target} />}
      <Redlines segments={segments} />
      {showOutline && (
        <div className="absolute border border-dashed border-sky-400" style={place(outlined.getBoundingClientRect())} />
      )}
    </>
  );
}
```

`App.tsx` now fails the type check until Task 11 passes `measureTo`. To keep this task green, also change the one `<Overlay … />` line in `src/ui/App.tsx` to `<Overlay hovered={hovered} selected={selected} measureTo={null} />`.

- [ ] **Step 4: Run tests and type check**

Run: `npx vitest run src/ui/Overlay.test.tsx && npm run compile`
Expected: PASS, no type errors

- [ ] **Step 5: Commit**

```bash
git add src/ui/Redlines.tsx src/ui/Overlay.tsx src/ui/Overlay.test.tsx src/ui/App.tsx
git commit -m "feat: sibling and A-to-B redlines on the overlay

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 9: `SpacingField` (type, Enter, Esc, arrows)

**Files:**
- Create: `src/ui/SpacingField.tsx`
- Test: `src/ui/SpacingField.test.tsx`

**Interfaces:**
- Consumes: Task 3 `SpacingProp`, `parseLength`, `clampSpacing`, `nudge`; `formatNumber`.
- Produces:

```ts
export interface SpacingFieldProps {
  /** Accessible name, e.g. "padding horizontal". */
  label: string;
  /** Property whose clamping rule applies (margin may go negative). */
  property: SpacingProp;
  /** Current value in px. */
  value: number;
  edited: boolean;
  rootFontSize: number;
  /** Short visible prefix such as "T", or an icon. */
  prefix?: ReactNode;
  onCommit: (px: number) => void;
}
export function SpacingField(props: SpacingFieldProps): JSX.Element;
```

Behavior: typing changes only the draft. Enter or blur commits `clampSpacing(property, parseLength(draft))`. If the text is invalid, the field goes back to `value` and does not commit. If the new value equals `value`, it does not commit. Escape drops the draft and blurs. ↑/↓ commit `clampSpacing(property, nudge(base, ±1, shift))` right away, where `base` = the parsed draft or `value`. An edited field shows its value in sky blue (`data-edited="true"`).

- [ ] **Step 1: Write the failing test**

```tsx
// src/ui/SpacingField.test.tsx
import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { SpacingField } from './SpacingField';

const setup = (over: Partial<Parameters<typeof SpacingField>[0]> = {}) => {
  const onCommit = vi.fn();
  render(
    <SpacingField label="padding horizontal" property="padding-left" value={24} edited={false} rootFontSize={16} onCommit={onCommit} {...over} />,
  );
  return { onCommit, input: screen.getByLabelText('padding horizontal') as HTMLInputElement };
};

describe('SpacingField', () => {
  it('shows the value and commits a typed px value on Enter', () => {
    const { onCommit, input } = setup();
    expect(input.value).toBe('24');
    fireEvent.change(input, { target: { value: '32' } });
    expect(onCommit).not.toHaveBeenCalled();
    fireEvent.keyDown(input, { key: 'Enter' });
    expect(onCommit).toHaveBeenCalledWith(32);
  });

  it('converts rem and commits on blur', () => {
    const { onCommit, input } = setup({ value: 16 });
    fireEvent.change(input, { target: { value: '1.5rem' } });
    fireEvent.blur(input);
    expect(onCommit).toHaveBeenCalledWith(24);
  });

  it('reverts invalid text without committing', () => {
    const { onCommit, input } = setup();
    fireEvent.change(input, { target: { value: 'abc' } });
    fireEvent.keyDown(input, { key: 'Enter' });
    expect(onCommit).not.toHaveBeenCalled();
    expect(input.value).toBe('24');
  });

  it('Escape drops the draft', () => {
    const { onCommit, input } = setup();
    fireEvent.change(input, { target: { value: '99' } });
    fireEvent.keyDown(input, { key: 'Escape' });
    expect(input.value).toBe('24');
    fireEvent.blur(input);
    expect(onCommit).not.toHaveBeenCalled();
  });

  it('arrows nudge by 1, Shift by 10', () => {
    const { onCommit, input } = setup();
    fireEvent.keyDown(input, { key: 'ArrowUp' });
    expect(onCommit).toHaveBeenLastCalledWith(25);
    fireEvent.keyDown(input, { key: 'ArrowDown', shiftKey: true });
    expect(onCommit).toHaveBeenLastCalledWith(14);
  });

  it('clamps padding at 0', () => {
    const pad = setup({ value: 0 });
    fireEvent.keyDown(pad.input, { key: 'ArrowDown' });
    expect(pad.onCommit).not.toHaveBeenCalled();
  });

  it('margin may go negative', () => {
    const { onCommit, input } = setup({ property: 'margin-left', value: 0, label: 'margin left' });
    fireEvent.keyDown(input, { key: 'ArrowDown' });
    expect(onCommit).toHaveBeenCalledWith(-1);
  });

  it('marks edited values', () => {
    const { input } = setup({ edited: true });
    expect(input.getAttribute('data-edited')).toBe('true');
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npx vitest run src/ui/SpacingField.test.tsx`
Expected: FAIL with "Failed to resolve import './SpacingField'"

- [ ] **Step 3: Write minimal implementation**

```tsx
// src/ui/SpacingField.tsx
import { useState, type KeyboardEvent, type ReactNode } from 'react';
import { clampSpacing, nudge, parseLength, type SpacingProp } from '../lib/style-edit';
import { formatNumber } from '../lib/units';

export interface SpacingFieldProps {
  label: string;
  property: SpacingProp;
  value: number;
  edited: boolean;
  rootFontSize: number;
  prefix?: ReactNode;
  onCommit: (px: number) => void;
}

export function SpacingField({ label, property, value, edited, rootFontSize, prefix, onCommit }: SpacingFieldProps) {
  const [draft, setDraft] = useState<string | null>(null);
  const shown = draft ?? formatNumber(value);

  const commitPx = (px: number) => {
    const next = clampSpacing(property, px);
    if (next !== value) onCommit(next);
  };

  const commitDraft = () => {
    if (draft === null) return;
    const px = parseLength(draft, rootFontSize);
    setDraft(null);
    if (px !== null) commitPx(px);
  };

  const onKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      commitDraft();
    } else if (e.key === 'Escape') {
      e.preventDefault();
      setDraft(null);
      e.currentTarget.blur();
    } else if (e.key === 'ArrowUp' || e.key === 'ArrowDown') {
      e.preventDefault();
      const base = (draft !== null ? parseLength(draft, rootFontSize) : null) ?? value;
      setDraft(null);
      commitPx(nudge(base, e.key === 'ArrowUp' ? 1 : -1, e.shiftKey));
    }
  };

  return (
    <label className="flex h-[30px] min-w-0 flex-1 items-center gap-1.5 rounded-md border border-neutral-200 bg-white px-2 focus-within:outline focus-within:outline-2 focus-within:outline-sky-500 hover:border-neutral-400 dark:border-neutral-700 dark:bg-neutral-950">
      {prefix !== undefined && <span className="flex-none text-[10px] text-neutral-500">{prefix}</span>}
      <input
        aria-label={label}
        inputMode="decimal"
        data-edited={edited ? 'true' : 'false'}
        value={shown}
        onChange={(e) => setDraft(e.target.value)}
        onKeyDown={onKeyDown}
        onBlur={commitDraft}
        className={`w-full min-w-0 bg-transparent font-mono text-xs outline-none ${edited ? 'font-semibold text-sky-600 dark:text-sky-400' : ''}`}
      />
    </label>
  );
}
```

- [ ] **Step 4: Run test to verify it passes**

Run: `npx vitest run src/ui/SpacingField.test.tsx`
Expected: PASS

- [ ] **Step 5: Commit**

```bash
git add src/ui/SpacingField.tsx src/ui/SpacingField.test.tsx
git commit -m "feat: editable spacing field with nudge keys

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 10: `LayoutSection` (wireframe B), replacing `BoxSection`

**Files:**
- Create: `src/ui/sections/LayoutSection.tsx`
- Test: `src/ui/sections/LayoutSection.test.tsx`
- Delete: `src/ui/sections/BoxSection.tsx`, `src/ui/sections/BoxSection.test.tsx` (after Task 11 switches `Details`; in this task leave them in place)

**Interfaces:**
- Consumes: `BoxModel`, `LayoutInfo` (Task 6); `SiblingGap`, `SIDE_ORDER`, `Side` (Task 2); `EditStore`, `buildCss`, `SpacingProp` (Tasks 3–5); `SpacingField` (Task 9); `Section`, `CopyValue`, `copyText`, `formatNumber`, `formatPx`, `pxToRem`, `edgesShorthand`.
- Produces:

```ts
export interface LayoutSectionProps {
  element: Element;
  box: BoxModel;
  layout: LayoutInfo;
  rootFontSize: number;
  gaps: SiblingGap[];
  edits: EditStore;
}
export function LayoutSection(props: LayoutSectionProps): JSX.Element;
```

Layout, top to bottom (wireframe B):
1. Section title "Layout". On the right: `{W} × {H} · {layout.label}`, then the text `edited` (sky) when `edits.isEdited(element)`.
2. **Padding**: two fields, "padding horizontal" (value = left; commit sets `padding-left` and `padding-right`) and "padding vertical" (value = top; commit sets `padding-top` and `padding-bottom`), plus a toggle button `aria-label="Edit each side"` with `aria-pressed`. Four fields (labels "padding top/right/bottom/left", prefixes T/R/B/L) show when the toggle is on, or when left ≠ right or top ≠ bottom.
3. **Margin**: four fields, labels "margin top/right/bottom/left", prefixes T/R/B/L, in a 2×2 grid.
4. **Gap** (only when `layout.kind !== 'other'`): "column gap" (prefix ↔) and "row gap" (prefix ↕).
5. **Border** (read-only, only when any border width > 0): `CopyValue` of `edgesShorthand(box.border, formatPx)`.
6. **Spacing to siblings**: 2×2 grid in `SIDE_ORDER` with arrows ↑ ↓ → ←. A found side is a button: the arrow + label on line one, `formatPx(gap)` on line two, `title` = `${pxToRem(gap, rootFontSize)} · click to copy`. Click copies `formatPx(gap)`. A missing side shows `← none` as plain text.
7. **CSS preview**: when `buildCss(edits.changes(element), computed)` is not empty, a `<pre>` shows it. `computed = (p) => getComputedStyle(element).getPropertyValue(p)`.
8. **Footer**: buttons Reset (disabled when the element is not edited), Reset all (disabled when `edits.editedCount() === 0`), Copy CSS (disabled when the CSS is empty; copies it).

Every commit writes `edits.apply(element, prop, `${formatNumber(px)}px`)`.

- [ ] **Step 1: Write the failing test**

```tsx
// src/ui/sections/LayoutSection.test.tsx
import { fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('../../lib/clipboard', () => ({ copyText: vi.fn(() => Promise.resolve(true)) }));

import { copyText } from '../../lib/clipboard';
import { createEditStore, type EditStore } from '../../lib/style-edit';
import type { BoxModel, LayoutInfo } from '../../lib/types';
import { LayoutSection } from './LayoutSection';

const box = (padding = { top: 12, right: 24, bottom: 12, left: 24 }): BoxModel => ({
  width: 176,
  height: 44,
  margin: { top: 16, right: 0, bottom: 16, left: 0 },
  border: { top: 0, right: 0, bottom: 0, left: 0 },
  padding,
});
const flex: LayoutInfo = { display: 'flex', kind: 'flex', label: 'flex row', rowGap: 8, columnGap: 8 };
const block: LayoutInfo = { display: 'block', kind: 'other', label: 'block', rowGap: 0, columnGap: 0 };

let el: HTMLElement;
let edits: EditStore;

beforeEach(() => {
  el = document.createElement('button');
  el.setAttribute('style', 'padding: 12px 24px; margin: 16px 0; display: flex; gap: 8px');
  document.body.appendChild(el);
  edits = createEditStore();
  vi.mocked(copyText).mockClear();
});
afterEach(() => {
  document.body.innerHTML = '';
});

const renderIt = (over: Partial<Parameters<typeof LayoutSection>[0]> = {}) =>
  render(<LayoutSection element={el} box={box()} layout={flex} rootFontSize={16} gaps={[]} edits={edits} {...over} />);

describe('LayoutSection', () => {
  it('shows size and layout label, two padding fields and four margin fields', () => {
    renderIt();
    expect(screen.getByText('176 × 44 · flex row')).toBeTruthy();
    expect((screen.getByLabelText('padding horizontal') as HTMLInputElement).value).toBe('24');
    expect((screen.getByLabelText('padding vertical') as HTMLInputElement).value).toBe('12');
    expect(screen.queryByLabelText('padding top')).toBeNull();
    expect((screen.getByLabelText('margin top') as HTMLInputElement).value).toBe('16');
    expect(screen.getByLabelText('margin left')).toBeTruthy();
  });

  it('editing horizontal padding writes both sides as !important and marks the section edited', () => {
    renderIt();
    const h = screen.getByLabelText('padding horizontal');
    fireEvent.change(h, { target: { value: '32' } });
    fireEvent.keyDown(h, { key: 'Enter' });
    expect(el.style.getPropertyValue('padding-left')).toBe('32px');
    expect(el.style.getPropertyValue('padding-right')).toBe('32px');
    expect(el.style.getPropertyPriority('padding-left')).toBe('important');
    expect(edits.changes(el)).toEqual({ 'padding-left': '32px', 'padding-right': '32px' });
  });

  it('opens four padding fields when sides differ or the toggle is pressed', () => {
    const { unmount } = renderIt({ box: box({ top: 1, right: 2, bottom: 3, left: 4 }) });
    expect(screen.getByLabelText('padding top')).toBeTruthy();
    unmount();
    renderIt();
    fireEvent.click(screen.getByLabelText('Edit each side'));
    expect(screen.getByLabelText('padding top')).toBeTruthy();
    expect(screen.getByLabelText('Edit each side').getAttribute('aria-pressed')).toBe('true');
  });

  it('shows gap fields only for flex and grid', () => {
    const { unmount } = renderIt();
    expect(screen.getByLabelText('column gap')).toBeTruthy();
    expect(screen.getByLabelText('row gap')).toBeTruthy();
    unmount();
    renderIt({ layout: block });
    expect(screen.queryByLabelText('row gap')).toBeNull();
  });

  it('lists sibling gaps in ↑ ↓ → ← order, "none" for a missing side, and copies on click', async () => {
    const sib = document.createElement('h2');
    renderIt({
      gaps: [
        { side: 'top', element: sib, label: 'h2.title', gap: 24, segment: { axis: 'y', x1: 0, y1: 0, x2: 0, y2: 24, length: 24 } },
      ],
    });
    const card = screen.getByTitle('1.5rem · click to copy');
    expect(card.textContent).toContain('↑ h2.title');
    expect(card.textContent).toContain('24px');
    expect(screen.getByText('↓ none')).toBeTruthy();
    expect(screen.getByText('→ none')).toBeTruthy();
    expect(screen.getByText('← none')).toBeTruthy();
    fireEvent.click(card);
    expect(copyText).toHaveBeenCalledWith('24px');
  });

  it('Reset, Reset all and Copy CSS', () => {
    edits.apply(el, 'padding-left', '32px');
    edits.apply(el, 'padding-right', '32px');
    renderIt();
    expect(screen.getByText('edited')).toBeTruthy();
    expect(screen.getByText('padding: 12px 32px;')).toBeTruthy();
    fireEvent.click(screen.getByText('Copy CSS'));
    expect(copyText).toHaveBeenCalledWith('padding: 12px 32px;');
    fireEvent.click(screen.getByText('Reset'));
    expect(el.style.getPropertyValue('padding-left')).toBe('24px');
    expect(edits.isEdited(el)).toBe(false);
  });

  it('disables Reset, Reset all and Copy CSS with no edits', () => {
    renderIt();
    expect((screen.getByText('Reset') as HTMLButtonElement).disabled).toBe(true);
    expect((screen.getByText('Reset all') as HTMLButtonElement).disabled).toBe(true);
    expect((screen.getByText('Copy CSS') as HTMLButtonElement).disabled).toBe(true);
  });
});
```

Note for the implementer: the "Reset" test renders once with edits already applied, so it does not depend on re-render after a store change (Task 11 wires that). If happy-dom's `getComputedStyle` does not return the inline `padding-top` (`12px`), the CSS preview assertion fails. In that case, check `getComputedStyle(el).getPropertyValue('padding-top')` in a scratch test first, and report it as NEEDS_CONTEXT instead of changing the expected text.

- [ ] **Step 2: Run test to verify it fails**

Run: `npx vitest run src/ui/sections/LayoutSection.test.tsx`
Expected: FAIL with "Failed to resolve import './LayoutSection'"

- [ ] **Step 3: Write minimal implementation**

```tsx
// src/ui/sections/LayoutSection.tsx
import { useState, type ReactNode } from 'react';
import { copyText } from '../../lib/clipboard';
import { SIDE_ORDER, type Side, type SiblingGap } from '../../lib/measure';
import { buildCss, type EditStore, type SpacingProp } from '../../lib/style-edit';
import type { BoxModel, LayoutInfo } from '../../lib/types';
import { edgesShorthand, formatNumber, formatPx, pxToRem } from '../../lib/units';
import { CopyValue } from '../CopyValue';
import { Section } from '../Section';
import { SpacingField } from '../SpacingField';

export interface LayoutSectionProps {
  element: Element;
  box: BoxModel;
  layout: LayoutInfo;
  rootFontSize: number;
  gaps: SiblingGap[];
  edits: EditStore;
}

const ARROW: Record<Side, string> = { top: '↑', bottom: '↓', right: '→', left: '←' };
const EDGE_SIDES = ['top', 'right', 'bottom', 'left'] as const;
const PREFIX = { top: 'T', right: 'R', bottom: 'B', left: 'L' } as const;

const footerButton =
  'h-9 flex-1 rounded-md border border-neutral-300 bg-white font-medium disabled:opacity-40 dark:border-neutral-700 dark:bg-neutral-950';

function Label({ children }: { children: ReactNode }) {
  return <div className="mb-1.5 text-[11px] text-neutral-500 dark:text-neutral-400">{children}</div>;
}

export function LayoutSection({ element, box, layout, rootFontSize, gaps, edits }: LayoutSectionProps) {
  const [eachSide, setEachSide] = useState(false);
  const { padding, margin, border } = box;
  const fourPadding = eachSide || padding.left !== padding.right || padding.top !== padding.bottom;

  const commit = (props: SpacingProp[]) => (px: number) => {
    for (const p of props) edits.apply(element, p, `${formatNumber(px)}px`);
  };
  const field = (property: SpacingProp, label: string, value: number, prefix?: ReactNode, writes = [property]) => (
    <SpacingField
      key={label}
      label={label}
      property={property}
      value={value}
      edited={writes.some((p) => edits.isEdited(element, p))}
      rootFontSize={rootFontSize}
      prefix={prefix}
      onCommit={commit(writes)}
    />
  );

  const view = element.ownerDocument.defaultView ?? window;
  const css = buildCss(edits.changes(element), (p) => view.getComputedStyle(element).getPropertyValue(p));
  const bySide = new Map(gaps.map((g) => [g.side, g]));
  const hasBorder = EDGE_SIDES.some((s) => border[s] > 0);

  return (
    <Section title="Layout">
      <div className="-mt-7 mb-3 flex justify-end gap-2 font-mono text-[11px] text-neutral-600 dark:text-neutral-300">
        <span>{`${formatNumber(box.width)} × ${formatNumber(box.height)} · ${layout.label}`}</span>
        {edits.isEdited(element) && <span className="font-sans text-sky-600 dark:text-sky-400">edited</span>}
      </div>

      <div className="mb-4">
        <Label>Padding</Label>
        <div className="flex gap-1.5">
          {fourPadding ? (
            <div className="grid flex-1 grid-cols-2 gap-1.5">
              {EDGE_SIDES.map((s) => field(`padding-${s}`, `padding ${s}`, padding[s], PREFIX[s]))}
            </div>
          ) : (
            <>
              {field('padding-left', 'padding horizontal', padding.left, '↔', ['padding-left', 'padding-right'])}
              {field('padding-top', 'padding vertical', padding.top, '↕', ['padding-top', 'padding-bottom'])}
            </>
          )}
          <button
            type="button"
            aria-label="Edit each side"
            aria-pressed={fourPadding}
            title="Edit each side"
            onClick={() => setEachSide((v) => !v)}
            className="h-[30px] w-[30px] flex-none rounded-md border border-neutral-200 text-neutral-500 dark:border-neutral-700"
          >
            ⬚
          </button>
        </div>
      </div>

      <div className="mb-4">
        <Label>Margin</Label>
        <div className="grid grid-cols-2 gap-1.5">
          {EDGE_SIDES.map((s) => field(`margin-${s}`, `margin ${s}`, margin[s], PREFIX[s]))}
        </div>
      </div>

      {layout.kind !== 'other' && (
        <div className="mb-4">
          <Label>Gap</Label>
          <div className="flex gap-1.5">
            {field('column-gap', 'column gap', layout.columnGap, '↔')}
            {field('row-gap', 'row gap', layout.rowGap, '↕')}
          </div>
        </div>
      )}

      {hasBorder && (
        <div className="mb-4 flex items-center gap-2">
          <span className="text-[11px] text-neutral-500">Border</span>
          <CopyValue value={edgesShorthand(border, formatPx)} />
        </div>
      )}

      <div className="mb-4">
        <Label>Spacing to siblings</Label>
        <div className="grid grid-cols-2 gap-1.5">
          {SIDE_ORDER.map((side) => {
            const g = bySide.get(side);
            if (!g) {
              return (
                <div key={side} className="flex h-11 items-center rounded-md border border-dashed border-neutral-200 px-2.5 text-[11px] text-neutral-500 dark:border-neutral-700">
                  {`${ARROW[side]} none`}
                </div>
              );
            }
            return (
              <button
                key={side}
                type="button"
                title={`${pxToRem(g.gap, rootFontSize)} · click to copy`}
                onClick={() => void copyText(formatPx(g.gap))}
                className="flex h-11 flex-col justify-center rounded-md border border-neutral-200 bg-white px-2.5 text-left dark:border-neutral-700 dark:bg-neutral-950"
              >
                <span className="truncate text-[11px] text-neutral-500">{`${ARROW[side]} ${g.label}`}</span>
                <span className="font-mono text-xs font-semibold">{formatPx(g.gap)}</span>
              </button>
            );
          })}
        </div>
      </div>

      {css && (
        <pre className="mb-2 whitespace-pre-wrap rounded-md border border-neutral-200 bg-white px-2.5 py-2 font-mono text-[11px] dark:border-neutral-700 dark:bg-neutral-950">
          {css}
        </pre>
      )}
      <div className="flex gap-2">
        <button type="button" className={footerButton} disabled={!edits.isEdited(element)} onClick={() => edits.reset(element)}>
          Reset
        </button>
        <button type="button" className={footerButton} disabled={edits.editedCount() === 0} onClick={() => edits.resetAll()}>
          Reset all
        </button>
        <button
          type="button"
          disabled={!css}
          onClick={() => void copyText(css)}
          className="h-9 flex-[1.4] rounded-md bg-neutral-900 font-medium text-white disabled:opacity-40 dark:bg-neutral-100 dark:text-neutral-900"
        >
          Copy CSS
        </button>
      </div>
    </Section>
  );
}
```

- [ ] **Step 4: Run tests and type check**

Run: `npx vitest run src/ui/sections/LayoutSection.test.tsx && npm run compile`
Expected: PASS, no type errors

- [ ] **Step 5: Commit**

```bash
git add src/ui/sections/LayoutSection.tsx src/ui/sections/LayoutSection.test.tsx
git commit -m "feat: Layout section (wireframe B) with live spacing edit

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 11: Wire it up (App, Details, Panel, content script)

**Files:**
- Modify: `src/ui/App.tsx`, `src/ui/Details.tsx`, `src/ui/Panel.tsx`, `src/entrypoints/content/index.tsx`
- Delete: `src/ui/sections/BoxSection.tsx`, `src/ui/sections/BoxSection.test.tsx`
- Test: `src/ui/App.test.tsx`, `src/ui/Details.test.tsx`

**Interfaces:**
- Consumes: everything above.
- Produces:
  - `AppProps` = `{ host: HTMLElement; edits: EditStore; onClose: () => void }`
  - `DetailsProps` = `{ hovered; selected; onSelect; edits: EditStore; editVersion: number }`
  - `PanelProps` gains `measuring: boolean`. While it is true, the header shows a sky pill with the text `Measuring · M/Esc to exit`.

App behavior:
- `const editVersion = useSyncExternalStore(edits.subscribe, edits.version);`. App re-renders on every edit, so the overlay, the panel values and the redlines recompute.
- `measuring` state. `M` (`toggle-measure`) flips it. Turning inspect off also sets `measuring` to false. Esc uses `exitStep({ picking: mode === 'awaiting-click', busy: mode === 'capturing', measuring, inspecting })`.
- `altHeld` state: a trusted `keydown` with `e.key === 'Alt'` sets it to true, a trusted `keyup` with `e.key === 'Alt'` sets it to false, and window `blur` sets it to false. Do not call `preventDefault` on Alt.
- `measureTo = selected && hovered && hovered !== selected && (measuring || altHeld) ? hovered : null`. Pass it to `Overlay`.
- Key target: `targetIsEditable: isEditableTarget(keyTarget(e.composedPath(), e.target, host, rootRef.current?.getRootNode() ?? null))`, where `rootRef` is a ref on App's outer `<div>`.

- [ ] **Step 1: Write the failing tests**

In `src/ui/Details.test.tsx`, add `import { createEditStore } from '../lib/style-edit';` and change each of the 3 `render(<Details … />)` calls to add `edits={createEditStore()} editVersion={0}`.

In `src/ui/App.test.tsx`, add `import { createEditStore } from '../lib/style-edit';` and change every `render(<App host={host} onClose={onClose} />` to `render(<App host={host} edits={createEditStore()} onClose={onClose} />` (keep any `{ container: host }` argument). Then append:

```tsx
const selectPageEl = () => {
  const pageEl = document.getElementById('pageEl')!;
  document.elementFromPoint = vi.fn(() => pageEl);
  act(() => {
    pageEl.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true, detail: 1, clientX: 5, clientY: 5 }));
  });
};

describe('App measure mode', () => {
  it('M needs a selection; with one it toggles measure mode', async () => {
    await act(async () => {
      render(<App host={host} edits={createEditStore()} onClose={onClose} />);
    });
    key(document.body, 'm');
    expect(screen.queryByText('Measuring · M/Esc to exit')).toBeNull();
    selectPageEl();
    key(document.body, 'm');
    expect(screen.getByText('Measuring · M/Esc to exit')).toBeTruthy();
    key(document.body, 'M');
    expect(screen.queryByText('Measuring · M/Esc to exit')).toBeNull();
  });

  it('Esc exits measure mode first, then inspect, then closes', async () => {
    await act(async () => {
      render(<App host={host} edits={createEditStore()} onClose={onClose} />);
    });
    selectPageEl();
    key(document.body, 'm');
    key(document.body, 'Escape');
    expect(screen.queryByText('Measuring · M/Esc to exit')).toBeNull();
    expect(pressed()).toBe('true');
    key(document.body, 'Escape');
    expect(pressed()).toBe('false');
    key(document.body, 'Escape');
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('ignores an untrusted M', async () => {
    await act(async () => {
      render(<App host={host} edits={createEditStore()} onClose={onClose} />);
    });
    selectPageEl();
    vi.mocked(isTrusted).mockReturnValue(false);
    key(document.body, 'm');
    expect(screen.queryByText('Measuring · M/Esc to exit')).toBeNull();
  });

  it('typing i in a panel field does not toggle inspect', async () => {
    await act(async () => {
      render(<App host={host} edits={createEditStore()} onClose={onClose} />, { container: host });
    });
    selectPageEl();
    const field = screen.getByLabelText('margin top');
    field.focus();
    key(field, 'i');
    expect(pressed()).toBe('true');
  });

  it('a field edit re-renders the panel with the new value (store subscription)', async () => {
    const edits = createEditStore();
    await act(async () => {
      render(<App host={host} edits={edits} onClose={onClose} />, { container: host });
    });
    selectPageEl();
    const pageEl = document.getElementById('pageEl')!;
    act(() => edits.apply(pageEl, 'margin-top', '40px'));
    expect(screen.getByText('edited')).toBeTruthy();
  });
});
```

- [ ] **Step 2: Run tests to verify they fail**

Run: `npx vitest run src/ui/App.test.tsx src/ui/Details.test.tsx`
Expected: FAIL (the measuring pill text is not found, and the `edits` prop is unknown to the type check)

- [ ] **Step 3: Implement**

`src/entrypoints/content/index.tsx`: import `createEditStore` from `@/lib/style-edit`. Inside `main(ctx)`, before `let ui`, add `const edits = createEditStore();`, and render `<App host={shadowHost} edits={edits} onClose={close} />`.

`src/ui/Panel.tsx`: add `measuring: boolean` to `PanelProps` and to the destructured props, and right after the Inspect button add:

```tsx
        {measuring && (
          <span className="rounded-md bg-sky-500/15 px-2 py-1 text-[11px] font-medium text-sky-700 dark:text-sky-300">
            Measuring · M/Esc to exit
          </span>
        )}
```

`src/ui/Details.tsx`:

```tsx
import { useMemo } from 'react';
import { elementLabel, getChildTarget, getParentTarget } from '../lib/element-tree';
import { createInspectDeps, inspectElement } from '../lib/inspect';
import { siblingGaps, type SiblingGap } from '../lib/measure';
import type { EditStore } from '../lib/style-edit';
import type { InspectData } from '../lib/types';
import { Breadcrumb } from './sections/Breadcrumb';
import { ColorSection } from './sections/ColorSection';
import { LayoutSection } from './sections/LayoutSection';
import { TypographySection } from './sections/TypographySection';

export interface DetailsProps {
  hovered: Element | null;
  selected: Element | null;
  onSelect: (el: Element) => void;
  edits: EditStore;
  /** Changes whenever an edit is applied or reset, so values are read again. */
  editVersion: number;
}

type Result = { data: InspectData; gaps: SiblingGap[] } | { error: string } | null;

export function Details({ hovered, selected, onSelect, edits, editVersion }: DetailsProps) {
  const result = useMemo<Result>(() => {
    if (!selected || !selected.isConnected) return null;
    try {
      return {
        data: inspectElement(selected, createInspectDeps(selected.ownerDocument)),
        gaps: siblingGaps(selected),
      };
    } catch {
      return { error: 'Could not read this element.' };
    }
    // editVersion is a deliberate dependency: an edit changes computed values.
  }, [selected, editVersion]);
```

Keep the rest of the function as it is, except: destructure `const { data, gaps } = result;` and replace the `<BoxSection … />` line with:

```tsx
      <LayoutSection
        element={data.element}
        box={data.box}
        layout={data.layout}
        rootFontSize={data.rootFontSize}
        gaps={gaps}
        edits={edits}
      />
```

`src/ui/App.tsx`:
- Imports: add `useRef`, `useSyncExternalStore` from `react`; `exitStep`, `keyTarget` from `../lib/keyboard`; `type EditStore` from `../lib/style-edit`.
- `AppProps` gains `edits: EditStore`; destructure `{ host, edits, onClose }`.
- State and derived values (after `useInspector`):

```tsx
  const [measuring, setMeasuring] = useState(false);
  const [altHeld, setAltHeld] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const editVersion = useSyncExternalStore(edits.subscribe, edits.version);

  useEffect(() => {
    if (!inspecting || !selected) setMeasuring(false);
  }, [inspecting, selected]);

  useEffect(() => {
    const down = (e: KeyboardEvent) => {
      if (e.key === 'Alt' && isTrusted(e)) setAltHeld(true);
    };
    const up = (e: KeyboardEvent) => {
      if (e.key === 'Alt' && isTrusted(e)) setAltHeld(false);
    };
    const blur = () => setAltHeld(false);
    window.addEventListener('keydown', down, true);
    window.addEventListener('keyup', up, true);
    window.addEventListener('blur', blur);
    return () => {
      window.removeEventListener('keydown', down, true);
      window.removeEventListener('keyup', up, true);
      window.removeEventListener('blur', blur);
    };
  }, []);

  const measureTo =
    selected && hovered && hovered !== selected && (measuring || altHeld) ? hovered : null;
```

- In the existing key handler, change `targetIsEditable` to:

```tsx
          targetIsEditable: isEditableTarget(
            keyTarget(e.composedPath(), e.target, host, rootRef.current?.getRootNode() ?? null),
          ),
```

  and replace the body after `e.stopImmediatePropagation();` with:

```tsx
      if (action === 'exit') {
        const step = exitStep({
          picking: mode === 'awaiting-click',
          busy: mode === 'capturing',
          measuring,
          inspecting,
        });
        if (step === 'cancel-pick') cancel();
        else if (step === 'exit-measure') setMeasuring(false);
        else if (step === 'exit-inspect') setInspecting(false);
        else if (step === 'close') onClose();
      } else if (mode !== 'idle') {
        return;
      } else if (action === 'toggle-inspect') {
        setInspecting((v) => !v);
      } else if (action === 'toggle-measure') {
        setMeasuring((v) => !v);
      } else if (selected) {
        const next = action === 'select-parent' ? getParentTarget(selected) : getChildTarget(selected);
        if (next) setSelected(next);
      }
```

  Add `measuring` and `host` to that effect's dependency array.
- Put `ref={rootRef}` on the outer `<div className={theme === 'dark' ? 'dark' : undefined} …>`.
- Render `<Overlay hovered={hovered} selected={selected} measureTo={measureTo} />`, pass `measuring={measuring}` to `Panel`, and `edits={edits} editVersion={editVersion}` to `Details`.

Delete `src/ui/sections/BoxSection.tsx` and `src/ui/sections/BoxSection.test.tsx`.

Before this task, `mode === 'capturing'` also returned early (`else if (mode !== 'idle') return;`). `exitStep` returns `'ignore'` for it, so the existing test "Esc while capturing neither exits inspect nor closes the panel (M1)" must still pass unchanged.

- [ ] **Step 4: Run all tests, type check and build**

Run: `npm test && npm run compile && npm run build && npm run build:firefox`
Expected: all tests PASS, no type errors, both builds succeed

- [ ] **Step 5: Commit**

```bash
git add -A src
git commit -m "feat: wire measure mode, Alt-hover, edit store and Layout section

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 12: Manual QA page, README and audit

**Files:**
- Create: `test-pages/measure.html`
- Modify: `README.md`

**Interfaces:**
- Consumes: the built extension.
- Produces: a QA page and checklist items 19–30.

- [ ] **Step 1: Write the QA page**

```html
<!-- test-pages/measure.html -->
<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<title>Pixel Lens: measure QA</title>
<style>
  body { font-family: system-ui, sans-serif; margin: 40px; }
  .card { width: 320px; padding: 24px; border: 1px solid #ddd; border-radius: 8px; }
  .title { margin: 0 0 24px; font-size: 20px; }
  .cta { display: flex; gap: 8px; padding: 12px 24px; margin: 16px 0; border: 0; background: #222; color: #fff; }
  .note { margin: 0; }
  .row { display: flex; gap: 16px; margin-top: 40px; }
  .row > div { width: 80px; height: 40px; background: #cde; }
  .grid { display: grid; grid-template-columns: repeat(3, 60px); gap: 12px 20px; margin-top: 40px; }
  .grid > div { height: 30px; background: #edc; }
  .hidden { visibility: hidden; height: 10px; }
  .important { padding: 10px !important; background: #fec; margin-top: 40px; }
</style>
</head>
<body>
  <div class="card">
    <h2 class="title">Sibling gaps</h2>
    <button class="cta"><span>Get</span><span>started</span></button>
    <div class="hidden">hidden sibling (must be skipped)</div>
    <p class="note">Select the button: ↑ 24px, ↓ 16px (the hidden div is skipped).</p>
  </div>
  <div class="row"><div id="r1"></div><div id="r2"></div><div id="r3"></div></div>
  <div class="grid"><div></div><div></div><div></div><div></div><div></div><div></div></div>
  <div class="important" style="padding-top: 4px !important">Inline !important padding-top 4px. Edit it, then Reset: it must return to 4px.</div>
</body>
</html>
```

- [ ] **Step 2: Add to README.md**

Under the existing manual test page line, add: ``Phase 2 page: open `http://localhost:4321/measure` with the same server.``. Append to "Manual QA checklist":

```markdown
- [ ] 19. On `measure.html`, select the button: redlines show ↑ 24 and ↓ 16 on the page, and the Layout section cards show `↑ h2.title 24px` and `↓ p.note 16px` (the hidden div is skipped). The → and ← cards say "none".
- [ ] 20. With the button selected, hold Alt and hover `#r2`: A-to-B redlines replace the sibling redlines. Release Alt: the sibling redlines return.
- [ ] 21. Press M (no Alt): the "Measuring" pill shows, and plain hover measures from the button. Press M again: the pill goes. Press M, then Esc: measuring ends, but inspect stays on. Esc again exits inspect, and Esc again closes the panel.
- [ ] 22. Hover a parent of the selected element in measure mode: 4 nested redlines (inner edges to outer edges).
- [ ] 23. Type 32 in "padding horizontal" and press Enter: the page updates live, both sides change, the field turns blue, and the header says "edited". Redlines and W × H update.
- [ ] 24. In a field, ↑ adds 1px, Shift+↑ adds 10px, and typing `1.5rem` gives 24px. Typing `abc` reverts. Padding cannot go below 0, and margin can.
- [ ] 25. Typing `i`, `m` or Esc in a panel field does not toggle inspect, start measuring or close the panel.
- [ ] 26. Gap fields show for `.cta` (flex) and `.grid` (grid, 12 and 20), and not for `.note` (block).
- [ ] 27. Copy CSS after step 23 copies `padding: 12px 32px;` (paste it to check). The preview above the buttons shows the same text.
- [ ] 28. On the `.important` box, edit padding top, then press Reset: the inline `padding-top: 4px !important` is back (check in DevTools).
- [ ] 29. Edit two elements, close the panel (Esc ×2 or ✕), and reopen it: the edits are still on the page. Reset all restores both. A page reload also removes edits.
- [ ] 30. Repeat 19, 23 and 28 in Firefox.
```

- [ ] **Step 3: Verify**

Run: `npm test && npm run compile && npm audit --audit-level=high`
Expected: all tests PASS, no type errors, `found 0 vulnerabilities` (or none at High/Critical)

- [ ] **Step 4: Commit**

```bash
git add test-pages/measure.html README.md
git commit -m "docs: Phase 2 QA page and checklist

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

## Spec coverage

| Spec item | Task |
|---|---|
| 1. Alt-hover and M sticky measure mode | 7, 11 |
| 2. Sibling gaps, at most 4 | 2, 8 |
| 3. Redlines with px labels in the overlay; cards with px, rem tooltip, copy | 8, 10 |
| 4. Layout section, wireframe B (header, padding H/V + each side, margin T/R/B/L, gap, sibling cards, CSS preview, footer, edited marks) | 10 |
| 4. Overlay tints padding and margin | already in Phase 1 `Overlay` (kept) |
| 5. Live edit of padding, margin, gap; type, ↑/↓, Shift; recompute | 3, 9, 10, 11 |
| 6. Inline overrides, Reset, Reset all, Copy CSS, reusable engine | 4, 5, 10 |
| Assumptions: border-box edges, nested, partial overlap, sibling rules | 1, 2 |
| M key rules (editable targets, trusted only) | 7, 11 |
| Esc order | 7, 11 |
| `!important` and exact restore | 4 |
| px / rem / bare number; negative for margin only | 3, 9 |
| Gap fields for flex/grid only | 6, 10 |
| Edits survive panel close and selection change | 11 (store lives in the content script) |
