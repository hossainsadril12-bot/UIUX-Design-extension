# Pixel Lens Phase 4a (Live edit: typography and element colors) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use subagent-driven-dev (recommended) or executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Let the user change font, size, weight, line-height, letter-spacing, text color, background color and border color on one element or on all elements with the same style, from an "Edit drawer" beside the panel (wireframe C), with a Before/After toggle, hold-`B` peek, an edits list, Reset, Reset all and Copy CSS.

**Architecture:** The Phase 2 edit store (`src/lib/style-edit.ts`) grows "edit groups" (one action on N elements), a summary list, per-property and per-group reset, and a suspend switch for Before/After. New pure modules hold the rest of the logic: value parsing (`edit-values.ts`), same-style matching (`match.ts`), the bundled Google font list and page font links (`google-fonts.ts`), and font status / weights / local fonts (`font-status.ts`). React components only draw and send edits: read-only rows with a ✎ pencil open a drawer (`TypographyDrawer` or `ColorDrawer`) that the `Panel` places on the side with more screen space. The content script keeps Google font `<link>`s in sync with the store.

**Tech Stack:** WXT 0.21.x, TypeScript 7, React 19, Tailwind CSS 3.4 (PostCSS), Vitest 5 + happy-dom + @testing-library/react, npm.

**Spec:** `docs/spine/specs/2026-12-09-phase-4a-live-edit-design.md` (approved 2026-12-09). Wireframes (layout C chosen): https://claude.ai/artifact/TPEuFpywyDQtda9zGjy2k5

## Global Constraints

Copied from `SPEC.md`, the earlier plans and the Phase 4a spec. Every task must respect them.

- Browsers: **Chrome** and **Firefox**. Framework: **WXT** (Manifest V3). Language: **TypeScript**. UI: **React + Tailwind CSS 3.4**. Package manager: **npm**.
- Tech stack: WXT 0.21.x, TypeScript 7, React 19, Tailwind CSS 3.4, Vitest 5. `npm audit` must stay at 0 High/Critical. **No new npm dependency in this phase.**
- Panel is rendered inside a **closed Shadow DOM**. Panel pointer handlers that start page changes (scrub, color square drag) accept only trusted events (`isTrusted` from `src/lib/trust.ts`).
- Single-key shortcuts while the panel is open: `I` = inspect, `M` = measure, **`B` (hold) = peek at Before (new)**, `Esc` = exit. Single keys are never captured when the real target is an editable element. Only trusted key events count.
- **Esc order (updated):** cancel pick, then **close the drawer**, then exit measure mode, then exit inspect mode, then close the panel.
- Every page change is an inline style set with `setProperty(prop, value, 'important')` through the edit store. The store records each element's original inline value and priority, so Reset and Before restore the page exactly.
- **Values written to the page come only from these producers:** `parseLength`/`clampSpacing` (spacing, Phase 2), `parseFontSize`, `parseLineHeight`, `parseLetterSpacing`, `FONT_WEIGHTS`, `fontFamilyValue` and `colorValue` (all in `src/lib/edit-values.ts`). Never write raw typed text into a style.
- Font family names written to the page must pass `cleanFamilyName` (letters, digits, space, `_`, `.`, `-`; 1–64 chars). A Google font `<link>` is only ever built from an entry of the bundled list, never from typed text.
- Edits are temporary: a reload removes them. Closing the panel or changing the selection keeps them. Closing the panel ends Before mode. No undo history.
- "Same style" match sets are computed when a drawer opens or its scope changes, then frozen until the drawer closes or the scope changes again. Elements the site adds later are not changed.
- The Phase 2 Layout section keeps its inline spacing fields.
- Out of scope: global color/font swap and whole-page scope (Phase 4b), saving across reloads, undo, gradient/shadow/SVG/outline/text-transform edits.
- Source files use relative imports inside `src/lib` and `src/ui`. Entrypoints may use `@/` and `#imports`.
- Every commit message ends with the trailer `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`.

**Security constraints** (from the `security-standard` skill, sections 1 and 2, as they apply to a client-only extension):

- **No secrets in code.** API keys, tokens, passwords, signing secrets and connection strings live only in git-ignored env files and the host's secret store. Never in source, tests, docs, fixtures, client bundles or commit history.
- **No claim without proof.** A security fix is reported as fixed only when a test demonstrates it.
- Project rules for this extension (stricter, allowed by the standard):
  - Page data never leaves the device. Extension code makes **no network requests**. The only exception: a Google font picked or hovered in the font picker (a row from the bundled Google list only, never a page or local font) adds one stylesheet `<link>` to `https://fonts.googleapis.com/css2` in the page, and the page loads it.
  - No remote code, no `eval`, no `new Function`, no `dangerouslySetInnerHTML`. Page strings (font names, class names) are rendered only as React text.
  - Permissions stay exactly `storage`, `activeTab` and host permission `<all_urls>`. The Local Font Access API needs no manifest permission and runs only after a click.
- Task 1 must prove with tests that quotes, semicolons and other injection text are rejected by `cleanFamilyName` and the parsers (mutation proof: loosen the regex and a test fails).
- Task 4 must prove that `syncFontLinks` creates no link for a name outside the bundled list.
- Task 6 must prove that an untrusted `B` keydown and a `B` typed in an input do not suspend the edits.

---

## File Structure and Seams

| File | Responsibility | Seam (exports) |
|---|---|---|
| `src/lib/edit-values.ts` (new) | Parse typed typography values, build safe CSS values | `parseFontSize`, `parseLineHeight`, `parseLetterSpacing`, `FONT_WEIGHTS`, `cleanFamilyName`, `fontFamilyValue`, `genericOf`, `colorValue`, `nudgeValue` |
| `src/lib/style-edit.ts` | Edit store | `EditStore` gains `applyTo`, `resetProps`, `resetEdit`, `list`, `setSuspended`, `isSuspended`; new `EditSummary` |
| `src/lib/match.ts` (new) | "Same style" element matching | `MatchKind`, `textStyleKey`, `classKey`, `findSameStyle` |
| `src/lib/google-fonts.json` (new) | 300 most popular Google families with real weights | data |
| `src/lib/google-fonts.ts` (new) | Font list search, link href, page link sync | `GoogleFont`, `GOOGLE_FONTS`, `findGoogleFont`, `searchGoogleFonts`, `genericForCategory`, `googleFontHref`, `FONT_LINK_ATTR`, `syncFontLinks`, `familiesInEdits` |
| `src/lib/font-status.ts` (new) | Font load status, weights, local and page font lists | `FontStatus`, `ALL_WEIGHTS`, `waitForLink`, `googleFontStatus`, `localFontStatus`, `pageFontWeights`, `pageFontFamilies`, `hasLocalFontAccess`, `listLocalFamilies` |
| `src/lib/keyboard.ts` | Key mapping | `KeyAction` gains `'peek-before'`; `ExitState` gains `drawerOpen`; `ExitStep` gains `'close-drawer'`; new `isPeekKey` |
| `src/lib/color.ts` | Color math | adds `HSVA`, `rgbToHsv`, `hsvToRgb`, `ColorFormat`, `formatAs` |
| `src/lib/drawer-side.ts` (new) | Which side the drawer opens on | `drawerSide` |
| `src/ui/ColorPicker.tsx` (new) | Figma-style picker | `ColorPicker`, `ColorPickerProps` |
| `src/ui/ValueField.tsx` (new) | Field row with nudge and label scrub | `ValueField`, `ValueFieldProps` |
| `src/ui/FontPicker.tsx` (new) | Font search popover | `FontPicker`, `FontPickerProps`, `FontOption` |
| `src/ui/drawers/Drawer.tsx` (new) | Drawer shell with scope toggle, Reset, Done | `Drawer`, `DrawerProps`, `Scope`, `useScopeTargets` |
| `src/ui/drawers/TypographyDrawer.tsx` (new) | Typography drawer | `TypographyDrawer`, `TypeProp`, `TYPE_PROPS` |
| `src/ui/drawers/ColorDrawer.tsx` (new) | One color role drawer | `ColorDrawer`, `EditableColorRole` |
| `src/ui/EditsList.tsx` (new) | "Edits · N" list with per-edit reset | `EditsList` |
| `src/ui/PanelFooter.tsx` (new) | Edits list, Reset all, Copy CSS | `PanelFooter` |
| `src/ui/sections/TypographySection.tsx`, `ColorSection.tsx` | Read-only rows with ✎ | new optional props |
| `src/ui/sections/LayoutSection.tsx`, `src/ui/SpacingField.tsx` | Phase 2 Layout | `disabled` prop; Reset all and Copy CSS move to `PanelFooter` |
| `src/ui/Details.tsx`, `Panel.tsx`, `App.tsx` | Wiring | see Task 12 |
| `src/entrypoints/content/index.tsx` | Content script | syncs font links on every store change |
| `vitest.config.ts` | Test env | happy-dom never loads CSS/JS files |
| `test-pages/live-edit.html` (new), `README.md` | Manual QA | — |

---

### Task 1: Typography value parsing (`edit-values.ts`)

**Files:**
- Create: `src/lib/edit-values.ts`
- Test: `src/lib/edit-values.test.ts`

**Interfaces:**
- Consumes: `parseLength(input: string, rootFontSize: number): number | null` from `./style-edit`; `isGenericFamily(family: string): boolean` from `./typography`; `toHex(c: RGBA): string` from `./color`.
- Produces:
  - `parseFontSize(input: string, rootFontSize: number): number | null` — px, rem or bare number (= px); result rounded to 2 decimals, clamped to 1–1000; `<= 0` or invalid gives `null`.
  - `parseLineHeight(input: string, rootFontSize: number): string | null` — `'normal'`; a bare number below 5 gives a unitless string (`'1.5'`); a bare number of 5 or more, px or rem gives `'<n>px'` (clamped 1–1000).
  - `parseLetterSpacing(input: string): string | null` — px, em or bare number (= px). Gives `'<n>px'` (clamped −100…100, 2 decimals) or `'<n>em'` (clamped −5…5, 3 decimals).
  - `FONT_WEIGHTS: readonly number[]` = `[100, 200, 300, 400, 500, 600, 700, 800, 900]`.
  - `cleanFamilyName(input: string): string | null`
  - `fontFamilyValue(name: string, generic: string): string | null` — `'"Name", <generic>'`.
  - `genericOf(families: readonly string[]): string` — last-resort generic of a declared list, default `'sans-serif'`.
  - `colorValue(c: RGBA): string` — hex (8 digits when alpha < 1).
  - `nudgeValue(n: number, direction: 1 | -1, shift: boolean, step: number): number` — `n ± step` (×10 with shift), 3 decimals.

- [ ] **Step 1: Write the failing test**

```ts
// src/lib/edit-values.test.ts
import { describe, expect, it } from 'vitest';
import {
  cleanFamilyName,
  colorValue,
  FONT_WEIGHTS,
  fontFamilyValue,
  genericOf,
  nudgeValue,
  parseFontSize,
  parseLetterSpacing,
  parseLineHeight,
} from './edit-values';

describe('parseFontSize', () => {
  it('reads px, rem and bare numbers', () => {
    expect(parseFontSize('18', 16)).toBe(18);
    expect(parseFontSize('18px', 16)).toBe(18);
    expect(parseFontSize('1.5rem', 16)).toBe(24);
    expect(parseFontSize('12.345', 16)).toBe(12.35);
  });
  it('clamps and rejects', () => {
    expect(parseFontSize('5000', 16)).toBe(1000);
    expect(parseFontSize('0.2', 16)).toBe(1);
    for (const bad of ['0', '-2', 'abc', '', '12em', '12;color:red']) expect(parseFontSize(bad, 16)).toBeNull();
  });
});

describe('parseLineHeight', () => {
  it('keeps normal and small bare numbers unitless', () => {
    expect(parseLineHeight('normal', 16)).toBe('normal');
    expect(parseLineHeight(' NORMAL ', 16)).toBe('normal');
    expect(parseLineHeight('1.5', 16)).toBe('1.5');
    expect(parseLineHeight('4.99', 16)).toBe('4.99');
  });
  it('treats 5 and above, px and rem as px', () => {
    expect(parseLineHeight('5', 16)).toBe('5px');
    expect(parseLineHeight('24', 16)).toBe('24px');
    expect(parseLineHeight('24px', 16)).toBe('24px');
    expect(parseLineHeight('1.5rem', 16)).toBe('24px');
  });
  it('rejects zero, negatives and junk', () => {
    for (const bad of ['0', '-1', '0px', 'abc', '', '1.5;x', '2em']) expect(parseLineHeight(bad, 16)).toBeNull();
  });
});

describe('parseLetterSpacing', () => {
  it('reads px, em and bare numbers', () => {
    expect(parseLetterSpacing('0.5')).toBe('0.5px');
    expect(parseLetterSpacing('-1px')).toBe('-1px');
    expect(parseLetterSpacing('0.05em')).toBe('0.05em');
    expect(parseLetterSpacing('1EM')).toBe('1em');
    expect(parseLetterSpacing('0.0125em')).toBe('0.013em');
  });
  it('clamps and rejects', () => {
    expect(parseLetterSpacing('999')).toBe('100px');
    expect(parseLetterSpacing('-9em')).toBe('-5em');
    for (const bad of ['', '1rem', 'x', '1px;', '--1']) expect(parseLetterSpacing(bad)).toBeNull();
  });
});

describe('family names', () => {
  it('cleans spacing and accepts safe names', () => {
    expect(cleanFamilyName('  Space   Grotesk ')).toBe('Space Grotesk');
    expect(cleanFamilyName('Font_Name-2.0')).toBe('Font_Name-2.0');
  });
  it('rejects quotes, semicolons, braces and empty or long names', () => {
    for (const bad of ['A"B', "A'B", 'a;b', 'a}b', 'a\\b', 'a,b', '', ' ', 'x'.repeat(65), '-x']) {
      expect(cleanFamilyName(bad)).toBeNull();
    }
  });
  it('builds a quoted value with a generic fallback', () => {
    expect(fontFamilyValue('Space Grotesk', 'serif')).toBe('"Space Grotesk", serif');
    expect(fontFamilyValue('Inter', 'Arial')).toBe('"Inter", sans-serif');
    expect(fontFamilyValue('x"y', 'serif')).toBeNull();
  });
  it('finds the generic of a declared list', () => {
    expect(genericOf(['Inter', 'Georgia', 'serif'])).toBe('serif');
    expect(genericOf(['Inter', 'MONOSPACE'])).toBe('monospace');
    expect(genericOf([])).toBe('sans-serif');
  });
});

describe('misc', () => {
  it('lists the nine weights', () => {
    expect(FONT_WEIGHTS).toEqual([100, 200, 300, 400, 500, 600, 700, 800, 900]);
  });
  it('formats colors as hex', () => {
    expect(colorValue({ r: 225, g: 29, b: 72, a: 1 })).toBe('#e11d48');
    expect(colorValue({ r: 0, g: 0, b: 0, a: 0.5 })).toBe('#00000080');
  });
  it('nudges by a step', () => {
    expect(nudgeValue(16, 1, false, 1)).toBe(17);
    expect(nudgeValue(16, -1, true, 1)).toBe(6);
    expect(nudgeValue(0.5, 1, false, 0.1)).toBe(0.6);
    expect(nudgeValue(0.5, -1, true, 0.1)).toBe(-0.5);
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npx vitest run src/lib/edit-values.test.ts`
Expected: FAIL with "Failed to resolve import "./edit-values"".

- [ ] **Step 3: Write minimal implementation**

```ts
// src/lib/edit-values.ts
import { toHex } from './color';
import { parseLength } from './style-edit';
import { isGenericFamily } from './typography';
import type { RGBA } from './types';

const BARE_NUMBER = /^\s*(-?(?:\d+\.?\d*|\.\d+))\s*$/;
const LETTER = /^\s*(-?(?:\d+\.?\d*|\.\d+))\s*(px|em)?\s*$/i;
const FAMILY_NAME = /^[A-Za-z0-9][A-Za-z0-9 _.-]{0,63}$/;
const UNITLESS_LIMIT = 5;

const clamp = (n: number, min: number, max: number) => Math.min(max, Math.max(min, n));
const round = (n: number, digits: number) => {
  const f = 10 ** digits;
  return Math.round(n * f) / f;
};
const pxRange = (px: number) => round(clamp(px, 1, 1000), 2);

export const FONT_WEIGHTS: readonly number[] = [100, 200, 300, 400, 500, 600, 700, 800, 900];

export function parseFontSize(input: string, rootFontSize: number): number | null {
  const px = parseLength(input, rootFontSize);
  if (px === null || !(px > 0)) return null;
  return pxRange(px);
}

export function parseLineHeight(input: string, rootFontSize: number): string | null {
  const text = input.trim().toLowerCase();
  if (text === 'normal') return 'normal';
  const bare = BARE_NUMBER.exec(text);
  if (bare) {
    const n = parseFloat(bare[1] ?? '');
    if (!Number.isFinite(n) || n <= 0) return null;
    return n < UNITLESS_LIMIT ? String(round(n, 2)) : `${pxRange(n)}px`;
  }
  const px = parseLength(text, rootFontSize);
  if (px === null || !(px > 0)) return null;
  return `${pxRange(px)}px`;
}

export function parseLetterSpacing(input: string): string | null {
  const match = LETTER.exec(input);
  if (!match) return null;
  const n = parseFloat(match[1] ?? '');
  if (!Number.isFinite(n)) return null;
  if (match[2]?.toLowerCase() === 'em') return `${round(clamp(n, -5, 5), 3)}em`;
  return `${round(clamp(n, -100, 100), 2)}px`;
}

export function cleanFamilyName(input: string): string | null {
  const name = input.trim().replace(/\s+/g, ' ');
  return FAMILY_NAME.test(name) ? name : null;
}

export function genericOf(families: readonly string[]): string {
  const generic = [...families].reverse().find(isGenericFamily);
  return generic ? generic.trim().toLowerCase() : 'sans-serif';
}

export function fontFamilyValue(name: string, generic: string): string | null {
  const clean = cleanFamilyName(name);
  if (!clean) return null;
  const fallback = isGenericFamily(generic) ? generic.trim().toLowerCase() : 'sans-serif';
  return `"${clean}", ${fallback}`;
}

export function colorValue(c: RGBA): string {
  return toHex(c);
}

export function nudgeValue(n: number, direction: 1 | -1, shift: boolean, step: number): number {
  return round(n + direction * step * (shift ? 10 : 1), 3);
}
```

- [ ] **Step 4: Run test to verify it passes**

Run: `npx vitest run src/lib/edit-values.test.ts`
Expected: PASS (all tests).

- [ ] **Step 5: Mutation proof for the name guard**

Temporarily change `FAMILY_NAME` to `/^.{1,64}$/`, run `npx vitest run src/lib/edit-values.test.ts`, and confirm "rejects quotes, semicolons…" FAILS. Restore the regex and confirm PASS.

- [ ] **Step 6: Commit**

```bash
git add src/lib/edit-values.ts src/lib/edit-values.test.ts
git commit -m "feat: typography value parsing for live edit

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 2: Edit store groups, list and suspend (`style-edit.ts`)

**Files:**
- Modify: `src/lib/style-edit.ts` (replace the `EditStore` interface and `createEditStore`; keep every other export unchanged)
- Test: `src/lib/style-edit.test.ts` (keep all existing tests; append the new `describe` block)

**Interfaces:**
- Consumes: nothing new.
- Produces:

```ts
export interface EditSummary {
  id: number;          // group id, increasing
  property: string;
  value: string;
  count: number;       // elements in the group
  element: Element;    // first element of the group
}

export interface EditStore {
  apply(el: Element, property: string, value: string): void;           // = applyTo([el], …)
  applyTo(els: readonly Element[], property: string, value: string): void;
  reset(el: Element): void;                                            // resets every group that holds el
  resetProps(el: Element, properties: readonly string[]): void;        // resets the groups of el for these properties
  resetEdit(id: number): void;                                         // resets one group
  resetAll(): void;
  changes(el: Element): Record<string, string>;
  isEdited(el: Element, property?: string): boolean;
  editedCount(): number;                                               // number of edited elements
  list(): EditSummary[];                                               // one entry per group, by id
  setSuspended(on: boolean): void;                                     // Before (true) / After (false)
  isSuspended(): boolean;
  version(): number;
  subscribe(listener: () => void): () => void;
}
```

Group rules: `applyTo` reuses the group when every target already sits in the same group for that property and the group has exactly those members; otherwise it creates a new group and moves the targets out of their old groups (old groups shrink; empty groups vanish). While suspended, `applyTo` does nothing, the DOM shows original values, and `changes`/`isEdited`/`list` still report the edits. Reset while suspended clears the edit and leaves the original value in the DOM.

- [ ] **Step 1: Write the failing test** (append to `src/lib/style-edit.test.ts`)

```ts
describe('edit groups', () => {
  const make = (style = '') => {
    const el = document.createElement('p');
    el.setAttribute('style', style);
    document.body.appendChild(el);
    return el;
  };

  it('applies one action to many elements as one group', () => {
    const store = createEditStore();
    const [a, b, c] = [make(), make(), make()];
    store.applyTo([a, b, c], 'font-size', '18px');
    expect(b.style.getPropertyValue('font-size')).toBe('18px');
    expect(b.style.getPropertyPriority('font-size')).toBe('important');
    expect(store.list()).toEqual([{ id: 1, property: 'font-size', value: '18px', count: 3, element: a }]);
    expect(store.editedCount()).toBe(3);
  });

  it('reuses the group for the same members and makes a new one for a subset', () => {
    const store = createEditStore();
    const [a, b, c] = [make(), make(), make()];
    store.applyTo([a, b, c], 'font-size', '18px');
    store.applyTo([c, b, a], 'font-size', '20px');
    expect(store.list().map((s) => [s.id, s.value, s.count])).toEqual([[1, '20px', 3]]);
    store.applyTo([a], 'font-size', '30px');
    expect(store.list().map((s) => [s.id, s.value, s.count])).toEqual([
      [1, '20px', 2],
      [2, '30px', 1],
    ]);
    expect(a.style.getPropertyValue('font-size')).toBe('30px');
  });

  it('keeps the first original when an element moves between groups', () => {
    const store = createEditStore();
    const [a, b] = [make('font-size: 9px'), make()];
    store.applyTo([a, b], 'font-size', '18px');
    store.applyTo([a], 'font-size', '30px');
    store.resetEdit(2);
    expect(a.style.getPropertyValue('font-size')).toBe('9px');
    expect(b.style.getPropertyValue('font-size')).toBe('18px');
  });

  it('reset on one member resets the whole group for that property', () => {
    const store = createEditStore();
    const [a, b] = [make(), make()];
    store.applyTo([a, b], 'font-size', '18px');
    store.apply(b, 'color', '#ff0000');
    store.reset(a);
    expect(b.style.getPropertyValue('font-size')).toBe('');
    expect(b.style.getPropertyValue('color')).toBe('rgb(255, 0, 0)');
    expect(store.list().map((s) => s.property)).toEqual(['color']);
  });

  it('resetProps resets only the named properties', () => {
    const store = createEditStore();
    const a = make();
    store.apply(a, 'font-size', '18px');
    store.apply(a, 'padding-top', '4px');
    store.resetProps(a, ['font-size', 'font-weight']);
    expect(store.changes(a)).toEqual({ 'padding-top': '4px' });
  });

  it('resetEdit ignores unknown ids and emits only on change', () => {
    const store = createEditStore();
    const a = make();
    store.apply(a, 'font-size', '18px');
    const v = store.version();
    store.resetEdit(99);
    expect(store.version()).toBe(v);
    store.resetEdit(1);
    expect(store.version()).toBe(v + 1);
    expect(store.list()).toEqual([]);
  });

  it('ignores duplicates and elements without inline style', () => {
    const store = createEditStore();
    const a = make();
    const bare = { nodeType: 1 } as unknown as Element;
    store.applyTo([a, a, bare], 'font-size', '18px');
    expect(store.list()[0]?.count).toBe(1);
    store.applyTo([bare], 'font-size', '18px');
    expect(store.list()).toHaveLength(1);
  });
});

describe('suspend (Before / After)', () => {
  const make = (style = '') => {
    const el = document.createElement('p');
    el.setAttribute('style', style);
    document.body.appendChild(el);
    return el;
  };

  it('shows originals while suspended and restores edits after', () => {
    const store = createEditStore();
    const a = make('font-size: 9px !important');
    store.apply(a, 'font-size', '18px');
    store.setSuspended(true);
    expect(store.isSuspended()).toBe(true);
    expect(a.style.getPropertyValue('font-size')).toBe('9px');
    expect(a.style.getPropertyPriority('font-size')).toBe('important');
    expect(store.changes(a)).toEqual({ 'font-size': '18px' });
    store.setSuspended(false);
    expect(a.style.getPropertyValue('font-size')).toBe('18px');
  });

  it('ignores applyTo while suspended and emits once per switch', () => {
    const store = createEditStore();
    const a = make();
    const v = store.version();
    store.setSuspended(true);
    store.setSuspended(true);
    expect(store.version()).toBe(v + 1);
    store.apply(a, 'font-size', '18px');
    expect(store.list()).toEqual([]);
    expect(a.style.getPropertyValue('font-size')).toBe('');
  });

  it('reset while suspended keeps the original in the DOM and drops the edit', () => {
    const store = createEditStore();
    const a = make('color: blue');
    store.apply(a, 'color', '#ff0000');
    store.setSuspended(true);
    store.resetAll();
    store.setSuspended(false);
    expect(a.style.getPropertyValue('color')).toBe('blue');
    expect(store.editedCount()).toBe(0);
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npx vitest run src/lib/style-edit.test.ts`
Expected: FAIL with "store.applyTo is not a function" (and similar for `list`, `setSuspended`).

- [ ] **Step 3: Write minimal implementation**

In `src/lib/style-edit.ts`, replace everything from `export interface EditStore {` down to the end of `createEditStore` (the line before `const SIDES = ['top', 'right', 'bottom', 'left'] as const;`) with:

```ts
export interface EditSummary {
  id: number;
  property: string;
  value: string;
  count: number;
  element: Element;
}

export interface EditStore {
  apply(el: Element, property: string, value: string): void;
  applyTo(els: readonly Element[], property: string, value: string): void;
  reset(el: Element): void;
  resetProps(el: Element, properties: readonly string[]): void;
  resetEdit(id: number): void;
  resetAll(): void;
  changes(el: Element): Record<string, string>;
  isEdited(el: Element, property?: string): boolean;
  editedCount(): number;
  list(): EditSummary[];
  setSuspended(on: boolean): void;
  isSuspended(): boolean;
  version(): number;
  subscribe(listener: () => void): () => void;
}

type Styled = Element & ElementCSSInlineStyle;

interface Entry {
  original: string;
  priority: string;
  group: number;
}

interface Group {
  property: string;
  value: string;
  members: Set<Element>;
}

const hasInlineStyle = (el: Element): el is Styled =>
  'style' in el && typeof (el as Styled).style?.setProperty === 'function';

function restoreOne(el: Element, property: string, entry: Entry): void {
  if (!hasInlineStyle(el)) return;
  if (entry.original === '') el.style.removeProperty(property);
  else el.style.setProperty(property, entry.original, entry.priority);
}

function writeOne(el: Element, property: string, value: string): void {
  if (hasInlineStyle(el)) el.style.setProperty(property, value, 'important');
}

export function createEditStore(): EditStore {
  const edits = new Map<Element, Map<string, Entry>>();
  const groups = new Map<number, Group>();
  const listeners = new Set<() => void>();
  let version = 0;
  let nextGroup = 0;
  let suspended = false;

  const emit = () => {
    version += 1;
    for (const listener of listeners) listener();
  };

  const leaveGroup = (el: Element, id: number) => {
    const group = groups.get(id);
    if (!group) return;
    group.members.delete(el);
    if (group.members.size === 0) groups.delete(id);
  };

  const dropGroup = (id: number): boolean => {
    const group = groups.get(id);
    if (!group) return false;
    for (const el of [...group.members]) {
      const props = edits.get(el);
      const entry = props?.get(group.property);
      if (props && entry) {
        if (!suspended) restoreOne(el, group.property, entry);
        props.delete(group.property);
        if (props.size === 0) edits.delete(el);
      }
    }
    groups.delete(id);
    return true;
  };

  const groupsOf = (el: Element, properties?: readonly string[]): number[] => {
    const ids: number[] = [];
    for (const [property, entry] of edits.get(el) ?? []) {
      if (!properties || properties.includes(property)) ids.push(entry.group);
    }
    return ids;
  };

  const dropAll = (ids: number[]) => {
    let changed = false;
    for (const id of ids) changed = dropGroup(id) || changed;
    if (changed) emit();
  };

  const applyTo = (els: readonly Element[], property: string, value: string) => {
    if (suspended) return;
    const targets = [...new Set(els)].filter(hasInlineStyle);
    if (targets.length === 0) return;

    const current = new Set(targets.map((el) => edits.get(el)?.get(property)?.group));
    const [onlyId] = current;
    const reuse =
      current.size === 1 && onlyId !== undefined ? groups.get(onlyId) : undefined;

    if (reuse && reuse.members.size === targets.length) {
      reuse.value = value;
    } else {
      const id = ++nextGroup;
      const group: Group = { property, value, members: new Set() };
      groups.set(id, group);
      for (const el of targets) {
        let props = edits.get(el);
        if (!props) {
          props = new Map();
          edits.set(el, props);
        }
        const entry = props.get(property);
        if (entry) {
          leaveGroup(el, entry.group);
          entry.group = id;
        } else {
          props.set(property, {
            original: el.style.getPropertyValue(property),
            priority: el.style.getPropertyPriority(property),
            group: id,
          });
        }
        group.members.add(el);
      }
    }
    for (const el of targets) writeOne(el, property, value);
    emit();
  };

  return {
    apply: (el, property, value) => applyTo([el], property, value),
    applyTo,
    reset: (el) => dropAll(groupsOf(el)),
    resetProps: (el, properties) => dropAll(groupsOf(el, properties)),
    resetEdit: (id) => dropAll([id]),
    resetAll: () => dropAll([...groups.keys()]),
    changes(el) {
      const out: Record<string, string> = {};
      for (const [property, entry] of edits.get(el) ?? []) {
        const group = groups.get(entry.group);
        if (group) out[property] = group.value;
      }
      return out;
    },
    isEdited(el, property) {
      const props = edits.get(el);
      if (!props) return false;
      return property === undefined ? props.size > 0 : props.has(property);
    },
    editedCount: () => edits.size,
    list: () =>
      [...groups.entries()]
        .sort(([a], [b]) => a - b)
        .flatMap(([id, g]) => {
          const [element] = g.members;
          return element
            ? [{ id, property: g.property, value: g.value, count: g.members.size, element }]
            : [];
        }),
    setSuspended(on) {
      if (on === suspended) return;
      suspended = on;
      for (const [el, props] of edits) {
        for (const [property, entry] of props) {
          const group = groups.get(entry.group);
          if (on) restoreOne(el, property, entry);
          else if (group) writeOne(el, property, group.value);
        }
      }
      emit();
    },
    isSuspended: () => suspended,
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

Delete the old `restore` helper and the old `Entry`/`Styled`/`hasInlineStyle` declarations (they are replaced above).

- [ ] **Step 4: Run tests to verify they pass**

Run: `npx vitest run src/lib/style-edit.test.ts src/ui/sections/LayoutSection.test.tsx src/ui/App.test.tsx`
Expected: PASS (old Phase 2 tests and the new blocks).

Run: `npm run compile`
Expected: no errors.

- [ ] **Step 5: Commit**

```bash
git add src/lib/style-edit.ts src/lib/style-edit.test.ts
git commit -m "feat: edit groups, edit list and suspend in the edit store

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 3: Same-style matching (`match.ts`)

**Files:**
- Create: `src/lib/match.ts`
- Test: `src/lib/match.test.ts`

**Interfaces:**
- Consumes: `hasDirectText(el: Element): boolean` from `./element-tree`; `StyleLike` from `./types`; `fakeStyle` from `./test-utils` (tests only).
- Produces:
  - `type MatchKind = 'text' | 'box'`
  - `textStyleKey(style: StyleLike): string` — computed `font-family` (lowercased, spaces collapsed), `font-size`, `font-weight`, `line-height`, `letter-spacing`, joined with `|`. Two elements with the same computed family list render the same font, so this stands for "same rendered family".
  - `classKey(el: Element): string` — `localName` plus sorted class list, e.g. `button.btn.primary`.
  - `findSameStyle(el: Element, kind: MatchKind, options: { exclude: Element | null; getStyle: (el: Element) => StyleLike; limit?: number }): Element[]` — matches in `el.ownerDocument.body`; `text` checks only elements with direct text; `exclude` (the panel host) and its subtree are skipped; result always contains `el` first; stops at `limit` (default 2000).

- [ ] **Step 1: Write the failing test**

```ts
// src/lib/match.test.ts
import { afterEach, describe, expect, it } from 'vitest';
import { classKey, findSameStyle, textStyleKey } from './match';
import { fakeStyle } from './test-utils';
import type { StyleLike } from './types';

const H1 = { 'font-family': 'Inter,  sans-serif', 'font-size': '40px', 'font-weight': '700', 'line-height': '48px', 'letter-spacing': 'normal' };
const BODY = { ...H1, 'font-size': '16px', 'font-weight': '400', 'line-height': '24px' };

const styles = new Map<Element, StyleLike>();
const getStyle = (el: Element) => styles.get(el) ?? fakeStyle({});
const add = (html: string, style: Record<string, string> = {}) => {
  const wrap = document.createElement('div');
  wrap.innerHTML = html;
  const el = wrap.firstElementChild!;
  document.body.appendChild(el);
  styles.set(el, fakeStyle(style));
  return el;
};

afterEach(() => {
  document.body.innerHTML = '';
  styles.clear();
});

describe('keys', () => {
  it('textStyleKey ignores family case and spacing', () => {
    expect(textStyleKey(fakeStyle(H1))).toBe(textStyleKey(fakeStyle({ ...H1, 'font-family': 'inter, sans-serif' })));
    expect(textStyleKey(fakeStyle(H1))).not.toBe(textStyleKey(fakeStyle(BODY)));
  });
  it('classKey sorts classes', () => {
    const el = add('<button class="b a">x</button>');
    expect(classKey(el)).toBe('button.a.b');
    expect(classKey(add('<p>x</p>'))).toBe('p');
  });
});

describe('findSameStyle', () => {
  it('text: same text style, direct text only, selected first', () => {
    const a = add('<h1>A</h1>', H1);
    const b = add('<div>B</div>', H1);
    add('<p>C</p>', BODY);
    const wrapper = add('<section><span></span></section>', H1);
    const c = add('<h2>D</h2>', H1);
    expect(findSameStyle(c, 'text', { exclude: null, getStyle })).toEqual([c, a, b]);
    expect(findSameStyle(c, 'text', { exclude: null, getStyle })).not.toContain(wrapper);
  });

  it('box: same tag and class list', () => {
    const a = add('<button class="btn primary">A</button>');
    const b = add('<button class="primary btn">B</button>');
    add('<button class="btn">C</button>');
    add('<a class="btn primary">D</a>');
    expect(findSameStyle(b, 'box', { exclude: null, getStyle })).toEqual([b, a]);
  });

  it('skips the excluded host and its subtree', () => {
    const a = add('<h1>A</h1>', H1);
    const host = add('<div><h1>in panel</h1></div>');
    styles.set(host.firstElementChild!, fakeStyle(H1));
    expect(findSameStyle(a, 'text', { exclude: host, getStyle })).toEqual([a]);
    expect(findSameStyle(a, 'box', { exclude: host, getStyle })).toEqual([a]);
  });

  it('stops at the limit', () => {
    const els = [1, 2, 3, 4].map(() => add('<h1>x</h1>', H1));
    expect(findSameStyle(els[3]!, 'text', { exclude: null, getStyle, limit: 2 })).toHaveLength(2);
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npx vitest run src/lib/match.test.ts`
Expected: FAIL with "Failed to resolve import "./match"".

- [ ] **Step 3: Write minimal implementation**

```ts
// src/lib/match.ts
import { hasDirectText } from './element-tree';
import type { StyleLike } from './types';

export type MatchKind = 'text' | 'box';

// Their "text" is code, not visible text.
const NON_TEXT = new Set(['script', 'style', 'template', 'noscript']);

export interface MatchOptions {
  exclude: Element | null;
  getStyle: (el: Element) => StyleLike;
  limit?: number;
}

export function textStyleKey(style: StyleLike): string {
  const get = (p: string) => style.getPropertyValue(p).trim();
  const family = get('font-family').toLowerCase().replace(/\s*,\s*/g, ',').replace(/\s+/g, ' ');
  return [family, get('font-size'), get('font-weight'), get('line-height'), get('letter-spacing')].join('|');
}

export function classKey(el: Element): string {
  return [el.localName, ...Array.from(el.classList).sort()].join('.');
}

export function findSameStyle(el: Element, kind: MatchKind, options: MatchOptions): Element[] {
  const { exclude, getStyle, limit = 2000 } = options;
  const body = el.ownerDocument.body;
  if (!body) return [el];
  const excluded = (c: Element) => exclude !== null && (c === exclude || exclude.contains(c));
  const out: Element[] = [el];

  if (kind === 'box') {
    const key = classKey(el);
    for (const c of Array.from(body.getElementsByTagName(el.localName))) {
      if (out.length >= limit) break;
      if (c !== el && !excluded(c) && classKey(c) === key) out.push(c);
    }
    return out;
  }

  const key = textStyleKey(getStyle(el));
  for (const c of Array.from(body.querySelectorAll('*'))) {
    if (out.length >= limit) break;
    if (c === el || excluded(c) || NON_TEXT.has(c.localName) || !hasDirectText(c)) continue;
    if (textStyleKey(getStyle(c)) === key) out.push(c);
  }
  return out;
}
```

- [ ] **Step 4: Run test to verify it passes**

Run: `npx vitest run src/lib/match.test.ts`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add src/lib/match.ts src/lib/match.test.ts
git commit -m "feat: same-style element matching

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 4: Bundled Google font list and page font links (`google-fonts.ts`)

**Files:**
- Create: `src/lib/google-fonts.json` (copied from the generated file, see Step 1)
- Create: `src/lib/google-fonts.ts`
- Modify: `vitest.config.ts` (happy-dom must never load linked CSS or JS)
- Test: `src/lib/google-fonts.test.ts`

**Interfaces:**
- Consumes: `parseFontFamilyList(value: string): string[]` from `./typography`.
- Produces:
  - `interface GoogleFont { family: string; category: string; weights: number[] }`
  - `GOOGLE_FONTS: readonly GoogleFont[]` (300 entries, most popular first)
  - `findGoogleFont(name: string): GoogleFont | null` (case-insensitive exact name)
  - `searchGoogleFonts(query: string, limit?: number): GoogleFont[]` (default limit 20; names that start with the query first, then names that contain it; empty query = the first `limit` fonts)
  - `genericForCategory(category: string): string` (`Serif`→`serif`, `Monospace`→`monospace`, `Handwriting`→`cursive`, else `sans-serif`)
  - `googleFontHref(font: GoogleFont): string`
  - `FONT_LINK_ATTR = 'data-pixel-lens-font'`
  - `syncFontLinks(doc: Document, families: readonly string[]): void` — keeps exactly one link per wanted family that is in the bundled list; removes links no longer wanted; never touches links without `FONT_LINK_ATTR`.
  - `familiesInEdits(summaries: readonly { property: string; value: string }[]): string[]` — first family of each `font-family` edit.

- [ ] **Step 1: Add the data file**

The controller generated the list on 2026-12-09 from Google's public metadata (`https://fonts.google.com/metadata/fonts`): the 300 most popular non-brand families whose names use only letters, digits and spaces and that support Latin, each with its upright weights. Copy it into the repo:

Run: `cp "/c/Users/Sadri/AppData/Local/Temp/claude/s/607332431223/scratchpad/gf/google-fonts.json" "src/lib/google-fonts.json"`
Expected: the file exists, about 23 KB, and starts with `[{"family":"Roboto","category":"Sans Serif","weights":[100,200,300,400,500,600,700,800,900]}`.

If the scratchpad file is missing, regenerate it (a dev-time download, not extension code):

```bash
curl -s -o /tmp/gf-meta.json "https://fonts.google.com/metadata/fonts"
node -e "const m=JSON.parse(require('fs').readFileSync('/tmp/gf-meta.json','utf8'));const l=m.familyMetadataList.filter(f=>!f.isBrandFont&&/^[A-Za-z0-9 ]+$/.test(f.family)&&f.subsets.includes('latin')).sort((a,b)=>a.popularity-b.popularity).slice(0,300).map(f=>({family:f.family,category:f.category,weights:Object.keys(f.fonts).filter(k=>/^\d+$/.test(k)).map(Number).sort((a,b)=>a-b)}));require('fs').writeFileSync('src/lib/google-fonts.json',JSON.stringify(l)+'\n')"
```

- [ ] **Step 2: Stop happy-dom from loading linked files**

Replace `vitest.config.ts` with:

```ts
import { defineConfig } from 'vitest/config';

export default defineConfig({
  oxc: { jsx: { runtime: 'automatic' } },
  test: {
    environment: 'happy-dom',
    environmentOptions: {
      happyDOM: { settings: { disableCSSFileLoading: true, disableJavaScriptFileLoading: true } },
    },
    globals: true,
    include: ['src/**/*.test.{ts,tsx}'],
  },
});
```

- [ ] **Step 3: Write the failing test**

```ts
// src/lib/google-fonts.test.ts
import { afterEach, describe, expect, it } from 'vitest';
import {
  familiesInEdits,
  findGoogleFont,
  FONT_LINK_ATTR,
  genericForCategory,
  GOOGLE_FONTS,
  googleFontHref,
  searchGoogleFonts,
  syncFontLinks,
} from './google-fonts';

afterEach(() => {
  document.head.innerHTML = '';
});

const links = () =>
  Array.from(document.head.querySelectorAll<HTMLLinkElement>(`link[${FONT_LINK_ATTR}]`)).map((l) =>
    l.getAttribute(FONT_LINK_ATTR),
  );

describe('font list', () => {
  it('has 300 safe entries with weights', () => {
    expect(GOOGLE_FONTS).toHaveLength(300);
    for (const f of GOOGLE_FONTS) {
      expect(f.family).toMatch(/^[A-Za-z0-9 ]+$/);
      expect(f.weights.length).toBeGreaterThan(0);
    }
  });
  it('finds by name, any case', () => {
    expect(findGoogleFont('space grotesk')?.family).toBe('Space Grotesk');
    expect(findGoogleFont('Not A Font')).toBeNull();
  });
  it('searches prefix matches first', () => {
    const names = searchGoogleFonts('mono', 50).map((f) => f.family);
    expect(names.length).toBeGreaterThan(0);
    const firstContains = names.findIndex((n) => !n.toLowerCase().startsWith('mono'));
    const lastPrefix = names.map((n) => n.toLowerCase().startsWith('mono')).lastIndexOf(true);
    if (firstContains !== -1 && lastPrefix !== -1) expect(lastPrefix).toBeLessThan(firstContains);
    expect(searchGoogleFonts('', 5)).toHaveLength(5);
  });
  it('maps categories to generics', () => {
    expect(genericForCategory('Serif')).toBe('serif');
    expect(genericForCategory('Monospace')).toBe('monospace');
    expect(genericForCategory('Handwriting')).toBe('cursive');
    expect(genericForCategory('Display')).toBe('sans-serif');
  });
  it('builds a css2 href with the real weights', () => {
    expect(googleFontHref({ family: 'Space Grotesk', category: 'Sans Serif', weights: [300, 700] })).toBe(
      'https://fonts.googleapis.com/css2?family=Space+Grotesk:wght@300;700&display=swap',
    );
  });
});

describe('syncFontLinks', () => {
  it('adds one link per wanted bundled family and removes unused ones', () => {
    syncFontLinks(document, ['Space Grotesk', 'space grotesk', 'Lora']);
    expect(links()).toEqual(['Space Grotesk', 'Lora']);
    const link = document.head.querySelector<HTMLLinkElement>(`link[${FONT_LINK_ATTR}="Lora"]`)!;
    expect(link.rel).toBe('stylesheet');
    expect(link.getAttribute('href')).toContain('https://fonts.googleapis.com/css2?family=Lora:wght@');
    syncFontLinks(document, ['Lora']);
    expect(links()).toEqual(['Lora']);
  });
  it('never creates a link for a name outside the bundled list', () => {
    syncFontLinks(document, ['Evil"><script>', 'Not A Font', 'Arial']);
    expect(links()).toEqual([]);
  });
  it('leaves the page’s own links alone', () => {
    document.head.innerHTML = '<link rel="stylesheet" href="https://example.com/site.css">';
    syncFontLinks(document, []);
    expect(document.head.querySelectorAll('link')).toHaveLength(1);
  });
});

it('familiesInEdits reads the first family of font-family edits', () => {
  expect(
    familiesInEdits([
      { property: 'font-family', value: '"Space Grotesk", sans-serif' },
      { property: 'font-size', value: '18px' },
      { property: 'font-family', value: '"Lora", serif' },
    ]),
  ).toEqual(['Space Grotesk', 'Lora']);
});
```

- [ ] **Step 4: Run test to verify it fails**

Run: `npx vitest run src/lib/google-fonts.test.ts`
Expected: FAIL with "Failed to resolve import "./google-fonts"".

- [ ] **Step 5: Write minimal implementation**

```ts
// src/lib/google-fonts.ts
import data from './google-fonts.json';
import { parseFontFamilyList } from './typography';

export interface GoogleFont {
  family: string;
  category: string;
  weights: number[];
}

export const GOOGLE_FONTS: readonly GoogleFont[] = data as GoogleFont[];
export const FONT_LINK_ATTR = 'data-pixel-lens-font';

const byName = new Map(GOOGLE_FONTS.map((f) => [f.family.toLowerCase(), f]));

export function findGoogleFont(name: string): GoogleFont | null {
  return byName.get(name.trim().toLowerCase()) ?? null;
}

export function searchGoogleFonts(query: string, limit = 20): GoogleFont[] {
  const q = query.trim().toLowerCase();
  if (q === '') return GOOGLE_FONTS.slice(0, limit);
  const prefix: GoogleFont[] = [];
  const contains: GoogleFont[] = [];
  for (const f of GOOGLE_FONTS) {
    const name = f.family.toLowerCase();
    if (name.startsWith(q)) prefix.push(f);
    else if (name.includes(q)) contains.push(f);
  }
  return [...prefix, ...contains].slice(0, limit);
}

export function genericForCategory(category: string): string {
  switch (category) {
    case 'Serif':
      return 'serif';
    case 'Monospace':
      return 'monospace';
    case 'Handwriting':
      return 'cursive';
    default:
      return 'sans-serif';
  }
}

export function googleFontHref(font: GoogleFont): string {
  const family = font.family.replace(/ /g, '+');
  return `https://fonts.googleapis.com/css2?family=${family}:wght@${font.weights.join(';')}&display=swap`;
}

export function syncFontLinks(doc: Document, families: readonly string[]): void {
  const wanted = new Map<string, GoogleFont>();
  for (const name of families) {
    const font = findGoogleFont(name);
    if (font) wanted.set(font.family, font);
  }
  const head = doc.head;
  if (!head) return;
  for (const link of Array.from(head.querySelectorAll<HTMLLinkElement>(`link[${FONT_LINK_ATTR}]`))) {
    const name = link.getAttribute(FONT_LINK_ATTR) ?? '';
    if (wanted.has(name)) wanted.delete(name);
    else link.remove();
  }
  for (const font of wanted.values()) {
    const link = doc.createElement('link');
    link.rel = 'stylesheet';
    link.href = googleFontHref(font);
    link.setAttribute(FONT_LINK_ATTR, font.family);
    head.appendChild(link);
  }
}

export function familiesInEdits(summaries: readonly { property: string; value: string }[]): string[] {
  return summaries
    .filter((s) => s.property === 'font-family')
    .map((s) => parseFontFamilyList(s.value)[0] ?? '')
    .filter((name) => name !== '');
}
```

If `npm run compile` reports that JSON imports are not allowed, add `"resolveJsonModule": true` to `compilerOptions` in the root `tsconfig.json`.

- [ ] **Step 6: Run tests to verify they pass**

Run: `npx vitest run src/lib/google-fonts.test.ts` then `npm run compile`
Expected: PASS; no type errors.

- [ ] **Step 7: Commit**

```bash
git add src/lib/google-fonts.json src/lib/google-fonts.ts src/lib/google-fonts.test.ts vitest.config.ts tsconfig.json
git commit -m "feat: bundled Google font list and page font links

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 5: Font status, weights, page and local fonts (`font-status.ts`)

**Files:**
- Create: `src/lib/font-status.ts`
- Test: `src/lib/font-status.test.ts`

**Interfaces:**
- Consumes: `createFontAvailability(doc): (family: string) => boolean` from `./font-dom`; `FONT_LINK_ATTR` from `./google-fonts`; `isGenericFamily`, `normalizeFamily` from `./typography`.
- Produces:
  - `type FontStatus = 'ok' | 'blocked' | 'missing'`
  - `ALL_WEIGHTS: readonly number[]` (100…900)
  - `waitForLink(link: HTMLLinkElement, timeoutMs: number): Promise<boolean>` — true on `load` (or when `link.sheet` is already set), false on `error` or timeout.
  - `googleFontStatus(doc: Document, family: string, timeoutMs?: number): Promise<FontStatus>` — `'blocked'` when the link is missing, fails, times out (default 5000 ms), or `doc.fonts.load` gives no faces or throws.
  - `localFontStatus(family: string, isAvailable: (family: string) => boolean): FontStatus` — `'ok'` or `'missing'`.
  - `pageFontWeights(doc: Document, family: string): number[]` — weights from `doc.fonts` faces of that family; a range like `"100 900"` covers every weight in it.
  - `pageFontFamilies(doc: Document): string[]` — unique family names from `doc.fonts` (quotes removed, generic names dropped), sorted.
  - `hasLocalFontAccess(win?: Window): boolean`
  - `listLocalFamilies(win?: Window): Promise<string[]>` — unique sorted families; `[]` on denial or error.

- [ ] **Step 1: Write the failing test**

```ts
// src/lib/font-status.test.ts
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  ALL_WEIGHTS,
  googleFontStatus,
  hasLocalFontAccess,
  listLocalFamilies,
  localFontStatus,
  pageFontFamilies,
  pageFontWeights,
  waitForLink,
} from './font-status';
import { FONT_LINK_ATTR } from './google-fonts';

afterEach(() => {
  document.head.innerHTML = '';
  vi.useRealTimers();
});

const fakeDoc = (faces: { family: string; weight: string }[], load: () => Promise<unknown[]> = () => Promise.resolve([])) =>
  ({
    fonts: { forEach: (cb: (f: { family: string; weight: string }) => void) => faces.forEach(cb), load },
    querySelectorAll: (s: string) => document.querySelectorAll(s),
  }) as unknown as Document;

const addLink = (family: string) => {
  const link = document.createElement('link');
  link.setAttribute(FONT_LINK_ATTR, family);
  document.head.appendChild(link);
  return link;
};

describe('waitForLink', () => {
  it('resolves true on load and false on error', async () => {
    const a = addLink('A');
    const pa = waitForLink(a, 1000);
    a.dispatchEvent(new Event('load'));
    expect(await pa).toBe(true);
    const b = addLink('B');
    const pb = waitForLink(b, 1000);
    b.dispatchEvent(new Event('error'));
    expect(await pb).toBe(false);
  });
  it('resolves false on timeout', async () => {
    vi.useFakeTimers();
    const p = waitForLink(addLink('C'), 50);
    vi.advanceTimersByTime(60);
    expect(await p).toBe(false);
  });
});

describe('googleFontStatus', () => {
  it('ok when the link loads and faces load', async () => {
    const link = addLink('Lora');
    const doc = fakeDoc([], () => Promise.resolve([{}]));
    const p = googleFontStatus(doc, 'Lora', 1000);
    link.dispatchEvent(new Event('load'));
    expect(await p).toBe('ok');
  });
  it('blocked when the link is missing, fails, or no faces load', async () => {
    expect(await googleFontStatus(fakeDoc([]), 'Lora', 10)).toBe('blocked');
    const link = addLink('Lora');
    const p = googleFontStatus(fakeDoc([]), 'Lora', 1000);
    link.dispatchEvent(new Event('load'));
    expect(await p).toBe('blocked');
    const bad = addLink('Inter');
    const p2 = googleFontStatus(fakeDoc([], () => Promise.reject(new Error('csp'))), 'Inter', 1000);
    bad.dispatchEvent(new Event('load'));
    expect(await p2).toBe('blocked');
  });
});

describe('weights and families', () => {
  it('lists all nine weights', () => {
    expect(ALL_WEIGHTS).toEqual([100, 200, 300, 400, 500, 600, 700, 800, 900]);
  });
  it('reads single weights and ranges for one family', () => {
    const doc = fakeDoc([
      { family: '"Inter"', weight: '400' },
      { family: 'Inter', weight: '700' },
      { family: 'Lora', weight: '300 500' },
    ]);
    expect(pageFontWeights(doc, 'inter')).toEqual([400, 700]);
    expect(pageFontWeights(doc, 'Lora')).toEqual([300, 400, 500]);
    expect(pageFontWeights(doc, 'Nope')).toEqual([]);
  });
  it('lists page families without quotes or duplicates', () => {
    const doc = fakeDoc([
      { family: '"Inter"', weight: '400' },
      { family: 'Inter', weight: '700' },
      { family: 'Lora', weight: '400' },
      { family: 'serif', weight: '400' },
    ]);
    expect(pageFontFamilies(doc)).toEqual(['Inter', 'Lora']);
  });
  it('localFontStatus uses the availability check', () => {
    expect(localFontStatus('Arial', () => true)).toBe('ok');
    expect(localFontStatus('Nope', () => false)).toBe('missing');
  });
});

describe('local fonts', () => {
  it('detects the API and lists unique sorted families', async () => {
    const win = { queryLocalFonts: () => Promise.resolve([{ family: 'Zed' }, { family: 'Arial' }, { family: 'Zed' }]) } as unknown as Window;
    expect(hasLocalFontAccess(win)).toBe(true);
    expect(hasLocalFontAccess({} as Window)).toBe(false);
    expect(await listLocalFamilies(win)).toEqual(['Arial', 'Zed']);
  });
  it('returns [] when permission is denied', async () => {
    const win = { queryLocalFonts: () => Promise.reject(new Error('denied')) } as unknown as Window;
    expect(await listLocalFamilies(win)).toEqual([]);
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npx vitest run src/lib/font-status.test.ts`
Expected: FAIL with "Failed to resolve import "./font-status"".

- [ ] **Step 3: Write minimal implementation**

```ts
// src/lib/font-status.ts
import { FONT_LINK_ATTR } from './google-fonts';
import { isGenericFamily, normalizeFamily } from './typography';

export type FontStatus = 'ok' | 'blocked' | 'missing';

export const ALL_WEIGHTS: readonly number[] = [100, 200, 300, 400, 500, 600, 700, 800, 900];

interface FaceLike {
  family: string;
  weight: string;
}

const facesOf = (doc: Document): FaceLike[] => {
  const out: FaceLike[] = [];
  doc.fonts?.forEach((face) => out.push(face));
  return out;
};

export function waitForLink(link: HTMLLinkElement, timeoutMs: number): Promise<boolean> {
  if (link.sheet) return Promise.resolve(true);
  return new Promise((resolve) => {
    const done = (ok: boolean) => {
      clearTimeout(timer);
      link.removeEventListener('load', onLoad);
      link.removeEventListener('error', onError);
      resolve(ok);
    };
    const onLoad = () => done(true);
    const onError = () => done(false);
    const timer = setTimeout(() => done(false), timeoutMs);
    link.addEventListener('load', onLoad);
    link.addEventListener('error', onError);
  });
}

export async function googleFontStatus(doc: Document, family: string, timeoutMs = 5000): Promise<FontStatus> {
  const link = Array.from(doc.querySelectorAll<HTMLLinkElement>(`link[${FONT_LINK_ATTR}]`)).find(
    (l) => l.getAttribute(FONT_LINK_ATTR) === family,
  );
  if (!link || !(await waitForLink(link, timeoutMs))) return 'blocked';
  try {
    const faces = await doc.fonts.load(`16px "${family}"`);
    return faces.length > 0 ? 'ok' : 'blocked';
  } catch {
    return 'blocked';
  }
}

export function localFontStatus(family: string, isAvailable: (family: string) => boolean): FontStatus {
  return isAvailable(family) ? 'ok' : 'missing';
}

export function pageFontWeights(doc: Document, family: string): number[] {
  const key = normalizeFamily(family);
  const weights = new Set<number>();
  for (const face of facesOf(doc)) {
    if (normalizeFamily(face.family) !== key) continue;
    const [lo = NaN, hi = lo] = face.weight.trim().split(/\s+/).map(Number);
    for (const w of ALL_WEIGHTS) if (w >= lo && w <= hi) weights.add(w);
  }
  return [...weights].sort((a, b) => a - b);
}

export function pageFontFamilies(doc: Document): string[] {
  const names = new Map<string, string>();
  for (const face of facesOf(doc)) {
    const name = face.family.trim().replace(/^["']|["']$/g, '');
    if (name && !isGenericFamily(name)) names.set(name.toLowerCase(), name);
  }
  return [...names.values()].sort((a, b) => a.localeCompare(b));
}

interface LocalFontWindow {
  queryLocalFonts: () => Promise<{ family: string }[]>;
}

export function hasLocalFontAccess(win: Window = window): boolean {
  return 'queryLocalFonts' in win;
}

export async function listLocalFamilies(win: Window = window): Promise<string[]> {
  try {
    const fonts = await (win as unknown as LocalFontWindow).queryLocalFonts();
    return [...new Set(fonts.map((f) => f.family))].sort((a, b) => a.localeCompare(b));
  } catch {
    return [];
  }
}
```

- [ ] **Step 4: Run test to verify it passes**

Run: `npx vitest run src/lib/font-status.test.ts` then `npm run compile`
Expected: PASS; no type errors.

- [ ] **Step 5: Commit**

```bash
git add src/lib/font-status.ts src/lib/font-status.test.ts
git commit -m "feat: font status, weights, page and local font lists

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 6: Keyboard: hold `B` to peek, Esc closes the drawer

**Files:**
- Modify: `src/lib/keyboard.ts`
- Modify: `src/ui/App.tsx` (peek wiring; drawer step stays `false` until Task 12)
- Test: `src/lib/keyboard.test.ts`, `src/ui/App.test.tsx`

**Interfaces:**
- Consumes: `EditStore.setSuspended(on: boolean)` (Task 2).
- Produces:
  - `KeyAction` = `'toggle-inspect' | 'toggle-measure' | 'exit' | 'select-parent' | 'select-child' | 'peek-before'`
  - `mapKey` returns `'peek-before'` for `b`/`B` (no modifiers, not editable, any state).
  - `isPeekKey(key: string): boolean` — `b` or `B` (used for keyup).
  - `ExitState` gains `drawerOpen: boolean`; `ExitStep` gains `'close-drawer'`, checked after `busy` and before `measuring`.
  - `App` keeps `peek` state: trusted `B` keydown sets it, trusted `B` keyup or window blur clears it; an effect calls `edits.setSuspended(peek)`; unmount calls `edits.setSuspended(false)`.

- [ ] **Step 1: Write the failing tests**

In `src/lib/keyboard.test.ts`, change the `exitStep` block's `base` to include `drawerOpen: false`, and add:

```ts
describe('peek and drawer keys', () => {
  const input = (key: string, extra: Partial<KeyInput> = {}): KeyInput => ({
    key,
    altKey: false,
    ctrlKey: false,
    metaKey: false,
    targetIsEditable: false,
    ...extra,
  });
  it('maps b and B to peek-before in any state', () => {
    expect(mapKey(input('b'), { inspecting: false, hasSelection: false })).toBe('peek-before');
    expect(mapKey(input('B'), { inspecting: true, hasSelection: true })).toBe('peek-before');
  });
  it('ignores b with modifiers or in editable targets', () => {
    expect(mapKey(input('b', { ctrlKey: true }), { inspecting: true, hasSelection: true })).toBeNull();
    expect(mapKey(input('b', { targetIsEditable: true }), { inspecting: true, hasSelection: true })).toBeNull();
  });
  it('isPeekKey', () => {
    expect(isPeekKey('b')).toBe(true);
    expect(isPeekKey('B')).toBe(true);
    expect(isPeekKey('v')).toBe(false);
  });
  it('Esc closes the drawer after a pick and before measure', () => {
    const base = { picking: false, busy: false, measuring: true, inspecting: true, drawerOpen: true };
    expect(exitStep({ ...base, picking: true })).toBe('cancel-pick');
    expect(exitStep({ ...base, busy: true })).toBe('ignore');
    expect(exitStep(base)).toBe('close-drawer');
    expect(exitStep({ ...base, drawerOpen: false })).toBe('exit-measure');
  });
});
```

Add `isPeekKey` to the import line of `keyboard.test.ts`.

In `src/ui/App.test.tsx`, add:

```ts
describe('B peek', () => {
  const up = (target: EventTarget, k: string) =>
    act(() => {
      target.dispatchEvent(new KeyboardEvent('keyup', { key: k, bubbles: true, cancelable: true, composed: true }));
    });

  it('suspends edits while B is held and restores on keyup and blur', async () => {
    const edits = createEditStore();
    const el = document.getElementById('pageEl')!;
    edits.apply(el, 'color', '#ff0000');
    await act(async () => {
      render(<App host={host} edits={edits} onClose={onClose} />);
    });
    key(document.body, 'b');
    expect(edits.isSuspended()).toBe(true);
    expect(el.style.getPropertyValue('color')).toBe('');
    up(document.body, 'b');
    expect(edits.isSuspended()).toBe(false);
    expect(el.style.getPropertyValue('color')).toBe('rgb(255, 0, 0)');
    key(document.body, 'B');
    act(() => {
      window.dispatchEvent(new Event('blur'));
    });
    expect(edits.isSuspended()).toBe(false);
  });

  it('ignores untrusted B and B typed in an input', async () => {
    const edits = createEditStore();
    await act(async () => {
      render(<App host={host} edits={edits} onClose={onClose} />);
    });
    vi.mocked(isTrusted).mockReturnValue(false);
    key(document.body, 'b');
    expect(edits.isSuspended()).toBe(false);
    vi.mocked(isTrusted).mockReturnValue(true);
    const input = document.createElement('input');
    document.body.appendChild(input);
    key(input, 'b');
    expect(edits.isSuspended()).toBe(false);
  });

  it('ends Before when the panel unmounts', async () => {
    const edits = createEditStore();
    let unmount = () => {};
    await act(async () => {
      ({ unmount } = render(<App host={host} edits={edits} onClose={onClose} />));
    });
    key(document.body, 'b');
    unmount();
    expect(edits.isSuspended()).toBe(false);
  });
});
```

- [ ] **Step 2: Run tests to verify they fail**

Run: `npx vitest run src/lib/keyboard.test.ts src/ui/App.test.tsx`
Expected: FAIL ("isPeekKey is not exported", "expected 'close-drawer'", "expected true" for `isSuspended`).

- [ ] **Step 3: Write minimal implementation**

In `src/lib/keyboard.ts`:

```ts
export type KeyAction =
  | 'toggle-inspect'
  | 'toggle-measure'
  | 'exit'
  | 'select-parent'
  | 'select-child'
  | 'peek-before';
```

In `mapKey`'s `switch`, add before `default:`:

```ts
    case 'b':
    case 'B':
      return 'peek-before';
```

Add:

```ts
export function isPeekKey(key: string): boolean {
  return key === 'b' || key === 'B';
}
```

Replace `ExitState`, `ExitStep` and `exitStep` with:

```ts
export interface ExitState {
  picking: boolean;
  busy: boolean;
  drawerOpen: boolean;
  measuring: boolean;
  inspecting: boolean;
}

export type ExitStep = 'cancel-pick' | 'ignore' | 'close-drawer' | 'exit-measure' | 'exit-inspect' | 'close';

export function exitStep(s: ExitState): ExitStep {
  if (s.picking) return 'cancel-pick';
  if (s.busy) return 'ignore';
  if (s.drawerOpen) return 'close-drawer';
  if (s.measuring) return 'exit-measure';
  if (s.inspecting) return 'exit-inspect';
  return 'close';
}
```

In `src/ui/App.tsx`:

1. Change the keyboard import to `import { exitStep, isEditableTarget, isPeekKey, keyTarget, mapKey } from '../lib/keyboard';`.
2. Add state after `const [altHeld, setAltHeld] = useState(false);`:

```ts
  const [peek, setPeek] = useState(false);
```

3. In the Alt `useEffect`, extend the handlers:

```ts
    const up = (e: KeyboardEvent) => {
      if (!isTrusted(e)) return;
      if (e.key === 'Alt') setAltHeld(false);
      if (isPeekKey(e.key)) setPeek(false);
    };
    const blur = () => {
      setAltHeld(false);
      setPeek(false);
    };
```

(keep `down` as it is).

4. Add after that effect:

```ts
  useEffect(() => {
    edits.setSuspended(peek);
  }, [edits, peek]);

  useEffect(() => () => edits.setSuspended(false), [edits]);
```

5. In the `exitStep({...})` call add `drawerOpen: false,` (Task 12 replaces it with the real drawer state).
6. In the key handler, after `} else if (mode !== 'idle') { return;` add a branch before `toggle-inspect`:

```ts
      } else if (action === 'peek-before') {
        setPeek(true);
```

- [ ] **Step 4: Run tests to verify they pass**

Run: `npx vitest run src/lib/keyboard.test.ts src/ui/App.test.tsx` then `npm run compile`
Expected: PASS; no type errors.

- [ ] **Step 5: Mutation proof**

Temporarily remove `if (!isTrusted(e)) return;` from the App key handler (`onKey`), run `npx vitest run src/ui/App.test.tsx -t "ignores untrusted B"`, confirm it FAILS, restore, confirm PASS.

- [ ] **Step 6: Commit**

```bash
git add src/lib/keyboard.ts src/lib/keyboard.test.ts src/ui/App.tsx src/ui/App.test.tsx
git commit -m "feat: hold B to peek at the page before edits

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 7: HSV math and the color picker (`ColorPicker.tsx`)

**Files:**
- Modify: `src/lib/color.ts` (append)
- Create: `src/ui/ColorPicker.tsx`
- Test: `src/lib/color.test.ts` (append), `src/ui/ColorPicker.test.tsx`

**Interfaces:**
- Consumes: `RGBA`; `parseCssColor`, `toHex`, `toRgbString`, `toHslString`, `toOklchString` from `color.ts`; `Swatch` from `./ColorBits`; `isTrusted` from `../lib/trust`.
- Produces:
  - `interface HSVA { h: number; s: number; v: number; a: number }` (h 0–360, s and v 0–1, a 0–1)
  - `rgbToHsv(c: RGBA): HSVA`, `hsvToRgb(c: HSVA): RGBA`
  - `type ColorFormat = 'hex' | 'rgb' | 'hsl' | 'oklch'`, `formatAs(c: RGBA, f: ColorFormat): string`
  - `ColorPicker(props: ColorPickerProps)`:

```ts
export interface ColorPickerProps {
  value: RGBA;
  swatches: RGBA[];
  disabled: boolean;
  onChange: (c: RGBA) => void;
  /** Omitted when the browser has no EyeDropper (Firefox): the button is hidden. */
  onEyedropper?: () => Promise<RGBA | null>;
}
```

The picker keeps its own HSVA state so the hue survives at zero saturation; it re-syncs from `value` when `value`'s hex changes from outside. The saturation/brightness square is a focusable element (`aria-label="Saturation and brightness"`): trusted pointer drag sets s = x/width, v = 1 − y/height; ←/→ change s by 0.01, ↑/↓ change v by 0.01. Hue and alpha are `<input type="range">` (`aria-label="Hue"`, 0–360; `aria-label="Alpha"`, 0–100). The text field (`aria-label="Color value"`) commits on Enter or blur through `parseCssColor`; invalid text reverts. A `<select aria-label="Color format">` switches the field's display format. Swatch buttons are labelled `Use color <hex>`.

- [ ] **Step 1: Write the failing tests**

Append to `src/lib/color.test.ts`:

```ts
import { formatAs, hsvToRgb, rgbToHsv } from './color';

describe('hsv', () => {
  it('round-trips primary and gray colors', () => {
    for (const c of [
      { r: 255, g: 0, b: 0, a: 1 },
      { r: 0, g: 128, b: 255, a: 0.5 },
      { r: 128, g: 128, b: 128, a: 1 },
      { r: 225, g: 29, b: 72, a: 1 },
    ]) {
      expect(hsvToRgb(rgbToHsv(c))).toEqual(c);
    }
  });
  it('reads hue, saturation and value', () => {
    expect(rgbToHsv({ r: 255, g: 0, b: 0, a: 1 })).toEqual({ h: 0, s: 1, v: 1, a: 1 });
    expect(rgbToHsv({ r: 0, g: 0, b: 0, a: 1 })).toEqual({ h: 0, s: 0, v: 0, a: 1 });
    expect(hsvToRgb({ h: 120, s: 1, v: 1, a: 1 })).toEqual({ r: 0, g: 255, b: 0, a: 1 });
  });
  it('formats in each format', () => {
    const c = { r: 225, g: 29, b: 72, a: 1 };
    expect(formatAs(c, 'hex')).toBe('#e11d48');
    expect(formatAs(c, 'rgb')).toBe('rgb(225 29 72)');
    expect(formatAs(c, 'hsl')).toMatch(/^hsl\(/);
    expect(formatAs(c, 'oklch')).toMatch(/^oklch\(/);
  });
});
```

(Merge the import into the existing import line from `./color` if the linter complains about duplicates.)

Create `src/ui/ColorPicker.test.tsx`:

```tsx
import { fireEvent, render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('../lib/trust', () => ({ isTrusted: vi.fn(() => true) }));

import { ColorPicker } from './ColorPicker';

const RED = { r: 255, g: 0, b: 0, a: 1 };
let onChange: ReturnType<typeof vi.fn>;

beforeEach(() => {
  onChange = vi.fn();
});

const field = () => screen.getByLabelText('Color value') as HTMLInputElement;

describe('ColorPicker', () => {
  it('commits a typed color on Enter', () => {
    render(<ColorPicker value={RED} swatches={[]} disabled={false} onChange={onChange} />);
    expect(field().value).toBe('#ff0000');
    fireEvent.change(field(), { target: { value: 'oklch(60% 0.2 140)' } });
    fireEvent.keyDown(field(), { key: 'Enter' });
    expect(onChange).toHaveBeenCalledTimes(1);
    expect(onChange.mock.calls[0]?.[0]).toMatchObject({ a: 1 });
  });

  it('reverts invalid text without calling onChange', () => {
    render(<ColorPicker value={RED} swatches={[]} disabled={false} onChange={onChange} />);
    fireEvent.change(field(), { target: { value: 'nope' } });
    fireEvent.blur(field());
    expect(onChange).not.toHaveBeenCalled();
    expect(field().value).toBe('#ff0000');
  });

  it('changes hue and alpha with the sliders', () => {
    render(<ColorPicker value={RED} swatches={[]} disabled={false} onChange={onChange} />);
    fireEvent.change(screen.getByLabelText('Hue'), { target: { value: '120' } });
    expect(onChange).toHaveBeenLastCalledWith({ r: 0, g: 255, b: 0, a: 1 });
    fireEvent.change(screen.getByLabelText('Alpha'), { target: { value: '50' } });
    expect(onChange).toHaveBeenLastCalledWith({ r: 0, g: 255, b: 0, a: 0.5 });
  });

  it('moves saturation and brightness with arrow keys on the square', () => {
    render(<ColorPicker value={RED} swatches={[]} disabled={false} onChange={onChange} />);
    fireEvent.keyDown(screen.getByLabelText('Saturation and brightness'), { key: 'ArrowDown' });
    expect(onChange).toHaveBeenLastCalledWith({ r: 252, g: 0, b: 0, a: 1 });
  });

  it('switches the display format', () => {
    render(<ColorPicker value={RED} swatches={[]} disabled={false} onChange={onChange} />);
    fireEvent.change(screen.getByLabelText('Color format'), { target: { value: 'rgb' } });
    expect(field().value).toBe('rgb(255 0 0)');
  });

  it('uses swatches and the eyedropper', async () => {
    const pick = vi.fn(() => Promise.resolve({ r: 1, g: 2, b: 3, a: 1 }));
    render(
      <ColorPicker value={RED} swatches={[{ r: 0, g: 0, b: 255, a: 1 }]} disabled={false} onChange={onChange} onEyedropper={pick} />,
    );
    fireEvent.click(screen.getByLabelText('Use color #0000ff'));
    expect(onChange).toHaveBeenLastCalledWith({ r: 0, g: 0, b: 255, a: 1 });
    fireEvent.click(screen.getByLabelText('Pick a color from the page'));
    await vi.waitFor(() => expect(onChange).toHaveBeenLastCalledWith({ r: 1, g: 2, b: 3, a: 1 }));
  });

  it('hides the eyedropper without a handler and disables everything when disabled', () => {
    render(<ColorPicker value={RED} swatches={[RED]} disabled onChange={onChange} />);
    expect(screen.queryByLabelText('Pick a color from the page')).toBeNull();
    expect(field().disabled).toBe(true);
    expect((screen.getByLabelText('Hue') as HTMLInputElement).disabled).toBe(true);
    fireEvent.keyDown(screen.getByLabelText('Saturation and brightness'), { key: 'ArrowDown' });
    expect(onChange).not.toHaveBeenCalled();
  });
});
```

- [ ] **Step 2: Run tests to verify they fail**

Run: `npx vitest run src/lib/color.test.ts src/ui/ColorPicker.test.tsx`
Expected: FAIL ("rgbToHsv is not exported", "Failed to resolve import "./ColorPicker"").

- [ ] **Step 3: Write the implementation**

Append to `src/lib/color.ts`:

```ts
export interface HSVA {
  h: number;
  s: number;
  v: number;
  a: number;
}

export function rgbToHsv(c: RGBA): HSVA {
  const r = c.r / 255;
  const g = c.g / 255;
  const b = c.b / 255;
  const max = Math.max(r, g, b);
  const d = max - Math.min(r, g, b);
  let h = 0;
  if (d !== 0) {
    if (max === r) h = ((g - b) / d) % 6;
    else if (max === g) h = (b - r) / d + 2;
    else h = (r - g) / d + 4;
  }
  return { h: (h * 60 + 360) % 360, s: max === 0 ? 0 : d / max, v: max, a: c.a };
}

export function hsvToRgb(c: HSVA): RGBA {
  const h = ((c.h % 360) + 360) % 360;
  const s = clamp(c.s, 0, 1);
  const v = clamp(c.v, 0, 1);
  const f = (n: number) => {
    const k = (n + h / 60) % 6;
    return v - v * s * Math.max(0, Math.min(k, 4 - k, 1));
  };
  return { r: to255(f(5) * 255), g: to255(f(3) * 255), b: to255(f(1) * 255), a: clamp(c.a, 0, 1) };
}

export type ColorFormat = 'hex' | 'rgb' | 'hsl' | 'oklch';

export function formatAs(c: RGBA, format: ColorFormat): string {
  switch (format) {
    case 'rgb':
      return toRgbString(c);
    case 'hsl':
      return toHslString(c);
    case 'oklch':
      return toOklchString(c);
    default:
      return toHex(c);
  }
}
```

Create `src/ui/ColorPicker.tsx`:

```tsx
import { useEffect, useRef, useState, type KeyboardEvent, type PointerEvent } from 'react';
import { formatAs, hsvToRgb, parseCssColor, rgbToHsv, toHex, type ColorFormat, type HSVA } from '../lib/color';
import { isTrusted } from '../lib/trust';
import type { RGBA } from '../lib/types';
import { Swatch } from './ColorBits';

export interface ColorPickerProps {
  value: RGBA;
  swatches: RGBA[];
  disabled: boolean;
  onChange: (c: RGBA) => void;
  /** Omitted when the browser has no EyeDropper (Firefox): the button is hidden. */
  onEyedropper?: () => Promise<RGBA | null>;
}

const clamp01 = (n: number) => Math.min(1, Math.max(0, n));
const fieldClass =
  'h-[30px] rounded-md border border-neutral-200 bg-white px-2 font-mono text-xs outline-none focus:outline focus:outline-2 focus:outline-sky-500 disabled:opacity-50 dark:border-neutral-700 dark:bg-neutral-950';

export function ColorPicker({ value, swatches, disabled, onChange, onEyedropper }: ColorPickerProps) {
  const [hsv, setHsv] = useState<HSVA>(() => rgbToHsv(value));
  const [format, setFormat] = useState<ColorFormat>('hex');
  const [draft, setDraft] = useState<string | null>(null);
  const dragging = useRef(false);
  const lastHex = useRef(toHex(value));

  useEffect(() => {
    const hex = toHex(value);
    if (hex !== lastHex.current) {
      lastHex.current = hex;
      setHsv(rgbToHsv(value));
    }
  }, [value]);

  const emit = (next: HSVA) => {
    if (disabled) return;
    setHsv(next);
    const rgba = hsvToRgb(next);
    lastHex.current = toHex(rgba);
    onChange(rgba);
  };
  const emitRgba = (c: RGBA) => {
    if (disabled) return;
    setHsv(rgbToHsv(c));
    lastHex.current = toHex(c);
    onChange(c);
  };

  const fromPointer = (e: PointerEvent<HTMLDivElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    if (rect.width === 0 || rect.height === 0) return;
    emit({ ...hsv, s: clamp01((e.clientX - rect.left) / rect.width), v: clamp01(1 - (e.clientY - rect.top) / rect.height) });
  };

  const onSquareKey = (e: KeyboardEvent<HTMLDivElement>) => {
    const step = { ArrowLeft: [-0.01, 0], ArrowRight: [0.01, 0], ArrowUp: [0, 0.01], ArrowDown: [0, -0.01] }[e.key];
    if (!step) return;
    e.preventDefault();
    emit({ ...hsv, s: clamp01(hsv.s + (step[0] ?? 0)), v: clamp01(hsv.v + (step[1] ?? 0)) });
  };

  const commitDraft = () => {
    if (draft === null) return;
    const parsed = parseCssColor(draft);
    setDraft(null);
    if (parsed) emitRgba(parsed);
  };

  const current = hsvToRgb(hsv);
  const pure = toHex(hsvToRgb({ h: hsv.h, s: 1, v: 1, a: 1 }));

  return (
    <div className="flex flex-col gap-2.5">
      <div
        aria-label="Saturation and brightness"
        role="slider"
        aria-valuetext={`${Math.round(hsv.s * 100)}% saturation, ${Math.round(hsv.v * 100)}% brightness`}
        tabIndex={disabled ? -1 : 0}
        onKeyDown={onSquareKey}
        onPointerDown={(e) => {
          if (disabled || !isTrusted(e.nativeEvent)) return;
          dragging.current = true;
          e.currentTarget.setPointerCapture?.(e.pointerId);
          fromPointer(e);
        }}
        onPointerMove={(e) => {
          if (dragging.current && isTrusted(e.nativeEvent)) fromPointer(e);
        }}
        onPointerUp={() => {
          dragging.current = false;
        }}
        className="relative h-[150px] cursor-crosshair rounded-md outline-none focus-visible:outline focus-visible:outline-2 focus-visible:outline-sky-500"
        style={{ background: `linear-gradient(to top, #000, transparent), linear-gradient(to right, #fff, ${pure})` }}
      >
        <span
          className="pointer-events-none absolute h-3 w-3 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-white shadow-[0_0_0_1px_rgba(0,0,0,0.3)]"
          style={{ left: `${hsv.s * 100}%`, top: `${(1 - hsv.v) * 100}%` }}
        />
      </div>
      <input
        type="range"
        aria-label="Hue"
        min={0}
        max={360}
        value={Math.round(hsv.h)}
        disabled={disabled}
        onChange={(e) => emit({ ...hsv, h: Number(e.target.value) })}
        className="w-full"
      />
      <input
        type="range"
        aria-label="Alpha"
        min={0}
        max={100}
        value={Math.round(hsv.a * 100)}
        disabled={disabled}
        onChange={(e) => emit({ ...hsv, a: Number(e.target.value) / 100 })}
        className="w-full"
      />
      <div className="flex gap-1.5">
        <select
          aria-label="Color format"
          value={format}
          disabled={disabled}
          onChange={(e) => {
            setFormat(e.target.value as ColorFormat);
            setDraft(null);
          }}
          className={fieldClass}
        >
          <option value="hex">HEX</option>
          <option value="rgb">RGB</option>
          <option value="hsl">HSL</option>
          <option value="oklch">OKLCH</option>
        </select>
        <input
          aria-label="Color value"
          value={draft ?? formatAs(current, format)}
          disabled={disabled}
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              e.preventDefault();
              commitDraft();
            } else if (e.key === 'Escape') {
              e.preventDefault();
              setDraft(null);
              e.currentTarget.blur();
            }
          }}
          onBlur={commitDraft}
          className={`${fieldClass} min-w-0 flex-1`}
        />
      </div>
      <div className="flex items-center justify-between">
        <span className="text-[11px] text-neutral-500">On this element</span>
        {onEyedropper && (
          <button
            type="button"
            aria-label="Pick a color from the page"
            disabled={disabled}
            onClick={async (e) => {
              if (!isTrusted(e.nativeEvent)) return;
              const picked = await onEyedropper();
              if (picked) emitRgba(picked);
            }}
            className="h-[30px] w-[30px] rounded-md border border-neutral-200 text-neutral-600 disabled:opacity-50 dark:border-neutral-700 dark:text-neutral-300"
          >
            ⌖
          </button>
        )}
      </div>
      <div className="flex flex-wrap gap-1.5">
        {swatches.map((c) => (
          <button
            key={toHex(c)}
            type="button"
            aria-label={`Use color ${toHex(c)}`}
            disabled={disabled}
            onClick={() => emitRgba(c)}
            className="rounded disabled:opacity-50"
          >
            <Swatch rgba={c} />
          </button>
        ))}
      </div>
    </div>
  );
}
```

Note: the eyedropper test fires a happy-dom click, which is untrusted, but `isTrusted` is mocked to `true` in this test file.

- [ ] **Step 4: Run tests to verify they pass**

Run: `npx vitest run src/lib/color.test.ts src/ui/ColorPicker.test.tsx` then `npm run compile`
Expected: PASS; no type errors. If the arrow-key test value differs by one channel step because of rounding, compute `hsvToRgb({ h: 0, s: 1, v: 0.99, a: 1 })` and use that exact result in the test (it must be the picker's output for one ArrowDown from pure red).

- [ ] **Step 5: Commit**

```bash
git add src/lib/color.ts src/lib/color.test.ts src/ui/ColorPicker.tsx src/ui/ColorPicker.test.tsx
git commit -m "feat: Figma-style color picker

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 8: Field row with nudge and label scrub (`ValueField.tsx`)

**Files:**
- Create: `src/ui/ValueField.tsx`
- Test: `src/ui/ValueField.test.tsx`

**Interfaces:**
- Consumes: `nudgeValue` (Task 1); `isTrusted` from `../lib/trust`.
- Produces:

```ts
export interface ValueFieldProps {
  label: string;                        // visible scrub label and aria-label of the input
  display: string;                      // text shown when not typing, e.g. "40" or "normal"
  number: number;                       // numeric base for nudge and scrub
  step: number;                         // 1 for px fields, 0.1 for letter-spacing
  edited: boolean;
  disabled: boolean;
  autoFocus?: boolean;
  parse: (typed: string) => string | null;   // typed text -> CSS value, or null
  toValue: (n: number) => string | null;     // number -> CSS value, or null when out of range
  onCommit: (cssValue: string) => void;
}
```

Behavior: Enter or blur commits `parse(draft)` when not null; Escape drops the draft; ↑/↓ commit `toValue(nudgeValue(number, ±1, shift, step))`; a trusted pointer drag on the label commits `toValue(start + round(dx) * step)` on each move (the label has `cursor-ew-resize`); disabled blocks all of it.

- [ ] **Step 1: Write the failing test**

```tsx
// src/ui/ValueField.test.tsx
import { fireEvent, render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('../lib/trust', () => ({ isTrusted: vi.fn(() => true) }));

import { isTrusted } from '../lib/trust';
import { ValueField, type ValueFieldProps } from './ValueField';

let onCommit: ReturnType<typeof vi.fn<(v: string) => void>>;
const renderIt = (extra: Partial<ValueFieldProps> = {}) =>
  render(
    <ValueField
      label="Size"
      display="16"
      number={16}
      step={1}
      edited={false}
      disabled={false}
      parse={(t) => (/^\d+$/.test(t) ? `${t}px` : null)}
      toValue={(n) => `${n}px`}
      onCommit={onCommit}
      {...extra}
    />,
  );
const input = () => screen.getByLabelText('Size') as HTMLInputElement;

beforeEach(() => {
  onCommit = vi.fn<(v: string) => void>();
  vi.mocked(isTrusted).mockReturnValue(true);
});

describe('ValueField', () => {
  it('commits typed text on Enter and on blur', () => {
    renderIt();
    fireEvent.change(input(), { target: { value: '18' } });
    fireEvent.keyDown(input(), { key: 'Enter' });
    expect(onCommit).toHaveBeenLastCalledWith('18px');
    fireEvent.change(input(), { target: { value: '20' } });
    fireEvent.blur(input());
    expect(onCommit).toHaveBeenLastCalledWith('20px');
  });

  it('drops invalid text and Escape drafts', () => {
    renderIt();
    fireEvent.change(input(), { target: { value: 'abc' } });
    fireEvent.keyDown(input(), { key: 'Enter' });
    fireEvent.change(input(), { target: { value: '30' } });
    fireEvent.keyDown(input(), { key: 'Escape' });
    fireEvent.blur(input());
    expect(onCommit).not.toHaveBeenCalled();
    expect(input().value).toBe('16');
  });

  it('nudges with arrows and a step', () => {
    renderIt({ step: 0.1, number: 0.5, toValue: (n) => `${n}px` });
    fireEvent.keyDown(input(), { key: 'ArrowUp' });
    expect(onCommit).toHaveBeenLastCalledWith('0.6px');
    fireEvent.keyDown(input(), { key: 'ArrowDown', shiftKey: true });
    expect(onCommit).toHaveBeenLastCalledWith('-0.5px');
  });

  it('scrubs with a trusted drag on the label', () => {
    renderIt();
    const label = screen.getByText('Size');
    fireEvent.pointerDown(label, { clientX: 100, pointerId: 1 });
    fireEvent.pointerMove(label, { clientX: 112, pointerId: 1 });
    expect(onCommit).toHaveBeenLastCalledWith('28px');
    fireEvent.pointerUp(label, { pointerId: 1 });
    fireEvent.pointerMove(label, { clientX: 150, pointerId: 1 });
    expect(onCommit).toHaveBeenCalledTimes(1);
  });

  it('ignores an untrusted scrub and everything when disabled', () => {
    vi.mocked(isTrusted).mockReturnValue(false);
    renderIt();
    const label = screen.getByText('Size');
    fireEvent.pointerDown(label, { clientX: 100, pointerId: 1 });
    fireEvent.pointerMove(label, { clientX: 120, pointerId: 1 });
    expect(onCommit).not.toHaveBeenCalled();
  });

  it('is read-only when disabled and marks edited values', () => {
    renderIt({ disabled: true, edited: true });
    expect(input().disabled).toBe(true);
    expect(input().getAttribute('data-edited')).toBe('true');
    fireEvent.keyDown(input(), { key: 'ArrowUp' });
    expect(onCommit).not.toHaveBeenCalled();
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npx vitest run src/ui/ValueField.test.tsx`
Expected: FAIL with "Failed to resolve import "./ValueField"".

- [ ] **Step 3: Write minimal implementation**

```tsx
// src/ui/ValueField.tsx
import { useRef, useState, type KeyboardEvent } from 'react';
import { nudgeValue } from '../lib/edit-values';
import { isTrusted } from '../lib/trust';

export interface ValueFieldProps {
  label: string;
  display: string;
  number: number;
  step: number;
  edited: boolean;
  disabled: boolean;
  autoFocus?: boolean;
  parse: (typed: string) => string | null;
  toValue: (n: number) => string | null;
  onCommit: (cssValue: string) => void;
}

export function ValueField({
  label,
  display,
  number,
  step,
  edited,
  disabled,
  autoFocus,
  parse,
  toValue,
  onCommit,
}: ValueFieldProps) {
  const [draft, setDraft] = useState<string | null>(null);
  // Mirrors draft synchronously so blur right after Escape sees the cleared value.
  const liveDraft = useRef<string | null>(null);
  const scrub = useRef<{ x: number; start: number } | null>(null);

  const commit = (value: string | null) => {
    if (value !== null && !disabled) onCommit(value);
  };
  const commitDraft = () => {
    const typed = liveDraft.current;
    liveDraft.current = null;
    setDraft(null);
    if (typed !== null) commit(parse(typed));
  };

  const onKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      commitDraft();
    } else if (e.key === 'Escape') {
      e.preventDefault();
      liveDraft.current = null;
      setDraft(null);
      e.currentTarget.blur();
    } else if (e.key === 'ArrowUp' || e.key === 'ArrowDown') {
      e.preventDefault();
      liveDraft.current = null;
      setDraft(null);
      commit(toValue(nudgeValue(number, e.key === 'ArrowUp' ? 1 : -1, e.shiftKey, step)));
    }
  };

  return (
    <label className="flex h-[30px] min-w-0 flex-1 items-center gap-1.5 rounded-md border border-neutral-200 bg-white px-2 focus-within:outline focus-within:outline-2 focus-within:outline-sky-500 dark:border-neutral-700 dark:bg-neutral-950">
      <span
        className="flex-none cursor-ew-resize select-none text-[10px] text-neutral-500"
        onPointerDown={(e) => {
          if (disabled || !isTrusted(e.nativeEvent)) return;
          e.preventDefault();
          e.currentTarget.setPointerCapture?.(e.pointerId);
          scrub.current = { x: e.clientX, start: number };
        }}
        onPointerMove={(e) => {
          const s = scrub.current;
          if (!s || !isTrusted(e.nativeEvent)) return;
          commit(toValue(Math.round((s.start + Math.round(e.clientX - s.x) * step) * 1000) / 1000));
        }}
        onPointerUp={() => {
          scrub.current = null;
        }}
        onPointerCancel={() => {
          scrub.current = null;
        }}
      >
        {label}
      </span>
      <input
        aria-label={label}
        inputMode="decimal"
        autoFocus={autoFocus}
        disabled={disabled}
        data-edited={edited ? 'true' : 'false'}
        value={draft ?? display}
        onChange={(e) => {
          liveDraft.current = e.target.value;
          setDraft(e.target.value);
        }}
        onKeyDown={onKeyDown}
        onBlur={commitDraft}
        className={`w-full min-w-0 bg-transparent font-mono text-xs outline-none disabled:opacity-60 ${edited ? 'font-semibold text-sky-600 dark:text-sky-400' : ''}`}
      />
    </label>
  );
}
```

- [ ] **Step 4: Run test to verify it passes**

Run: `npx vitest run src/ui/ValueField.test.tsx`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add src/ui/ValueField.tsx src/ui/ValueField.test.tsx
git commit -m "feat: value field with nudge and label scrub

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 9: Font picker popover (`FontPicker.tsx`)

**Files:**
- Create: `src/ui/FontPicker.tsx`
- Test: `src/ui/FontPicker.test.tsx`

**Interfaces:**
- Consumes: `searchGoogleFonts` (Task 4); `cleanFamilyName` (Task 1).
- Produces:

```ts
export type FontSourceOption = 'page' | 'google' | 'local';
export interface FontOption {
  family: string;
  source: FontSourceOption;
}
export interface FontPickerProps {
  current: string;                    // shown on the closed button
  pageFamilies: string[];
  localFamilies: string[] | null;     // null = not listed yet
  canListLocal: boolean;              // Chrome only
  disabled: boolean;
  onPreview: (option: FontOption | null) => void;
  onPick: (option: FontOption) => void;
  onListLocal: () => void;
}
```

Behavior: the button (`aria-label="Font family"`, text = `current`) opens a popover with a search input (`aria-label="Search fonts"`, focused). Groups, each filtered by the query (case-insensitive substring) and capped at 20: "On this page", "Google Fonts" (`searchGoogleFonts`), "Local" (listed local families). When the query is a clean family name that matches no option exactly, a last row "Use “<name>” as local font" offers it with source `local`. Hovering a row calls `onPreview(option)`; leaving the list calls `onPreview(null)`; clicking calls `onPick(option)` and closes. Enter picks the first row. Escape closes and calls `onPreview(null)`. "Show local fonts" shows only when `canListLocal && localFamilies === null`.

- [ ] **Step 1: Write the failing test**

```tsx
// src/ui/FontPicker.test.tsx
import { fireEvent, render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { FontPicker, type FontPickerProps } from './FontPicker';

let props: FontPickerProps;
beforeEach(() => {
  props = {
    current: 'Inter',
    pageFamilies: ['Inter', 'Lora Local'],
    localFamilies: null,
    canListLocal: true,
    disabled: false,
    onPreview: vi.fn(),
    onPick: vi.fn(),
    onListLocal: vi.fn(),
  };
});
const open = () => fireEvent.click(screen.getByLabelText('Font family'));
const search = (q: string) => fireEvent.change(screen.getByLabelText('Search fonts'), { target: { value: q } });

describe('FontPicker', () => {
  it('shows the current font and opens a grouped list', () => {
    render(<FontPicker {...props} />);
    expect(screen.getByLabelText('Font family').textContent).toContain('Inter');
    open();
    expect(screen.getByText('On this page')).toBeTruthy();
    expect(screen.getByText('Google Fonts')).toBeTruthy();
    search('space gro');
    expect(screen.getByRole('button', { name: /Space Grotesk/ })).toBeTruthy();
  });

  it('previews on hover, clears on leave and picks on click', () => {
    render(<FontPicker {...props} />);
    open();
    search('space gro');
    const row = screen.getByRole('button', { name: /Space Grotesk/ });
    fireEvent.mouseEnter(row);
    expect(props.onPreview).toHaveBeenLastCalledWith({ family: 'Space Grotesk', source: 'google' });
    fireEvent.mouseLeave(screen.getByRole('listbox'));
    expect(props.onPreview).toHaveBeenLastCalledWith(null);
    fireEvent.click(row);
    expect(props.onPick).toHaveBeenCalledWith({ family: 'Space Grotesk', source: 'google' });
    expect(screen.queryByLabelText('Search fonts')).toBeNull();
  });

  it('offers a typed local name only when it is clean and new', () => {
    render(<FontPicker {...props} />);
    open();
    search('My Studio Font');
    fireEvent.click(screen.getByRole('button', { name: 'Use “My Studio Font” as local font' }));
    expect(props.onPick).toHaveBeenCalledWith({ family: 'My Studio Font', source: 'local' });
    open();
    search('bad"name');
    expect(screen.queryByText(/as local font/)).toBeNull();
  });

  it('Enter picks the first row and Escape closes with no preview', () => {
    render(<FontPicker {...props} />);
    open();
    search('lora local');
    fireEvent.keyDown(screen.getByLabelText('Search fonts'), { key: 'Enter' });
    expect(props.onPick).toHaveBeenCalledWith({ family: 'Lora Local', source: 'page' });
    open();
    fireEvent.keyDown(screen.getByLabelText('Search fonts'), { key: 'Escape' });
    expect(props.onPreview).toHaveBeenLastCalledWith(null);
    expect(screen.queryByLabelText('Search fonts')).toBeNull();
  });

  it('lists local fonts on demand', () => {
    const { rerender } = render(<FontPicker {...props} />);
    open();
    fireEvent.click(screen.getByText('Show local fonts'));
    expect(props.onListLocal).toHaveBeenCalled();
    rerender(<FontPicker {...props} localFamilies={['Arial Narrow']} />);
    search('narrow');
    expect(screen.getByRole('button', { name: /Arial Narrow/ })).toBeTruthy();
    expect(screen.queryByText('Show local fonts')).toBeNull();
  });

  it('hides the local button without the API and is disabled when locked', () => {
    render(<FontPicker {...props} canListLocal={false} disabled />);
    expect((screen.getByLabelText('Font family') as HTMLButtonElement).disabled).toBe(true);
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npx vitest run src/ui/FontPicker.test.tsx`
Expected: FAIL with "Failed to resolve import "./FontPicker"".

- [ ] **Step 3: Write minimal implementation**

```tsx
// src/ui/FontPicker.tsx
import { useState } from 'react';
import { cleanFamilyName } from '../lib/edit-values';
import { searchGoogleFonts } from '../lib/google-fonts';

export type FontSourceOption = 'page' | 'google' | 'local';

export interface FontOption {
  family: string;
  source: FontSourceOption;
}

export interface FontPickerProps {
  current: string;
  pageFamilies: string[];
  localFamilies: string[] | null;
  canListLocal: boolean;
  disabled: boolean;
  onPreview: (option: FontOption | null) => void;
  onPick: (option: FontOption) => void;
  onListLocal: () => void;
}

const CAP = 20;
const SOURCE_LABEL: Record<FontSourceOption, string> = { page: 'page', google: 'Google', local: 'local' };

const filter = (names: string[], q: string) =>
  names.filter((n) => n.toLowerCase().includes(q)).slice(0, CAP);

export function FontPicker({
  current,
  pageFamilies,
  localFamilies,
  canListLocal,
  disabled,
  onPreview,
  onPick,
  onListLocal,
}: FontPickerProps) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const q = query.trim().toLowerCase();

  const groups: { title: string; options: FontOption[] }[] = [
    { title: 'On this page', options: filter(pageFamilies, q).map((family) => ({ family, source: 'page' })) },
    { title: 'Google Fonts', options: searchGoogleFonts(q, CAP).map((f) => ({ family: f.family, source: 'google' })) },
    { title: 'Local', options: filter(localFamilies ?? [], q).map((family) => ({ family, source: 'local' })) },
  ];
  const all = groups.flatMap((g) => g.options);
  const typed = cleanFamilyName(query);
  const typedOption: FontOption | null =
    typed && !all.some((o) => o.family.toLowerCase() === typed.toLowerCase()) ? { family: typed, source: 'local' } : null;
  const first = all[0] ?? typedOption;

  const close = () => {
    setOpen(false);
    setQuery('');
  };
  const pick = (option: FontOption) => {
    onPick(option);
    close();
  };

  const row = (option: FontOption, text: string) => (
    <button
      key={`${option.source}:${option.family}`}
      type="button"
      aria-label={text}
      onMouseEnter={() => onPreview(option)}
      onClick={() => pick(option)}
      className="flex w-full items-center justify-between px-2.5 py-1.5 text-left text-[13px] hover:bg-sky-500/10"
    >
      <span className="truncate">{text}</span>
      <span className="ml-2 flex-none text-[10px] text-neutral-500">{SOURCE_LABEL[option.source]}</span>
    </button>
  );

  return (
    <div className="relative">
      <button
        type="button"
        aria-label="Font family"
        aria-expanded={open}
        disabled={disabled}
        onClick={() => (open ? close() : setOpen(true))}
        className="flex h-[30px] w-full items-center justify-between rounded-md border border-neutral-200 bg-white px-2 text-xs font-semibold disabled:opacity-60 dark:border-neutral-700 dark:bg-neutral-950"
      >
        <span className="truncate">{current}</span>
        <span className="text-neutral-500">▾</span>
      </button>
      {open && (
        <div className="absolute left-0 right-0 top-[34px] z-10 rounded-lg border border-neutral-300 bg-white shadow-xl dark:border-neutral-700 dark:bg-neutral-900">
          <div className="border-b border-neutral-200 p-2 dark:border-neutral-800">
            <input
              aria-label="Search fonts"
              autoFocus
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && first) {
                  e.preventDefault();
                  pick(first);
                } else if (e.key === 'Escape') {
                  e.preventDefault();
                  onPreview(null);
                  close();
                }
              }}
              className="h-[30px] w-full rounded-md border border-neutral-200 bg-white px-2 text-xs outline-none focus:outline focus:outline-2 focus:outline-sky-500 dark:border-neutral-700 dark:bg-neutral-950"
            />
          </div>
          <div role="listbox" aria-label="Fonts" onMouseLeave={() => onPreview(null)} className="max-h-64 overflow-y-auto py-1">
            {groups.map(
              (g) =>
                g.options.length > 0 && (
                  <div key={g.title}>
                    <div className="px-2.5 pb-1 pt-2 text-[10px] font-semibold text-neutral-500">{g.title}</div>
                    {g.options.map((o) => row(o, o.family))}
                  </div>
                ),
            )}
            {typedOption && row(typedOption, `Use “${typedOption.family}” as local font`)}
          </div>
          {canListLocal && localFamilies === null && (
            <div className="flex items-center justify-between border-t border-neutral-200 p-2 dark:border-neutral-800">
              <button
                type="button"
                onClick={onListLocal}
                className="h-[30px] rounded-md border border-neutral-200 px-2.5 text-[11px] font-medium dark:border-neutral-700"
              >
                Show local fonts
              </button>
              <span className="text-[10px] text-neutral-500">Chrome asks for permission</span>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
```

Each row's `aria-label` is its text, so the typed-name row's accessible name is exactly `Use “<name>” as local font` and a font row's name is the family name.

- [ ] **Step 4: Run test to verify it passes**

Run: `npx vitest run src/ui/FontPicker.test.tsx`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add src/ui/FontPicker.tsx src/ui/FontPicker.test.tsx
git commit -m "feat: font picker popover with Google, page and local fonts

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 10: Drawers (shell, typography, color)

**Files:**
- Create: `src/ui/drawers/Drawer.tsx`, `src/ui/drawers/TypographyDrawer.tsx`, `src/ui/drawers/ColorDrawer.tsx`
- Test: `src/ui/drawers/TypographyDrawer.test.tsx`, `src/ui/drawers/ColorDrawer.test.tsx`

**Interfaces:**
- Consumes: `EditStore` (Task 2); `findSameStyle`, `MatchKind` (Task 3); parsers and `fontFamilyValue`, `genericOf`, `colorValue`, `FONT_WEIGHTS` (Task 1); `findGoogleFont`, `genericForCategory` (Task 4); `googleFontStatus`, `localFontStatus`, `pageFontFamilies`, `pageFontWeights`, `hasLocalFontAccess`, `listLocalFamilies`, `FontStatus` (Task 5); `createFontAvailability` from `../../lib/font-dom`; `parseFontFamilyList` from `../../lib/typography`; `parseCssColor` from `../../lib/color`; `hasEyeDropper`, `pickWithEyeDropper` from `../../lib/pixel-pick`; `ColorPicker` (Task 7); `ValueField` (Task 8); `FontPicker`, `FontOption` (Task 9); `formatNumber` from `../../lib/units`.
- Produces:

```ts
// Drawer.tsx
export type Scope = 'this' | 'same';
export interface DrawerProps {
  title: string;
  scope: Scope;
  matchCount: number;
  locked: boolean;
  resetDisabled: boolean;
  onScope: (scope: Scope) => void;
  onReset: () => void;
  onClose: () => void;
  children: ReactNode;
}
export function Drawer(props: DrawerProps): JSX.Element;
/** Frozen target set: recomputed only when element, kind or scope change. */
export function useScopeTargets(element: Element, kind: MatchKind, scope: Scope, host: Element | null): Element[];

// TypographyDrawer.tsx
export type TypeProp = 'font-family' | 'font-size' | 'font-weight' | 'line-height' | 'letter-spacing';
export const TYPE_PROPS: readonly TypeProp[];
export interface TypographyDrawerProps {
  element: Element;
  host: Element | null;
  edits: EditStore;
  editVersion: number;
  locked: boolean;
  focus: TypeProp;
  onClose: () => void;
}

// ColorDrawer.tsx
export type EditableColorRole = 'text' | 'background' | 'border';
export interface ColorDrawerProps {
  element: Element;
  role: EditableColorRole;
  host: Element | null;
  edits: EditStore;
  editVersion: number;
  locked: boolean;
  onClose: () => void;
}
```

Drawer behavior: header shows `title` and a ✕ (`aria-label="Close drawer"`, same as Done). Bottom: "Apply to" segmented toggle with buttons "This element" and `Same style · <matchCount>` (`aria-pressed`), then Reset and Done. In `locked` mode the scope toggle and Reset are disabled. Typography drawer title "Edit typography"; color drawer titles "Edit text color", "Edit background color", "Edit border color". Typography and text color match with kind `text`; background and border with kind `box`. Border color writes `border-<side>-color` for each side whose computed width > 0 (all four when none has width). Color picker changes are batched to one `applyTo` per animation frame. Font pick status messages: Google `'blocked'` → "Font blocked by site. Showing fallback."; local `'missing'` → "Not installed. Fallback used.".

- [ ] **Step 1: Write the failing tests**

```tsx
// src/ui/drawers/TypographyDrawer.test.tsx
import { act, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('../../lib/trust', () => ({ isTrusted: vi.fn(() => true) }));
vi.mock('../../lib/font-status', async (orig) => ({
  ...(await orig<typeof import('../../lib/font-status')>()),
  googleFontStatus: vi.fn(() => Promise.resolve('blocked')),
  hasLocalFontAccess: () => false,
}));

import { createEditStore, type EditStore } from '../../lib/style-edit';
import { TypographyDrawer } from './TypographyDrawer';

let edits: EditStore;
let a: HTMLElement;
let b: HTMLElement;
let onClose: ReturnType<typeof vi.fn>;

beforeEach(() => {
  Object.defineProperty(document, 'fonts', { value: { forEach: () => {}, load: () => Promise.resolve([]) }, configurable: true });
  document.body.innerHTML =
    '<style>h1{font-family:Inter,sans-serif;font-size:40px;font-weight:700;line-height:48px}</style><h1 id="a">A</h1><h1 id="b">B</h1><p>body</p>';
  a = document.getElementById('a')!;
  b = document.getElementById('b')!;
  edits = createEditStore();
  onClose = vi.fn();
});
afterEach(() => {
  document.body.innerHTML = '';
});

const renderIt = (locked = false) =>
  render(
    <TypographyDrawer element={a} host={null} edits={edits} editVersion={edits.version()} locked={locked} focus="font-size" onClose={onClose} />,
  );

describe('TypographyDrawer', () => {
  it('edits the size of this element only by default', () => {
    renderIt();
    expect(screen.getByText('Edit typography')).toBeTruthy();
    const size = screen.getByLabelText('Size') as HTMLInputElement;
    expect(size.value).toBe('40');
    fireEvent.change(size, { target: { value: '32' } });
    fireEvent.keyDown(size, { key: 'Enter' });
    expect(a.style.getPropertyValue('font-size')).toBe('32px');
    expect(b.style.getPropertyValue('font-size')).toBe('');
  });

  it('applies to every element with the same text style as one group', () => {
    renderIt();
    fireEvent.click(screen.getByRole('button', { name: /Same style · 2/ }));
    fireEvent.keyDown(screen.getByLabelText('Size'), { key: 'ArrowUp' });
    expect(b.style.getPropertyValue('font-size')).toBe('41px');
    expect(edits.list()).toEqual([expect.objectContaining({ property: 'font-size', count: 2 })]);
  });

  it('writes weight, line-height and letter-spacing through the parsers', () => {
    renderIt();
    fireEvent.change(screen.getByLabelText('Weight'), { target: { value: '300' } });
    expect(a.style.getPropertyValue('font-weight')).toBe('300');
    const line = screen.getByLabelText('Line');
    fireEvent.change(line, { target: { value: '1.5' } });
    fireEvent.keyDown(line, { key: 'Enter' });
    expect(a.style.getPropertyValue('line-height')).toBe('1.5');
    const letter = screen.getByLabelText('Letter');
    fireEvent.change(letter, { target: { value: '0.05em' } });
    fireEvent.keyDown(letter, { key: 'Enter' });
    expect(a.style.getPropertyValue('letter-spacing')).toBe('0.05em');
    fireEvent.change(letter, { target: { value: '1px;color:red' } });
    fireEvent.keyDown(letter, { key: 'Enter' });
    expect(a.style.getPropertyValue('color')).toBe('');
  });

  it('picks a Google font and reports a blocked load', async () => {
    renderIt();
    fireEvent.click(screen.getByLabelText('Font family'));
    fireEvent.change(screen.getByLabelText('Search fonts'), { target: { value: 'Lora' } });
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: /^Lora/ }));
    });
    expect(a.style.getPropertyValue('font-family')).toBe('"Lora", serif');
    expect(await screen.findByText('Font blocked by site. Showing fallback.')).toBeTruthy();
  });

  it('previews a font on hover and restores on leave', () => {
    renderIt();
    fireEvent.click(screen.getByLabelText('Font family'));
    fireEvent.change(screen.getByLabelText('Search fonts'), { target: { value: 'Lora' } });
    fireEvent.mouseEnter(screen.getByRole('button', { name: /^Lora/ }));
    expect(a.style.getPropertyValue('font-family')).toBe('"Lora", serif');
    fireEvent.mouseLeave(screen.getByRole('listbox'));
    expect(a.style.getPropertyValue('font-family')).toBe('');
    expect(edits.isEdited(a)).toBe(false);
  });

  it('Reset clears only typography; Done closes; locked disables fields', () => {
    edits.apply(a, 'padding-top', '4px');
    edits.apply(a, 'font-size', '20px');
    const { unmount } = renderIt();
    fireEvent.click(screen.getByText('Reset'));
    expect(edits.changes(a)).toEqual({ 'padding-top': '4px' });
    fireEvent.click(screen.getByText('Done'));
    expect(onClose).toHaveBeenCalled();
    unmount();
    renderIt(true);
    expect((screen.getByLabelText('Size') as HTMLInputElement).disabled).toBe(true);
    expect((screen.getByLabelText('Weight') as HTMLSelectElement).disabled).toBe(true);
  });
});
```

```tsx
// src/ui/drawers/ColorDrawer.test.tsx
import { fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('../../lib/trust', () => ({ isTrusted: vi.fn(() => true) }));
vi.mock('../../lib/pixel-pick', () => ({ hasEyeDropper: () => false, pickWithEyeDropper: () => Promise.resolve(null) }));

import { createEditStore, type EditStore } from '../../lib/style-edit';
import { ColorDrawer } from './ColorDrawer';

let edits: EditStore;
let a: HTMLElement;
let b: HTMLElement;

beforeEach(() => {
  vi.stubGlobal('requestAnimationFrame', (cb: FrameRequestCallback) => {
    cb(0);
    return 0;
  });
  document.body.innerHTML =
    '<style>.btn{color:#ffffff;background-color:#3b82f6;border-top:2px solid #111111}</style><button id="a" class="btn">A</button><button id="b" class="btn">B</button>';
  a = document.getElementById('a')!;
  b = document.getElementById('b')!;
  edits = createEditStore();
});
afterEach(() => {
  vi.unstubAllGlobals();
  document.body.innerHTML = '';
});

const renderIt = (role: 'text' | 'background' | 'border') =>
  render(<ColorDrawer element={a} role={role} host={null} edits={edits} editVersion={0} locked={false} onClose={() => {}} />);

const type = (value: string) => {
  const field = screen.getByLabelText('Color value');
  fireEvent.change(field, { target: { value } });
  fireEvent.keyDown(field, { key: 'Enter' });
};

describe('ColorDrawer', () => {
  it('edits the text color of this element', () => {
    renderIt('text');
    expect(screen.getByText('Edit text color')).toBeTruthy();
    expect((screen.getByLabelText('Color value') as HTMLInputElement).value).toBe('#ffffff');
    type('#e11d48');
    expect(a.style.getPropertyValue('color')).toBe('rgb(225, 29, 72)');
    expect(b.style.getPropertyValue('color')).toBe('');
  });

  it('background with same style matches tag and classes', () => {
    renderIt('background');
    fireEvent.click(screen.getByRole('button', { name: /Same style · 2/ }));
    type('#000000');
    expect(b.style.getPropertyValue('background-color')).toBe('rgb(0, 0, 0)');
  });

  it('border writes only sides that have a width', () => {
    renderIt('border');
    type('#ff0000');
    expect(edits.changes(a)).toEqual({ 'border-top-color': '#ff0000' });
  });

  it('rejects junk typed into the field', () => {
    renderIt('text');
    type('red; background: url(x)');
    expect(edits.isEdited(a)).toBe(false);
  });
});
```

- [ ] **Step 2: Run tests to verify they fail**

Run: `npx vitest run src/ui/drawers`
Expected: FAIL with "Failed to resolve import "./TypographyDrawer"" / "./ColorDrawer".

- [ ] **Step 3: Write the implementation**

```tsx
// src/ui/drawers/Drawer.tsx
import { useMemo, type ReactNode } from 'react';
import { findSameStyle, type MatchKind } from '../../lib/match';

export type Scope = 'this' | 'same';

export interface DrawerProps {
  title: string;
  scope: Scope;
  matchCount: number;
  locked: boolean;
  resetDisabled: boolean;
  onScope: (scope: Scope) => void;
  onReset: () => void;
  onClose: () => void;
  children: ReactNode;
}

export function useScopeTargets(element: Element, kind: MatchKind, scope: Scope, host: Element | null): Element[] {
  return useMemo(() => {
    if (scope === 'this') return [element];
    const view = element.ownerDocument.defaultView ?? window;
    return findSameStyle(element, kind, { exclude: host, getStyle: (el) => view.getComputedStyle(el) });
  }, [element, kind, scope, host]);
}

const segment = (on: boolean) =>
  `flex-1 px-2 py-1.5 text-[11px] font-medium disabled:opacity-50 ${on ? 'bg-neutral-900 text-white dark:bg-neutral-100 dark:text-neutral-900' : 'text-neutral-600 dark:text-neutral-300'}`;
const footerButton =
  'h-9 flex-1 rounded-md border border-neutral-300 bg-white font-medium disabled:opacity-40 dark:border-neutral-700 dark:bg-neutral-950';

export function Drawer({ title, scope, matchCount, locked, resetDisabled, onScope, onReset, onClose, children }: DrawerProps) {
  return (
    <div className="flex flex-col rounded-xl border border-neutral-200 bg-white font-sans text-xs text-neutral-900 shadow-2xl dark:border-neutral-800 dark:bg-neutral-900 dark:text-neutral-100">
      <header className="flex items-center justify-between border-b border-neutral-200 px-3 py-2 dark:border-neutral-800">
        <span className="text-[13px] font-semibold">{title}</span>
        <button type="button" aria-label="Close drawer" onClick={onClose} className="h-7 w-7 rounded-md text-neutral-500 hover:bg-neutral-100 dark:hover:bg-neutral-800">
          ✕
        </button>
      </header>
      <div className="flex flex-col gap-3 p-3">{children}</div>
      <div className="flex flex-col gap-2 border-t border-neutral-200 p-3 dark:border-neutral-800">
        <div className="text-[11px] font-semibold text-neutral-500">Apply to</div>
        <div className="flex overflow-hidden rounded-md border border-neutral-200 dark:border-neutral-700" role="group" aria-label="Apply to">
          <button type="button" aria-pressed={scope === 'this'} disabled={locked} onClick={() => onScope('this')} className={segment(scope === 'this')}>
            This element
          </button>
          <button type="button" aria-pressed={scope === 'same'} disabled={locked} onClick={() => onScope('same')} className={segment(scope === 'same')}>
            {`Same style · ${matchCount}`}
          </button>
        </div>
        <div className="flex gap-2">
          <button type="button" disabled={locked || resetDisabled} onClick={onReset} className={footerButton}>
            Reset
          </button>
          <button type="button" onClick={onClose} className="h-9 flex-1 rounded-md bg-neutral-900 font-medium text-white dark:bg-neutral-100 dark:text-neutral-900">
            Done
          </button>
        </div>
      </div>
    </div>
  );
}
```

The `matchCount` must reflect the "same" set even while scope is "this": each drawer computes `useScopeTargets(element, kind, 'same', host).length` for the label and uses the scope's own set for writes. To keep that cheap, compute the "same" set once and pick: `const same = useScopeTargets(element, kind, 'same', host); const targets = scope === 'this' ? [element] : same;`.

```tsx
// src/ui/drawers/TypographyDrawer.tsx
import { useEffect, useMemo, useRef, useState } from 'react';
import {
  cleanFamilyName,
  FONT_WEIGHTS,
  fontFamilyValue,
  genericOf,
  parseFontSize,
  parseLetterSpacing,
  parseLineHeight,
} from '../../lib/edit-values';
import { createFontAvailability } from '../../lib/font-dom';
import {
  googleFontStatus,
  hasLocalFontAccess,
  listLocalFamilies,
  localFontStatus,
  pageFontFamilies,
  pageFontWeights,
} from '../../lib/font-status';
import { findGoogleFont, genericForCategory } from '../../lib/google-fonts';
import type { EditStore } from '../../lib/style-edit';
import { parseFontFamilyList } from '../../lib/typography';
import { readRootFontSize, formatNumber } from '../../lib/units';
import { FontPicker, type FontOption } from '../FontPicker';
import { ValueField } from '../ValueField';
import { Drawer, useScopeTargets, type Scope } from './Drawer';

export type TypeProp = 'font-family' | 'font-size' | 'font-weight' | 'line-height' | 'letter-spacing';
export const TYPE_PROPS: readonly TypeProp[] = ['font-family', 'font-size', 'font-weight', 'line-height', 'letter-spacing'];

export interface TypographyDrawerProps {
  element: Element;
  host: Element | null;
  edits: EditStore;
  editVersion: number;
  locked: boolean;
  focus: TypeProp;
  onClose: () => void;
}

const MESSAGE = {
  blocked: 'Font blocked by site. Showing fallback.',
  missing: 'Not installed. Fallback used.',
} as const;

export function TypographyDrawer({ element, host, edits, editVersion, locked, focus, onClose }: TypographyDrawerProps) {
  const [scope, setScope] = useState<Scope>('this');
  const [message, setMessage] = useState<string | null>(null);
  const [localFamilies, setLocalFamilies] = useState<string[] | null>(null);
  const beforePreview = useRef<string | null | undefined>(undefined);
  const same = useScopeTargets(element, 'text', 'same', host);
  const targets = scope === 'this' ? [element] : same;
  const doc = element.ownerDocument;
  const rootFontSize = readRootFontSize(doc);

  // editVersion: re-read computed values after every edit.
  const style = useMemo(
    () => (doc.defaultView ?? window).getComputedStyle(element),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [element, editVersion],
  );
  const families = parseFontFamilyList(style.getPropertyValue('font-family'));
  const family = families[0] ?? 'browser default';
  const size = parseFloat(style.getPropertyValue('font-size')) || 16;
  const weight = parseInt(style.getPropertyValue('font-weight'), 10) || 400;
  const lineRaw = style.getPropertyValue('line-height');
  const line = parseFloat(lineRaw);
  const letterRaw = style.getPropertyValue('letter-spacing');
  const letter = parseFloat(letterRaw) || 0;
  const google = findGoogleFont(family);
  const realWeights = google ? google.weights : pageFontWeights(doc, family);

  useEffect(() => setMessage(null), [element]);

  const write = (property: TypeProp, value: string | null) => {
    if (value !== null && !locked) edits.applyTo(targets, property, value);
  };
  const edited = (p: TypeProp) => edits.isEdited(element, p);

  const valueFor = (option: FontOption): string | null => {
    const g = option.source === 'google' ? findGoogleFont(option.family) : null;
    return fontFamilyValue(option.family, g ? genericForCategory(g.category) : genericOf(families));
  };

  const onPreview = (option: FontOption | null) => {
    if (locked) return;
    if (option) {
      if (beforePreview.current === undefined) beforePreview.current = edits.changes(element)['font-family'] ?? null;
      write('font-family', valueFor(option));
      return;
    }
    const before = beforePreview.current;
    beforePreview.current = undefined;
    if (before === undefined) return;
    if (before === null) edits.resetProps(element, ['font-family']);
    else write('font-family', before);
  };

  const onPick = async (option: FontOption) => {
    beforePreview.current = undefined;
    const name = cleanFamilyName(option.family);
    write('font-family', valueFor(option));
    setMessage(null);
    if (!name) return;
    const status =
      option.source === 'google'
        ? await googleFontStatus(doc, findGoogleFont(name)?.family ?? name)
        : option.source === 'local'
          ? localFontStatus(name, createFontAvailability(doc))
          : 'ok';
    if (status !== 'ok') setMessage(MESSAGE[status]);
  };

  return (
    <Drawer
      title="Edit typography"
      scope={scope}
      matchCount={same.length}
      locked={locked}
      resetDisabled={!TYPE_PROPS.some(edited)}
      onScope={setScope}
      onReset={() => edits.resetProps(element, TYPE_PROPS)}
      onClose={onClose}
    >
      <FontPicker
        current={family}
        pageFamilies={pageFontFamilies(doc)}
        localFamilies={localFamilies}
        canListLocal={hasLocalFontAccess()}
        disabled={locked}
        onPreview={onPreview}
        onPick={(o) => void onPick(o)}
        onListLocal={() => void listLocalFamilies().then(setLocalFamilies)}
      />
      {message && (
        <p className="rounded-md border border-orange-200 bg-orange-50 px-2.5 py-2 text-[11px] text-orange-800 dark:border-orange-900 dark:bg-orange-950 dark:text-orange-200">
          {message}
        </p>
      )}
      <div className="grid grid-cols-2 gap-1.5">
        <ValueField
          label="Size"
          display={formatNumber(size)}
          number={size}
          step={1}
          edited={edited('font-size')}
          disabled={locked}
          autoFocus={focus === 'font-size'}
          parse={(t) => {
            const px = parseFontSize(t, rootFontSize);
            return px === null ? null : `${px}px`;
          }}
          toValue={(n) => {
            const px = parseFontSize(String(n), rootFontSize);
            return px === null ? null : `${px}px`;
          }}
          onCommit={(v) => write('font-size', v)}
        />
        <label className="flex h-[30px] min-w-0 items-center gap-1.5 rounded-md border border-neutral-200 bg-white px-2 dark:border-neutral-700 dark:bg-neutral-950">
          <span className="flex-none text-[10px] text-neutral-500">Weight</span>
          <select
            aria-label="Weight"
            value={String(weight)}
            disabled={locked}
            autoFocus={focus === 'font-weight'}
            onChange={(e) => write('font-weight', FONT_WEIGHTS.includes(Number(e.target.value)) ? e.target.value : null)}
            className={`w-full min-w-0 bg-transparent font-mono text-xs outline-none ${edited('font-weight') ? 'font-semibold text-sky-600 dark:text-sky-400' : ''}`}
          >
            {FONT_WEIGHTS.map((w) => (
              <option key={w} value={String(w)}>
                {realWeights.includes(w) ? `${w} ●` : String(w)}
              </option>
            ))}
          </select>
        </label>
        <ValueField
          label="Line"
          display={lineRaw === 'normal' || !Number.isFinite(line) ? 'normal' : formatNumber(line)}
          number={Number.isFinite(line) ? line : Math.round(size * 1.2)}
          step={1}
          edited={edited('line-height')}
          disabled={locked}
          autoFocus={focus === 'line-height'}
          parse={(t) => parseLineHeight(t, rootFontSize)}
          toValue={(n) => parseLineHeight(`${n}px`, rootFontSize)}
          onCommit={(v) => write('line-height', v)}
        />
        <ValueField
          label="Letter"
          display={letterRaw === 'normal' ? '0' : formatNumber(letter)}
          number={letter}
          step={0.1}
          edited={edited('letter-spacing')}
          disabled={locked}
          autoFocus={focus === 'letter-spacing'}
          parse={parseLetterSpacing}
          toValue={(n) => parseLetterSpacing(`${n}px`)}
          onCommit={(v) => write('letter-spacing', v)}
        />
      </div>
      <p className="text-[11px] text-neutral-500">Drag a label to scrub. ↑/↓ ±1, Shift ±10. ● = weight the font has.</p>
    </Drawer>
  );
}
```

```tsx
// src/ui/drawers/ColorDrawer.tsx
import { useEffect, useMemo, useRef, useState } from 'react';
import { parseCssColor } from '../../lib/color';
import { colorValue } from '../../lib/edit-values';
import { hasEyeDropper, pickWithEyeDropper } from '../../lib/pixel-pick';
import type { EditStore } from '../../lib/style-edit';
import type { RGBA } from '../../lib/types';
import { ColorPicker } from '../ColorPicker';
import { Drawer, useScopeTargets, type Scope } from './Drawer';

export type EditableColorRole = 'text' | 'background' | 'border';

export interface ColorDrawerProps {
  element: Element;
  role: EditableColorRole;
  host: Element | null;
  edits: EditStore;
  editVersion: number;
  locked: boolean;
  onClose: () => void;
}

const TITLE: Record<EditableColorRole, string> = {
  text: 'Edit text color',
  background: 'Edit background color',
  border: 'Edit border color',
};
const SIDES = ['top', 'right', 'bottom', 'left'] as const;
const BLACK: RGBA = { r: 0, g: 0, b: 0, a: 1 };

function propertiesFor(role: EditableColorRole, style: CSSStyleDeclaration): string[] {
  if (role === 'text') return ['color'];
  if (role === 'background') return ['background-color'];
  const withWidth = SIDES.filter((s) => (parseFloat(style.getPropertyValue(`border-${s}-width`)) || 0) > 0);
  return (withWidth.length > 0 ? withWidth : SIDES).map((s) => `border-${s}-color`);
}

export function ColorDrawer({ element, role, host, edits, editVersion, locked, onClose }: ColorDrawerProps) {
  const [scope, setScope] = useState<Scope>('this');
  const same = useScopeTargets(element, role === 'text' ? 'text' : 'box', 'same', host);
  const targets = scope === 'this' ? [element] : same;
  const pending = useRef<RGBA | null>(null);
  const frame = useRef(0);

  const style = useMemo(
    () => (element.ownerDocument.defaultView ?? window).getComputedStyle(element),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [element, editVersion],
  );
  const properties = propertiesFor(role, style);
  const value = parseCssColor(style.getPropertyValue(properties[0] ?? 'color') || 'transparent') ?? BLACK;
  const swatches = ['color', 'background-color', 'border-top-color']
    .map((p) => parseCssColor(style.getPropertyValue(p) || 'transparent'))
    .filter((c): c is RGBA => c !== null && c.a > 0);

  useEffect(() => () => cancelAnimationFrame(frame.current), []);

  const onChange = (c: RGBA) => {
    if (locked) return;
    pending.current = c;
    cancelAnimationFrame(frame.current);
    frame.current = requestAnimationFrame(() => {
      const next = pending.current;
      pending.current = null;
      if (!next) return;
      for (const p of properties) edits.applyTo(targets, p, colorValue(next));
    });
  };

  return (
    <Drawer
      title={TITLE[role]}
      scope={scope}
      matchCount={same.length}
      locked={locked}
      resetDisabled={!properties.some((p) => edits.isEdited(element, p))}
      onScope={setScope}
      onReset={() => edits.resetProps(element, properties)}
      onClose={onClose}
    >
      <ColorPicker
        value={value}
        swatches={swatches}
        disabled={locked}
        onChange={onChange}
        onEyedropper={hasEyeDropper() ? pickWithEyeDropper : undefined}
      />
    </Drawer>
  );
}
```

- [ ] **Step 4: Run tests to verify they pass**

Run: `npx vitest run src/ui/drawers` then `npm run compile`
Expected: PASS; no type errors. happy-dom computes styles from the `<style>` tag in the test body; if a computed value in an assertion differs only in format (for example `rgb(225, 29, 72)` vs `#e11d48`), assert on the inline value the store wrote (`edits.changes(a)`) instead, which is the contract.

- [ ] **Step 5: Commit**

```bash
git add src/ui/drawers
git commit -m "feat: typography and color edit drawers with same-style scope

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 11: Read-only rows with ✎, edits list and panel footer

**Files:**
- Modify: `src/ui/sections/TypographySection.tsx`, `src/ui/sections/ColorSection.tsx`, `src/ui/sections/LayoutSection.tsx`, `src/ui/SpacingField.tsx`
- Create: `src/ui/EditsList.tsx`, `src/ui/PanelFooter.tsx`
- Test: `src/ui/sections/TypographySection.test.tsx`, `src/ui/sections/ColorSection.test.tsx` (new), `src/ui/sections/LayoutSection.test.tsx`, `src/ui/PanelFooter.test.tsx` (new)

**Interfaces:**
- Consumes: `TypeProp` (Task 10), `EditableColorRole` (Task 10), `EditStore`/`EditSummary` (Task 2), `buildCss`, `SPACING_PROPS` from `../lib/style-edit`, `elementLabel` from `../lib/element-tree`, `copyText`.
- Produces:
  - `TypographySection` new optional props: `onEdit?: (focus: TypeProp) => void; locked?: boolean; isEdited?: (p: TypeProp) => boolean`. When `onEdit` is given, the Font, Size, Weight, Line height and Letter spacing rows get a ✎ button with `aria-label` `Edit font`, `Edit size`, `Edit weight`, `Edit line height`, `Edit letter spacing` (disabled when `locked`), and edited rows get `data-edited="true"`.
  - `ColorSection` new optional props: `onEdit?: (role: EditableColorRole) => void; locked?: boolean; editedRoles?: ReadonlySet<ColorRole>`. Rows with role `text`, `background` or `border` get a ✎ button `aria-label="Edit <role> color"`.
  - `SpacingField` and `LayoutSection` gain `disabled?: boolean` (passed to the input). `LayoutSection` keeps the CSS preview and a "Reset" button that now resets **spacing properties only** (`edits.resetProps(element, SPACING_PROPS)`); its "Reset all" and "Copy CSS" buttons move to `PanelFooter`.
  - `EditsList({ edits, locked }: { edits: EditStore; locked: boolean })` — a toggle button `Edits · <n>` (n = `edits.list().length`) that shows rows `"<property> <value> · <target>"` where target is the element label for one element or `"<n> elements"`, each with a `↺` button `aria-label="Reset <property> <value>"` calling `edits.resetEdit(id)`.
  - `PanelFooter({ edits, selected, locked }: { edits: EditStore; selected: Element | null; locked: boolean })` — `EditsList`, "Reset all" (disabled when no edits or locked), "Copy CSS" (copies `buildCss(edits.changes(selected), computed)`; disabled when the selected element has no edits).

- [ ] **Step 1: Write the failing tests**

Append to `src/ui/sections/TypographySection.test.tsx`:

```tsx
import { fireEvent } from '@testing-library/react';
import { vi } from 'vitest';

describe('TypographySection edit buttons', () => {
  it('opens the drawer at the clicked field and marks edited rows', () => {
    const onEdit = vi.fn();
    render(<TypographySection typography={info} rootFontSize={16} onEdit={onEdit} isEdited={(p) => p === 'font-size'} />);
    fireEvent.click(screen.getByLabelText('Edit line height'));
    expect(onEdit).toHaveBeenCalledWith('line-height');
    fireEvent.click(screen.getByLabelText('Edit font'));
    expect(onEdit).toHaveBeenLastCalledWith('font-family');
    expect(screen.getByLabelText('Edit size').closest('[data-edited]')?.getAttribute('data-edited')).toBe('true');
  });
  it('disables pencils when locked and hides them without onEdit', () => {
    const { unmount } = render(<TypographySection typography={info} rootFontSize={16} onEdit={() => {}} locked />);
    expect((screen.getByLabelText('Edit size') as HTMLButtonElement).disabled).toBe(true);
    unmount();
    render(<TypographySection typography={info} rootFontSize={16} />);
    expect(screen.queryByLabelText('Edit size')).toBeNull();
  });
});
```

(Merge the new imports into the file's existing import lines.)

Create `src/ui/sections/ColorSection.test.tsx`:

```tsx
import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { formatColor } from '../../lib/color';
import type { ColorEntry, ColorRole } from '../../lib/types';
import { ColorSection } from './ColorSection';

const entry = (role: ColorRole, property: string): ColorEntry => {
  const rgba = { r: 10, g: 20, b: 30, a: 1 };
  return { role, property, rgba, formats: formatColor(rgba), variable: null };
};
const colors = [entry('text', 'color'), entry('background', 'background-color'), entry('shadow', 'box-shadow')];

describe('ColorSection edit buttons', () => {
  it('shows pencils for text, background and border only', () => {
    const onEdit = vi.fn();
    render(<ColorSection colors={colors} onEdit={onEdit} editedRoles={new Set(['text'])} />);
    fireEvent.click(screen.getByLabelText('Edit background color'));
    expect(onEdit).toHaveBeenCalledWith('background');
    expect(screen.queryByLabelText('Edit shadow color')).toBeNull();
    expect(screen.getByLabelText('Edit text color').closest('[data-edited]')?.getAttribute('data-edited')).toBe('true');
  });
  it('disables pencils when locked', () => {
    render(<ColorSection colors={colors} onEdit={() => {}} locked />);
    expect((screen.getByLabelText('Edit text color') as HTMLButtonElement).disabled).toBe(true);
  });
});
```

In `src/ui/sections/LayoutSection.test.tsx`, replace the last two tests (`'Reset, Reset all and Copy CSS'` and `'disables Reset, Reset all and Copy CSS with no edits'`) with:

```tsx
  it('Reset clears spacing only and shows the CSS preview', () => {
    edits.apply(el, 'padding-left', '32px');
    edits.apply(el, 'padding-right', '32px');
    edits.apply(el, 'font-size', '20px');
    renderIt();
    expect(screen.getByText('edited')).toBeTruthy();
    expect(screen.getByText('padding: 12px 32px;')).toBeTruthy();
    fireEvent.click(screen.getByText('Reset'));
    expect(el.style.getPropertyValue('padding-left')).toBe('24px');
    expect(edits.changes(el)).toEqual({ 'font-size': '20px' });
  });

  it('disables Reset with no spacing edits and fields when disabled', () => {
    edits.apply(el, 'font-size', '20px');
    render(<LayoutSection element={el} box={box()} layout={flex} rootFontSize={16} gaps={[]} edits={edits} disabled />);
    expect((screen.getByText('Reset') as HTMLButtonElement).disabled).toBe(true);
    expect((screen.getByLabelText('margin top') as HTMLInputElement).disabled).toBe(true);
    expect(screen.queryByText('Reset all')).toBeNull();
    expect(screen.queryByText('Copy CSS')).toBeNull();
  });
```

Create `src/ui/PanelFooter.test.tsx`:

```tsx
import { fireEvent, render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('../lib/clipboard', () => ({ copyText: vi.fn(() => Promise.resolve(true)) }));

import { copyText } from '../lib/clipboard';
import { createEditStore, type EditStore } from '../lib/style-edit';
import { PanelFooter } from './PanelFooter';

let edits: EditStore;
let a: HTMLElement;
let b: HTMLElement;

beforeEach(() => {
  document.body.innerHTML = '<h1 id="a" class="title">A</h1><h1 id="b">B</h1>';
  a = document.getElementById('a')!;
  b = document.getElementById('b')!;
  edits = createEditStore();
  vi.mocked(copyText).mockClear();
});

describe('PanelFooter', () => {
  it('lists edits and resets one', () => {
    edits.applyTo([a, b], 'font-size', '18px');
    edits.apply(a, 'color', '#ff0000');
    render(<PanelFooter edits={edits} selected={a} locked={false} />);
    fireEvent.click(screen.getByText('Edits · 2'));
    expect(screen.getByText('font-size 18px · 2 elements')).toBeTruthy();
    expect(screen.getByText('color #ff0000 · h1.title')).toBeTruthy();
    fireEvent.click(screen.getByLabelText('Reset font-size 18px'));
    expect(b.style.getPropertyValue('font-size')).toBe('');
  });

  it('Copy CSS copies the selected element changes; Reset all clears', () => {
    edits.apply(a, 'font-size', '18px');
    render(<PanelFooter edits={edits} selected={a} locked={false} />);
    fireEvent.click(screen.getByText('Copy CSS'));
    expect(copyText).toHaveBeenCalledWith('font-size: 18px;');
    fireEvent.click(screen.getByText('Reset all'));
    expect(edits.list()).toEqual([]);
  });

  it('disables buttons with nothing to do or when locked', () => {
    const { unmount } = render(<PanelFooter edits={edits} selected={null} locked={false} />);
    expect((screen.getByText('Reset all') as HTMLButtonElement).disabled).toBe(true);
    expect((screen.getByText('Copy CSS') as HTMLButtonElement).disabled).toBe(true);
    unmount();
    edits.apply(a, 'font-size', '18px');
    render(<PanelFooter edits={edits} selected={a} locked />);
    expect((screen.getByText('Reset all') as HTMLButtonElement).disabled).toBe(true);
  });
});
```

Note: `PanelFooter` reads the store during render. In the tests the store changes before render or through the component's own clicks; in the app, `App` re-renders on every store change through `useSyncExternalStore`. To make the component re-render on its own clicks, `PanelFooter` and `EditsList` subscribe with `useSyncExternalStore(edits.subscribe, edits.version)`.

- [ ] **Step 2: Run tests to verify they fail**

Run: `npx vitest run src/ui/sections src/ui/PanelFooter.test.tsx`
Expected: FAIL (missing pencils, missing `PanelFooter`, Layout still shows "Reset all").

- [ ] **Step 3: Write the implementation**

`src/ui/sections/TypographySection.tsx` — change `Row` and the component signature:

```tsx
import type { TypeProp } from '../drawers/TypographyDrawer';

function Row({
  label,
  children,
  edit,
}: {
  label: string;
  children: ReactNode;
  edit?: { prop: TypeProp; name: string; onEdit?: (p: TypeProp) => void; locked?: boolean; edited?: boolean };
}) {
  return (
    <>
      <dt className="text-neutral-500">{label}</dt>
      <dd
        data-edited={edit?.edited ? 'true' : undefined}
        className={`flex flex-wrap items-center gap-1 ${edit?.edited ? 'text-sky-600 dark:text-sky-400' : ''}`}
      >
        {children}
        {edit?.onEdit && (
          <button
            type="button"
            aria-label={`Edit ${edit.name}`}
            disabled={edit.locked}
            onClick={() => edit.onEdit?.(edit.prop)}
            className="ml-auto rounded px-1 text-neutral-400 hover:bg-neutral-100 hover:text-neutral-700 disabled:opacity-40 dark:hover:bg-neutral-800 dark:hover:text-neutral-200"
          >
            ✎
          </button>
        )}
      </dd>
    </>
  );
}

export interface TypographySectionProps {
  typography: TypographyInfo | null;
  rootFontSize: number;
  onEdit?: (focus: TypeProp) => void;
  locked?: boolean;
  isEdited?: (p: TypeProp) => boolean;
}

export function TypographySection({ typography: t, rootFontSize, onEdit, locked, isEdited }: TypographySectionProps) {
  const edit = (prop: TypeProp, name: string) => ({ prop, name, onEdit, locked, edited: isEdited?.(prop) ?? false });
```

Then pass `edit={edit('font-family', 'font')}` to the Font row, `edit={edit('font-size', 'size')}` to Size, `edit={edit('font-weight', 'weight')}` to Weight, `edit={edit('line-height', 'line height')}` to Line height and `edit={edit('letter-spacing', 'letter spacing')}` to Letter spacing. Other rows stay as they are.

`src/ui/sections/ColorSection.tsx` — replace the component:

```tsx
import type { EditableColorRole } from '../drawers/ColorDrawer';

const EDITABLE: ReadonlySet<ColorRole> = new Set(['text', 'background', 'border']);

export interface ColorSectionProps {
  colors: ColorEntry[];
  onEdit?: (role: EditableColorRole) => void;
  locked?: boolean;
  editedRoles?: ReadonlySet<ColorRole>;
}

export function ColorSection({ colors, onEdit, locked, editedRoles }: ColorSectionProps) {
  return (
    <Section title="Colors">
      {colors.length === 0 ? (
        <p className="text-neutral-500">No visible colors on this element.</p>
      ) : (
        <ul className="space-y-3">
          {colors.map((c) => {
            const edited = editedRoles?.has(c.role) ?? false;
            return (
              <li key={`${c.role}:${c.property}:${c.formats.hex}`} data-edited={edited ? 'true' : undefined}>
                <div className="flex items-center gap-2">
                  <Swatch rgba={c.rgba} />
                  <span className={`font-medium ${edited ? 'text-sky-600 dark:text-sky-400' : ''}`}>{ROLE_LABEL[c.role]}</span>
                  <span className="truncate text-neutral-500">{c.property}</span>
                  {onEdit && EDITABLE.has(c.role) && (
                    <button
                      type="button"
                      aria-label={`Edit ${c.role} color`}
                      disabled={locked}
                      onClick={() => onEdit(c.role as EditableColorRole)}
                      className="ml-auto rounded px-1 text-neutral-400 hover:bg-neutral-100 hover:text-neutral-700 disabled:opacity-40 dark:hover:bg-neutral-800 dark:hover:text-neutral-200"
                    >
                      ✎
                    </button>
                  )}
                </div>
                {c.variable && (
                  <div className="mt-1 flex items-center gap-2">
                    <span className="w-[44px] text-neutral-500">Var</span>
                    <CopyValue value={`var(${c.variable})`} />
                  </div>
                )}
                <FormatList formats={c.formats} />
              </li>
            );
          })}
        </ul>
      )}
    </Section>
  );
}
```

Two border rows with the same role both get a pencil; both open the same border drawer. Keep it.

`src/ui/SpacingField.tsx` — add `disabled?: boolean` to `SpacingFieldProps`, destructure it, and pass `disabled={disabled}` to the `<input>` (add `disabled:opacity-60` to its class list).

`src/ui/sections/LayoutSection.tsx`:
1. Add `disabled?: boolean` to `LayoutSectionProps` and destructure it; pass `disabled={disabled}` to every `SpacingField` in `field(...)`; give the each-side toggle `disabled={differ || disabled}`.
2. Import `SPACING_PROPS` from `../../lib/style-edit`.
3. Replace the `css` line with spacing-only changes:

```tsx
  const spacingChanges = Object.fromEntries(
    Object.entries(edits.changes(element)).filter(([p]) => (SPACING_PROPS as readonly string[]).includes(p)),
  );
  const css = buildCss(spacingChanges, (p) => view.getComputedStyle(element).getPropertyValue(p));
  const spacingEdited = SPACING_PROPS.some((p) => edits.isEdited(element, p));
```

4. Replace the final button row (`<div className="flex gap-2">…</div>` with Reset, Reset all and Copy CSS) with:

```tsx
      <div className="flex gap-2">
        <button
          type="button"
          className={footerButton}
          disabled={disabled || !spacingEdited}
          onClick={() => edits.resetProps(element, SPACING_PROPS)}
        >
          Reset
        </button>
      </div>
```

5. Remove the now-unused `copyText` import only if nothing else in the file uses it (the sibling cards still use it, so keep it).

Create `src/ui/EditsList.tsx`:

```tsx
import { useState, useSyncExternalStore } from 'react';
import { elementLabel } from '../lib/element-tree';
import type { EditStore } from '../lib/style-edit';

export function EditsList({ edits, locked }: { edits: EditStore; locked: boolean }) {
  useSyncExternalStore(edits.subscribe, edits.version);
  const [open, setOpen] = useState(false);
  const items = edits.list();

  return (
    <div className="relative flex-1">
      <button
        type="button"
        aria-expanded={open}
        onClick={() => setOpen((v) => !v)}
        className="h-9 w-full rounded-md border border-neutral-300 bg-white font-medium dark:border-neutral-700 dark:bg-neutral-950"
      >
        {`Edits · ${items.length}`}
      </button>
      {open && (
        <ul className="absolute bottom-[42px] left-0 z-10 max-h-60 w-[280px] overflow-y-auto rounded-lg border border-neutral-300 bg-white py-1 shadow-xl dark:border-neutral-700 dark:bg-neutral-900">
          {items.length === 0 && <li className="px-2.5 py-1.5 text-neutral-500">No edits yet.</li>}
          {items.map((s) => {
            const target = s.count === 1 ? elementLabel(s.element) : `${s.count} elements`;
            return (
              <li key={s.id} className="flex items-center justify-between gap-2 px-2.5 py-1.5">
                <span className="truncate font-mono text-[11px]">{`${s.property} ${s.value} · ${target}`}</span>
                <button
                  type="button"
                  aria-label={`Reset ${s.property} ${s.value}`}
                  disabled={locked}
                  onClick={() => edits.resetEdit(s.id)}
                  className="rounded px-1 text-neutral-500 hover:bg-neutral-100 disabled:opacity-40 dark:hover:bg-neutral-800"
                >
                  ↺
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
```

Check `elementLabel` output for `<h1 class="title">`: the test expects `h1.title`. If `elementLabel` formats differently, change the test's expected text to its actual output (it is the Phase 1 label used everywhere in the panel).

Create `src/ui/PanelFooter.tsx`:

```tsx
import { useSyncExternalStore } from 'react';
import { copyText } from '../lib/clipboard';
import { buildCss, type EditStore } from '../lib/style-edit';
import { EditsList } from './EditsList';

const footerButton =
  'h-9 flex-1 rounded-md border border-neutral-300 bg-white font-medium disabled:opacity-40 dark:border-neutral-700 dark:bg-neutral-950';

export function PanelFooter({ edits, selected, locked }: { edits: EditStore; selected: Element | null; locked: boolean }) {
  useSyncExternalStore(edits.subscribe, edits.version);
  const changes = selected ? edits.changes(selected) : {};
  const css = selected
    ? buildCss(changes, (p) => (selected.ownerDocument.defaultView ?? window).getComputedStyle(selected).getPropertyValue(p))
    : '';

  return (
    <div className="flex gap-2 border-t border-neutral-200 px-3 py-2.5 dark:border-neutral-800">
      <EditsList edits={edits} locked={locked} />
      <button type="button" className={footerButton} disabled={locked || edits.list().length === 0} onClick={() => edits.resetAll()}>
        Reset all
      </button>
      <button
        type="button"
        disabled={!css}
        onClick={() => void copyText(css)}
        className="h-9 flex-[1.2] rounded-md bg-neutral-900 font-medium text-white disabled:opacity-40 dark:bg-neutral-100 dark:text-neutral-900"
      >
        Copy CSS
      </button>
    </div>
  );
}
```

- [ ] **Step 4: Run tests to verify they pass**

Run: `npx vitest run src/ui` then `npm run compile`
Expected: PASS; no type errors.

- [ ] **Step 5: Commit**

```bash
git add src/ui/sections src/ui/SpacingField.tsx src/ui/EditsList.tsx src/ui/PanelFooter.tsx src/ui/PanelFooter.test.tsx
git commit -m "feat: edit pencils on typography and color rows, edits list and panel footer

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 12: Wire it up (drawer, Before/After, Esc, font links)

**Files:**
- Create: `src/lib/drawer-side.ts`, `src/lib/drawer-side.test.ts`
- Modify: `src/ui/Panel.tsx`, `src/ui/Details.tsx`, `src/ui/App.tsx`, `src/entrypoints/content/index.tsx`
- Test: `src/ui/App.test.tsx` (append)

**Interfaces:**
- Consumes: everything above.
- Produces:
  - `drawerSide(panelLeft: number, panelWidth: number, viewportWidth: number): 'left' | 'right'` — the side with more free space; ties go right.
  - `type DrawerTarget = { kind: 'typography'; focus: TypeProp } | { kind: 'color'; role: EditableColorRole }` (exported from `App.tsx`).
  - `PanelProps` gains `before: boolean; onToggleBefore: () => void; footer: ReactNode; drawer: ReactNode`.
  - `DetailsProps` gains `locked: boolean; onEditTypography: (focus: TypeProp) => void; onEditColor: (role: EditableColorRole) => void`.
  - `App`: `before = beforeToggle || peek`; `edits.setSuspended(before)`; selection change closes the drawer; Esc closes the drawer (`drawerOpen` in `exitStep`).
  - Content script: `edits.subscribe(() => syncFontLinks(document, familiesInEdits(edits.list())))`.

- [ ] **Step 1: Write the failing tests**

```ts
// src/lib/drawer-side.test.ts
import { expect, it } from 'vitest';
import { drawerSide } from './drawer-side';

it('opens on the side with more space', () => {
  expect(drawerSide(1000, 320, 1400)).toBe('left');
  expect(drawerSide(16, 320, 1400)).toBe('right');
  expect(drawerSide(540, 320, 1400)).toBe('right');
});
```

Append to `src/ui/App.test.tsx`:

```tsx
describe('edit drawer and Before/After', () => {
  const renderSelected = async (edits = createEditStore()) => {
    const el = document.getElementById('pageEl')!;
    el.textContent = 'Hello';
    document.elementFromPoint = vi.fn(() => el);
    await act(async () => {
      render(<App host={host} edits={edits} onClose={onClose} />);
    });
    act(() => {
      el.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true, detail: 1, clientX: 5, clientY: 5 }));
    });
    return { el, edits };
  };

  it('opens the typography drawer from a pencil and Esc closes it first', async () => {
    await renderSelected();
    fireEvent.click(screen.getByLabelText('Edit size'));
    expect(screen.getByText('Edit typography')).toBeTruthy();
    key(document.body, 'Escape');
    expect(screen.queryByText('Edit typography')).toBeNull();
    expect(pressed()).toBe('true');
  });

  it('opens the text color drawer and edits the page', async () => {
    const { el } = await renderSelected();
    fireEvent.click(screen.getByLabelText('Edit text color'));
    const field = screen.getByLabelText('Color value');
    fireEvent.change(field, { target: { value: '#ff0000' } });
    fireEvent.keyDown(field, { key: 'Enter' });
    await act(async () => {
      await new Promise((r) => requestAnimationFrame(() => r(null)));
    });
    expect(el.style.getPropertyValue('color')).toBe('rgb(255, 0, 0)');
  });

  it('Before toggle suspends edits and locks pencils', async () => {
    const edits = createEditStore();
    const { el } = await renderSelected(edits);
    edits.apply(el, 'color', '#ff0000');
    fireEvent.click(screen.getByRole('button', { name: 'Before' }));
    expect(edits.isSuspended()).toBe(true);
    expect((screen.getByLabelText('Edit size') as HTMLButtonElement).disabled).toBe(true);
    fireEvent.click(screen.getByRole('button', { name: 'After' }));
    expect(edits.isSuspended()).toBe(false);
  });

  it('closes the drawer when the selection changes', async () => {
    const { el } = await renderSelected();
    fireEvent.click(screen.getByLabelText('Edit size'));
    const other = document.createElement('p');
    other.textContent = 'Other';
    document.body.appendChild(other);
    document.elementFromPoint = vi.fn(() => other);
    act(() => {
      other.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true, detail: 1, clientX: 9, clientY: 9 }));
    });
    expect(screen.queryByText('Edit typography')).toBeNull();
    expect(el).toBeTruthy();
  });
});
```

Add `fireEvent` to the `@testing-library/react` import at the top of `App.test.tsx`.

- [ ] **Step 2: Run tests to verify they fail**

Run: `npx vitest run src/lib/drawer-side.test.ts src/ui/App.test.tsx`
Expected: FAIL ("Failed to resolve import "./drawer-side"", "Unable to find a label with the text of: Edit size").

- [ ] **Step 3: Write the implementation**

```ts
// src/lib/drawer-side.ts
export function drawerSide(panelLeft: number, panelWidth: number, viewportWidth: number): 'left' | 'right' {
  const right = viewportWidth - (panelLeft + panelWidth);
  return right >= panelLeft ? 'right' : 'left';
}
```

`src/ui/Panel.tsx` — add props and render the Before/After toggle, footer and drawer:

```tsx
import type { ReactNode } from 'react';
import { drawerSide } from '../lib/drawer-side';
import type { Theme } from '../lib/theme';
import { useDraggable } from './useDraggable';

const PANEL_WIDTH = 320;
const DRAWER_WIDTH = 320;
const DRAWER_GAP = 8;

export interface PanelProps {
  theme: Theme;
  onToggleTheme: () => void;
  inspecting: boolean;
  measuring: boolean;
  before: boolean;
  onToggleInspect: () => void;
  onToggleBefore: () => void;
  onClose: () => void;
  footer: ReactNode;
  drawer: ReactNode;
  children: ReactNode;
}
```

Inside `Panel`, destructure the new props, and:
1. In the header, after the `measuring` badge and before the `flex-1` spacer, add:

```tsx
        <div role="group" aria-label="Compare" className="flex overflow-hidden rounded-md border border-neutral-200 dark:border-neutral-700">
          <button
            type="button"
            aria-pressed={before}
            title="Before (hold B)"
            onClick={() => !before && onToggleBefore()}
            className={before ? 'bg-neutral-900 px-2 py-1 text-white dark:bg-neutral-100 dark:text-neutral-900' : 'px-2 py-1 text-neutral-600 dark:text-neutral-300'}
          >
            Before
          </button>
          <button
            type="button"
            aria-pressed={!before}
            onClick={() => before && onToggleBefore()}
            className={!before ? 'bg-neutral-900 px-2 py-1 text-white dark:bg-neutral-100 dark:text-neutral-900' : 'px-2 py-1 text-neutral-600 dark:text-neutral-300'}
          >
            After
          </button>
        </div>
```

2. After `<div className="flex-1 overflow-y-auto">{children}</div>` add `{footer}`.
3. Wrap the returned panel `div` in a fragment and add the drawer beside it:

```tsx
  const side = drawerSide(position.x, PANEL_WIDTH, window.innerWidth);
  const drawerLeft = side === 'right' ? position.x + PANEL_WIDTH + DRAWER_GAP : position.x - DRAWER_WIDTH - DRAWER_GAP;

  return (
    <>
      {/* panel div as before */}
      {drawer && (
        <div
          style={{ left: Math.max(8, drawerLeft), top: position.y, width: DRAWER_WIDTH }}
          className="pointer-events-auto fixed max-h-[calc(100vh-32px)] overflow-y-auto"
        >
          {drawer}
        </div>
      )}
    </>
  );
```

`src/ui/Details.tsx` — add to `DetailsProps`:

```ts
  locked: boolean;
  onEditTypography: (focus: TypeProp) => void;
  onEditColor: (role: EditableColorRole) => void;
```

with imports `import type { TypeProp } from './drawers/TypographyDrawer';` and `import type { EditableColorRole } from './drawers/ColorDrawer';` and `import type { ColorRole } from '../lib/types';`. Destructure them and replace the three section lines with:

```tsx
      <ColorSection
        colors={data.colors}
        onEdit={onEditColor}
        locked={locked}
        editedRoles={editedRoles(edits.changes(data.element))}
      />
      <TypographySection
        typography={data.typography}
        rootFontSize={data.rootFontSize}
        onEdit={onEditTypography}
        locked={locked}
        isEdited={(p) => edits.isEdited(data.element, p)}
      />
      <LayoutSection
        key={elementId(data.element)}
        element={data.element}
        box={data.box}
        layout={data.layout}
        rootFontSize={data.rootFontSize}
        gaps={gaps}
        edits={edits}
        disabled={locked}
      />
```

and add above the component:

```ts
function editedRoles(changes: Record<string, string>): ReadonlySet<ColorRole> {
  const roles = new Set<ColorRole>();
  if ('color' in changes) roles.add('text');
  if ('background-color' in changes) roles.add('background');
  if (Object.keys(changes).some((p) => /^border-(top|right|bottom|left)-color$/.test(p))) roles.add('border');
  return roles;
}
```

`src/ui/App.tsx`:
1. Imports: `PanelFooter` from `./PanelFooter`; `TypographyDrawer`, `type TypeProp` from `./drawers/TypographyDrawer`; `ColorDrawer`, `type EditableColorRole` from `./drawers/ColorDrawer`.
2. Export the drawer target type above `AppProps`:

```ts
export type DrawerTarget = { kind: 'typography'; focus: TypeProp } | { kind: 'color'; role: EditableColorRole };
```

3. State after `peek`:

```ts
  const [beforeToggle, setBeforeToggle] = useState(false);
  const [drawer, setDrawer] = useState<DrawerTarget | null>(null);
  const before = beforeToggle || peek;
```

4. Replace the Task 6 effect `edits.setSuspended(peek)` with `edits.setSuspended(before)` and deps `[edits, before]`.
5. Close the drawer on selection change or when inspect turns off:

```ts
  useEffect(() => {
    setDrawer(null);
  }, [selected, inspecting]);
```

6. In `exitStep({...})` replace `drawerOpen: false` with `drawerOpen: drawer !== null`, handle `else if (step === 'close-drawer') setDrawer(null);` right after the `cancel-pick` branch, and add `drawer` to the key effect's dependency list.
7. Build the drawer node before `return`:

```tsx
  const drawerNode =
    selected && drawer ? (
      drawer.kind === 'typography' ? (
        <TypographyDrawer
          key={`t:${drawer.focus}`}
          element={selected}
          host={host}
          edits={edits}
          editVersion={editVersion}
          locked={before}
          focus={drawer.focus}
          onClose={() => setDrawer(null)}
        />
      ) : (
        <ColorDrawer
          key={`c:${drawer.role}`}
          element={selected}
          role={drawer.role}
          host={host}
          edits={edits}
          editVersion={editVersion}
          locked={before}
          onClose={() => setDrawer(null)}
        />
      )
    ) : null;
```

8. Pass to `Panel`: `before={before}`, `onToggleBefore={() => setBeforeToggle((v) => !v)}`, `footer={<PanelFooter edits={edits} selected={selected} locked={before} />}`, `drawer={drawerNode}`.
9. Pass to `Details`: `locked={before}`, `onEditTypography={(focus) => setDrawer({ kind: 'typography', focus })}`, `onEditColor={(role) => setDrawer({ kind: 'color', role })}`.

`src/entrypoints/content/index.tsx` — after `const edits = createEditStore();` add:

```ts
    edits.subscribe(() => syncFontLinks(document, familiesInEdits(edits.list())));
```

with `import { familiesInEdits, syncFontLinks } from '@/lib/google-fonts';`.

- [ ] **Step 4: Run all tests and the type check**

Run: `npm test` then `npm run compile`
Expected: all test files PASS; no type errors. Existing App tests that render `<App>` still pass (the panel now also shows Before/After and the footer).

- [ ] **Step 5: Build both browsers**

Run: `npm run build` then `npm run build:firefox`
Expected: both builds succeed. Check `.output/chrome-mv3/manifest.json`: `permissions` is exactly `["storage","activeTab"]` and `host_permissions` is `["<all_urls>"]`.

- [ ] **Step 6: Commit**

```bash
git add src/lib/drawer-side.ts src/lib/drawer-side.test.ts src/ui/Panel.tsx src/ui/Details.tsx src/ui/App.tsx src/ui/App.test.tsx src/entrypoints/content/index.tsx
git commit -m "feat: wire edit drawers, Before/After and Google font links

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 13: QA page, README and release checks

**Files:**
- Create: `test-pages/live-edit.html`
- Modify: `README.md`

**Interfaces:**
- Consumes: the built extension.
- Produces: a manual QA page and checklist; README docs for Phase 4a.

- [ ] **Step 1: Write the QA page**

```html
<!doctype html>
<html lang="en">
  <head>
    <meta charset="utf-8" />
    <title>Pixel Lens live edit test page</title>
    <style>
      body { margin: 0; font-family: Georgia, serif; color: #1f2937; background: #f9fafb; }
      main { max-width: 720px; margin: 40px auto; padding: 24px; background: #fff; }
      h2 { font-family: Arial, sans-serif; font-size: 28px; font-weight: 700; line-height: 36px; letter-spacing: -0.5px; }
      .btn { padding: 10px 16px; border: 2px solid #1d4ed8; border-radius: 8px; background-color: #3b82f6; color: #ffffff; font-size: 15px; }
      .btn.ghost { background-color: transparent; color: #1d4ed8; }
      .note { color: #6b7280; font-size: 14px; }
    </style>
  </head>
  <body>
    <main>
      <h2>Heading one</h2>
      <p>Body text in Georgia. Change its size, weight, line-height and letter-spacing.</p>
      <h2>Heading two (same style as heading one)</h2>
      <p>Second paragraph with the same text style as the first.</p>
      <p class="note">A note with a different text style.</p>
      <div style="display: flex; gap: 8px">
        <button class="btn">Primary</button>
        <button class="btn">Primary twin</button>
        <button class="btn ghost">Ghost</button>
      </div>
      <h2 style="font-size: 28px !important">Heading with inline !important size</h2>
    </main>
  </body>
</html>
```

- [ ] **Step 2: Update the README**

Add a "Live edit (Phase 4a)" section after the measurement section:

```markdown
## Live edit (Phase 4a)

Select an element, then click ✎ on a Typography row (font, size, weight, line height, letter spacing) or a Colors row (text, background, border). An edit drawer opens beside the panel.

- The page updates live. Type a value, press ↑/↓ (±1, Shift ±10; letter spacing ±0.1), or drag a field's label to scrub.
- Line height: a number below 5 is unitless (`1.5`); 5 or more, `px` or `rem` is px; `normal` works too. Letter spacing takes px or em.
- Font: search fonts on this page, 300 popular Google Fonts, or type a local font name. In Chrome, "Show local fonts" lists installed fonts (Chrome asks once per site). Hovering a font previews it.
- Weight: ● marks weights the font really has; other weights are faked by the browser.
- Apply to: "This element" or "Same style". Same style means the same font, size, weight, line height and letter spacing for typography and text color, and the same tag and classes for background and border. A same-style edit is one edit: resetting it on any element resets all of them.
- Before / After in the panel header compares the original page; hold `B` to peek. Editing is locked in Before.
- Edits · N lists every edit with its own reset. Reset all and Copy CSS sit in the panel footer. Esc closes the drawer.
- Edits are temporary: a reload removes them.
```

Add to "Known limits":

```markdown
- A site with a strict Content Security Policy can block Google fonts; the drawer then says "Font blocked by site".
- Chrome asks for local font permission once per site, not once for the extension.
- Same-style edits do not reach elements the site adds later (for example with infinite scroll).
- The drawer's eyedropper needs the EyeDropper API (Chrome). In Firefox, use the Pixel picker section and paste the value.
```

- [ ] **Step 3: Run the release checks**

Run: `npm test`, `npm run compile`, `npm audit --audit-level=high`, `npm run build`, `npm run build:firefox`
Expected: all tests pass; no type errors; `found 0 vulnerabilities` at high/critical; both builds succeed.

Run: `grep -rnE "eval\(|new Function|dangerouslySetInnerHTML|fetch\(|XMLHttpRequest" src --include=*.ts --include=*.tsx`
Expected: no matches.

- [ ] **Step 4: Manual QA checklist (owner, in the browser)**

Load `.output/chrome-mv3` unpacked, refresh the tab, open `test-pages/live-edit.html` (serve with `npx http-server test-pages` or open the file):

1. Select "Heading one", click ✎ on Size: the typography drawer opens on the side with more space, with Size focused.
2. Press ↑ three times: the heading grows by 3px live; the value turns blue.
3. Switch to "Same style · 3" and change the size: all three `h2`s change, including the inline `!important` one.
4. Pick "Space Grotesk" from Google Fonts: the font loads. Hover other fonts: they preview; moving away restores.
5. Type "NotInstalledFont" and pick the local row: the drawer says "Not installed. Fallback used."
6. Select the "Primary" button, ✎ on Background, drag in the square: the button color changes live. "Same style · 2" changes both Primary buttons but not Ghost.
7. Press and hold `B`: the original page shows; release: edits return. Click Before: pencils and fields lock. Click After.
8. Open "Edits · N", reset one group from the list. Click Copy CSS and paste: only the selected element's changes.
9. Esc closes the drawer, then exits inspect. Reset all restores the page exactly (check the inline `!important` heading).
10. Repeat steps 1–9 in Firefox (`.output/firefox-mv2` or `firefox-mv3`, whichever WXT builds), noting that "Show local fonts" and the drawer eyedropper are not shown.

- [ ] **Step 5: Commit**

```bash
git add test-pages/live-edit.html README.md
git commit -m "docs: Phase 4a live edit QA page and README

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```
