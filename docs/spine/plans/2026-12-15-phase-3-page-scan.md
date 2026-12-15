# Phase 3: Page scan Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use subagent-driven-dev (recommended) or executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A new **Page** tab in the panel scans every rendered element of the loaded page and shows the palette (Accent, Text, Background, Border, near-duplicates merged by ΔE2000), the type styles, the spacing scale and the radius scale, with hover highlight on the page, click to copy, a two-colour contrast compare and one "Copy as CSS variables" button.

**Architecture:** Pure logic in `src/lib/scan/`: a chunked walker reads each element through injected `ScanDeps` (computed style, rect, rendered font) into plain per-element values, then aggregators turn those values into a `Palette`, `TypeStyleRow[]` and `ScaleChip[]`, and an exporter turns them into a `:root` block. Only `src/lib/scan/dom-deps.ts` touches the real browser. The UI holds one scan per panel session in a `usePageScan` hook inside `App`, renders a Page tab beside the existing sections (now the Element tab), and draws hover outlines in a new `HighlightOverlay` that stays visible while the pointer is on the panel.

**Tech Stack:** WXT 0.21, TypeScript 7 (`tsc`), React 19, Tailwind CSS 3.4, Vitest 5 + happy-dom + Testing Library. No new dependency.

Spec: `docs/spine/specs/2026-12-15-phase-3-page-scan-design.md` (approved 2026-12-15). Wireframe: https://claude.ai/artifact/33NhDzrr2GEbWd6PfhC2Gb

## Global Constraints

- Branch `feat/phase-3-page-scan`. Single quotes. No new runtime or dev dependency. Do not run `npx prettier --write`.
- Chrome first: QA runs in Chrome only. Firefox QA is deferred, but use no Chrome-only API.
- TypeScript settings in force (`.wxt/tsconfig.json`): `strict`, `noUncheckedIndexedAccess`, `verbatimModuleSyntax` (use `import type` for types), `allowImportingTsExtensions`. Indexed reads are `T | undefined`.
- Relative imports inside `src/lib` and `src/ui` (Vitest has no WXT plugin). `#imports` is only used by `src/lib/theme.ts`; every test that renders a component importing `theme.ts` mocks it (see `src/ui/App.test.tsx`).
- Tailwind 3.4 classes only, with a `dark:` variant for every new colour. Panel text sizes follow the existing `text-[11px]` / `text-[10px]` convention.
- The panel lives in a closed shadow root. Every pointer/keyboard/change handler that acts on user input checks `isTrusted(e.nativeEvent)` from `src/lib/trust.ts`. Tests mock `../lib/trust` (or `../../lib/trust`). Clipboard writes happen only inside a trusted click, through `copyText` from `src/lib/clipboard.ts`.
- Storage prefs are read with `.getValue()` and validated before use; storage errors are swallowed with an `ignoreStorageError` no-op, as in `src/ui/App.tsx`.
- Spec rules, verbatim:
  - "There is no total element limit."
  - "Colourful means OKLCH chroma ≥ 0.06 (one named constant, so it is easy to tune)."
  - "The "Merge ΔE" box: 0 to 10, step 0.5, default 2. 0 turns merging off. The value is saved in extension storage. Changing it re-merges at once without a rescan."
  - "At most 300 outlines are drawn. When there are more, the row shows "+N more" while hovered."
  - "Element references are held only by the current scan and are released on Rescan and on panel close."
  - "No network requests. The scan reads only the page that is already loaded."
  - "No `eval`, `new Function` or `dangerouslySetInnerHTML`. Page text is shown as React text only."
  - "Permissions do not change."
- Out of scope (spec): global swap (4b), off-grid flags and column overlay, Tailwind/JSON export, failing-pair list, saved scans, iframes and closed shadow roots, pixel colours in media, Firefox QA.
- Gates per task: `npx vitest run` green and `npx tsc --noEmit` clean. Task 12 also runs `npm run build`.
- Commits: conventional, normal English, ending with the line `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`.

**Security constraints** (security-standard section 1, the rules this code can touch, verbatim):

- **No secrets in code.** API keys, tokens, passwords, signing secrets and connection strings live only in git-ignored env files and the host's secret store. Never in source, tests, docs, fixtures, client bundles or commit history.
- **No claim without proof.** A security fix is reported as fixed only when a test demonstrates it.
- Section 2 item that applies: "No new dependency without need. Any new dependency has no known High/Critical advisory." (This plan adds none.)
- Project rules (stricter, from `.spine/global-constraints.md`): page data never leaves the device; no network request of the extension's own; no remote code, `eval`, `new Function` or `dangerouslySetInnerHTML`; page strings rendered only as React text; permissions stay exactly `storage`, `activeTab`, `<all_urls>`.
- Guards in this plan that get a mutation-proof step (break the guard, see the test go red, restore from a backup copy, never `git checkout`):
  - Task 7: a host name or font family containing `*/`, `"`, `\` or a line break cannot break out of the CSS comment or string in the export.
  - Task 3: the extension's own shadow host is never scanned.
  - Task 10 and Task 11: untrusted clicks, hovers and changes do nothing (no copy, no highlight, no saved pref, no tab switch).

---

## File structure and seams

| File | Responsibility | Seam |
|---|---|---|
| `src/lib/scan/delta-e.ts` | Lab conversion, CIEDE2000, colourful test | `rgbToLab(c): Lab`, `deltaE2000Lab(p, q): number`, `deltaE2000(a, b): number`, `isColorful(c): boolean`, `ACCENT_CHROMA` |
| `src/lib/scan/types.ts` | scan model types | `ColorRole`, `TextStyle`, `ElementValues`, `ScanEntry`, `ScanDeps`, `ScanProgress`, `ScanResult` |
| `src/lib/scan/collect.ts` | values of one element | `collectElement(el, style, rect, renderedFamily): ElementValues \| null` |
| `src/lib/scan/walk.ts` | element list, chunking, hidden subtrees, cancel | `listTargets(root, skip): Element[]`, `runScan(doc, deps, options): Promise<ScanResult>` |
| `src/lib/scan/palette.ts` | colour aggregation and merge | `aggregateColors(entries): ColorUsage[]`, `buildPalette(usages, options): Palette` |
| `src/lib/scan/root-vars.ts` | `:root` / `html` colour variables | `collectRootColorVars(doc, read): Map<string, string>` |
| `src/lib/scan/type-styles.ts` | type style rows, label, CSS | `buildTypeStyles(entries): TypeStyleRow[]`, `typeStyleLabel(row): string`, `typeStyleCss(row): string`, `weightName(w): string` |
| `src/lib/scan/scales.ts` | spacing and radius chips | `buildScale(entries, kind): ScaleChip[]` |
| `src/lib/scan/compare.ts` | contrast of two palette colours | `compareColors(fg, bg): ColorCompare` |
| `src/lib/scan/css-export.ts` | `:root` block | `buildCssVariables(input): string` |
| `src/lib/scan/dom-deps.ts` | real-browser deps | `createScanDeps(doc, host): ScanDeps` |
| `src/lib/theme.ts` (modify) | saved Merge ΔE | `mergeDeltaEItem`, `isMergeDeltaE(v)` |
| `src/ui/useViewportTick.ts` (new, moved out of `Overlay.tsx`) | scroll/resize re-render tick | `useViewportTick(enabled): number` |
| `src/ui/HighlightOverlay.tsx` | outlines for a hovered scan row | `HighlightOverlay({ elements })`, `MAX_OUTLINES` |
| `src/ui/page/usePageScan.ts` | one scan per panel session | `usePageScan(host): PageScan` |
| `src/ui/page/PaletteList.tsx` | palette groups, merge box, variants, shift-select | `PaletteList(props)` |
| `src/ui/page/TypeStyleList.tsx`, `ScaleChips.tsx`, `ContrastBox.tsx` | the other parts | see tasks |
| `src/ui/page/PageTab.tsx` | the Page tab | `PageTab(props)` |
| `src/ui/PanelTabs.tsx` | Element / Page tab bar | `PanelTabs({ tab, onTab })`, `type PanelTab` |
| `src/ui/App.tsx` (modify) | tab state, scan hook, highlight, keys | — |
| `test-pages/page-scan.html`, `README.md`, `CLAUDE.md` | QA page, checklist, project guide | — |

### Shared types (Task 2 writes them; every later task uses these exact names)

```ts
// src/lib/scan/types.ts
import type { RGBA } from '../types';

export type ColorRole = 'text' | 'background' | 'border' | 'shadow';

export interface ColorUse {
  role: ColorRole;
  color: RGBA;
}

/** A text style: rendered family, size, weight, line-height and letter-spacing (colour excluded). */
export interface TextStyle {
  family: string;
  /** px, rounded to 0.5 */
  size: number;
  weight: number;
  /** px rounded to 0.5, or 'normal' */
  lineHeight: number | 'normal';
  /** px rounded to 0.5 (may be negative), or 'normal' */
  letterSpacing: number | 'normal';
}

export interface ElementValues {
  /** One entry per colour per role (deduplicated within the element). */
  colors: ColorUse[];
  /** Present only for elements with a direct, non-whitespace text node. */
  text: (TextStyle & { tag: string }) | null;
  /** Spacing values in px (> 0, rounded to 0.5), one per side or gap. */
  spacing: number[];
  /** Corner radii: '8px' style for px (rounded to 0.5), '50%' style for percentages. */
  radius: string[];
}

export interface ScanEntry {
  element: Element;
  values: ElementValues;
}

export interface StyleLike {
  getPropertyValue(property: string): string;
}

export interface ScanDeps {
  style(el: Element): StyleLike;
  size(el: Element): { width: number; height: number };
  /** Rendered family for a font-family stack (cached by the implementation). */
  renderedFamily(stack: string): string;
  /** Elements whose subtree is never scanned (the extension's own shadow host). */
  skip(el: Element): boolean;
}

export interface ScanProgress {
  done: number;
  total: number;
}

export interface ScanResult {
  entries: ScanEntry[];
  /** Elements walked (including ones that added nothing). */
  done: number;
  total: number;
  cancelled: boolean;
  /** Date.now() when the scan ended. */
  finishedAt: number;
}
```

---

### Task 1: Lab conversion, CIEDE2000 and the colourful test

**Files:**
- Create: `src/lib/scan/delta-e.ts`
- Test: `src/lib/scan/delta-e.test.ts`

**Interfaces:**
- Consumes: `srgbChannelToLinear(channel0to255)` and `toOklch(c)` from `src/lib/color.ts`; `RGBA` from `src/lib/types.ts`.
- Produces: `interface Lab { L: number; a: number; b: number }`, `rgbToLab(c: RGBA): Lab`, `deltaE2000Lab(p: Lab, q: Lab): number`, `deltaE2000(a: RGBA, b: RGBA): number`, `ACCENT_CHROMA = 0.06`, `isColorful(c: RGBA): boolean`.

- [ ] **Step 1: Write the failing test**

```ts
import { describe, expect, it } from 'vitest';
import { ACCENT_CHROMA, deltaE2000, deltaE2000Lab, isColorful, rgbToLab } from './delta-e';

const rgb = (r: number, g: number, b: number, a = 1) => ({ r, g, b, a });

describe('rgbToLab', () => {
  it('maps white and black to L 100 and 0', () => {
    const w = rgbToLab(rgb(255, 255, 255));
    expect(w.L).toBeCloseTo(100, 1);
    expect(w.a).toBeCloseTo(0, 1);
    expect(w.b).toBeCloseTo(0, 1);
    expect(rgbToLab(rgb(0, 0, 0)).L).toBeCloseTo(0, 3);
  });
  it('maps sRGB red to the known Lab value', () => {
    const red = rgbToLab(rgb(255, 0, 0));
    expect(red.L).toBeCloseTo(53.24, 1);
    expect(red.a).toBeCloseTo(80.09, 1);
    expect(red.b).toBeCloseTo(67.2, 1);
  });
});

describe('deltaE2000Lab (Sharma, Wu, Dalal 2005 test data)', () => {
  const cases: [number, number, number, number, number, number, number][] = [
    [50, 2.6772, -79.7751, 50, 0, -82.7485, 2.0425],
    [50, 3.1571, -77.2803, 50, 0, -82.7485, 2.8615],
    [50, 2.8361, -74.02, 50, 0, -82.7485, 3.4412],
    [50, 0, 0, 50, -1, 2, 2.3669],
    [50, 2.5, 0, 73, 25, -18, 27.1492],
    [50, 2.5, 0, 50, 0, -2.5, 4.3065],
    [60.2574, -34.0099, 36.2677, 60.4626, -34.1751, 39.4387, 1.2644],
  ];
  it.each(cases)('pair %#', (L1, a1, b1, L2, a2, b2, expected) => {
    expect(deltaE2000Lab({ L: L1, a: a1, b: b1 }, { L: L2, a: a2, b: b2 })).toBeCloseTo(expected, 4);
  });
  it('is 0 for the same colour and symmetric', () => {
    const p = { L: 40, a: 12, b: -30 };
    const q = { L: 45, a: 10, b: -20 };
    expect(deltaE2000Lab(p, p)).toBe(0);
    expect(deltaE2000Lab(p, q)).toBeCloseTo(deltaE2000Lab(q, p), 10);
  });
});

describe('deltaE2000', () => {
  it('is below 1 for #2563eb vs #2564ea and above 2 for blue vs orange', () => {
    expect(deltaE2000(rgb(0x25, 0x63, 0xeb), rgb(0x25, 0x64, 0xea))).toBeLessThan(1);
    expect(deltaE2000(rgb(0x25, 0x63, 0xeb), rgb(0xf9, 0x73, 0x16))).toBeGreaterThan(2);
  });
});

describe('isColorful', () => {
  it('uses OKLCH chroma 0.06', () => {
    expect(ACCENT_CHROMA).toBe(0.06);
    expect(isColorful(rgb(0x25, 0x63, 0xeb))).toBe(true); // blue-600
    expect(isColorful(rgb(0x6b, 0x72, 0x80))).toBe(false); // gray-500
    expect(isColorful(rgb(0x64, 0x74, 0x8b))).toBe(false); // slate-500, a bluish grey
    expect(isColorful(rgb(255, 255, 255))).toBe(false);
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npx vitest run src/lib/scan/delta-e.test.ts`
Expected: FAIL, "Failed to resolve import './delta-e'".

- [ ] **Step 3: Write minimal implementation**

```ts
import { srgbChannelToLinear, toOklch } from '../color';
import type { RGBA } from '../types';

export interface Lab {
  L: number;
  a: number;
  b: number;
}

/** OKLCH chroma at or above which a colour counts as colourful (Accent). Tune after QA. */
export const ACCENT_CHROMA = 0.06;

const D65 = { x: 0.95047, y: 1, z: 1.08883 };
const EPSILON = 216 / 24389;
const KAPPA = 24389 / 27;
const RAD = Math.PI / 180;

export function rgbToLab(c: RGBA): Lab {
  const r = srgbChannelToLinear(c.r);
  const g = srgbChannelToLinear(c.g);
  const b = srgbChannelToLinear(c.b);
  const x = (0.4124564 * r + 0.3575761 * g + 0.1804375 * b) / D65.x;
  const y = (0.2126729 * r + 0.7151522 * g + 0.072175 * b) / D65.y;
  const z = (0.0193339 * r + 0.119192 * g + 0.9503041 * b) / D65.z;
  const f = (t: number) => (t > EPSILON ? Math.cbrt(t) : (KAPPA * t + 16) / 116);
  const fx = f(x);
  const fy = f(y);
  const fz = f(z);
  return { L: 116 * fy - 16, a: 500 * (fx - fy), b: 200 * (fy - fz) };
}

const hueDeg = (b: number, a: number): number => (a === 0 && b === 0 ? 0 : (Math.atan2(b, a) / RAD + 360) % 360);
const pow7 = (n: number): number => n ** 7;

export function deltaE2000Lab(p: Lab, q: Lab): number {
  const c1 = Math.hypot(p.a, p.b);
  const c2 = Math.hypot(q.a, q.b);
  const cBar = (c1 + c2) / 2;
  const g = 0.5 * (1 - Math.sqrt(pow7(cBar) / (pow7(cBar) + pow7(25))));
  const a1 = (1 + g) * p.a;
  const a2 = (1 + g) * q.a;
  const c1p = Math.hypot(a1, p.b);
  const c2p = Math.hypot(a2, q.b);
  const h1p = hueDeg(p.b, a1);
  const h2p = hueDeg(q.b, a2);
  const dLp = q.L - p.L;
  const dCp = c2p - c1p;
  const chromaZero = c1p * c2p === 0;
  let dhp = 0;
  if (!chromaZero) {
    dhp = h2p - h1p;
    if (dhp > 180) dhp -= 360;
    else if (dhp < -180) dhp += 360;
  }
  const dHp = 2 * Math.sqrt(c1p * c2p) * Math.sin((dhp * RAD) / 2);
  const lBarp = (p.L + q.L) / 2;
  const cBarp = (c1p + c2p) / 2;
  let hBarp = h1p + h2p;
  if (!chromaZero) {
    if (Math.abs(h1p - h2p) > 180) hBarp = h1p + h2p < 360 ? (h1p + h2p + 360) / 2 : (h1p + h2p - 360) / 2;
    else hBarp = (h1p + h2p) / 2;
  }
  const t =
    1 -
    0.17 * Math.cos((hBarp - 30) * RAD) +
    0.24 * Math.cos(2 * hBarp * RAD) +
    0.32 * Math.cos((3 * hBarp + 6) * RAD) -
    0.2 * Math.cos((4 * hBarp - 63) * RAD);
  const dTheta = 30 * Math.exp(-(((hBarp - 275) / 25) ** 2));
  const rc = 2 * Math.sqrt(pow7(cBarp) / (pow7(cBarp) + pow7(25)));
  const sl = 1 + (0.015 * (lBarp - 50) ** 2) / Math.sqrt(20 + (lBarp - 50) ** 2);
  const sc = 1 + 0.045 * cBarp;
  const sh = 1 + 0.015 * cBarp * t;
  const rt = -Math.sin(2 * dTheta * RAD) * rc;
  return Math.sqrt((dLp / sl) ** 2 + (dCp / sc) ** 2 + (dHp / sh) ** 2 + rt * (dCp / sc) * (dHp / sh));
}

/** CIEDE2000 between two sRGB colours. Alpha is ignored (callers compare alpha separately). */
export function deltaE2000(a: RGBA, b: RGBA): number {
  return deltaE2000Lab(rgbToLab(a), rgbToLab(b));
}

export function isColorful(c: RGBA): boolean {
  return toOklch(c).c >= ACCENT_CHROMA;
}
```

- [ ] **Step 4: Run test to verify it passes**

Run: `npx vitest run src/lib/scan/delta-e.test.ts` then `npx tsc --noEmit`
Expected: PASS; no type errors. If the slate-500 case fails, report the measured chroma instead of changing the constant (the constant is an owner-approved value).

- [ ] **Step 5: Commit**

```bash
git add src/lib/scan/delta-e.ts src/lib/scan/delta-e.test.ts
git commit -m "feat: add CIEDE2000 colour difference and the accent chroma test

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 2: Scan types and per-element value collection

**Files:**
- Create: `src/lib/scan/types.ts` (exact content from "Shared types" above)
- Create: `src/lib/scan/collect.ts`
- Test: `src/lib/scan/collect.test.ts`

**Interfaces:**
- Consumes: `parseCssColor`, `extractColorTokens` from `src/lib/color.ts`; `hasDirectText(el)` from `src/lib/element-tree.ts`; `StyleLike`, `ElementValues` from `./types`.
- Produces: `collectElement(el: Element, style: StyleLike, size: { width: number; height: number }, renderedFamily: (stack: string) => string): ElementValues | null` — returns `null` when the element does not render by itself (`visibility` hidden/collapse, `opacity` 0, or 0 × 0). `display: none` is NOT checked here (the walker handles subtrees). Also `roundHalf(n: number): number` (round to nearest 0.5).

Rules to implement (from spec "Values read per element"):

- `color` → role `text` only if `hasDirectText(el)` or the tag is `input`, `textarea`, `select`, `button`.
- `background-color` → `background`; every token from `extractColorTokens(background-image)` → `background`; for SVG shape/text elements (`path`, `rect`, `circle`, `ellipse`, `polygon`, `polyline`, `line`, `text`, `tspan`) `fill` (when not `none`) → `background`.
- For each side `top|right|bottom|left`: `border-<side>-color` → `border` only when `parseFloat(border-<side>-width) > 0` and `border-<side>-style` is not `none`/`hidden`. `outline-color` → `border` when `outline-style` is not `none` and `parseFloat(outline-width) > 0`. SVG `stroke` (same tag list) → `border` when not `none` and `parseFloat(stroke-width) > 0`.
- `extractColorTokens(box-shadow)` and `extractColorTokens(text-shadow)` → `shadow`.
- Every colour is parsed with `parseCssColor`; unparsable or `a === 0` are dropped; duplicates (same role, same r/g/b/a) within one element are dropped.
- Text style when `hasDirectText(el)`: `family = renderedFamily(font-family)`, `size = roundHalf(parseFloat(font-size))`, `weight = parseInt(font-weight, 10) || 400`, `lineHeight = 'normal'` when the value is `normal`, else `roundHalf(parseFloat)`, `letterSpacing` the same way, `tag = el.localName`.
- Spacing: `padding-top/right/bottom/left`, `margin-top/right/bottom/left`, and `row-gap`, `column-gap` only when `display` is `flex`, `inline-flex`, `grid` or `inline-grid`. Keep `parseFloat > 0` values, `roundHalf`. Auto-centring filter: when `margin-left === margin-right`, both > 0, and `display` is `block`, `flex`, `grid`, `table` or `flow-root`, drop both horizontal margins.
- Radius: `border-top-left-radius`, `border-top-right-radius`, `border-bottom-right-radius`, `border-bottom-left-radius`. Take the first token (horizontal radius). `%` values kept as written (`'50%'`); px values `> 0` as `` `${roundHalf(n)}px` ``.

- [ ] **Step 1: Write the failing test**

Use a plain object style stub, so no layout is needed:

```ts
import { describe, expect, it } from 'vitest';
import { collectElement, roundHalf } from './collect';
import type { StyleLike } from './types';

const style = (props: Record<string, string>): StyleLike => ({ getPropertyValue: (p) => props[p] ?? '' });
const box = { width: 100, height: 20 };
const family = (stack: string) => stack.split(',')[0]!.replace(/"/g, '').trim();
const el = (html: string): Element => {
  const host = document.createElement('div');
  host.innerHTML = html;
  return host.firstElementChild!;
};
const base = { color: 'rgb(17, 24, 39)', 'background-color': 'rgba(0, 0, 0, 0)', opacity: '1', visibility: 'visible', display: 'block' };

describe('collectElement', () => {
  it('returns null for hidden, transparent and zero-size elements', () => {
    const p = el('<p>Hi</p>');
    expect(collectElement(p, style({ ...base, visibility: 'hidden' }), box, family)).toBeNull();
    expect(collectElement(p, style({ ...base, opacity: '0' }), box, family)).toBeNull();
    expect(collectElement(p, style(base), { width: 0, height: 0 }, family)).toBeNull();
  });

  it('reads text colour only for elements with direct text or form controls', () => {
    const withText = collectElement(el('<p>Hi</p>'), style(base), box, family)!;
    expect(withText.colors).toContainEqual({ role: 'text', color: { r: 17, g: 24, b: 39, a: 1 } });
    const wrapper = collectElement(el('<div><p>Hi</p></div>'), style(base), box, family)!;
    expect(wrapper.colors.filter((c) => c.role === 'text')).toEqual([]);
    const button = collectElement(el('<button></button>'), style(base), box, family)!;
    expect(button.colors.some((c) => c.role === 'text')).toBe(true);
  });

  it('reads background colour and gradient stops, skipping transparent', () => {
    const v = collectElement(
      el('<div></div>'),
      style({ ...base, 'background-color': 'rgb(255, 255, 255)', 'background-image': 'linear-gradient(rgb(37, 99, 235), rgba(0, 0, 0, 0))' }),
      box,
      family,
    )!;
    expect(v.colors.filter((c) => c.role === 'background').map((c) => c.color)).toEqual([
      { r: 255, g: 255, b: 255, a: 1 },
      { r: 37, g: 99, b: 235, a: 1 },
    ]);
  });

  it('reads border colours only for drawn sides and dedupes them', () => {
    const sides = (w: string, s: string) => ({
      'border-top-width': w, 'border-top-style': s, 'border-top-color': 'rgb(229, 231, 235)',
      'border-right-width': w, 'border-right-style': s, 'border-right-color': 'rgb(229, 231, 235)',
      'border-bottom-width': '0px', 'border-bottom-style': s, 'border-bottom-color': 'rgb(255, 0, 0)',
      'border-left-width': w, 'border-left-style': 'none', 'border-left-color': 'rgb(0, 255, 0)',
    });
    const v = collectElement(el('<div></div>'), style({ ...base, ...sides('1px', 'solid') }), box, family)!;
    expect(v.colors.filter((c) => c.role === 'border')).toEqual([
      { role: 'border', color: { r: 229, g: 231, b: 235, a: 1 } },
    ]);
  });

  it('reads SVG fill and stroke', () => {
    const svg = document.createElementNS('http://www.w3.org/2000/svg', 'path');
    const v = collectElement(svg, style({ ...base, fill: 'rgb(37, 99, 235)', stroke: 'rgb(0, 0, 0)', 'stroke-width': '2px' }), box, family)!;
    expect(v.colors).toContainEqual({ role: 'background', color: { r: 37, g: 99, b: 235, a: 1 } });
    expect(v.colors).toContainEqual({ role: 'border', color: { r: 0, g: 0, b: 0, a: 1 } });
  });

  it('reads shadow colours as role shadow', () => {
    const v = collectElement(el('<div></div>'), style({ ...base, 'box-shadow': 'rgba(37, 99, 235, 0.5) 0px 4px 8px 0px' }), box, family)!;
    expect(v.colors).toContainEqual({ role: 'shadow', color: { r: 37, g: 99, b: 235, a: 0.5 } });
  });

  it('reads the text style for elements with direct text', () => {
    const v = collectElement(
      el('<h1>Title</h1>'),
      style({ ...base, 'font-family': '"Inter", sans-serif', 'font-size': '48px', 'font-weight': '700', 'line-height': '56px', 'letter-spacing': 'normal' }),
      box,
      family,
    )!;
    expect(v.text).toEqual({ tag: 'h1', family: 'Inter', size: 48, weight: 700, lineHeight: 56, letterSpacing: 'normal' });
    expect(collectElement(el('<div><b>x</b></div>'), style(base), box, family)!.text).toBeNull();
  });

  it('reads spacing, gaps only on flex/grid, and drops auto-centring margins', () => {
    const v = collectElement(
      el('<div></div>'),
      style({ ...base, display: 'block', 'padding-top': '16px', 'padding-right': '0px', 'padding-bottom': '16.3px', 'padding-left': '8px',
        'margin-top': '-4px', 'margin-right': '312px', 'margin-bottom': '24px', 'margin-left': '312px', 'row-gap': '12px', 'column-gap': '12px' }),
      box,
      family,
    )!;
    expect(v.spacing).toEqual([16, 16.5, 8, 24]);
    const flex = collectElement(el('<div></div>'), style({ ...base, display: 'flex', 'row-gap': '12px', 'column-gap': '0px' }), box, family)!;
    expect(flex.spacing).toEqual([12]);
  });

  it('keeps asymmetric margins and margins on inline elements', () => {
    const v = collectElement(el('<span>x</span>'), style({ ...base, display: 'inline', 'margin-left': '8px', 'margin-right': '8px' }), box, family)!;
    expect(v.spacing).toEqual([8, 8]);
  });

  it('reads radius corners as px or %', () => {
    const v = collectElement(
      el('<div></div>'),
      style({ ...base, 'border-top-left-radius': '8px', 'border-top-right-radius': '8px 4px', 'border-bottom-right-radius': '50%', 'border-bottom-left-radius': '0px' }),
      box,
      family,
    )!;
    expect(v.radius).toEqual(['8px', '8px', '50%']);
  });
});

describe('roundHalf', () => {
  it('rounds to the nearest 0.5', () => {
    expect(roundHalf(16.3)).toBe(16.5);
    expect(roundHalf(16.2)).toBe(16);
    expect(roundHalf(-0.3)).toBe(-0.5);
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npx vitest run src/lib/scan/collect.test.ts`
Expected: FAIL, "Failed to resolve import './collect'".

- [ ] **Step 3: Write the implementation**

```ts
import { extractColorTokens, parseCssColor } from '../color';
import { hasDirectText } from '../element-tree';
import type { RGBA } from '../types';
import type { ColorRole, ColorUse, ElementValues, StyleLike } from './types';

const SIDES = ['top', 'right', 'bottom', 'left'] as const;
const CORNERS = ['top-left', 'top-right', 'bottom-right', 'bottom-left'] as const;
const FORM_TAGS = new Set(['input', 'textarea', 'select', 'button']);
const SVG_PAINTED = new Set(['path', 'rect', 'circle', 'ellipse', 'polygon', 'polyline', 'line', 'text', 'tspan']);
const GAP_DISPLAYS = new Set(['flex', 'inline-flex', 'grid', 'inline-grid']);
const BLOCK_DISPLAYS = new Set(['block', 'flex', 'grid', 'table', 'flow-root']);

export const roundHalf = (n: number): number => Math.round(n * 2) / 2;

const num = (value: string): number => {
  const n = parseFloat(value);
  return Number.isFinite(n) ? n : 0;
};

export function collectElement(
  el: Element,
  style: StyleLike,
  size: { width: number; height: number },
  renderedFamily: (stack: string) => string,
): ElementValues | null {
  const get = (p: string) => style.getPropertyValue(p).trim();
  const visibility = get('visibility');
  if (visibility === 'hidden' || visibility === 'collapse') return null;
  if (get('opacity') !== '' && num(get('opacity')) === 0) return null;
  if (size.width === 0 && size.height === 0) return null;

  const colors: ColorUse[] = [];
  const seen = new Set<string>();
  const add = (role: ColorRole, value: string) => {
    const color: RGBA | null = parseCssColor(value);
    if (!color || color.a === 0) return;
    const key = `${role}:${color.r},${color.g},${color.b},${color.a}`;
    if (seen.has(key)) return;
    seen.add(key);
    colors.push({ role, color });
  };

  const tag = el.localName;
  const direct = hasDirectText(el);
  if (direct || FORM_TAGS.has(tag)) add('text', get('color'));

  add('background', get('background-color'));
  for (const token of extractColorTokens(get('background-image'))) add('background', token);

  const svgPainted = SVG_PAINTED.has(tag) && el.namespaceURI === 'http://www.w3.org/2000/svg';
  if (svgPainted && get('fill') !== 'none') add('background', get('fill'));

  for (const side of SIDES) {
    const drawn = num(get(`border-${side}-width`)) > 0 && !['none', 'hidden', ''].includes(get(`border-${side}-style`));
    if (drawn) add('border', get(`border-${side}-color`));
  }
  if (get('outline-style') !== 'none' && get('outline-style') !== '' && num(get('outline-width')) > 0) {
    add('border', get('outline-color'));
  }
  if (svgPainted && get('stroke') !== 'none' && num(get('stroke-width')) > 0) add('border', get('stroke'));

  for (const token of extractColorTokens(get('box-shadow'))) add('shadow', token);
  for (const token of extractColorTokens(get('text-shadow'))) add('shadow', token);

  const lengthOrNormal = (value: string): number | 'normal' =>
    value === 'normal' || value === '' ? 'normal' : roundHalf(num(value));
  const text = direct
    ? {
        tag,
        family: renderedFamily(get('font-family')),
        size: roundHalf(num(get('font-size'))),
        weight: parseInt(get('font-weight'), 10) || 400,
        lineHeight: lengthOrNormal(get('line-height')),
        letterSpacing: lengthOrNormal(get('letter-spacing')),
      }
    : null;

  const display = get('display');
  const spacing: number[] = [];
  const push = (value: string) => {
    const n = num(value);
    if (n > 0) spacing.push(roundHalf(n));
  };
  for (const side of SIDES) push(get(`padding-${side}`));
  const ml = get('margin-left');
  const mr = get('margin-right');
  const autoCentred = ml === mr && num(ml) > 0 && BLOCK_DISPLAYS.has(display);
  for (const side of SIDES) {
    if (autoCentred && (side === 'left' || side === 'right')) continue;
    push(get(`margin-${side}`));
  }
  if (GAP_DISPLAYS.has(display)) {
    push(get('row-gap'));
    push(get('column-gap'));
  }

  const radius: string[] = [];
  for (const corner of CORNERS) {
    const first = get(`border-${corner}-radius`).split(/\s+/)[0] ?? '';
    if (first.endsWith('%')) {
      if (num(first) > 0) radius.push(first);
    } else if (num(first) > 0) {
      radius.push(`${roundHalf(num(first))}px`);
    }
  }

  return { colors, text, spacing, radius };
}
```

- [ ] **Step 4: Run test to verify it passes**

Run: `npx vitest run src/lib/scan/collect.test.ts` then `npx tsc --noEmit`
Expected: PASS; no type errors.

- [ ] **Step 5: Commit**

```bash
git add src/lib/scan/types.ts src/lib/scan/collect.ts src/lib/scan/collect.test.ts
git commit -m "feat: read the colours, text style, spacing and radius of one element for the page scan

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 3: The chunked walker

**Files:**
- Create: `src/lib/scan/walk.ts`
- Test: `src/lib/scan/walk.test.ts`

**Interfaces:**
- Consumes: `collectElement` (Task 2), `ScanDeps`, `ScanResult`, `ScanProgress`, `ScanEntry` (Task 2 types).
- Produces:
  - `SKIPPED_TAGS: ReadonlySet<string>` = `script, style, template, noscript, link, meta, head`.
  - `listTargets(root: Element, skip: (el: Element) => boolean): Element[]` — every element under `root` (not `root` itself) in document order, entering open shadow roots (`el.shadowRoot` children right after `el`, before its light-DOM children), skipping `SKIPPED_TAGS` and `skip(el)` elements with their whole subtrees.
  - `interface ScanOptions { chunkSize?: number; onProgress?: (p: ScanProgress) => void; isCancelled?: () => boolean; yieldToPage?: () => Promise<void> }` (defaults: `CHUNK_SIZE = 200`, no-op progress, never cancelled, `() => new Promise((r) => setTimeout(r, 0))`).
  - `runScan(doc: Document, deps: ScanDeps, options?: ScanOptions): Promise<ScanResult>`.

Behaviour:

- `targets = listTargets(doc.body, deps.skip)`; `total = targets.length`; report `onProgress({ done: 0, total })` first.
- Process in chunks of `chunkSize`. Before each chunk after the first, `await yieldToPage()`, then check `isCancelled()`; if cancelled, stop and return `cancelled: true` with the entries so far.
- Hidden subtrees: keep a `Set<Element>` of hidden elements. For each target, its parent is `el.parentElement ?? (el.parentNode instanceof ShadowRoot ? el.parentNode.host : null)`. If the parent is in the set, add the element to the set and skip it. Else read `deps.style(el)`; if `display` is `none`, add to the set and skip.
- Else `values = collectElement(el, style, deps.size(el), deps.renderedFamily)`; push `{ element: el, values }` when not null and it has at least one colour, a text style, a spacing value or a radius value.
- After each chunk, `onProgress({ done, total })`. End with `finishedAt: Date.now()`.

- [ ] **Step 1: Write the failing test**

```ts
import { describe, expect, it, vi } from 'vitest';
import { listTargets, runScan } from './walk';
import type { ScanDeps } from './types';

const page = (html: string) => {
  document.body.innerHTML = html;
  return document;
};

// Style stub: reads data-style="prop:value;prop:value" from the element.
const deps = (overrides: Partial<ScanDeps> = {}): ScanDeps => ({
  style: (el) => {
    const map = new Map<string, string>([['visibility', 'visible'], ['opacity', '1'], ['display', 'block']]);
    for (const part of (el.getAttribute('data-style') ?? '').split(';')) {
      const [k, v] = part.split(':');
      if (k && v) map.set(k.trim(), v.trim());
    }
    return { getPropertyValue: (p) => map.get(p) ?? '' };
  },
  size: () => ({ width: 10, height: 10 }),
  renderedFamily: (s) => s,
  skip: () => false,
  ...overrides,
});
const now = { chunkSize: 2, yieldToPage: () => Promise.resolve() };

describe('listTargets', () => {
  it('lists elements in order, entering open shadow roots and skipping tags and skipped hosts', () => {
    const doc = page('<div id="a"><span id="b"></span></div><script></script><div id="host"></div><div id="mine"><p id="hidden-in-mine"></p></div>');
    const host = doc.getElementById('host')!;
    host.attachShadow({ mode: 'open' }).innerHTML = '<i id="s"></i>';
    const ids = listTargets(doc.body, (el) => el.id === 'mine').map((e) => e.id);
    expect(ids).toEqual(['a', 'b', 'host', 's']);
  });
});

describe('runScan', () => {
  it('collects entries, skipping display:none subtrees but walking children of invisible parents', async () => {
    const doc = page(
      '<p id="p" data-style="color:rgb(1, 2, 3)">x</p>' +
        '<div id="none" data-style="display:none"><p data-style="color:rgb(9, 9, 9)">y</p></div>' +
        '<div id="inv" data-style="visibility:hidden"><p id="child" data-style="color:rgb(4, 5, 6)">z</p></div>',
    );
    const result = await runScan(doc, deps(), now);
    expect(result.entries.map((e) => e.element.id)).toEqual(['p', 'child']);
    expect(result.total).toBe(5);
    expect(result.done).toBe(5);
    expect(result.cancelled).toBe(false);
  });

  it('reports progress per chunk and yields between chunks', async () => {
    const doc = page('<p>a</p><p>b</p><p>c</p><p>d</p><p>e</p>');
    const progress = vi.fn();
    const yieldToPage = vi.fn(() => Promise.resolve());
    await runScan(doc, deps(), { chunkSize: 2, onProgress: progress, yieldToPage });
    expect(progress.mock.calls.map((c) => c[0])).toEqual([
      { done: 0, total: 5 },
      { done: 2, total: 5 },
      { done: 4, total: 5 },
      { done: 5, total: 5 },
    ]);
    expect(yieldToPage).toHaveBeenCalledTimes(2);
  });

  it('stops after the current chunk when cancelled', async () => {
    const doc = page('<p>a</p><p>b</p><p>c</p><p>d</p><p>e</p>');
    let cancelled = false;
    const result = await runScan(doc, deps(), {
      chunkSize: 2,
      yieldToPage: () => Promise.resolve(),
      onProgress: (p) => {
        if (p.done === 2) cancelled = true;
      },
      isCancelled: () => cancelled,
    });
    expect(result.cancelled).toBe(true);
    expect(result.done).toBe(2);
    expect(result.entries).toHaveLength(2);
  });

  it('never reads the extension host or its subtree', async () => {
    const doc = page('<div id="pixel-lens-host"><p>inside</p></div><p id="out">x</p>');
    const style = vi.fn(deps().style);
    await runScan(doc, deps({ style, skip: (el) => el.id === 'pixel-lens-host' }), now);
    const read = style.mock.calls.map((c) => (c[0] as Element).id || (c[0] as Element).textContent);
    expect(read).toEqual(['out']);
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npx vitest run src/lib/scan/walk.test.ts`
Expected: FAIL, "Failed to resolve import './walk'".

- [ ] **Step 3: Write the implementation**

```ts
import { collectElement } from './collect';
import type { ScanDeps, ScanEntry, ScanProgress, ScanResult } from './types';

export const SKIPPED_TAGS: ReadonlySet<string> = new Set(['script', 'style', 'template', 'noscript', 'link', 'meta', 'head']);
export const CHUNK_SIZE = 200;

export interface ScanOptions {
  chunkSize?: number;
  onProgress?: (p: ScanProgress) => void;
  isCancelled?: () => boolean;
  yieldToPage?: () => Promise<void>;
}

export function listTargets(root: Element, skip: (el: Element) => boolean): Element[] {
  const out: Element[] = [];
  const visit = (el: Element) => {
    for (const child of Array.from(el.shadowRoot?.children ?? [])) take(child);
    for (const child of Array.from(el.children)) take(child);
  };
  const take = (el: Element) => {
    if (SKIPPED_TAGS.has(el.localName) || skip(el)) return;
    out.push(el);
    visit(el);
  };
  visit(root);
  return out;
}

const parentOf = (el: Element): Element | null =>
  el.parentElement ?? (el.parentNode instanceof ShadowRoot ? el.parentNode.host : null);

const hasValues = (v: ScanEntry['values']) =>
  v.colors.length > 0 || v.text !== null || v.spacing.length > 0 || v.radius.length > 0;

export async function runScan(doc: Document, deps: ScanDeps, options: ScanOptions = {}): Promise<ScanResult> {
  const chunkSize = options.chunkSize ?? CHUNK_SIZE;
  const onProgress = options.onProgress ?? (() => {});
  const isCancelled = options.isCancelled ?? (() => false);
  const yieldToPage = options.yieldToPage ?? (() => new Promise<void>((resolve) => setTimeout(resolve, 0)));

  const targets = doc.body ? listTargets(doc.body, deps.skip) : [];
  const total = targets.length;
  const entries: ScanEntry[] = [];
  const hidden = new Set<Element>();
  let done = 0;
  let cancelled = false;
  onProgress({ done, total });

  while (done < total) {
    if (done > 0) {
      await yieldToPage();
      if (isCancelled()) {
        cancelled = true;
        break;
      }
    }
    const end = Math.min(total, done + chunkSize);
    for (; done < end; done++) {
      const el = targets[done]!;
      const parent = parentOf(el);
      if (parent && hidden.has(parent)) {
        hidden.add(el);
        continue;
      }
      const style = deps.style(el);
      if (style.getPropertyValue('display').trim() === 'none') {
        hidden.add(el);
        continue;
      }
      const values = collectElement(el, style, deps.size(el), deps.renderedFamily);
      if (values && hasValues(values)) entries.push({ element: el, values });
    }
    onProgress({ done, total });
  }

  return { entries, done, total, cancelled, finishedAt: Date.now() };
}
```

- [ ] **Step 4: Mutation-proof the host skip**

Copy `walk.ts` to `walk.ts.bak`. In `take`, delete `|| skip(el)`. Run `npx vitest run src/lib/scan/walk.test.ts`: "never reads the extension host" and the `listTargets` test must FAIL. Restore with `mv walk.ts.bak walk.ts` (never `git checkout`). Run again: PASS.

- [ ] **Step 5: Run tests and type check**

Run: `npx vitest run src/lib/scan` then `npx tsc --noEmit`
Expected: PASS; no type errors.

- [ ] **Step 6: Commit**

```bash
git add src/lib/scan/walk.ts src/lib/scan/walk.test.ts
git commit -m "feat: walk the whole page in chunks with progress and cancel for the page scan

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 4: Palette aggregation, accent split and near-duplicate merge

**Files:**
- Create: `src/lib/scan/palette.ts`
- Test: `src/lib/scan/palette.test.ts`

**Interfaces:**
- Consumes: `deltaE2000`, `isColorful` (Task 1); `ScanEntry`, `ColorRole` (Task 2); `toHex` from `src/lib/color.ts`.
- Produces:

```ts
export type PaletteGroup = 'accent' | 'text' | 'background' | 'border';
export const PALETTE_GROUPS: readonly PaletteGroup[] = ['accent', 'text', 'background', 'border'];

/** One exact colour (r, g, b, a) and where it is used. */
export interface ColorUsage {
  color: RGBA;
  /** toHex(color), lower case; the identity of the colour. */
  key: string;
  counts: Record<ColorRole, number>;
  elements: Record<ColorRole, Element[]>;
}

export interface PaletteVariant {
  color: RGBA;
  key: string;
  count: number;
  /** ΔE2000 to the row's lead (0 for the lead itself). */
  deltaE: number;
  elements: Element[];
}

export interface PaletteRow {
  lead: RGBA;
  key: string;
  /** Sum of the variants' counts. */
  count: number;
  varName: string | null;
  /** Lead first, then the other members in usage order. Length 1 = not merged. */
  variants: PaletteVariant[];
  /** Union of the variants' elements, deduplicated, document order kept. */
  elements: Element[];
  /** Per-role counts (Accent rows: every role that contributed; other rows: their own role). */
  roleCounts: Partial<Record<ColorRole, number>>;
}

export type Palette = Record<PaletteGroup, PaletteRow[]>;

export function aggregateColors(entries: readonly ScanEntry[]): ColorUsage[];
export function buildPalette(
  usages: readonly ColorUsage[],
  options: { mergeDeltaE: number; varNames: ReadonlyMap<string, string> },
): Palette;
```

Rules:

- `aggregateColors`: one `ColorUsage` per distinct `key`; each entry's colour adds 1 to `counts[role]` and pushes the element to `elements[role]`. Output order: first-seen.
- `buildPalette` group members, before merging:
  - `accent`: every usage where `isColorful(color)`; member count = sum of all four role counts; elements = all roles; roleCounts = the non-zero roles.
  - `text` / `background` / `border`: usages that are NOT colourful with `counts[role] > 0`; member count = `counts[role]`; elements = `elements[role]`.
  - Shadow counts on neutral colours are never shown.
- Members sorted by count (highest first; ties by first-seen order).
- Merge (only when `mergeDeltaE > 0`): walk members in that order; a member joins the first existing row whose lead has `deltaE2000(lead, member) < mergeDeltaE` and `|lead.a - member.a| < 0.01`; otherwise it starts a new row. With `mergeDeltaE === 0` every member is its own row.
- Rows are sorted by their summed count, highest first (ties keep creation order).
- `varName = varNames.get(row.key) ?? null` (exact lead match only).

- [ ] **Step 1: Write the failing test**

```ts
import { describe, expect, it } from 'vitest';
import { aggregateColors, buildPalette } from './palette';
import type { ColorRole, ScanEntry } from './types';

const c = (r: number, g: number, b: number, a = 1) => ({ r, g, b, a });
let n = 0;
const entry = (...colors: [ColorRole, ReturnType<typeof c>][]): ScanEntry => ({
  element: Object.assign(document.createElement('div'), { id: `e${n++}` }),
  values: { colors: colors.map(([role, color]) => ({ role, color })), text: null, spacing: [], radius: [] },
});

const BLUE = c(0x25, 0x63, 0xeb);
const BLUE_NEAR = c(0x25, 0x64, 0xea); // ΔE < 1
const ORANGE = c(0xf9, 0x73, 0x16);
const INK = c(0x11, 0x18, 0x27);
const WHITE = c(255, 255, 255);
const LINE = c(0xe5, 0xe7, 0xeb);
const SHADOW = c(0, 0, 0, 0.1);

const entries = [
  entry(['text', INK], ['background', WHITE]),
  entry(['text', INK], ['border', LINE], ['shadow', SHADOW]),
  entry(['background', BLUE], ['text', WHITE]),
  entry(['background', BLUE]),
  entry(['text', BLUE_NEAR]),
  entry(['background', ORANGE], ['shadow', c(0x25, 0x63, 0xeb, 0.5)]),
];

describe('aggregateColors', () => {
  it('counts each colour per role', () => {
    const usages = aggregateColors(entries);
    const ink = usages.find((u) => u.key === '#111827')!;
    expect(ink.counts).toEqual({ text: 2, background: 0, border: 0, shadow: 0 });
    expect(ink.elements.text).toHaveLength(2);
    const white = usages.find((u) => u.key === '#ffffff')!;
    expect(white.counts).toEqual({ text: 1, background: 1, border: 0, shadow: 0 });
  });
});

describe('buildPalette', () => {
  const usages = aggregateColors(entries);

  it('puts colourful colours in accent and neutrals in their roles, without neutral shadows', () => {
    const p = buildPalette(usages, { mergeDeltaE: 0, varNames: new Map() });
    expect(p.accent.map((r) => r.key)).toEqual(['#2563eb', '#2564ea', '#f97316', '#2563eb80']);
    expect(p.text.map((r) => [r.key, r.count])).toEqual([['#111827', 2], ['#ffffff', 1]]);
    expect(p.background.map((r) => r.key)).toEqual(['#ffffff']);
    expect(p.border.map((r) => r.key)).toEqual(['#e5e7eb']);
    expect([...p.text, ...p.background, ...p.border].some((r) => r.key === '#0000001a')).toBe(false);
  });

  it('merges near duplicates under the limit with the same alpha, lead = most used', () => {
    const p = buildPalette(usages, { mergeDeltaE: 2, varNames: new Map() });
    const blue = p.accent[0]!;
    expect(blue.key).toBe('#2563eb');
    expect(blue.count).toBe(3);
    expect(blue.variants.map((v) => v.key)).toEqual(['#2563eb', '#2564ea']);
    expect(blue.variants[0]!.deltaE).toBe(0);
    expect(blue.variants[1]!.deltaE).toBeLessThan(1);
    expect(blue.elements).toHaveLength(3);
    // the translucent blue shadow has a different alpha: own row
    expect(p.accent.map((r) => r.key)).toContain('#2563eb80');
  });

  it('records role counts on accent rows', () => {
    const p = buildPalette(usages, { mergeDeltaE: 0, varNames: new Map() });
    expect(p.accent[0]!.roleCounts).toEqual({ background: 2 });
  });

  it('attaches variable names by exact lead match', () => {
    const p = buildPalette(usages, { mergeDeltaE: 2, varNames: new Map([['#2563eb', '--brand'], ['#2564ea', '--near']]) });
    expect(p.accent[0]!.varName).toBe('--brand');
    expect(p.text[0]!.varName).toBeNull();
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npx vitest run src/lib/scan/palette.test.ts`
Expected: FAIL, "Failed to resolve import './palette'".

- [ ] **Step 3: Write the implementation**

```ts
import { toHex } from '../color';
import type { RGBA } from '../types';
import { deltaE2000, isColorful } from './delta-e';
import type { ColorRole, ScanEntry } from './types';

export type PaletteGroup = 'accent' | 'text' | 'background' | 'border';
export const PALETTE_GROUPS: readonly PaletteGroup[] = ['accent', 'text', 'background', 'border'];

export interface ColorUsage {
  color: RGBA;
  key: string;
  counts: Record<ColorRole, number>;
  elements: Record<ColorRole, Element[]>;
}

export interface PaletteVariant {
  color: RGBA;
  key: string;
  count: number;
  deltaE: number;
  elements: Element[];
}

export interface PaletteRow {
  lead: RGBA;
  key: string;
  count: number;
  varName: string | null;
  variants: PaletteVariant[];
  elements: Element[];
  roleCounts: Partial<Record<ColorRole, number>>;
}

export type Palette = Record<PaletteGroup, PaletteRow[]>;

const ROLES: readonly ColorRole[] = ['text', 'background', 'border', 'shadow'];

export function aggregateColors(entries: readonly ScanEntry[]): ColorUsage[] {
  const byKey = new Map<string, ColorUsage>();
  for (const { element, values } of entries) {
    for (const { role, color } of values.colors) {
      const key = toHex(color).toLowerCase();
      let usage = byKey.get(key);
      if (!usage) {
        usage = {
          color,
          key,
          counts: { text: 0, background: 0, border: 0, shadow: 0 },
          elements: { text: [], background: [], border: [], shadow: [] },
        };
        byKey.set(key, usage);
      }
      usage.counts[role] += 1;
      usage.elements[role].push(element);
    }
  }
  return [...byKey.values()];
}

interface Member {
  usage: ColorUsage;
  count: number;
  elements: Element[];
  roleCounts: Partial<Record<ColorRole, number>>;
}

function membersFor(group: PaletteGroup, usages: readonly ColorUsage[]): Member[] {
  const out: Member[] = [];
  for (const usage of usages) {
    const colorful = isColorful(usage.color);
    if (group === 'accent') {
      if (!colorful) continue;
      const roleCounts: Partial<Record<ColorRole, number>> = {};
      let count = 0;
      const elements: Element[] = [];
      for (const role of ROLES) {
        if (usage.counts[role] > 0) roleCounts[role] = usage.counts[role];
        count += usage.counts[role];
        elements.push(...usage.elements[role]);
      }
      out.push({ usage, count, elements, roleCounts });
    } else {
      if (colorful || usage.counts[group] === 0) continue;
      out.push({
        usage,
        count: usage.counts[group],
        elements: usage.elements[group],
        roleCounts: { [group]: usage.counts[group] },
      });
    }
  }
  // Stable sort: ties keep first-seen order.
  return out.sort((a, b) => b.count - a.count);
}

const union = (lists: Element[][]): Element[] => [...new Set(lists.flat())];

function mergeRoles(target: Partial<Record<ColorRole, number>>, add: Partial<Record<ColorRole, number>>) {
  for (const role of ROLES) {
    const n = add[role];
    if (n) target[role] = (target[role] ?? 0) + n;
  }
}

export function buildPalette(
  usages: readonly ColorUsage[],
  options: { mergeDeltaE: number; varNames: ReadonlyMap<string, string> },
): Palette {
  const build = (group: PaletteGroup): PaletteRow[] => {
    const rows: PaletteRow[] = [];
    for (const m of membersFor(group, usages)) {
      const variant: PaletteVariant = {
        color: m.usage.color,
        key: m.usage.key,
        count: m.count,
        deltaE: 0,
        elements: m.elements,
      };
      const home =
        options.mergeDeltaE > 0
          ? rows.find((r) => {
              if (Math.abs(r.lead.a - m.usage.color.a) >= 0.01) return false;
              const d = deltaE2000(r.lead, m.usage.color);
              if (d >= options.mergeDeltaE) return false;
              variant.deltaE = d;
              return true;
            })
          : undefined;
      if (home) {
        home.variants.push(variant);
        home.count += m.count;
        home.elements = union(home.variants.map((v) => v.elements));
        mergeRoles(home.roleCounts, m.roleCounts);
      } else {
        rows.push({
          lead: m.usage.color,
          key: m.usage.key,
          count: m.count,
          varName: options.varNames.get(m.usage.key) ?? null,
          variants: [variant],
          elements: union([m.elements]),
          roleCounts: { ...m.roleCounts },
        });
      }
    }
    return rows.sort((a, b) => b.count - a.count);
  };
  return { accent: build('accent'), text: build('text'), background: build('background'), border: build('border') };
}
```

- [ ] **Step 4: Run test to verify it passes**

Run: `npx vitest run src/lib/scan/palette.test.ts` then `npx tsc --noEmit`
Expected: PASS; no type errors.

- [ ] **Step 5: Commit**

```bash
git add src/lib/scan/palette.ts src/lib/scan/palette.test.ts
git commit -m "feat: build the page palette with roles, accents and near-duplicate merge

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 5: Root colour variables, type styles and scales

**Files:**
- Create: `src/lib/scan/root-vars.ts`, `src/lib/scan/type-styles.ts`, `src/lib/scan/scales.ts`
- Test: `src/lib/scan/root-vars.test.ts`, `src/lib/scan/type-styles.test.ts`, `src/lib/scan/scales.test.ts`

**Interfaces:**
- Consumes: `walkRules` from `src/lib/css-rules.ts`; `parseCssColor`, `toHex` from `src/lib/color.ts`; `ScanEntry`, `TextStyle` (Task 2).
- Produces:

```ts
// root-vars.ts
/** Colour custom properties declared on :root or html, keyed by lower-case hex; the first declared name wins. */
export function collectRootColorVars(doc: Document, read: (name: string) => string): Map<string, string>;

// type-styles.ts
export interface TypeStyleRow extends TextStyle {
  /** Most used tag (lower case); ties: first seen. */
  tag: string;
  count: number;
  elements: Element[];
}
export function buildTypeStyles(entries: readonly ScanEntry[]): TypeStyleRow[];
export function weightName(weight: number): string;
/** 'Inter 16/24 Regular', plus ' +0.5px' when letter-spacing is not normal. */
export function typeStyleLabel(row: TextStyle): string;
/** font-family … letter-spacing CSS block, one declaration per line, each ending in ';'. */
export function typeStyleCss(row: TextStyle): string;
/** CSS string for a family: generic names bare, others double-quoted with " \ and line breaks escaped. */
export function cssFamily(family: string): string;

// scales.ts
export interface ScaleChip {
  /** '16px' or '50%' */
  value: string;
  count: number;
  elements: Element[];
}
export function buildScale(entries: readonly ScanEntry[], kind: 'spacing' | 'radius'): ScaleChip[];
```

Rules:

- `collectRootColorVars`: walk readable rules with `walkRules`; for each style rule (`rule.type === 1`) whose `selectorText.split(',').map(trim)` contains `:root` or `html`, for each property name of `rule.style` (iterate `rule.style.length` / `rule.style.item(i)`) that starts with `--`, parse `read(name)` with `parseCssColor`; when it is a colour, `map.set(toHex(color).toLowerCase(), name)` unless the key is already set.
- `buildTypeStyles`: group entries whose `values.text` is not null by `family|size|weight|lineHeight|letterSpacing`; count, elements, tag tally. Sort by size desc, weight desc, count desc.
- `weightName`: 100 Thin, 200 Extra Light, 300 Light, 400 Regular, 500 Medium, 600 Semibold, 700 Bold, 800 Extra Bold, 900 Black; else `String(weight)`.
- `typeStyleLabel`: `${family} ${size}/${lineHeight} ${weightName(weight)}` with numbers printed without trailing `.0` (`16.5` stays `16.5`), plus ` +0.5px` / ` -0.5px` when letter-spacing is a number.
- `typeStyleCss`: lines `font-family: ${cssFamily(family)}, sans-serif;` (only `${cssFamily(family)};` when the family itself is generic), `font-size: 16px;`, `font-weight: 400;`, `line-height: 24px;` (`normal` when normal), and `letter-spacing: 0.5px;` only when a number. Lines joined with `\n`.
- `cssFamily`: generic names (use `isGenericFamily` from `src/lib/typography.ts`) bare; others `"` + family with `\` → `\\`, `"` → `\"`, any `\r`/`\n`/`\f` → space + `"`.
- `buildScale`: spacing → `${n}px` values from `values.spacing`; radius → `values.radius` strings. One element counts once per occurrence (a padding of 16px on four sides counts 4). `elements` deduplicated. Sort: px values ascending numerically, then `%` values ascending.

- [ ] **Step 1: Write the failing tests**

`root-vars.test.ts`:

```ts
import { describe, expect, it } from 'vitest';
import { collectRootColorVars } from './root-vars';

describe('collectRootColorVars', () => {
  it('maps :root and html colour variables to their first name', () => {
    document.head.innerHTML =
      '<style>:root { --brand: #2563eb; --space: 8px; --brand-2: #2563EB; } html, body { --ink: rgb(17 24 39); } .card { --nope: #ff0000; }</style>';
    const values: Record<string, string> = {
      '--brand': '#2563eb',
      '--space': '8px',
      '--brand-2': '#2563EB',
      '--ink': 'rgb(17 24 39)',
      '--nope': '#ff0000',
    };
    const map = collectRootColorVars(document, (name) => values[name] ?? '');
    expect([...map.entries()]).toEqual([
      ['#2563eb', '--brand'],
      ['#111827', '--ink'],
    ]);
  });
});
```

`type-styles.test.ts`:

```ts
import { describe, expect, it } from 'vitest';
import { buildTypeStyles, cssFamily, typeStyleCss, typeStyleLabel, weightName } from './type-styles';
import type { ScanEntry, TextStyle } from './types';

const text = (tag: string, style: Partial<TextStyle> = {}): ScanEntry => ({
  element: document.createElement(tag),
  values: {
    colors: [],
    spacing: [],
    radius: [],
    text: { tag, family: 'Inter', size: 16, weight: 400, lineHeight: 24, letterSpacing: 'normal', ...style },
  },
});

describe('buildTypeStyles', () => {
  it('groups by text style, names by most used tag, sorts by size then weight then count', () => {
    const rows = buildTypeStyles([
      text('p'),
      text('p'),
      text('li'),
      text('h1', { size: 48, weight: 700, lineHeight: 56 }),
      text('span', { weight: 600 }),
    ]);
    expect(rows.map((r) => [r.tag, r.size, r.weight, r.count])).toEqual([
      ['h1', 48, 700, 1],
      ['span', 16, 600, 1],
      ['p', 16, 400, 3],
    ]);
    expect(rows[2]!.elements).toHaveLength(3);
  });
});

describe('labels and CSS', () => {
  const row: TextStyle = { family: 'Inter', size: 16, weight: 400, lineHeight: 24, letterSpacing: 0.5 };
  it('names weights', () => {
    expect(weightName(600)).toBe('Semibold');
    expect(weightName(450)).toBe('450');
  });
  it('builds the label', () => {
    expect(typeStyleLabel(row)).toBe('Inter 16/24 Regular +0.5px');
    expect(typeStyleLabel({ ...row, size: 16.5, lineHeight: 'normal', letterSpacing: 'normal' })).toBe('Inter 16.5/normal Regular');
  });
  it('builds the CSS block', () => {
    expect(typeStyleCss(row)).toBe(
      'font-family: "Inter", sans-serif;\nfont-size: 16px;\nfont-weight: 400;\nline-height: 24px;\nletter-spacing: 0.5px;',
    );
    expect(typeStyleCss({ ...row, family: 'system-ui', letterSpacing: 'normal' })).toBe(
      'font-family: system-ui;\nfont-size: 16px;\nfont-weight: 400;\nline-height: 24px;',
    );
  });
  it('escapes family names', () => {
    expect(cssFamily('A "B" \\C\nD')).toBe('"A \\"B\\" \\\\C D"');
  });
});
```

`scales.test.ts`:

```ts
import { describe, expect, it } from 'vitest';
import { buildScale } from './scales';
import type { ScanEntry } from './types';

const entry = (spacing: number[], radius: string[] = []): ScanEntry => ({
  element: document.createElement('div'),
  values: { colors: [], text: null, spacing, radius },
});

describe('buildScale', () => {
  it('counts spacing values per side and sorts ascending', () => {
    const a = entry([16, 16, 16, 16]);
    const b = entry([8, 24, 4]);
    const chips = buildScale([a, b], 'spacing');
    expect(chips.map((c) => [c.value, c.count])).toEqual([['4px', 1], ['8px', 1], ['16px', 4], ['24px', 1]]);
    expect(chips[2]!.elements).toEqual([a.element]);
  });
  it('puts percentage radii after px radii', () => {
    const chips = buildScale([entry([], ['50%', '8px', '4px', '8px']), entry([], ['12.5%'])], 'radius');
    expect(chips.map((c) => [c.value, c.count])).toEqual([['4px', 1], ['8px', 2], ['12.5%', 1], ['50%', 1]]);
  });
});
```

- [ ] **Step 2: Run tests to verify they fail**

Run: `npx vitest run src/lib/scan/root-vars.test.ts src/lib/scan/type-styles.test.ts src/lib/scan/scales.test.ts`
Expected: FAIL, unresolved imports.

- [ ] **Step 3: Write the implementations**

`root-vars.ts`:

```ts
import { parseCssColor, toHex } from '../color';
import { walkRules } from '../css-rules';

const STYLE_RULE = 1;
const ROOT_SELECTORS = new Set([':root', 'html']);

export function collectRootColorVars(doc: Document, read: (name: string) => string): Map<string, string> {
  const map = new Map<string, string>();
  walkRules(doc, (rule) => {
    if (rule.type !== STYLE_RULE) return;
    const styleRule = rule as CSSStyleRule;
    const selectors = styleRule.selectorText.split(',').map((s) => s.trim().toLowerCase());
    if (!selectors.some((s) => ROOT_SELECTORS.has(s))) return;
    for (let i = 0; i < styleRule.style.length; i++) {
      const name = styleRule.style.item(i);
      if (!name.startsWith('--')) continue;
      const color = parseCssColor(read(name));
      if (!color) continue;
      const key = toHex(color).toLowerCase();
      if (!map.has(key)) map.set(key, name);
    }
  });
  return map;
}
```

`type-styles.ts`:

```ts
import { isGenericFamily } from '../typography';
import type { ScanEntry, TextStyle } from './types';

export interface TypeStyleRow extends TextStyle {
  tag: string;
  count: number;
  elements: Element[];
}

const WEIGHTS: Record<number, string> = {
  100: 'Thin',
  200: 'Extra Light',
  300: 'Light',
  400: 'Regular',
  500: 'Medium',
  600: 'Semibold',
  700: 'Bold',
  800: 'Extra Bold',
  900: 'Black',
};

export const weightName = (weight: number): string => WEIGHTS[weight] ?? String(weight);

const keyOf = (t: TextStyle) => [t.family, t.size, t.weight, t.lineHeight, t.letterSpacing].join('|');

export function buildTypeStyles(entries: readonly ScanEntry[]): TypeStyleRow[] {
  const groups = new Map<string, { style: TextStyle; elements: Element[]; tags: Map<string, number> }>();
  for (const { element, values } of entries) {
    const t = values.text;
    if (!t) continue;
    const key = keyOf(t);
    let g = groups.get(key);
    if (!g) {
      g = {
        style: { family: t.family, size: t.size, weight: t.weight, lineHeight: t.lineHeight, letterSpacing: t.letterSpacing },
        elements: [],
        tags: new Map(),
      };
      groups.set(key, g);
    }
    g.elements.push(element);
    g.tags.set(t.tag, (g.tags.get(t.tag) ?? 0) + 1);
  }
  const rows: TypeStyleRow[] = [];
  for (const g of groups.values()) {
    let tag = '';
    let best = 0;
    for (const [name, n] of g.tags) {
      if (n > best) {
        tag = name;
        best = n;
      }
    }
    rows.push({ ...g.style, tag, count: g.elements.length, elements: g.elements });
  }
  return rows.sort((a, b) => b.size - a.size || b.weight - a.weight || b.count - a.count);
}

const signed = (n: number) => (n >= 0 ? `+${n}px` : `${n}px`);

export function typeStyleLabel(row: TextStyle): string {
  const base = `${row.family} ${row.size}/${row.lineHeight} ${weightName(row.weight)}`;
  return row.letterSpacing === 'normal' ? base : `${base} ${signed(row.letterSpacing)}`;
}

export function cssFamily(family: string): string {
  if (isGenericFamily(family)) return family;
  return `"${family.replace(/\\/g, '\\\\').replace(/"/g, '\\"').replace(/[\r\n\f]/g, ' ')}"`;
}

export function typeStyleCss(row: TextStyle): string {
  const family = isGenericFamily(row.family) ? cssFamily(row.family) : `${cssFamily(row.family)}, sans-serif`;
  const lines = [
    `font-family: ${family};`,
    `font-size: ${row.size}px;`,
    `font-weight: ${row.weight};`,
    `line-height: ${row.lineHeight === 'normal' ? 'normal' : `${row.lineHeight}px`};`,
  ];
  if (row.letterSpacing !== 'normal') lines.push(`letter-spacing: ${row.letterSpacing}px;`);
  return lines.join('\n');
}
```

`scales.ts`:

```ts
import type { ScanEntry } from './types';

export interface ScaleChip {
  value: string;
  count: number;
  elements: Element[];
}

export function buildScale(entries: readonly ScanEntry[], kind: 'spacing' | 'radius'): ScaleChip[] {
  const chips = new Map<string, { count: number; elements: Set<Element> }>();
  for (const { element, values } of entries) {
    const list = kind === 'spacing' ? values.spacing.map((n) => `${n}px`) : values.radius;
    for (const value of list) {
      let chip = chips.get(value);
      if (!chip) {
        chip = { count: 0, elements: new Set() };
        chips.set(value, chip);
      }
      chip.count += 1;
      chip.elements.add(element);
    }
  }
  const isPercent = (v: string) => v.endsWith('%');
  return [...chips.entries()]
    .map(([value, c]) => ({ value, count: c.count, elements: [...c.elements] }))
    .sort((a, b) => Number(isPercent(a.value)) - Number(isPercent(b.value)) || parseFloat(a.value) - parseFloat(b.value));
}
```

- [ ] **Step 4: Run tests to verify they pass**

Run: `npx vitest run src/lib/scan` then `npx tsc --noEmit`
Expected: PASS; no type errors. If happy-dom does not expose `:root` custom properties through `rule.style.item(i)`, report it (NEEDS_CONTEXT) instead of switching to parsing `cssText` by hand.

- [ ] **Step 5: Commit**

```bash
git add src/lib/scan/root-vars.ts src/lib/scan/root-vars.test.ts src/lib/scan/type-styles.ts src/lib/scan/type-styles.test.ts src/lib/scan/scales.ts src/lib/scan/scales.test.ts
git commit -m "feat: add root colour variables, type styles and spacing/radius scales to the page scan

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 6: Contrast compare of two palette colours

**Files:**
- Create: `src/lib/scan/compare.ts`
- Test: `src/lib/scan/compare.test.ts`

**Interfaces:**
- Consumes: `compositeOver`, `contrastRatio` from `src/lib/contrast.ts`.
- Produces:

```ts
export interface ColorCompare {
  /** Rounded to 2 decimals. */
  ratio: number;
  aa: boolean; // >= 4.5
  aaLarge: boolean; // >= 3
  aaa: boolean; // >= 7
}
export function compareColors(fg: RGBA, bg: RGBA): ColorCompare;
```

Rule: `solidBg = bg.a < 1 ? compositeOver(bg, WHITE) : bg`; `solidFg = fg.a < 1 ? compositeOver(fg, solidBg) : fg`; ratio from `contrastRatio(solidFg, solidBg)`; pass flags compare the unrounded ratio.

- [ ] **Step 1: Write the failing test**

```ts
import { describe, expect, it } from 'vitest';
import { compareColors } from './compare';

const c = (r: number, g: number, b: number, a = 1) => ({ r, g, b, a });

describe('compareColors', () => {
  it('gives 5.17 for blue-600 on white: AA and AA large pass, AAA fails', () => {
    expect(compareColors(c(0x25, 0x63, 0xeb), c(255, 255, 255))).toEqual({ ratio: 5.17, aa: true, aaLarge: true, aaa: false });
  });
  it('gives 21 for black on white', () => {
    expect(compareColors(c(0, 0, 0), c(255, 255, 255))).toEqual({ ratio: 21, aa: true, aaLarge: true, aaa: true });
  });
  it('composites a translucent background over white and a translucent text over the background', () => {
    // 50% black over white = rgb(128,128,128); black text on it ~ 5.3
    const r = compareColors(c(0, 0, 0), c(0, 0, 0, 0.5));
    expect(r.ratio).toBeCloseTo(5.32, 1);
    // 50% white text over black = rgb(128,128,128) on black, the same ~ 5.32
    expect(compareColors(c(255, 255, 255, 0.5), c(0, 0, 0)).ratio).toBeCloseTo(5.32, 1);
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npx vitest run src/lib/scan/compare.test.ts`
Expected: FAIL, unresolved import.

- [ ] **Step 3: Write the implementation**

```ts
import { compositeOver, contrastRatio } from '../contrast';
import type { RGBA } from '../types';

const WHITE: RGBA = { r: 255, g: 255, b: 255, a: 1 };

export interface ColorCompare {
  ratio: number;
  aa: boolean;
  aaLarge: boolean;
  aaa: boolean;
}

export function compareColors(fg: RGBA, bg: RGBA): ColorCompare {
  const solidBg = bg.a < 1 ? compositeOver(bg, WHITE) : bg;
  const solidFg = fg.a < 1 ? compositeOver(fg, solidBg) : fg;
  const ratio = contrastRatio(solidFg, solidBg);
  return { ratio: Math.round(ratio * 100) / 100, aa: ratio >= 4.5, aaLarge: ratio >= 3, aaa: ratio >= 7 };
}
```

- [ ] **Step 4: Run test to verify it passes**

Run: `npx vitest run src/lib/scan/compare.test.ts` then `npx tsc --noEmit`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add src/lib/scan/compare.ts src/lib/scan/compare.test.ts
git commit -m "feat: compare the contrast of two palette colours

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 7: Copy as CSS variables

**Files:**
- Create: `src/lib/scan/css-export.ts`
- Test: `src/lib/scan/css-export.test.ts`

**Interfaces:**
- Consumes: `Palette`, `PaletteRow` (Task 4); `TypeStyleRow`, `cssFamily` (Task 5); `ScaleChip` (Task 5); `formatAs(c, format)` from `src/lib/color.ts`; `ColorFormat` from `src/lib/color-format.ts`.
- Produces:

```ts
export interface CssExportInput {
  host: string;
  /** 'YYYY-MM-DD' */
  date: string;
  palette: Palette;
  typeStyles: readonly TypeStyleRow[];
  spacing: readonly ScaleChip[];
  radius: readonly ScaleChip[];
  format: ColorFormat;
}
export function buildCssVariables(input: CssExportInput): string;
/** Safe text for inside a CSS comment: '*/' removed, line breaks become spaces. */
export function commentSafe(text: string): string;
/** Tag usable in a custom property name, else 'text'. */
export function safeTag(tag: string): string;
```

Output shape (two-space indent, `\n` line ends, final `}` with no trailing newline):

```
:root {
  /* Pixel Lens page scan: <commentSafe(host)>, <date> */
  --accent-1: …;            (palette.accent leads in order, formatAs(lead, format))
  --text-1: …;              (palette.text)
  --bg-1: …;                (palette.background)
  --border-1: …;            (palette.border)
  --font-<tag>-family: <cssFamily>, sans-serif;   (just <cssFamily> when the family is generic)
  --font-<tag>-size: 48px;
  --font-<tag>-line-height: 56px;  ('normal' when normal)
  --font-<tag>-weight: 700;
  --font-<tag>-letter-spacing: 0.5px;   (only when not normal)
  --space-1: 4px;           (spacing chips in their sorted order)
  --radius-1: 4px;          (radius chips in their sorted order)
}
```

- A second type style with the same `safeTag` gets `<tag>-2`, `<tag>-3` (in row order).
- `safeTag(tag)`: lower case; returns it if it matches `/^[a-z][a-z0-9-]*$/`, else `'text'`.
- `commentSafe(text)`: replace every `*/` with `` (empty) repeatedly until none remains, then `[\r\n\f]` → space.

- [ ] **Step 1: Write the failing test**

```ts
import { describe, expect, it } from 'vitest';
import { buildCssVariables, commentSafe, safeTag } from './css-export';
import type { Palette, PaletteRow } from './palette';
import type { TypeStyleRow } from './type-styles';

const row = (r: number, g: number, b: number, key: string): PaletteRow => ({
  lead: { r, g, b, a: 1 },
  key,
  count: 1,
  varName: null,
  variants: [],
  elements: [],
  roleCounts: {},
});
const palette: Palette = {
  accent: [row(0x25, 0x63, 0xeb, '#2563eb')],
  text: [row(0x11, 0x18, 0x27, '#111827')],
  background: [row(255, 255, 255, '#ffffff')],
  border: [row(0xe5, 0xe7, 0xeb, '#e5e7eb')],
};
const type = (tag: string, size: number, extra: Partial<TypeStyleRow> = {}): TypeStyleRow => ({
  tag, family: 'Inter', size, weight: 400, lineHeight: 24, letterSpacing: 'normal', count: 1, elements: [], ...extra,
});

describe('buildCssVariables', () => {
  it('writes the :root block in the agreed order', () => {
    const css = buildCssVariables({
      host: 'example.com',
      date: '2026-12-15',
      palette,
      typeStyles: [type('h1', 48, { weight: 700, lineHeight: 56 }), type('p', 16, { letterSpacing: 0.5 }), type('p', 14)],
      spacing: [{ value: '4px', count: 1, elements: [] }, { value: '8px', count: 1, elements: [] }],
      radius: [{ value: '8px', count: 1, elements: [] }, { value: '50%', count: 1, elements: [] }],
      format: 'hex',
    });
    expect(css).toBe(
      [
        ':root {',
        '  /* Pixel Lens page scan: example.com, 2026-12-15 */',
        '  --accent-1: #2563eb;',
        '  --text-1: #111827;',
        '  --bg-1: #ffffff;',
        '  --border-1: #e5e7eb;',
        '  --font-h1-family: "Inter", sans-serif;',
        '  --font-h1-size: 48px;',
        '  --font-h1-line-height: 56px;',
        '  --font-h1-weight: 700;',
        '  --font-p-family: "Inter", sans-serif;',
        '  --font-p-size: 16px;',
        '  --font-p-line-height: 24px;',
        '  --font-p-weight: 400;',
        '  --font-p-letter-spacing: 0.5px;',
        '  --font-p-2-family: "Inter", sans-serif;',
        '  --font-p-2-size: 14px;',
        '  --font-p-2-line-height: 24px;',
        '  --font-p-2-weight: 400;',
        '  --space-1: 4px;',
        '  --space-2: 8px;',
        '  --radius-1: 8px;',
        '  --radius-2: 50%;',
        '}',
      ].join('\n'),
    );
  });

  it('uses the chosen colour format', () => {
    const css = buildCssVariables({ host: 'a', date: 'd', palette, typeStyles: [], spacing: [], radius: [], format: 'rgb' });
    expect(css).toContain('--accent-1: rgb(37 99 235);');
  });

  it('cannot be broken out of by a host name or font family', () => {
    const css = buildCssVariables({
      host: 'evil*/ body{color:red} /*.com\n}',
      date: '2026-12-15',
      palette: { accent: [], text: [], background: [], border: [] },
      typeStyles: [type('p', 16, { family: 'X"; } body { color: red; } "\\' })],
      spacing: [],
      radius: [],
      format: 'hex',
    });
    const comment = css.split('\n')[1]!;
    expect(comment.indexOf('*/')).toBe(comment.length - 2);
    expect(css).toContain('--font-p-family: "X\\"; } body { color: red; } \\"\\\\", sans-serif;');
    expect(css.split('\n').filter((l) => l === '}')).toHaveLength(1);
  });
});

describe('helpers', () => {
  it('commentSafe removes nested */ and line breaks', () => {
    expect(commentSafe('a**//b\nc')).toBe('ab c');
  });
  it('safeTag keeps simple tags only', () => {
    expect(safeTag('H2')).toBe('h2');
    expect(safeTag('my-card')).toBe('my-card');
    expect(safeTag('x:y')).toBe('text');
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npx vitest run src/lib/scan/css-export.test.ts`
Expected: FAIL, unresolved import.

- [ ] **Step 3: Write the implementation**

```ts
import { formatAs } from '../color';
import type { ColorFormat } from '../color-format';
import { isGenericFamily } from '../typography';
import type { Palette } from './palette';
import type { ScaleChip } from './scales';
import { cssFamily, type TypeStyleRow } from './type-styles';

export interface CssExportInput {
  host: string;
  date: string;
  palette: Palette;
  typeStyles: readonly TypeStyleRow[];
  spacing: readonly ScaleChip[];
  radius: readonly ScaleChip[];
  format: ColorFormat;
}

export function commentSafe(text: string): string {
  let out = text;
  while (out.includes('*/')) out = out.split('*/').join('');
  return out.replace(/[\r\n\f]/g, ' ');
}

export function safeTag(tag: string): string {
  const lower = tag.toLowerCase();
  return /^[a-z][a-z0-9-]*$/.test(lower) ? lower : 'text';
}

export function buildCssVariables(input: CssExportInput): string {
  const lines: string[] = [':root {', `  /* Pixel Lens page scan: ${commentSafe(input.host)}, ${commentSafe(input.date)} */`];
  const colors: [string, keyof Palette][] = [
    ['accent', 'accent'],
    ['text', 'text'],
    ['bg', 'background'],
    ['border', 'border'],
  ];
  for (const [prefix, group] of colors) {
    input.palette[group].forEach((row, i) => lines.push(`  --${prefix}-${i + 1}: ${formatAs(row.lead, input.format)};`));
  }
  const used = new Map<string, number>();
  for (const row of input.typeStyles) {
    const tag = safeTag(row.tag);
    const n = (used.get(tag) ?? 0) + 1;
    used.set(tag, n);
    const name = n === 1 ? tag : `${tag}-${n}`;
    const family = isGenericFamily(row.family) ? cssFamily(row.family) : `${cssFamily(row.family)}, sans-serif`;
    lines.push(`  --font-${name}-family: ${family};`);
    lines.push(`  --font-${name}-size: ${row.size}px;`);
    lines.push(`  --font-${name}-line-height: ${row.lineHeight === 'normal' ? 'normal' : `${row.lineHeight}px`};`);
    lines.push(`  --font-${name}-weight: ${row.weight};`);
    if (row.letterSpacing !== 'normal') lines.push(`  --font-${name}-letter-spacing: ${row.letterSpacing}px;`);
  }
  input.spacing.forEach((chip, i) => lines.push(`  --space-${i + 1}: ${chip.value};`));
  input.radius.forEach((chip, i) => lines.push(`  --radius-${i + 1}: ${chip.value};`));
  lines.push('}');
  return lines.join('\n');
}
```

- [ ] **Step 4: Mutation-proof the escaping**

Copy `css-export.ts` to `css-export.ts.bak`. Change `commentSafe` to `return text;`. Run `npx vitest run src/lib/scan/css-export.test.ts`: the break-out test must FAIL. Restore with `mv css-export.ts.bak css-export.ts`. Then copy `type-styles.ts` to `type-styles.ts.bak`, remove `.replace(/"/g, '\\"')` from `cssFamily`, run both test files: the break-out test and the `escapes family names` test must FAIL. Restore with `mv`. Run again: PASS.

- [ ] **Step 5: Run tests and type check**

Run: `npx vitest run src/lib/scan` then `npx tsc --noEmit`
Expected: PASS.

- [ ] **Step 6: Commit**

```bash
git add src/lib/scan/css-export.ts src/lib/scan/css-export.test.ts
git commit -m "feat: export the page scan as CSS custom properties

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 8: Browser deps, saved Merge ΔE and the usePageScan hook

**Files:**
- Create: `src/lib/scan/dom-deps.ts`
- Modify: `src/lib/theme.ts` (add the Merge ΔE item)
- Create: `src/lib/scan/merge-delta.ts` (pure validator, so tests need no `#imports`)
- Create: `src/ui/page/usePageScan.ts`
- Test: `src/lib/scan/merge-delta.test.ts`, `src/ui/page/usePageScan.test.ts`

**Interfaces:**
- Consumes: `runScan`, `ScanOptions` (Task 3); `aggregateColors`, `buildPalette`, `Palette`, `ColorUsage` (Task 4); `collectRootColorVars`, `buildTypeStyles`, `buildScale` (Task 5); `createFontAvailability` from `src/lib/font-dom.ts`; `detectRenderedFont`, `parseFontFamilyList` from `src/lib/typography.ts`.
- Produces:

```ts
// src/lib/scan/merge-delta.ts
export const DEFAULT_MERGE_DELTA_E = 2;
/** A number 0–10 in steps of 0.5. */
export function isMergeDeltaE(v: unknown): v is number;

// src/lib/theme.ts (add)
export const mergeDeltaEItem = storage.defineItem<number>('local:pixelLens.mergeDeltaE', { fallback: 2 });

// src/lib/scan/dom-deps.ts
export function createScanDeps(doc: Document, host: Element): ScanDeps;
//   style: el => doc.defaultView!.getComputedStyle(el)
//   size: el => { const r = el.getBoundingClientRect(); return { width: r.width, height: r.height }; }
//   renderedFamily: cached per stack, detectRenderedFont(parseFontFamilyList(stack), createFontAvailability(doc)).rendered
//   skip: el => el === host

// src/ui/page/usePageScan.ts
export type ScanStatus = 'idle' | 'scanning' | 'done' | 'cancelled';
export interface PageScanData {
  result: ScanResult;
  usages: ColorUsage[];
  varNames: Map<string, string>;
  typeStyles: TypeStyleRow[];
  spacing: ScaleChip[];
  radius: ScaleChip[];
}
export interface PageScan {
  status: ScanStatus;
  progress: ScanProgress;
  data: PageScanData | null;
  /** Rebuilt from data.usages whenever mergeDeltaE changes; no rescan. */
  palette: Palette | null;
  mergeDeltaE: number;
  setMergeDeltaE: (value: number) => void;
  start: () => void; // also used for Rescan; replaces data
  cancel: () => void;
}
export function usePageScan(host: HTMLElement, deps?: { scan?: typeof runScan; makeDeps?: typeof createScanDeps }): PageScan;
```

Hook behaviour:

- Reads `mergeDeltaEItem.getValue()` once on mount; uses it only if `isMergeDeltaE`. `setMergeDeltaE` updates state and saves with `.catch(ignoreStorageError)`.
- `start()`: if a scan is running, do nothing. Sets `status: 'scanning'`, clears `data` (releases element references), resets progress, then `scan(document, makeDeps(document, host), { onProgress, isCancelled })`. On finish: `varNames = collectRootColorVars(document, (n) => getComputedStyle(document.documentElement).getPropertyValue(n).trim())`, aggregates, sets `data` and `status` (`'cancelled'` when `result.cancelled`, else `'done'`).
- `cancel()`: sets a ref flag that `isCancelled` reads.
- On unmount: sets the cancel flag (a running scan stops after its chunk and its result is dropped), so no state update after unmount.
- `palette` is `useMemo(() => data && buildPalette(data.usages, { mergeDeltaE, varNames: data.varNames }), [data, mergeDeltaE])`.

- [ ] **Step 1: Write the failing tests**

`merge-delta.test.ts`:

```ts
import { describe, expect, it } from 'vitest';
import { DEFAULT_MERGE_DELTA_E, isMergeDeltaE } from './merge-delta';

describe('isMergeDeltaE', () => {
  it('accepts 0–10 in steps of 0.5 only', () => {
    expect(DEFAULT_MERGE_DELTA_E).toBe(2);
    for (const ok of [0, 0.5, 2, 10]) expect(isMergeDeltaE(ok)).toBe(true);
    for (const bad of [-0.5, 10.5, 1.25, Number.NaN, '2', null]) expect(isMergeDeltaE(bad)).toBe(false);
  });
});
```

`usePageScan.test.ts` (mock `../../lib/theme` with an in-memory `mergeDeltaEItem`, inject a fake `scan`):

```ts
import { act, renderHook, waitFor } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import type { ScanResult } from '../../lib/scan/types';

const saved = vi.hoisted(() => ({ value: 3 as unknown, writes: [] as unknown[] }));
vi.mock('../../lib/theme', () => ({
  mergeDeltaEItem: {
    getValue: () => Promise.resolve(saved.value),
    setValue: (v: unknown) => {
      saved.writes.push(v);
      return Promise.resolve();
    },
  },
}));

import { usePageScan } from './usePageScan';

const blue = (id: string) => ({
  element: Object.assign(document.createElement('div'), { id }),
  values: { colors: [{ role: 'background' as const, color: { r: 37, g: 99, b: 235, a: 1 } }], text: null, spacing: [8], radius: [] },
});
const result = (cancelled = false): ScanResult => ({ entries: [blue('a'), blue('b')], done: 2, total: 2, cancelled, finishedAt: 1 });
const host = document.createElement('div');
const makeDeps = () => ({ style: () => ({ getPropertyValue: () => '' }), size: () => ({ width: 1, height: 1 }), renderedFamily: (s: string) => s, skip: () => false });

describe('usePageScan', () => {
  it('starts idle, scans, and builds palette and scales', async () => {
    const scan = vi.fn((_doc, _deps, opts) => {
      opts.onProgress({ done: 1, total: 2 });
      return Promise.resolve(result());
    });
    const { result: hook } = renderHook(() => usePageScan(host, { scan, makeDeps }));
    expect(hook.current.status).toBe('idle');
    act(() => hook.current.start());
    await waitFor(() => expect(hook.current.status).toBe('done'));
    expect(hook.current.palette!.accent[0]!.count).toBe(2);
    expect(hook.current.data!.spacing.map((c) => c.value)).toEqual(['8px']);
  });

  it('loads the saved Merge ΔE and saves a new one without rescanning', async () => {
    const scan = vi.fn(() => Promise.resolve(result()));
    const { result: hook } = renderHook(() => usePageScan(host, { scan, makeDeps }));
    await waitFor(() => expect(hook.current.mergeDeltaE).toBe(3));
    act(() => hook.current.start());
    await waitFor(() => expect(hook.current.status).toBe('done'));
    act(() => hook.current.setMergeDeltaE(0));
    expect(hook.current.mergeDeltaE).toBe(0);
    expect(saved.writes).toContain(0);
    expect(scan).toHaveBeenCalledTimes(1);
  });

  it('marks a cancelled scan and passes isCancelled to the walker', async () => {
    let isCancelled: () => boolean = () => false;
    const scan = vi.fn((_d, _deps, opts) => {
      isCancelled = opts.isCancelled;
      return new Promise<ScanResult>((resolve) => setTimeout(() => resolve(result(isCancelled())), 0));
    });
    const { result: hook } = renderHook(() => usePageScan(host, { scan, makeDeps }));
    act(() => hook.current.start());
    act(() => hook.current.cancel());
    expect(isCancelled()).toBe(true);
    await waitFor(() => expect(hook.current.status).toBe('cancelled'));
    expect(hook.current.data!.result.entries).toHaveLength(2);
  });

  it('ignores start while a scan is running and clears old data on rescan', async () => {
    let finish: (r: ScanResult) => void = () => {};
    const scan = vi.fn(() => new Promise<ScanResult>((resolve) => (finish = resolve)));
    const { result: hook } = renderHook(() => usePageScan(host, { scan, makeDeps }));
    act(() => hook.current.start());
    act(() => hook.current.start());
    expect(scan).toHaveBeenCalledTimes(1);
    await act(async () => finish(result()));
    expect(hook.current.data).not.toBeNull();
    act(() => hook.current.start());
    expect(hook.current.data).toBeNull();
    expect(hook.current.status).toBe('scanning');
  });
});
```

- [ ] **Step 2: Run tests to verify they fail**

Run: `npx vitest run src/lib/scan/merge-delta.test.ts src/ui/page/usePageScan.test.ts`
Expected: FAIL, unresolved imports.

- [ ] **Step 3: Write the implementations**

`merge-delta.ts`:

```ts
export const DEFAULT_MERGE_DELTA_E = 2;

export function isMergeDeltaE(v: unknown): v is number {
  return typeof v === 'number' && Number.isFinite(v) && v >= 0 && v <= 10 && Number.isInteger(v * 2);
}
```

`theme.ts` addition (keep the existing items unchanged):

```ts
export const mergeDeltaEItem = storage.defineItem<number>('local:pixelLens.mergeDeltaE', {
  fallback: 2,
});
```

`dom-deps.ts`:

```ts
import { createFontAvailability } from '../font-dom';
import { detectRenderedFont, parseFontFamilyList } from '../typography';
import type { ScanDeps } from './types';

export function createScanDeps(doc: Document, host: Element): ScanDeps {
  const view = doc.defaultView!;
  const isAvailable = createFontAvailability(doc);
  const families = new Map<string, string>();
  return {
    style: (el) => view.getComputedStyle(el),
    size: (el) => {
      const r = el.getBoundingClientRect();
      return { width: r.width, height: r.height };
    },
    renderedFamily: (stack) => {
      let family = families.get(stack);
      if (family === undefined) {
        family = detectRenderedFont(parseFontFamilyList(stack), isAvailable).rendered;
        families.set(stack, family);
      }
      return family;
    },
    skip: (el) => el === host,
  };
}
```

`usePageScan.ts`:

```ts
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { mergeDeltaEItem } from '../../lib/theme';
import { createScanDeps } from '../../lib/scan/dom-deps';
import { DEFAULT_MERGE_DELTA_E, isMergeDeltaE } from '../../lib/scan/merge-delta';
import { aggregateColors, buildPalette, type ColorUsage, type Palette } from '../../lib/scan/palette';
import { collectRootColorVars } from '../../lib/scan/root-vars';
import { buildScale, type ScaleChip } from '../../lib/scan/scales';
import { buildTypeStyles, type TypeStyleRow } from '../../lib/scan/type-styles';
import type { ScanProgress, ScanResult } from '../../lib/scan/types';
import { runScan } from '../../lib/scan/walk';

const ignoreStorageError = () => {};

export type ScanStatus = 'idle' | 'scanning' | 'done' | 'cancelled';

export interface PageScanData {
  result: ScanResult;
  usages: ColorUsage[];
  varNames: Map<string, string>;
  typeStyles: TypeStyleRow[];
  spacing: ScaleChip[];
  radius: ScaleChip[];
}

export interface PageScan {
  status: ScanStatus;
  progress: ScanProgress;
  data: PageScanData | null;
  palette: Palette | null;
  mergeDeltaE: number;
  setMergeDeltaE: (value: number) => void;
  start: () => void;
  cancel: () => void;
}

export function usePageScan(
  host: HTMLElement,
  deps: { scan?: typeof runScan; makeDeps?: typeof createScanDeps } = {},
): PageScan {
  const scan = deps.scan ?? runScan;
  const makeDeps = deps.makeDeps ?? createScanDeps;
  const [status, setStatus] = useState<ScanStatus>('idle');
  const [progress, setProgress] = useState<ScanProgress>({ done: 0, total: 0 });
  const [data, setData] = useState<PageScanData | null>(null);
  const [mergeDeltaE, setMerge] = useState(DEFAULT_MERGE_DELTA_E);
  const running = useRef(false);
  const cancelled = useRef(false);
  const mounted = useRef(true);

  useEffect(() => {
    mounted.current = true;
    void mergeDeltaEItem.getValue().then((v) => {
      if (mounted.current && isMergeDeltaE(v)) setMerge(v);
    }, ignoreStorageError);
    return () => {
      mounted.current = false;
      cancelled.current = true;
    };
  }, []);

  const start = useCallback(() => {
    if (running.current) return;
    running.current = true;
    cancelled.current = false;
    setData(null);
    setProgress({ done: 0, total: 0 });
    setStatus('scanning');
    void scan(document, makeDeps(document, host), {
      onProgress: (p) => mounted.current && setProgress(p),
      isCancelled: () => cancelled.current,
    }).then((result) => {
      running.current = false;
      if (!mounted.current) return;
      const rootStyle = getComputedStyle(document.documentElement);
      setData({
        result,
        usages: aggregateColors(result.entries),
        varNames: collectRootColorVars(document, (n) => rootStyle.getPropertyValue(n).trim()),
        typeStyles: buildTypeStyles(result.entries),
        spacing: buildScale(result.entries, 'spacing'),
        radius: buildScale(result.entries, 'radius'),
      });
      setStatus(result.cancelled ? 'cancelled' : 'done');
    });
  }, [scan, makeDeps, host]);

  const cancel = useCallback(() => {
    cancelled.current = true;
  }, []);

  const setMergeDeltaE = useCallback((value: number) => {
    setMerge(value);
    void mergeDeltaEItem.setValue(value).catch(ignoreStorageError);
  }, []);

  const palette = useMemo(
    () => (data ? buildPalette(data.usages, { mergeDeltaE, varNames: data.varNames }) : null),
    [data, mergeDeltaE],
  );

  return { status, progress, data, palette, mergeDeltaE, setMergeDeltaE, start, cancel };
}
```

- [ ] **Step 4: Update the existing theme mocks**

`src/ui/App.test.tsx` mocks `../lib/theme` with a fixed object. Add `mergeDeltaEItem: { getValue: () => stored(() => 2), setValue: () => stored(() => undefined) }` to that mock. Search for other `vi.mock('../lib/theme'` / `vi.mock('../../lib/theme'` in `src/ui` and add the same key where the component under test will import `usePageScan` (only `App.test.tsx` today).

- [ ] **Step 5: Run tests and type check**

Run: `npx vitest run` then `npx tsc --noEmit`
Expected: all PASS (652 old tests plus the new ones); no type errors.

- [ ] **Step 6: Commit**

```bash
git add src/lib/scan/dom-deps.ts src/lib/scan/merge-delta.ts src/lib/scan/merge-delta.test.ts src/lib/theme.ts src/ui/page/usePageScan.ts src/ui/page/usePageScan.test.ts src/ui/App.test.tsx
git commit -m "feat: run the page scan from a hook with a saved merge limit

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 9: Highlight overlay

**Files:**
- Create: `src/ui/useViewportTick.ts` (move `useViewportTick` out of `src/ui/Overlay.tsx` unchanged, export it, import it back in `Overlay.tsx`)
- Create: `src/ui/HighlightOverlay.tsx`
- Test: `src/ui/HighlightOverlay.test.tsx`

**Interfaces:**
- Consumes: nothing new.
- Produces: `MAX_OUTLINES = 300`; `HighlightOverlay({ elements }: { elements: readonly Element[] | null })` renders one `div` per connected element (up to `MAX_OUTLINES`), each `data-testid="scan-outline"`, class `absolute border-2 border-sky-400 bg-sky-400/10`, placed with `getBoundingClientRect()` (top/left/width/height). Elements not connected or with a 0 × 0 rect are skipped. Re-renders on scroll/resize via `useViewportTick(elements !== null)`. `null` or empty renders nothing.

- [ ] **Step 1: Write the failing test**

```tsx
import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { HighlightOverlay, MAX_OUTLINES } from './HighlightOverlay';

const box = (connected = true, size = 10) => {
  const el = document.createElement('div');
  el.getBoundingClientRect = () => ({ top: 1, left: 2, width: size, height: size, right: 0, bottom: 0, x: 0, y: 0, toJSON: () => ({}) });
  if (connected) document.body.appendChild(el);
  return el;
};

describe('HighlightOverlay', () => {
  it('draws one outline per connected, non-empty element', () => {
    render(<HighlightOverlay elements={[box(), box(false), box(true, 0), box()]} />);
    const outlines = screen.getAllByTestId('scan-outline');
    expect(outlines).toHaveLength(2);
    expect(outlines[0]!.style.top).toBe('1px');
    expect(outlines[0]!.style.width).toBe('10px');
  });
  it('draws at most 300 outlines', () => {
    expect(MAX_OUTLINES).toBe(300);
    render(<HighlightOverlay elements={Array.from({ length: 320 }, () => box())} />);
    expect(screen.getAllByTestId('scan-outline')).toHaveLength(300);
  });
  it('draws nothing for null', () => {
    const { container } = render(<HighlightOverlay elements={null} />);
    expect(container.innerHTML).toBe('');
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npx vitest run src/ui/HighlightOverlay.test.tsx`
Expected: FAIL, unresolved import.

- [ ] **Step 3: Write the implementation**

`src/ui/useViewportTick.ts`: the exact function body currently in `Overlay.tsx` (lines with `function useViewportTick`), exported, with its `useEffect, useState` import. In `Overlay.tsx`, delete the local function and add `import { useViewportTick } from './useViewportTick';`.

`src/ui/HighlightOverlay.tsx`:

```tsx
import { useViewportTick } from './useViewportTick';

export const MAX_OUTLINES = 300;

export function HighlightOverlay({ elements }: { elements: readonly Element[] | null }) {
  useViewportTick(elements !== null);
  if (!elements || elements.length === 0) return null;
  const outlines = [];
  for (const el of elements) {
    if (outlines.length >= MAX_OUTLINES) break;
    if (!el.isConnected) continue;
    const r = el.getBoundingClientRect();
    if (r.width === 0 && r.height === 0) continue;
    outlines.push(
      <div
        key={outlines.length}
        data-testid="scan-outline"
        className="absolute border-2 border-sky-400 bg-sky-400/10"
        style={{ top: r.top, left: r.left, width: r.width, height: r.height }}
      />,
    );
  }
  return <>{outlines}</>;
}
```

- [ ] **Step 4: Run tests and type check**

Run: `npx vitest run src/ui` then `npx tsc --noEmit`
Expected: PASS (existing Overlay tests still pass after the move).

- [ ] **Step 5: Commit**

```bash
git add src/ui/useViewportTick.ts src/ui/Overlay.tsx src/ui/HighlightOverlay.tsx src/ui/HighlightOverlay.test.tsx
git commit -m "feat: outline every element of a hovered page scan row

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 10: Page tab UI (palette, type styles, chips, contrast, export)

**Files:**
- Create: `src/ui/page/ScanRow.tsx` (shared hover/click/shift-click row button)
- Create: `src/ui/page/PaletteList.tsx`, `src/ui/page/TypeStyleList.tsx`, `src/ui/page/ScaleChips.tsx`, `src/ui/page/ContrastBox.tsx`, `src/ui/page/PageTab.tsx`
- Test: `src/ui/page/PageTab.test.tsx`

**Interfaces:**
- Consumes: `PageScan` (Task 8); `Palette`, `PaletteRow`, `PaletteVariant`, `PALETTE_GROUPS` (Task 4); `TypeStyleRow`, `typeStyleLabel`, `typeStyleCss` (Task 5); `ScaleChip` (Task 5); `compareColors` (Task 6); `buildCssVariables` (Task 7); `MAX_OUTLINES` (Task 9); `FormatTabs` from `src/ui/ColorBits.tsx`; `formatAs` from `src/lib/color.ts`; `copyText` from `src/lib/clipboard.ts`; `isTrusted` from `src/lib/trust.ts`.
- Produces:

```ts
export interface PageTabProps {
  scan: PageScan;
  colorFormat: ColorFormat;
  onColorFormat: (f: ColorFormat) => void;
  /** Elements to outline on the page; null clears. */
  onHighlight: (elements: readonly Element[] | null) => void;
  /** For tests: page host name and today's date. */
  host?: string;
  today?: () => string;
}
export function PageTab(props: PageTabProps): JSX.Element;
```

UI behaviour (follow the wireframe; Tailwind classes in the style of `Section.tsx` / `ColorBits.tsx`, every colour with a `dark:` variant):

- `PageTab` calls `scan.start()` once on mount when `scan.status === 'idle'` (an effect with an empty dependency list).
- **Scanning**: text "Scanning page…", a progress bar (`role="progressbar"`, `aria-valuenow={done}`, `aria-valuemax={total}`), "`done` of `total` elements" (numbers with `toLocaleString('en-US')`), and a **Cancel** button (trusted click → `scan.cancel()`).
- **Done / cancelled**: status line "`N` elements · `HH:MM`" (from `result.finishedAt`, `en-GB` 24 h time) with a **Rescan** button (trusted → `scan.start()`); when cancelled, also "Scan cancelled: partial results". Then `FormatTabs`, then the parts below, then a full-width **Copy as CSS variables** button.
- The chevron button of a merged row is a sibling of the row button, never nested inside it (no button inside a button).
- **Palette** (`PaletteList`): heading "Palette" and a labelled number input "Merge ΔE" (`min=0 max=10 step=0.5`; on trusted change, `parseFloat`, accept only `isMergeDeltaE`, call `scan.setMergeDeltaE`). For each group in `PALETTE_GROUPS` with rows: a small upper-case heading (Accent, Text, Background, Border) and one `ScanRow` per row: swatch (`style={{ background: formatAs(lead, 'rgb') }}`), the value `formatAs(lead, colorFormat)` in mono, the `varName` (when any), the count, and for merged rows (`variants.length > 1`) a chevron button `aria-label="Show variants"` / `"Hide variants"` with `aria-expanded`. Expanded rows list each variant (swatch, value, `ΔE ${deltaE.toFixed(1)}`, count) as `ScanRow`s too. Accent rows get `title` with the role counts, for example `background 2 · text 1`.
- **ScanRow** (one `<button type="button">`): `onMouseEnter` (trusted) → `onHighlight(elements)`; `onMouseLeave` (trusted) → `onHighlight(null)`; `onClick` (trusted): if `e.shiftKey` and the row is a colour, toggle it in the compare selection; otherwise `copyText(copyValue)` and show "Copied" in place of the value for 1.2 s. While hovered and `elements.length > MAX_OUTLINES`, show `+${elements.length - MAX_OUTLINES} more`.
- **Compare selection** (state in `PageTab`): up to two `{ key, color }`; shift-click on a selected key removes it; a third replaces the oldest. Selected rows get `ring-1 ring-sky-400`. With two selected, `ContrastBox` shows under the palette: "Aa" preview (text = first, background = second), `${ratio.toFixed(2)} : 1`, "`first` on `second`" (in the current format), three badges "AA pass/fail", "AA large pass/fail", "AAA pass/fail", **Swap** (trusted → reverse the pair) and **×** `aria-label="Close compare"` (trusted → clear).
- **Type styles** (`TypeStyleList`): heading "Type styles"; one `ScanRow` per row: tag upper case, `typeStyleLabel(row)`, count; copy value `typeStyleCss(row)`.
- **Spacing / Radius** (`ScaleChips`): headings "Spacing" and "Radius"; one `ScanRow` chip per value showing `value` (with `px` dropped for display) and its count; copy value `chip.value`. A part with no values shows "None found".
- **Copy as CSS variables** (trusted click): `copyText(buildCssVariables({ host, date: today(), palette, typeStyles, spacing, radius, format: colorFormat }))` where `host` defaults to `location.hostname` and `today` to the local date as `YYYY-MM-DD`; shows "Copied" for 1.2 s.
- Page strings (variable names, family names, tags) render only as React text.

- [ ] **Step 1: Write the failing test**

```tsx
import { act, fireEvent, render, screen, within } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { aggregateColors, buildPalette } from '../../lib/scan/palette';
import type { ScanEntry } from '../../lib/scan/types';
import type { PageScan } from './usePageScan';

vi.mock('../../lib/trust', () => ({ isTrusted: vi.fn(() => true) }));
const copied = vi.hoisted(() => [] as string[]);
vi.mock('../../lib/clipboard', () => ({ copyText: vi.fn((t: string) => (copied.push(t), Promise.resolve(true))) }));

import { isTrusted } from '../../lib/trust';
import { PageTab } from './PageTab';

const el = (id: string) => Object.assign(document.createElement('div'), { id });
const entries: ScanEntry[] = [
  { element: el('a'), values: { colors: [{ role: 'background', color: { r: 37, g: 99, b: 235, a: 1 } }], text: { tag: 'h1', family: 'Inter', size: 48, weight: 700, lineHeight: 56, letterSpacing: 'normal' }, spacing: [8], radius: ['4px'] } },
  { element: el('b'), values: { colors: [{ role: 'text', color: { r: 37, g: 100, b: 234, a: 1 } }, { role: 'background', color: { r: 255, g: 255, b: 255, a: 1 } }], text: null, spacing: [8, 16], radius: [] } },
];
const usages = aggregateColors(entries);

const scanOf = (over: Partial<PageScan> = {}): PageScan => ({
  status: 'done',
  progress: { done: 2, total: 2 },
  data: {
    result: { entries, done: 2, total: 2, cancelled: false, finishedAt: new Date(2026, 11, 15, 12, 4).getTime() },
    usages,
    varNames: new Map([['#2563eb', '--brand']]),
    typeStyles: [{ tag: 'h1', family: 'Inter', size: 48, weight: 700, lineHeight: 56, letterSpacing: 'normal', count: 1, elements: [entries[0]!.element] }],
    spacing: [{ value: '8px', count: 2, elements: [entries[0]!.element, entries[1]!.element] }, { value: '16px', count: 1, elements: [entries[1]!.element] }],
    radius: [{ value: '4px', count: 1, elements: [entries[0]!.element] }],
  },
  palette: buildPalette(usages, { mergeDeltaE: 2, varNames: new Map([['#2563eb', '--brand']]) }),
  mergeDeltaE: 2,
  setMergeDeltaE: vi.fn(),
  start: vi.fn(),
  cancel: vi.fn(),
  ...over,
});
const renderTab = (scan: PageScan, onHighlight = vi.fn()) =>
  render(<PageTab scan={scan} colorFormat="hex" onColorFormat={vi.fn()} onHighlight={onHighlight} host="example.com" today={() => '2026-12-15'} />);

beforeEach(() => {
  copied.length = 0;
  vi.mocked(isTrusted).mockReturnValue(true);
});

describe('PageTab', () => {
  it('starts a scan on first open and shows progress with Cancel', () => {
    const scan = scanOf({ status: 'idle', data: null, palette: null });
    const first = renderTab(scan);
    expect(scan.start).toHaveBeenCalledTimes(1);
    first.unmount();
    const scanning = scanOf({ status: 'scanning', data: null, palette: null, progress: { done: 1140, total: 1842 } });
    renderTab(scanning);
    expect(screen.getByText('1,140 of 1,842 elements')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(scanning.cancel).toHaveBeenCalled();
  });

  it('shows the status line and Rescan', () => {
    const scan = scanOf();
    renderTab(scan);
    expect(screen.getByText(/2 elements · 12:04/)).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Rescan' }));
    expect(scan.start).toHaveBeenCalled();
  });

  it('shows merged accent rows with variable name, count and variants', () => {
    renderTab(scanOf());
    const row = screen.getByRole('button', { name: /#2563eb/ });
    expect(row.textContent).toContain('--brand');
    expect(row.textContent).toContain('2');
    fireEvent.click(screen.getByRole('button', { name: 'Show variants' }));
    expect(screen.getByText(/#2564ea/)).toBeTruthy();
  });

  it('highlights on hover and copies on click', async () => {
    const onHighlight = vi.fn();
    renderTab(scanOf(), onHighlight);
    const row = screen.getByRole('button', { name: /#2563eb/ });
    fireEvent.mouseEnter(row);
    expect(onHighlight).toHaveBeenLastCalledWith([entries[0]!.element, entries[1]!.element]);
    fireEvent.mouseLeave(row);
    expect(onHighlight).toHaveBeenLastCalledWith(null);
    await act(async () => fireEvent.click(row));
    expect(copied).toEqual(['#2563eb']);
    await act(async () => fireEvent.click(screen.getByRole('button', { name: /^8\b/ })));
    expect(copied).toContain('8px');
  });

  it('compares two shift-clicked colours', () => {
    renderTab(scanOf());
    fireEvent.click(screen.getByRole('button', { name: /#2563eb/ }), { shiftKey: true });
    fireEvent.click(screen.getByRole('button', { name: /#ffffff/ }), { shiftKey: true });
    const box = screen.getByRole('region', { name: 'Contrast' });
    expect(within(box).getByText('5.17 : 1')).toBeTruthy();
    expect(within(box).getByText('AAA fail')).toBeTruthy();
    fireEvent.click(within(box).getByRole('button', { name: 'Close compare' }));
    expect(screen.queryByRole('region', { name: 'Contrast' })).toBeNull();
  });

  it('copies the CSS variables block', async () => {
    renderTab(scanOf());
    await act(async () => fireEvent.click(screen.getByRole('button', { name: 'Copy as CSS variables' })));
    expect(copied[0]).toContain('/* Pixel Lens page scan: example.com, 2026-12-15 */');
    expect(copied[0]).toContain('--accent-1: #2563eb;');
    expect(copied[0]).toContain('--space-1: 8px;');
  });

  it('saves a valid Merge ΔE only', () => {
    const scan = scanOf();
    renderTab(scan);
    const input = screen.getByLabelText('Merge ΔE');
    fireEvent.change(input, { target: { value: '0' } });
    fireEvent.change(input, { target: { value: '11' } });
    expect(scan.setMergeDeltaE).toHaveBeenCalledTimes(1);
    expect(scan.setMergeDeltaE).toHaveBeenCalledWith(0);
  });

  it('ignores untrusted input', async () => {
    vi.mocked(isTrusted).mockReturnValue(false);
    const onHighlight = vi.fn();
    const scan = scanOf();
    renderTab(scan, onHighlight);
    const row = screen.getByRole('button', { name: /#2563eb/ });
    fireEvent.mouseEnter(row);
    await act(async () => fireEvent.click(row));
    await act(async () => fireEvent.click(screen.getByRole('button', { name: 'Copy as CSS variables' })));
    fireEvent.click(screen.getByRole('button', { name: 'Rescan' }));
    fireEvent.change(screen.getByLabelText('Merge ΔE'), { target: { value: '0' } });
    expect(onHighlight).not.toHaveBeenCalled();
    expect(copied).toEqual([]);
    expect(scan.start).not.toHaveBeenCalled();
    expect(scan.setMergeDeltaE).not.toHaveBeenCalled();
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npx vitest run src/ui/page/PageTab.test.tsx`
Expected: FAIL, unresolved import `./PageTab`.

- [ ] **Step 3: Implement the components**

Write `ScanRow.tsx`, `PaletteList.tsx`, `TypeStyleList.tsx`, `ScaleChips.tsx`, `ContrastBox.tsx` and `PageTab.tsx` to the behaviour above. Contract for the shared row:

```tsx
export interface ScanRowProps {
  elements: readonly Element[];
  copyValue: string;
  onHighlight: (elements: readonly Element[] | null) => void;
  /** Present for colour rows: shift-click toggles compare. */
  onShiftClick?: () => void;
  selected?: boolean;
  title?: string;
  className?: string;
  children: React.ReactNode;
}
```

The `ContrastBox` root is `<section aria-label="Contrast">` (so it has the `region` role). The Merge ΔE input has `<label>` text "Merge ΔE" bound with `htmlFor`/`id` (use `useId`). Every handler starts with `if (!isTrusted(e.nativeEvent)) return;`.

- [ ] **Step 4: Run tests and type check**

Run: `npx vitest run src/ui/page` then `npx tsc --noEmit`
Expected: PASS.

- [ ] **Step 5: Mutation-proof the trust checks**

Copy `ScanRow.tsx` to `ScanRow.tsx.bak`; delete the `isTrusted` guard in its `onClick`. Run `npx vitest run src/ui/page/PageTab.test.tsx`: "ignores untrusted input" must FAIL. Restore with `mv`. Run again: PASS.

- [ ] **Step 6: Commit**

```bash
git add src/ui/page
git commit -m "feat: add the Page tab with palette, type styles, scales, contrast compare and CSS export

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 11: Element / Page tabs in the panel

**Files:**
- Create: `src/ui/PanelTabs.tsx`
- Modify: `src/ui/App.tsx`
- Test: `src/ui/PanelTabs.test.tsx`, add cases to `src/ui/App.test.tsx`

**Interfaces:**
- Consumes: `PageTab` (Task 10), `usePageScan` (Task 8), `HighlightOverlay` (Task 9).
- Produces: `type PanelTab = 'element' | 'page'`; `PanelTabs({ tab, onTab }: { tab: PanelTab; onTab: (t: PanelTab) => void })` — a `role="tablist"` with two `role="tab"` buttons "Element" and "Page", `aria-selected`, trusted clicks only, the selected tab underlined in sky (`border-b-2 border-sky-500`).

App changes:

- `const [tab, setTab] = useState<PanelTab>('element')` (not saved).
- `const pageScan = usePageScan(host)` at App level, so results survive tab switches and are dropped when the panel (App) unmounts.
- `const [highlight, setHighlight] = useState<readonly Element[] | null>(null)`.
- Render `<PanelTabs>` as the first child inside `<Panel>`. When `tab === 'element'`, render today's children (`PickerSection`, `Details`, `CopyUISection`) unchanged. When `tab === 'page'`, render `<PageTab scan={pageScan} colorFormat={colorFormat} onColorFormat={changeColorFormat} onHighlight={setHighlight} />`.
- Switching to Page: `setInspecting(false)`, `setDrawer(null)`. Switching away from Page, or leaving the Page tab, clears `highlight`.
- Render `<HighlightOverlay elements={tab === 'page' ? highlight : null} />` inside the fixed overlay layer, NOT behind the `pointerOnPanel` / `fieldFocused` guard (the pointer is on the panel while hovering a row).
- Keyboard: in the `onKey` handler, when `tab === 'page'` and the action is `toggle-inspect`, call `setTab('element')` and `setInspecting(true)` instead of toggling. `M` already maps to nothing because inspect is off. `Esc` keeps today's `exitStep` behaviour.

- [ ] **Step 1: Write the failing tests**

`PanelTabs.test.tsx`:

```tsx
import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

vi.mock('../lib/trust', () => ({ isTrusted: vi.fn(() => true) }));
import { isTrusted } from '../lib/trust';
import { PanelTabs } from './PanelTabs';

describe('PanelTabs', () => {
  it('marks the selected tab and switches on trusted clicks only', () => {
    const onTab = vi.fn();
    render(<PanelTabs tab="element" onTab={onTab} />);
    expect(screen.getByRole('tab', { name: 'Element' }).getAttribute('aria-selected')).toBe('true');
    fireEvent.click(screen.getByRole('tab', { name: 'Page' }));
    expect(onTab).toHaveBeenCalledWith('page');
    vi.mocked(isTrusted).mockReturnValue(false);
    fireEvent.click(screen.getByRole('tab', { name: 'Element' }));
    expect(onTab).toHaveBeenCalledTimes(1);
  });
});
```

`App.test.tsx`: add `vi.mock('./page/usePageScan', …)` returning a fixed `done` scan (same shape as the Task 10 test's `scanOf()`; keep it minimal: empty palette groups, one spacing chip with one connected element). Add tests:

```tsx
it('opens on the Element tab and switches to the Page tab, stopping inspect', async () => {
  renderApp(); // use the file's existing render helper
  expect(screen.getByRole('tab', { name: 'Element' }).getAttribute('aria-selected')).toBe('true');
  fireEvent.click(screen.getByRole('tab', { name: 'Page' }));
  expect(screen.getByRole('button', { name: 'Copy as CSS variables' })).toBeTruthy();
  expect(screen.getByRole('button', { name: 'Inspect' }).getAttribute('aria-pressed')).toBe('false');
});

it('pressing I on the Page tab returns to the Element tab and starts inspect', () => {
  renderApp();
  fireEvent.click(screen.getByRole('tab', { name: 'Page' }));
  fireEvent.keyDown(window, { key: 'i' });
  expect(screen.getByRole('tab', { name: 'Element' }).getAttribute('aria-selected')).toBe('true');
  expect(screen.getByRole('button', { name: 'Inspect' }).getAttribute('aria-pressed')).toBe('true');
});

it('shows hover outlines while the pointer is on the panel', () => {
  renderApp();
  fireEvent.click(screen.getByRole('tab', { name: 'Page' }));
  fireEvent.mouseEnter(screen.getByTestId('panel-area'));
  fireEvent.mouseEnter(screen.getByRole('button', { name: /^8\b/ }));
  expect(screen.getAllByTestId('scan-outline').length).toBeGreaterThan(0);
  fireEvent.click(screen.getByRole('tab', { name: 'Element' }));
  expect(screen.queryAllByTestId('scan-outline')).toHaveLength(0);
});
```

(Adapt the render helper and element setup to what `App.test.tsx` already uses; the chip's element must be connected and have a non-zero `getBoundingClientRect` stub.)

- [ ] **Step 2: Run tests to verify they fail**

Run: `npx vitest run src/ui/PanelTabs.test.tsx src/ui/App.test.tsx`
Expected: FAIL (no tabs yet).

- [ ] **Step 3: Implement `PanelTabs.tsx` and the App changes**

```tsx
import { isTrusted } from '../lib/trust';

export type PanelTab = 'element' | 'page';

const TABS: { id: PanelTab; label: string }[] = [
  { id: 'element', label: 'Element' },
  { id: 'page', label: 'Page' },
];

export function PanelTabs({ tab, onTab }: { tab: PanelTab; onTab: (t: PanelTab) => void }) {
  return (
    <div role="tablist" aria-label="Panel view" className="flex gap-1 border-b border-neutral-200 px-3 dark:border-neutral-800">
      {TABS.map((t) => (
        <button
          key={t.id}
          type="button"
          role="tab"
          aria-selected={t.id === tab}
          onClick={(e) => {
            if (isTrusted(e.nativeEvent) && t.id !== tab) onTab(t.id);
          }}
          className={`-mb-px border-b-2 px-2 py-1.5 text-[11px] ${
            t.id === tab
              ? 'border-sky-500 font-semibold text-neutral-900 dark:text-white'
              : 'border-transparent text-neutral-500 hover:text-neutral-800 dark:text-neutral-400 dark:hover:text-neutral-200'
          }`}
        >
          {t.label}
        </button>
      ))}
    </div>
  );
}
```

App: implement the changes listed above. Keep every existing prop and child unchanged on the Element tab.

- [ ] **Step 4: Run the full suite and type check**

Run: `npx vitest run` then `npx tsc --noEmit`
Expected: all PASS.

- [ ] **Step 5: Mutation-proof the tab trust check**

Copy `PanelTabs.tsx` to `PanelTabs.tsx.bak`; remove `isTrusted(e.nativeEvent) &&`. Run `npx vitest run src/ui/PanelTabs.test.tsx`: FAIL. Restore with `mv`. PASS.

- [ ] **Step 6: Commit**

```bash
git add src/ui/PanelTabs.tsx src/ui/PanelTabs.test.tsx src/ui/App.tsx src/ui/App.test.tsx
git commit -m "feat: add Element and Page tabs to the panel and show page scan outlines

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 12: QA page, README checklist, project guide and build

**Files:**
- Create: `test-pages/page-scan.html`
- Modify: `README.md` (new "Page scan (Phase 3)" use section and QA steps 70 onwards), `CLAUDE.md` (history row, test count, open items, build order)

**QA page content** (`test-pages/page-scan.html`, plain HTML with one `<style>` block, no external resources):

- `:root { --brand: #2563eb; --ink: #111827; --surface: #ffffff; --line: #e5e7eb; }`, `body { margin: 0; font-family: Arial, sans-serif; color: var(--ink); background: var(--surface); }`.
- A header with an `h1` (48px / 56px / 700) "Page scan QA", and a `p` (16px / 24px / 400).
- Three cards (`.card { padding: 16px; border: 1px solid var(--line); border-radius: 8px; margin-bottom: 24px; }`) each with an `h2` (24px / 32px / 600), a `p`, and a button (`background: var(--brand); color: #fff; padding: 8px 16px; border-radius: 9999px; border: 0;`).
- One button with `background: #2564ea` (near-duplicate of the brand, ΔE < 1).
- An orange badge `background: #f97316; color: #111827; padding: 4px 8px; border-radius: 4px;`.
- A `.centered { width: 600px; margin: 0 auto; }` wrapper around the cards (auto-centring margins must not appear in Spacing).
- A flex row with `gap: 12px` holding three avatars `border-radius: 50%`.
- Hidden content that must add nothing: `<div style="display:none; color:#ff00ff">hidden</div>`, `<p style="visibility:hidden; color:#00ff00">hidden</p>`, `<p style="opacity:0; color:#ff0000">hidden</p>`.
- A "Big list" of 5,000 `<li>` built by an inline `<script>` (`for` loop with `document.createElement`, text only), for the responsiveness and Cancel checks.

**README:** add a "Page scan (Phase 3)" section under "Use" describing the Page tab in five lines. Add QA steps (numbered from 70), each with the exact expected result on `page-scan.html`, served with `npx --yes serve test-pages -l 4321` (`http://localhost:4321/page-scan`):

70. Open the panel: it opens on the Element tab. Click Page: "Scanning page…" with a moving bar; the page still scrolls during the scan.
71. Click Rescan, then Cancel at once: "Scan cancelled: partial results" shows with partial counts. Click Rescan and let it finish.
72. Accent shows `#2563eb` with `--brand` first, and `#f97316`; open the chevron on `#2563eb`: `#2564ea` is a variant with ΔE below 1.
73. Set Merge ΔE to 0: `#2564ea` becomes its own row. Close and reopen the panel, open Page: Merge ΔE is still 0. Set it back to 2.
74. Text shows `#111827` with `--ink`; Background shows `#ffffff` with `--surface`; Border shows `#e5e7eb` with `--line`. `#ff00ff`, `#00ff00` and `#ff0000` appear nowhere.
75. Type styles list H1 `Arial 48/56 Bold`, H2 `Arial 24/32 Semibold` and the paragraph and list styles (the rendered family is whatever Arial resolves to on this machine).
76. Spacing shows 4, 8, 12, 16 and 24 and no value from the 600px wrapper's auto margins. Radius shows 4, 8, 9999 and 50%.
77. Hover the `#2563eb` row: every brand button is outlined on the page, also while the pointer stays on the panel. Hover a big-list type style: 300 outlines and "+N more".
78. Click `#2563eb`: it copies `#2563eb`; switch the format bar to RGB and click again: `rgb(37 99 235)`. Click the H1 row: the CSS block pastes. Click the `16` chip: `16px` pastes.
79. Shift-click `#2563eb`, then `#ffffff`: the Contrast box shows `5.17 : 1`, AA pass, AA large pass, AAA fail. Swap, then ×.
80. Copy as CSS variables and paste: a `:root` block with the `localhost` comment, `--accent-1: #2563eb;`, `--font-h1-size: 48px;`, `--space-1: 4px;`, `--radius-1: 4px;`.
81. Press `I` on the Page tab: the panel returns to the Element tab with inspect on. Press `Esc` twice: the panel closes as before.
82. Repeat 70, 72 and 77 in the light theme: tabs, rows, chips and the Contrast box are readable.
83. On a large real site (for example a news home page), the scan finishes, the page stays responsive, and Rescan after scrolling adds newly loaded content.

**CLAUDE.md:** add a history row for "3 Page scan" (PR number filled at merge), update the test count after the final run, and change the build order paragraph to "Phase 4b comes next".

- [ ] **Step 1: Write the QA page, README section and steps, CLAUDE.md edits** (content above).
- [ ] **Step 2: Run all gates**

Run: `npx vitest run`, `npx tsc --noEmit`, `npm run build`
Expected: all PASS; build writes `.output/chrome-mv3`.

- [ ] **Step 3: Commit**

```bash
git add test-pages/page-scan.html README.md CLAUDE.md
git commit -m "docs: add the page scan QA page and checklist

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

## Spec coverage check

| Spec item | Task |
| --- | --- |
| Element / Page tabs, opens on Element, not remembered | 11 |
| Scan on first open, progress, Cancel, Rescan, partial results note | 3, 8, 10 |
| Elements walked, hidden rules, shadow roots, own host skipped, below the fold | 3 |
| Chunking, no total limit | 3 |
| Colour sources by role, alpha rules, usage count | 2, 4 |
| Text style, spacing (gaps, auto-centring filter), radius | 2 |
| CSS variable names from `:root` / `html` | 5 |
| Accent ≥ 0.06 chroma, neutral shadows hidden, groups sorted | 1, 4 |
| ΔE2000 merge, 0–10 step 0.5, saved, re-merge without rescan, variants | 1, 4, 8, 10 |
| Type style rows, label, weight names, sort | 5, 10 |
| Spacing and radius chips | 5, 10 |
| Hover highlight, 300 cap, "+N more", follows scroll, outlines while on panel | 9, 10, 11 |
| Click to copy values | 10 |
| Shift-click compare, ratio, AA / AA large / AAA, Swap, close | 6, 10 |
| Copy as CSS variables, naming, escaping | 7, 10 |
| Opening Page stops inspect; `I` returns to Element | 11 |
| QA page, README steps, `npm test`, `npm run compile`, build | 12 |
