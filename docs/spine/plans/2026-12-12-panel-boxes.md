# Panel boxes Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use subagent-driven-dev (recommended) or executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Show the Colors and Typography sections of the Pixel Lens panel as box fields (approved design), with typography values edited directly in the boxes and one colour format tab bar.

**Architecture:** Reuse the drawer's `ValueField` for in-panel number boxes. Lift the typography scope ("This element" / "Same style") and its same-style matches from `TypographyDrawer` into `App`, so the section header and the font drawer share one scope. The colour format choice is an App state persisted with `wxt` storage, like the theme.

**Tech Stack:** WXT 0.21, TypeScript, React 19, Tailwind 3.4, Vitest 5 + happy-dom + Testing Library.

Spec: `docs/spine/specs/2026-12-12-panel-boxes-design.md`. Wireframe: https://claude.ai/artifact/QyAECq3GBYyW62WoJEmBZV (artboard "Panel").

## Global Constraints

- Branch `feat/panel-boxes`. Single quotes. Tailwind 3.4 classes only; light and dark (`dark:`) variants for every new colour.
- The panel lives in a closed shadow root. Every pointer/keyboard handler that acts on user input checks `isTrusted(e.nativeEvent)` (from `src/lib/trust.ts`) the way `ValueField` does.
- Google font stylesheet loads only for Google-list rows (Phase 4a rule). This plan must not add any network request.
- Out of scope: Layout section, behaviour inside the drawers (font list, colour picker, eyedropper), Phase 5.
- Keep the existing aria-labels `Edit text color`, `Edit background color`, `Edit border color` (now on the swatch buttons) and `Edit font` (now on the Font box): many App tests use them.
- Gates per task: `npx vitest run` green, `npx tsc --noEmit` clean. Last task also `npm run build`.
- Commits: conventional, normal English, ending with `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`.

**Security constraints** (security-standard section 1, the rules this code can touch):
- No secrets in code.
- Untrusted page input never reaches the panel's handlers: accept only trusted events.
- No new dependency, endpoint, storage of page data, or message type. The only new storage value is the user's colour format choice (`'hex' | 'rgb' | 'hsl' | 'oklch'`), validated on read.

---

## File structure and seams

| File | Responsibility | Seam (interface) |
|---|---|---|
| `src/ui/drawers/Drawer.tsx` | drawer frame + `useSameStyle` | `useSameStyle(element: Element \| null, kind, host): SameStyle` (null-safe) |
| `src/ui/drawers/TypographyDrawer.tsx` | font drawer | props gain `scope: Scope`, `onScope: (s: Scope) => void`, `same: SameStyle`; loses its own scope state |
| `src/lib/theme.ts` | panel prefs in storage | `ColorFormat`, `COLOR_FORMATS`, `colorFormatItem`, `isColorFormat` |
| `src/ui/Section.tsx` | section frame | `Section({ title, action?, children })` |
| `src/ui/ColorBits.tsx` | colour UI bits | adds `FormatTabs`, `ColorBox`; removes `FormatList` |
| `src/ui/sections/ColorSection.tsx` | Colors section | props `colors, format, onFormat, onEdit?, locked?, editedRoles?` |
| `src/ui/ValueField.tsx` | number box | props gain `stacked?: boolean`, `suffix?: ReactNode` |
| `src/ui/sections/TypographySection.tsx` | Typography section | props `typography, rootFontSize, edit?: TypographyEdit` |
| `src/ui/Details.tsx`, `src/ui/App.tsx` | wiring | see tasks |

---

### Task 1: Lift typography scope into App

**Files:**
- Modify: `src/ui/drawers/Drawer.tsx` (`useSameStyle`)
- Modify: `src/ui/drawers/TypographyDrawer.tsx:31-56, 140-150`
- Modify: `src/ui/App.tsx` (scope state, `useSameStyle`, drawer props)
- Test: `src/ui/drawers/TypographyDrawer.test.tsx`, `src/ui/App.test.tsx`

**Interfaces:**
- Consumes: `findSameStyle`, `MatchKind` from `src/lib/match.ts` (unchanged).
- Produces:
  - `useSameStyle(element: Element | null, kind: MatchKind, host: Element | null): SameStyle` — with `element === null`: `count` is `null`, `get()` returns `[]`, no scan.
  - `TypographyDrawerProps` gains `scope: Scope; onScope: (scope: Scope) => void; same: SameStyle;` (all required). The drawer no longer calls `useSameStyle` or keeps scope state.
  - In `App`: `typeScope: Scope` state (reset to `'this'` when `selected` changes) and `typeSame = useSameStyle(selected, 'text', host)`. Task 3 passes these to `Details`.

- [ ] **Step 1: Write the failing tests**

In `src/ui/drawers/TypographyDrawer.test.tsx`, find how the drawer is rendered today (a helper that renders `<TypographyDrawer ... />`). Change every render to pass the new props, and add:

```tsx
import { useSameStyle, type Scope } from './Drawer';

function Harness(props: Omit<TypographyDrawerProps, 'scope' | 'onScope' | 'same'> & { initial?: Scope; onScopeSpy?: (s: Scope) => void }) {
  const [scope, setScope] = useState<Scope>(props.initial ?? 'this');
  const same = useSameStyle(props.element, 'text', props.host);
  return (
    <TypographyDrawer
      {...props}
      scope={scope}
      onScope={(s) => {
        props.onScopeSpy?.(s);
        setScope(s);
      }}
      same={same}
    />
  );
}

it('uses the scope it is given and reports scope changes', () => {
  const spy = vi.fn();
  // render with the file's existing element/edits setup, through Harness, initial 'same'
  // ...existing setup...
  expect(screen.getByRole('button', { name: /Same style/ }).getAttribute('aria-pressed')).toBe('true');
  fireEvent.click(screen.getByRole('button', { name: 'This element' }));
  expect(spy).toHaveBeenCalledWith('this');
});
```

Replace `// ...existing setup...` with the same element/edits/host setup the file's other tests use (read the top of the file; reuse its helper). Existing tests that click the drawer's scope buttons keep working through `Harness`.

In `src/lib`-free hook test, add to `src/ui/drawers/TypographyDrawer.test.tsx`:

```tsx
import { renderHook } from '@testing-library/react';

it('useSameStyle with no element scans nothing', () => {
  const { result } = renderHook(() => useSameStyle(null, 'text', null));
  expect(result.current.count).toBeNull();
  expect(result.current.get()).toEqual([]);
});
```

In `src/ui/App.test.tsx`, `describe('edit drawer and Before/After')`, add:

```tsx
it('the typography drawer scope resets to This element on a new selection', async () => {
  const { el } = await renderSelected();
  fireEvent.click(screen.getByLabelText('Edit size'));
  fireEvent.click(screen.getByRole('button', { name: /Same style/ }));
  expect(screen.getByRole('button', { name: /Same style/ }).getAttribute('aria-pressed')).toBe('true');
  const other = document.createElement('p');
  other.textContent = 'Other';
  document.body.appendChild(other);
  document.elementFromPoint = vi.fn(() => other);
  act(() => {
    other.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true, detail: 1, clientX: 5, clientY: 5 }));
  });
  document.elementFromPoint = vi.fn(() => el);
  act(() => {
    el.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true, detail: 1, clientX: 5, clientY: 5 }));
  });
  fireEvent.click(screen.getByLabelText('Edit size'));
  expect(screen.getByRole('button', { name: 'This element' }).getAttribute('aria-pressed')).toBe('true');
  other.remove();
});
```

(`Edit size` still exists in this task; Task 3 replaces it with `Edit font`.)

- [ ] **Step 2: Run tests to verify they fail**

Run: `npx vitest run src/ui/drawers/TypographyDrawer.test.tsx src/ui/App.test.tsx`
Expected: FAIL — type errors / `useSameStyle(null…)` throws, scope test fails.

- [ ] **Step 3: Implement**

`src/ui/drawers/Drawer.tsx`, replace `useSameStyle`:

```tsx
/** Lazy same-style matches: no scan during render; the count is filled in after paint. */
export function useSameStyle(element: Element | null, kind: MatchKind, host: Element | null): SameStyle {
  const cache = useRef<{ element: Element; kind: MatchKind; host: Element | null; list: Element[] } | null>(null);
  const get = useCallback(() => {
    if (!element) return [];
    const c = cache.current;
    if (c && c.element === element && c.kind === kind && c.host === host) return c.list;
    const view = element.ownerDocument.defaultView ?? window;
    const list = findSameStyle(element, kind, { exclude: host, getStyle: (el) => view.getComputedStyle(el) });
    cache.current = { element, kind, host, list };
    return list;
  }, [element, kind, host]);
  const [count, setCount] = useState<number | null>(null);
  useEffect(() => {
    setCount(null);
    if (!element) return;
    const timer = setTimeout(() => setCount(get().length), 0);
    return () => clearTimeout(timer);
  }, [get, element]);
  return { count, get };
}
```

`src/ui/drawers/TypographyDrawer.tsx`:

```tsx
import { Drawer, type SameStyle, type Scope } from './Drawer';

export interface TypographyDrawerProps {
  element: Element;
  host: Element | null;
  edits: EditStore;
  editVersion: number;
  locked: boolean;
  focus: TypeProp;
  scope: Scope;
  onScope: (scope: Scope) => void;
  same: SameStyle;
  onClose: () => void;
}

export function TypographyDrawer({ element, edits, editVersion, locked, focus, scope, onScope, same, onClose }: TypographyDrawerProps) {
  // remove: const [scope, setScope] = useState<Scope>('this');
  // remove: const same = useSameStyle(element, 'text', host);
  const targets = scope === 'this' ? [element] : same.get();
  // ...rest unchanged...
  // in <Drawer ...>: onScope={onScope}
```

(`host` stays in the props type for the caller; drop it from the destructuring if unused so lint/tsc stays clean.)

`src/ui/App.tsx`:

```tsx
import { useSameStyle, type Scope } from './drawers/Drawer';
// inside App, after useInspector:
const [typeScope, setTypeScope] = useState<Scope>('this');
const typeSame = useSameStyle(selected, 'text', host);
useEffect(() => {
  setTypeScope('this');
}, [selected]);
// in <TypographyDrawer ...>:
//   scope={typeScope}
//   onScope={setTypeScope}
//   same={typeSame}
```

- [ ] **Step 4: Run tests to verify they pass**

Run: `npx vitest run` then `npx tsc --noEmit`
Expected: all pass, no type errors.

- [ ] **Step 5: Commit**

```bash
git add src/ui/drawers/Drawer.tsx src/ui/drawers/TypographyDrawer.tsx src/ui/drawers/TypographyDrawer.test.tsx src/ui/App.tsx src/ui/App.test.tsx
git commit -m "refactor: typography scope and same-style matches live in App"
```

---

### Task 2: Colors section as boxes with one format tab bar

**Files:**
- Modify: `src/lib/theme.ts`
- Modify: `src/ui/Section.tsx`
- Modify: `src/ui/ColorBits.tsx` (add `FormatTabs`, `ColorBox`; delete `FormatList` once unused)
- Modify: `src/ui/sections/ColorSection.tsx` (rewrite rows)
- Modify: `src/ui/Details.tsx`, `src/ui/App.tsx` (format state + persistence)
- Test: `src/ui/sections/ColorSection.test.tsx` (rewrite), `src/lib/theme.test.ts` (create), `src/ui/App.test.tsx` (mock + one test)

**Interfaces:**
- Consumes: `ColorEntry`, `ColorFormats`, `ColorRole` from `src/lib/types.ts`; `copyText` from `src/lib/clipboard.ts`; `Swatch` from `src/ui/ColorBits.tsx`.
- Produces:
  - `src/lib/theme.ts`: `export type ColorFormat = 'hex' | 'rgb' | 'hsl' | 'oklch';` `export const COLOR_FORMATS: readonly ColorFormat[] = ['hex', 'rgb', 'hsl', 'oklch'];` `export const isColorFormat = (v: unknown): v is ColorFormat => …;` `export const colorFormatItem = storage.defineItem<ColorFormat>('local:pixelLens.colorFormat', { fallback: 'hex' });`
  - `Section({ title: string; action?: ReactNode; children: ReactNode })`
  - `FormatTabs({ value: ColorFormat; onChange: (f: ColorFormat) => void })`
  - `ColorBox({ label: string; property: string; rgba: RGBA | null; value: string; edited: boolean; onSwatch?: () => void; swatchLabel?: string; locked?: boolean; variable?: string | null })` — `rgba: null` draws the empty dashed swatch; `value` is the text shown and copied.
  - `ColorSectionProps { colors: ColorEntry[]; format: ColorFormat; onFormat: (f: ColorFormat) => void; onEdit?: (role: EditableColorRole) => void; locked?: boolean; editedRoles?: ReadonlySet<ColorRole> }`
  - `DetailsProps` gains `colorFormat: ColorFormat; onColorFormat: (f: ColorFormat) => void`.

- [ ] **Step 1: Write the failing tests**

Create `src/lib/theme.test.ts`:

```ts
import { describe, expect, it, vi } from 'vitest';

vi.mock('#imports', () => ({ storage: { defineItem: (key: string, opts: unknown) => ({ key, opts }) } }));

import { COLOR_FORMATS, colorFormatItem, isColorFormat } from './theme';

describe('colour format preference', () => {
  it('lists the four formats in tab order and validates values', () => {
    expect(COLOR_FORMATS).toEqual(['hex', 'rgb', 'hsl', 'oklch']);
    expect(isColorFormat('oklch')).toBe(true);
    expect(isColorFormat('HEX')).toBe(false);
    expect(isColorFormat(42)).toBe(false);
  });
  it('is stored under its own key with HEX as default', () => {
    expect(colorFormatItem).toEqual({ key: 'local:pixelLens.colorFormat', opts: { fallback: 'hex' } });
  });
});
```

Rewrite `src/ui/sections/ColorSection.test.tsx`:

```tsx
import { act, fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { formatColor } from '../../lib/color';
import type { ColorEntry, ColorRole } from '../../lib/types';
import { ColorSection } from './ColorSection';

const copied = vi.hoisted(() => [] as string[]);
vi.mock('../../lib/clipboard', () => ({
  copyText: (t: string) => {
    copied.push(t);
    return Promise.resolve(true);
  },
}));

const entry = (role: ColorRole, property: string, variable: string | null = null): ColorEntry => {
  const rgba = { r: 10, g: 20, b: 30, a: 1 };
  return { role, property, rgba, formats: formatColor(rgba), variable };
};
const colors = [entry('text', 'color'), entry('background', 'background-color', '--surface'), entry('shadow', 'box-shadow')];
const fmt = formatColor({ r: 10, g: 20, b: 30, a: 1 });
const base = { colors, format: 'hex' as const, onFormat: () => {} };

describe('ColorSection boxes', () => {
  it('shows every colour in the selected format and the tab bar switches it', () => {
    const onFormat = vi.fn();
    const { rerender } = render(<ColorSection {...base} onFormat={onFormat} />);
    expect(screen.getAllByText(fmt.hex)).toHaveLength(3);
    fireEvent.click(screen.getByRole('button', { name: 'OKLCH' }));
    expect(onFormat).toHaveBeenCalledWith('oklch');
    rerender(<ColorSection {...base} format="oklch" />);
    expect(screen.getAllByText(fmt.oklch)).toHaveLength(3);
    expect(screen.getByRole('button', { name: 'OKLCH' }).getAttribute('aria-pressed')).toBe('true');
  });

  it('copies the value in the selected format', async () => {
    render(<ColorSection {...base} format="rgb" />);
    await act(async () => {
      fireEvent.click(screen.getAllByRole('button', { name: `Copy ${fmt.rgb}` })[0]);
    });
    expect(copied.at(-1)).toBe(fmt.rgb);
  });

  it('shows the CSS variable as its own copy box', () => {
    render(<ColorSection {...base} />);
    expect(screen.getByRole('button', { name: 'Copy var(--surface)' })).toBeTruthy();
  });

  it('swatch opens the drawer for text, background and border only', () => {
    const onEdit = vi.fn();
    render(<ColorSection {...base} onEdit={onEdit} editedRoles={new Set(['text'])} />);
    fireEvent.click(screen.getByLabelText('Edit background color'));
    expect(onEdit).toHaveBeenCalledWith('background');
    expect(screen.queryByLabelText('Edit shadow color')).toBeNull();
    expect(screen.getByLabelText('Edit text color').closest('[data-edited]')?.getAttribute('data-edited')).toBe('true');
    expect(screen.queryByText('✎')).toBeNull();
  });

  it('disables swatch buttons when locked', () => {
    render(<ColorSection {...base} onEdit={() => {}} locked />);
    expect((screen.getByLabelText('Edit text color') as HTMLButtonElement).disabled).toBe(true);
  });

  it('shows an editable Background · none box when the background is transparent (I1)', () => {
    const onEdit = vi.fn();
    render(<ColorSection {...base} colors={[entry('text', 'color')]} onEdit={onEdit} />);
    const swatch = screen.getByLabelText('Edit background color');
    expect(swatch.closest('[data-role="background"]')?.textContent).toContain('none');
    fireEvent.click(swatch);
    expect(onEdit).toHaveBeenCalledWith('background');
  });

  it('keeps the Background box and edited mark when the edit sets alpha 0 (I1)', () => {
    render(<ColorSection {...base} colors={[]} onEdit={() => {}} editedRoles={new Set(['background'])} />);
    expect(screen.getByLabelText('Edit background color').closest('[data-edited]')?.getAttribute('data-edited')).toBe('true');
  });

  it('adds no none box in read-only use', () => {
    render(<ColorSection {...base} colors={[]} />);
    expect(screen.queryByLabelText('Edit background color')).toBeNull();
    expect(screen.getByText('No visible colors on this element.')).toBeTruthy();
  });
});
```

In `src/ui/App.test.tsx`, change the theme mock to:

```ts
const prefs = vi.hoisted(() => ({ format: 'hex' as string, saved: [] as string[] }));
vi.mock('../lib/theme', async (orig) => {
  const real = await orig<typeof import('../lib/theme')>();
  return {
    COLOR_FORMATS: real.COLOR_FORMATS,
    isColorFormat: real.isColorFormat,
    themeItem: { getValue: () => Promise.resolve('dark'), setValue: () => Promise.resolve() },
    colorFormatItem: {
      getValue: () => Promise.resolve(prefs.format),
      setValue: (v: string) => {
        prefs.saved.push(v);
        return Promise.resolve();
      },
    },
  };
});
```

If importing the real module fails because of `#imports`, define `COLOR_FORMATS` and `isColorFormat` inline in the mock instead (same values as Task 2's interface).

Add to `describe('edit drawer and Before/After')`:

```tsx
it('loads the saved colour format and saves a new choice', async () => {
  prefs.format = 'hsl';
  document.getElementById('pageEl')!.style.color = 'rgb(10, 20, 30)';
  await renderSelected();
  expect(screen.getByRole('button', { name: 'HSL' }).getAttribute('aria-pressed')).toBe('true');
  fireEvent.click(screen.getByRole('button', { name: 'RGB' }));
  expect(prefs.saved.at(-1)).toBe('rgb');
  expect(screen.getByRole('button', { name: 'RGB' }).getAttribute('aria-pressed')).toBe('true');
  prefs.format = 'hex';
});
```

- [ ] **Step 2: Run tests to verify they fail**

Run: `npx vitest run src/lib/theme.test.ts src/ui/sections/ColorSection.test.tsx src/ui/App.test.tsx`
Expected: FAIL — `COLOR_FORMATS` / `colorFormatItem` not exported, no tab buttons.

- [ ] **Step 3: Implement**

`src/lib/theme.ts` — append:

```ts
export type ColorFormat = 'hex' | 'rgb' | 'hsl' | 'oklch';
export const COLOR_FORMATS: readonly ColorFormat[] = ['hex', 'rgb', 'hsl', 'oklch'];
export const isColorFormat = (v: unknown): v is ColorFormat =>
  typeof v === 'string' && (COLOR_FORMATS as readonly string[]).includes(v);

export const colorFormatItem = storage.defineItem<ColorFormat>('local:pixelLens.colorFormat', {
  fallback: 'hex',
});
```

`src/ui/Section.tsx`:

```tsx
import type { ReactNode } from 'react';

export function Section({ title, action, children }: { title: string; action?: ReactNode; children: ReactNode }) {
  return (
    <section className="border-t border-neutral-200 px-3 py-2.5 dark:border-neutral-800">
      <div className="mb-2 flex min-h-[24px] items-center justify-between gap-2">
        <h3 className="text-[11px] font-semibold text-neutral-500 dark:text-neutral-400">{title}</h3>
        {action}
      </div>
      {children}
    </section>
  );
}
```

`src/ui/ColorBits.tsx` — add (keep `Swatch`; delete `FormatList` and its now-unused imports at the end of this step):

```tsx
import { useEffect, useState } from 'react';
import { copyText } from '../lib/clipboard';
import { COLOR_FORMATS, type ColorFormat } from '../lib/theme';

const FORMAT_LABEL: Record<ColorFormat, string> = { hex: 'HEX', rgb: 'RGB', hsl: 'HSL', oklch: 'OKLCH' };

export function FormatTabs({ value, onChange }: { value: ColorFormat; onChange: (f: ColorFormat) => void }) {
  return (
    <div role="group" aria-label="Colour format" className="flex gap-0.5 rounded-md border border-neutral-200 bg-neutral-50 p-0.5 dark:border-neutral-700 dark:bg-neutral-950">
      {COLOR_FORMATS.map((f) => (
        <button
          key={f}
          type="button"
          aria-pressed={f === value}
          onClick={() => onChange(f)}
          className={`h-[22px] rounded px-1.5 text-[10px] tracking-wide ${
            f === value
              ? 'bg-white font-semibold text-neutral-900 shadow-sm dark:bg-neutral-700 dark:text-white'
              : 'text-neutral-500 hover:text-neutral-800 dark:text-neutral-400 dark:hover:text-neutral-200'
          }`}
        >
          {FORMAT_LABEL[f]}
        </button>
      ))}
    </div>
  );
}

function useCopied(): [boolean, (text: string) => void] {
  const [copied, setCopied] = useState(false);
  useEffect(() => {
    if (!copied) return;
    const t = setTimeout(() => setCopied(false), 1200);
    return () => clearTimeout(t);
  }, [copied]);
  return [copied, (text) => void copyText(text).then((ok) => ok && setCopied(true))];
}

export interface ColorBoxProps {
  label: string;
  property: string;
  /** null draws the empty dashed swatch (transparent background). */
  rgba: RGBA | null;
  value: string;
  edited: boolean;
  onSwatch?: () => void;
  swatchLabel?: string;
  locked?: boolean;
  variable?: string | null;
}

export function ColorBox({ label, property, rgba, value, edited, onSwatch, swatchLabel, locked, variable }: ColorBoxProps) {
  const [copied, copy] = useCopied();
  const [varCopied, copyVar] = useCopied();
  const swatch = rgba ? (
    <Swatch rgba={rgba} size={18} />
  ) : (
    <span aria-hidden="true" className="inline-block h-[18px] w-[18px] rounded border border-dashed border-neutral-400" />
  );
  return (
    <div data-edited={edited ? 'true' : undefined} className="flex flex-col gap-1">
      <div className={`text-[11px] ${edited ? 'font-medium text-sky-600 dark:text-sky-400' : 'text-neutral-500 dark:text-neutral-400'}`}>
        {label}
        {edited && ' ●'}
        <span className="text-neutral-400 dark:text-neutral-500"> · {property}</span>
      </div>
      <div className={`flex h-8 items-stretch overflow-hidden rounded-md border bg-white dark:bg-neutral-950 ${edited ? 'border-sky-500' : 'border-neutral-200 dark:border-neutral-700'}`}>
        {onSwatch ? (
          <button
            type="button"
            aria-label={swatchLabel}
            disabled={locked}
            onClick={onSwatch}
            className="flex w-8 flex-none items-center justify-center border-r border-neutral-200 hover:bg-neutral-100 disabled:opacity-50 dark:border-neutral-700 dark:hover:bg-neutral-800"
          >
            {swatch}
          </button>
        ) : (
          <span className="flex w-8 flex-none items-center justify-center border-r border-neutral-200 dark:border-neutral-700">{swatch}</span>
        )}
        <button
          type="button"
          aria-label={`Copy ${value}`}
          onClick={() => copy(value)}
          className="flex min-w-0 flex-1 items-center gap-2 px-2.5 text-left hover:bg-neutral-50 dark:hover:bg-neutral-900"
        >
          <span className="truncate font-mono text-xs">{value}</span>
          <span className="ml-auto flex-none text-[11px] text-neutral-400">{copied ? 'Copied' : 'Copy'}</span>
        </button>
      </div>
      {variable && (
        <button
          type="button"
          aria-label={`Copy var(${variable})`}
          onClick={() => copyVar(`var(${variable})`)}
          className="flex h-[26px] items-center gap-1.5 rounded-md border border-dashed border-neutral-300 px-2 text-left hover:bg-neutral-50 dark:border-neutral-700 dark:hover:bg-neutral-900"
        >
          <span className="text-[10px] text-neutral-500">VAR</span>
          <span className="truncate font-mono text-[11px]">{varCopied ? 'Copied' : `var(${variable})`}</span>
        </button>
      )}
    </div>
  );
}
```

(`RGBA` is already imported in this file for `Swatch`.)

`src/ui/sections/ColorSection.tsx` — full replacement:

```tsx
import type { ColorFormat } from '../../lib/theme';
import type { ColorEntry, ColorRole } from '../../lib/types';
import { ColorBox, FormatTabs } from '../ColorBits';
import type { EditableColorRole } from '../drawers/ColorDrawer';
import { Section } from '../Section';

const ROLE_LABEL: Record<ColorRole, string> = {
  text: 'Text',
  background: 'Background',
  border: 'Border',
  outline: 'Outline',
  shadow: 'Shadow',
  gradient: 'Gradient',
  fill: 'Fill',
  stroke: 'Stroke',
};

const EDITABLE: ReadonlySet<ColorRole> = new Set(['text', 'background', 'border']);

export interface ColorSectionProps {
  colors: ColorEntry[];
  format: ColorFormat;
  onFormat: (format: ColorFormat) => void;
  onEdit?: (role: EditableColorRole) => void;
  locked?: boolean;
  editedRoles?: ReadonlySet<ColorRole>;
}

export function ColorSection({ colors, format, onFormat, onEdit, locked, editedRoles }: ColorSectionProps) {
  // A transparent background has no colour entry but is still editable: show
  // "Background · none", also while an edit has set its alpha to 0.
  const showNone = onEdit !== undefined && !colors.some((c) => c.role === 'background');
  const noneAt = colors.filter((c) => c.role === 'text').length;

  const box = (c: ColorEntry) => {
    const editable = onEdit !== undefined && EDITABLE.has(c.role);
    return (
      <li key={`${c.role}:${c.property}:${c.formats.hex}`} data-role={c.role}>
        <ColorBox
          label={ROLE_LABEL[c.role]}
          property={c.property}
          rgba={c.rgba}
          value={c.formats[format]}
          edited={editedRoles?.has(c.role) ?? false}
          onSwatch={editable ? () => onEdit(c.role as EditableColorRole) : undefined}
          swatchLabel={editable ? `Edit ${c.role} color` : undefined}
          locked={locked}
          variable={c.variable}
        />
      </li>
    );
  };

  return (
    <Section title="Colors" action={<FormatTabs value={format} onChange={onFormat} />}>
      {colors.length === 0 && !showNone ? (
        <p className="text-neutral-500">No visible colors on this element.</p>
      ) : (
        <ul className="space-y-2.5">
          {colors.slice(0, noneAt).map(box)}
          {showNone && onEdit && (
            <li key="background:none" data-role="background">
              <ColorBox
                label="Background"
                property="background-color"
                rgba={null}
                value="none"
                edited={editedRoles?.has('background') ?? false}
                onSwatch={() => onEdit('background')}
                swatchLabel="Edit background color"
                locked={locked}
              />
            </li>
          )}
          {colors.slice(noneAt).map(box)}
        </ul>
      )}
    </Section>
  );
}
```

`src/ui/Details.tsx`: add `colorFormat: ColorFormat; onColorFormat: (f: ColorFormat) => void;` to `DetailsProps`, destructure them, and pass `format={colorFormat} onFormat={onColorFormat}` to `<ColorSection>`. Import `type ColorFormat` from `'../lib/theme'`.

`src/ui/App.tsx`:

```tsx
import { colorFormatItem, isColorFormat, themeItem, type ColorFormat, type Theme } from '../lib/theme';
// state:
const [colorFormat, setColorFormat] = useState<ColorFormat>('hex');
// in the existing effect that loads the theme (themeItem.getValue().then(setTheme)), add:
void colorFormatItem.getValue().then((f) => {
  if (isColorFormat(f)) setColorFormat(f);
});
// handler:
const changeColorFormat = (f: ColorFormat) => {
  setColorFormat(f);
  void colorFormatItem.setValue(f);
};
// <Details ... colorFormat={colorFormat} onColorFormat={changeColorFormat} />
```

Search for any other `FormatList` user (`grep -rn FormatList src`). If one exists outside ColorSection (for example `PickerSection`), keep `FormatList` and do not delete it.

- [ ] **Step 4: Run tests to verify they pass**

Run: `npx vitest run` then `npx tsc --noEmit`
Expected: all pass. Fix any App test that looked for the old Colors list text, keeping its intent.

- [ ] **Step 5: Commit**

```bash
git add src/lib/theme.ts src/lib/theme.test.ts src/ui/Section.tsx src/ui/ColorBits.tsx src/ui/sections/ColorSection.tsx src/ui/sections/ColorSection.test.tsx src/ui/Details.tsx src/ui/App.tsx src/ui/App.test.tsx
git commit -m "feat: colours as boxes with one remembered format tab bar"
```

---

### Task 3: Typography section as editable boxes

**Files:**
- Modify: `src/ui/ValueField.tsx` (add `stacked`, `suffix`)
- Modify: `src/ui/sections/TypographySection.tsx` (rewrite)
- Modify: `src/ui/Details.tsx`, `src/ui/App.tsx` (typography edit wiring)
- Test: `src/ui/ValueField.test.tsx`, `src/ui/sections/TypographySection.test.tsx` (rewrite), `src/ui/App.test.tsx`

**Interfaces:**
- Consumes (Task 1): `Scope`, `SameStyle` from `src/ui/drawers/Drawer.tsx`; App's `typeScope`, `setTypeScope`, `typeSame`. Existing: `parseFontSize(text, rootFontSize): number | null`, `parseLineHeight(text, rootFontSize): string | null`, `parseLetterSpacing(text): string | null`, `FONT_WEIGHTS` from `src/lib/edit-values.ts`; `EditStore.applyTo(els, property, value, tag?)`, `EditStore.isEdited(el, property?)`; `formatNumber`, `pxToRem` from `src/lib/units.ts`; `TypeProp` from `src/ui/drawers/TypographyDrawer.tsx`.
- Produces:
  - `ValueFieldProps` gains `stacked?: boolean` (label above the box; the label stays the scrub handle) and `suffix?: ReactNode` (rendered inside the box after the input).
  - `src/ui/sections/TypographySection.tsx`:
    ```ts
    export interface TypographyEdit {
      element: Element;
      edits: EditStore;
      locked: boolean;
      scope: Scope;
      matchCount: number | null;
      targets: () => Element[];
      onScope: (scope: Scope) => void;
      onOpenFont: () => void;
    }
    export interface TypographySectionProps {
      typography: TypographyInfo | null;
      rootFontSize: number;
      /** Absent = read-only (no boxes are editable, no scope switch). */
      edit?: TypographyEdit;
    }
    ```
  - `DetailsProps`: `onEditTypography: (focus: TypeProp) => void` is replaced by `onOpenFont: () => void` and gains `typeScope: Scope; onTypeScope: (s: Scope) => void; typeSame: SameStyle;`.

- [ ] **Step 1: Write the failing tests**

`src/ui/ValueField.test.tsx` — add (reuse the file's existing render helper/props):

```tsx
it('stacked puts the label above the box and keeps a suffix inside it', () => {
  render(
    <ValueField
      label="Size"
      display="16"
      number={16}
      step={1}
      edited={false}
      disabled={false}
      stacked
      suffix={<span>1rem</span>}
      parse={(t) => `${t}px`}
      toValue={(n) => `${n}px`}
      onCommit={() => {}}
    />,
  );
  const input = screen.getByLabelText('Size');
  const box = input.parentElement!;
  expect(box.textContent).toContain('1rem');
  expect(box.textContent).not.toContain('Size');
});
```

Rewrite `src/ui/sections/TypographySection.test.tsx`:

```tsx
import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { createEditStore } from '../../lib/style-edit';
import type { TypographyInfo } from '../../lib/types';
import { TypographySection, type TypographyEdit } from './TypographySection';

vi.mock('../../lib/trust', () => ({ isTrusted: () => true }));

const info: TypographyInfo = {
  declaredFamilies: ['Inter', 'sans-serif'],
  renderedFamily: 'sans-serif',
  isFallback: true,
  fontSize: 16,
  fontWeight: 700,
  lineHeight: null,
  letterSpacing: 0.5,
  textTransform: 'uppercase',
  color: { hex: '#ffffff', rgb: 'rgb(255 255 255)', hsl: 'hsl(0 0% 100%)', oklch: 'oklch(100% 0 0)' },
  colorVariable: '--ink',
  source: { kind: 'google', url: 'https://fonts.google.com/specimen/Inter' },
  contrast: { ratio: 8.59, aa: true, aaa: true, largeText: false, approximate: false },
};

const makeEdit = (over: Partial<TypographyEdit> = {}): TypographyEdit => {
  const element = document.createElement('p');
  document.body.appendChild(element);
  return {
    element,
    edits: createEditStore(),
    locked: false,
    scope: 'this',
    matchCount: 3,
    targets: () => [element],
    onScope: () => {},
    onOpenFont: () => {},
    ...over,
  };
};

describe('TypographySection (read-only)', () => {
  it('shows font box, fallback warning, values and contrast', () => {
    render(<TypographySection typography={info} rootFontSize={16} />);
    expect(screen.getByText('sans-serif')).toBeTruthy();
    expect(screen.getByText(/Fallback/)).toBeTruthy();
    expect((screen.getByLabelText('Size') as HTMLInputElement).value).toBe('16');
    expect(screen.getByText('1rem')).toBeTruthy();
    expect((screen.getByLabelText('Line height') as HTMLInputElement).value).toBe('normal');
    expect((screen.getByLabelText('Letter spacing') as HTMLInputElement).value).toBe('0.5');
    expect(screen.getByText('8.59:1')).toBeTruthy();
    expect(screen.getByText('AA pass')).toBeTruthy();
    expect(screen.getByText('AAA pass')).toBeTruthy();
    expect(screen.queryByText('var(--ink)')).toBeNull(); // text colour lives in Colors now
    expect((screen.getByLabelText('Size') as HTMLInputElement).disabled).toBe(true);
    expect(screen.queryByRole('group', { name: 'Apply to' })).toBeNull();
  });

  it('links the font source next to the Font label', () => {
    render(<TypographySection typography={info} rootFontSize={16} />);
    const link = screen.getByRole('link', { name: 'Google Fonts' });
    expect(link.getAttribute('href')).toBe('https://fonts.google.com/specimen/Inter');
    expect(link.getAttribute('rel')).toBe('noreferrer');
    expect(link.getAttribute('target')).toBe('_blank');
    expect(link.closest('button')).toBeNull();
  });

  it('renders no link when the source url is null', () => {
    render(<TypographySection typography={{ ...info, source: { kind: 'system', url: null } }} rootFontSize={16} />);
    expect(screen.queryByRole('link')).toBeNull();
    expect(screen.getByText('System / local')).toBeTruthy();
  });

  it('explains when there is no direct text', () => {
    render(<TypographySection typography={null} rootFontSize={16} />);
    expect(screen.getByText('No direct text in this element.')).toBeTruthy();
  });
});

describe('TypographySection editing', () => {
  it('typing a size writes font-size to every target', () => {
    const other = document.createElement('p');
    const edit = makeEdit();
    edit.targets = () => [edit.element, other];
    render(<TypographySection typography={info} rootFontSize={16} edit={edit} />);
    const size = screen.getByLabelText('Size');
    fireEvent.change(size, { target: { value: '20' } });
    fireEvent.keyDown(size, { key: 'Enter' });
    expect(edit.element.style.getPropertyValue('font-size')).toBe('20px');
    expect(other.style.getPropertyValue('font-size')).toBe('20px');
  });

  it('arrow keys nudge line height and letter spacing', () => {
    const edit = makeEdit();
    render(<TypographySection typography={{ ...info, lineHeight: 24 }} rootFontSize={16} edit={edit} />);
    fireEvent.keyDown(screen.getByLabelText('Line height'), { key: 'ArrowUp' });
    expect(edit.element.style.getPropertyValue('line-height')).toBe('25px');
    fireEvent.keyDown(screen.getByLabelText('Letter spacing'), { key: 'ArrowDown' });
    expect(edit.element.style.getPropertyValue('letter-spacing')).toBe('0.4px');
  });

  it('weight list writes font-weight and lists an off-list weight', () => {
    const edit = makeEdit();
    render(<TypographySection typography={{ ...info, fontWeight: 450 }} rootFontSize={16} edit={edit} />);
    const weight = screen.getByLabelText('Weight') as HTMLSelectElement;
    expect(weight.value).toBe('450');
    fireEvent.change(weight, { target: { value: '600' } });
    expect(edit.element.style.getPropertyValue('font-weight')).toBe('600');
  });

  it('Font box opens the font drawer', () => {
    const onOpenFont = vi.fn();
    render(<TypographySection typography={info} rootFontSize={16} edit={makeEdit({ onOpenFont })} />);
    fireEvent.click(screen.getByLabelText('Edit font'));
    expect(onOpenFont).toHaveBeenCalled();
  });

  it('scope switch shows the count and reports changes', () => {
    const onScope = vi.fn();
    render(<TypographySection typography={info} rootFontSize={16} edit={makeEdit({ onScope, matchCount: 12 })} />);
    expect(screen.getByRole('button', { name: 'This element' }).getAttribute('aria-pressed')).toBe('true');
    fireEvent.click(screen.getByRole('button', { name: 'Same style · 12' }));
    expect(onScope).toHaveBeenCalledWith('same');
  });

  it('marks edited boxes and locks everything in Before', () => {
    const edit = makeEdit();
    edit.edits.apply(edit.element, 'font-size', '20px');
    const { rerender } = render(<TypographySection typography={info} rootFontSize={16} edit={edit} />);
    expect(screen.getByLabelText('Size').getAttribute('data-edited')).toBe('true');
    rerender(<TypographySection typography={info} rootFontSize={16} edit={{ ...edit, locked: true }} />);
    expect((screen.getByLabelText('Size') as HTMLInputElement).disabled).toBe(true);
    expect((screen.getByLabelText('Weight') as HTMLSelectElement).disabled).toBe(true);
    expect((screen.getByLabelText('Edit font') as HTMLButtonElement).disabled).toBe(true);
    expect((screen.getByRole('button', { name: 'This element' }) as HTMLButtonElement).disabled).toBe(true);
    expect(screen.queryByText('✎')).toBeNull();
  });
});
```

Check the expected values against `parseLineHeight` / `parseLetterSpacing` / `nudgeValue` in `src/lib/edit-values.ts` before running (for example whether `parseLineHeight('25px', 16)` returns `'25px'`). If the library returns a different but correct string, use the library's exact output in the assertion; do not change the library.

`src/ui/App.test.tsx`: every `getByLabelText('Edit size')` that opens the typography drawer becomes `getByLabelText('Edit font')`. The Before test (`'Before toggle suspends edits and locks pencils'`) asserts `(screen.getByLabelText('Edit font') as HTMLButtonElement).disabled` instead of `Edit size`. Add:

```tsx
it('editing size in the panel box changes the page without opening a drawer', async () => {
  const { el } = await renderSelected();
  const size = screen.getByLabelText('Size');
  fireEvent.change(size, { target: { value: '22' } });
  fireEvent.keyDown(size, { key: 'Enter' });
  expect(el.style.getPropertyValue('font-size')).toBe('22px');
  expect(screen.queryByText('Edit typography')).toBeNull();
});

it('the section scope and the font drawer scope are the same', async () => {
  await renderSelected();
  const section = screen.getByLabelText('Edit font').closest('section')!;
  fireEvent.click(within(section).getByRole('button', { name: /Same style/ }));
  fireEvent.click(screen.getByLabelText('Edit font'));
  const drawer = screen.getByText('Edit typography').closest('div.flex.flex-col')!.parentElement!;
  expect(within(drawer).getByRole('button', { name: /Same style/ }).getAttribute('aria-pressed')).toBe('true');
});
```

Adjust the drawer lookup if needed: any query that finds the scope buttons inside the drawer (the drawer's group is labelled `Apply to`; the section's group is labelled `Apply typography to`) is fine.

- [ ] **Step 2: Run tests to verify they fail**

Run: `npx vitest run src/ui/ValueField.test.tsx src/ui/sections/TypographySection.test.tsx src/ui/App.test.tsx`
Expected: FAIL — no `stacked`/`suffix`, no `Size` input in the section, no `edit` prop.

- [ ] **Step 3: Implement**

`src/ui/ValueField.tsx` — add the two props and render:

```tsx
import { useRef, useState, type KeyboardEvent, type ReactNode } from 'react';
// interface: stacked?: boolean; suffix?: ReactNode;
// destructure: stacked = false, suffix,

  const labelEl = (
    <span
      className={`flex-none cursor-ew-resize select-none ${stacked ? 'text-[11px]' : 'text-[10px]'} ${
        stacked && edited ? 'font-medium text-sky-600 dark:text-sky-400' : 'text-neutral-500'
      }`}
      onPointerDown={/* unchanged */}
      onPointerMove={/* unchanged */}
      onPointerUp={/* unchanged */}
      onPointerCancel={/* unchanged */}
    >
      {label}
      {stacked && edited && ' ●'}
    </span>
  );
  const box = (inner: ReactNode) => (
    <label
      className={`flex h-[30px] min-w-0 flex-1 items-center gap-1.5 rounded-md border bg-white px-2 focus-within:outline focus-within:outline-2 focus-within:outline-sky-500 dark:bg-neutral-950 ${
        stacked && edited ? 'border-sky-500' : 'border-neutral-200 dark:border-neutral-700'
      }`}
    >
      {inner}
    </label>
  );
  const input = (/* the existing <input .../> unchanged */);

  if (!stacked) return box(<>{labelEl}{input}{suffix}</>);
  return (
    <div className="flex min-w-0 flex-col gap-1">
      {labelEl}
      {box(<>{input}{suffix}</>)}
    </div>
  );
```

Keep the pointer handler bodies exactly as they are today. The non-stacked output must stay identical to today's markup, so the drawer does not change.

`src/ui/sections/TypographySection.tsx` — full replacement:

```tsx
import type { ReactNode } from 'react';
import { FONT_WEIGHTS, parseFontSize, parseLetterSpacing, parseLineHeight } from '../../lib/edit-values';
import type { FontSourceKind, TypographyInfo } from '../../lib/types';
import type { EditStore } from '../../lib/style-edit';
import { formatNumber, pxToRem } from '../../lib/units';
import type { Scope } from '../drawers/Drawer';
import type { TypeProp } from '../drawers/TypographyDrawer';
import { Section } from '../Section';
import { ValueField } from '../ValueField';

const SOURCE_LABEL: Record<FontSourceKind, string> = {
  google: 'Google Fonts',
  adobe: 'Adobe Fonts',
  'self-hosted': 'Self-hosted',
  system: 'System / local',
};

const WEIGHT_NAME: Record<number, string> = {
  100: 'Thin',
  200: 'Extra Light',
  300: 'Light',
  400: 'Regular',
  500: 'Medium',
  600: 'Semi Bold',
  700: 'Bold',
  800: 'Extra Bold',
  900: 'Black',
};

export interface TypographyEdit {
  element: Element;
  edits: EditStore;
  locked: boolean;
  scope: Scope;
  matchCount: number | null;
  targets: () => Element[];
  onScope: (scope: Scope) => void;
  onOpenFont: () => void;
}

export interface TypographySectionProps {
  typography: TypographyInfo | null;
  rootFontSize: number;
  /** Absent = read-only (no boxes are editable, no scope switch). */
  edit?: TypographyEdit;
}

function Badge({ ok, children }: { ok: boolean; children: string }) {
  return (
    <span
      className={
        ok
          ? 'rounded bg-emerald-500/15 px-1.5 py-0.5 font-medium text-emerald-700 dark:text-emerald-400'
          : 'rounded bg-red-500/15 px-1.5 py-0.5 font-medium text-red-700 dark:text-red-400'
      }
    >
      {`${children} ${ok ? 'pass' : 'fail'}`}
    </span>
  );
}

const segment = (on: boolean) =>
  `h-[22px] rounded px-2 text-[11px] disabled:opacity-50 ${
    on
      ? 'bg-white font-semibold text-neutral-900 shadow-sm dark:bg-neutral-700 dark:text-white'
      : 'text-neutral-500 hover:text-neutral-800 dark:text-neutral-400 dark:hover:text-neutral-200'
  }`;

function ScopeSwitch({ edit }: { edit: TypographyEdit }) {
  return (
    <div role="group" aria-label="Apply typography to" className="flex gap-0.5 rounded-md border border-neutral-200 bg-neutral-50 p-0.5 dark:border-neutral-700 dark:bg-neutral-950">
      <button type="button" aria-pressed={edit.scope === 'this'} disabled={edit.locked} onClick={() => edit.onScope('this')} className={segment(edit.scope === 'this')}>
        This element
      </button>
      <button type="button" aria-pressed={edit.scope === 'same'} disabled={edit.locked} onClick={() => edit.onScope('same')} className={segment(edit.scope === 'same')}>
        {edit.matchCount === null ? 'Same style' : `Same style · ${edit.matchCount}`}
      </button>
    </div>
  );
}

function Field({ label, children }: { label: ReactNode; children: ReactNode }) {
  return (
    <div className="flex min-w-0 flex-col gap-1">
      <div className="text-[11px] text-neutral-500 dark:text-neutral-400">{label}</div>
      {children}
    </div>
  );
}

const unit = (text: string) => <span className="flex-none text-[11px] text-neutral-400">{text}</span>;
const rem = (text: string) => <span className="ml-auto flex-none font-mono text-[10px] text-neutral-400">{text}</span>;

export function TypographySection({ typography: t, rootFontSize, edit }: TypographySectionProps) {
  if (!t) {
    return (
      <Section title="Typography">
        <p className="text-neutral-500">No direct text in this element.</p>
      </Section>
    );
  }
  const readOnly = !edit || edit.locked;
  const edited = (p: TypeProp) => (edit ? edit.edits.isEdited(edit.element, p) : false);
  const write = (p: TypeProp, value: string | null) => {
    if (!edit || edit.locked || value === null) return;
    edit.edits.applyTo(edit.targets(), p, value);
  };
  const sizeValue = (text: string) => {
    const px = parseFontSize(text, rootFontSize);
    return px === null ? null : `${px}px`;
  };
  const weights = FONT_WEIGHTS.includes(t.fontWeight) ? FONT_WEIGHTS : [...FONT_WEIGHTS, t.fontWeight].sort((a, b) => a - b);
  const sourceLabel = SOURCE_LABEL[t.source.kind];

  return (
    <Section title="Typography" action={edit ? <ScopeSwitch edit={edit} /> : undefined}>
      <div className="flex flex-col gap-2.5">
        <Field
          label={
            <span className="flex items-center gap-1.5">
              Font
              {t.source.url ? (
                <a href={t.source.url} target="_blank" rel="noreferrer" className="ml-auto text-sky-600 underline dark:text-sky-400">
                  {sourceLabel}
                </a>
              ) : (
                <span className="ml-auto">{sourceLabel}</span>
              )}
            </span>
          }
        >
          <button
            type="button"
            aria-label="Edit font"
            data-edited={edited('font-family') ? 'true' : undefined}
            disabled={readOnly}
            onClick={() => edit?.onOpenFont()}
            className={`flex h-8 items-center gap-2 rounded-md border bg-white px-2.5 text-left text-[13px] disabled:cursor-default dark:bg-neutral-950 ${
              edited('font-family') ? 'border-sky-500' : 'border-neutral-200 dark:border-neutral-700'
            }`}
          >
            <span className="truncate font-medium">{t.renderedFamily}</span>
            {edit && (
              <svg aria-hidden="true" width="12" height="12" viewBox="0 0 12 12" className="ml-auto flex-none" fill="none" stroke="currentColor" strokeWidth="1.5">
                <path d="M3 4.5l3 3 3-3" />
              </svg>
            )}
          </button>
          {t.isFallback && (
            <span className="text-[11px] text-amber-600 dark:text-amber-400">Fallback (declared {t.declaredFamilies[0] ?? 'none'})</span>
          )}
        </Field>

        <div className="grid grid-cols-2 gap-2">
          <ValueField
            stacked
            label="Size"
            display={formatNumber(t.fontSize)}
            number={t.fontSize}
            step={1}
            edited={edited('font-size')}
            disabled={readOnly}
            suffix={<>{unit('px')}{rem(pxToRem(t.fontSize, rootFontSize))}</>}
            parse={sizeValue}
            toValue={(n) => sizeValue(String(n))}
            onCommit={(v) => write('font-size', v)}
          />
          <Field label={<span className={edited('font-weight') ? 'font-medium text-sky-600 dark:text-sky-400' : ''}>Weight{edited('font-weight') && ' ●'}</span>}>
            <select
              aria-label="Weight"
              value={String(t.fontWeight)}
              disabled={readOnly}
              onChange={(e) => write('font-weight', FONT_WEIGHTS.includes(Number(e.target.value)) ? e.target.value : null)}
              className={`h-[30px] w-full min-w-0 rounded-md border bg-white px-1.5 font-mono text-xs dark:bg-neutral-950 ${
                edited('font-weight') ? 'border-sky-500' : 'border-neutral-200 dark:border-neutral-700'
              }`}
            >
              {weights.map((w) => (
                <option key={w} value={String(w)}>
                  {WEIGHT_NAME[w] ? `${w} ${WEIGHT_NAME[w]}` : String(w)}
                </option>
              ))}
            </select>
          </Field>
          <ValueField
            stacked
            label="Line height"
            display={t.lineHeight === null ? 'normal' : formatNumber(t.lineHeight)}
            number={t.lineHeight ?? Math.round(t.fontSize * 1.2)}
            step={1}
            edited={edited('line-height')}
            disabled={readOnly}
            suffix={t.lineHeight === null ? undefined : <>{unit('px')}{rem(pxToRem(t.lineHeight, rootFontSize))}</>}
            parse={(text) => parseLineHeight(text, rootFontSize)}
            toValue={(n) => parseLineHeight(`${n}px`, rootFontSize)}
            onCommit={(v) => write('line-height', v)}
          />
          <ValueField
            stacked
            label="Letter spacing"
            display={t.letterSpacing === null ? 'normal' : formatNumber(t.letterSpacing)}
            number={t.letterSpacing ?? 0}
            step={0.1}
            edited={edited('letter-spacing')}
            disabled={readOnly}
            suffix={t.letterSpacing === null ? undefined : unit('px')}
            parse={parseLetterSpacing}
            toValue={(n) => parseLetterSpacing(`${n}px`)}
            onCommit={(v) => write('letter-spacing', v)}
          />
        </div>

        <dl className="grid grid-cols-[72px_1fr] items-center gap-x-2 gap-y-1.5">
          <dt className="text-neutral-500">Declared</dt>
          <dd className="truncate font-mono" title={t.declaredFamilies.join(', ')}>{t.declaredFamilies.join(', ')}</dd>
          <dt className="text-neutral-500">Transform</dt>
          <dd className="font-mono">{t.textTransform}</dd>
          <dt className="text-neutral-500">Contrast</dt>
          <dd className="flex flex-wrap items-center gap-1">
            <span className="font-mono">{`${t.contrast.ratio}:1`}</span>
            <Badge ok={t.contrast.aa}>AA</Badge>
            <Badge ok={t.contrast.aaa}>AAA</Badge>
            {t.contrast.largeText && <span className="text-neutral-500">large text</span>}
            {t.contrast.approximate && <span className="text-neutral-500">(approx., image behind)</span>}
          </dd>
        </dl>
      </div>
    </Section>
  );
}
```

Note (spec clarification, owner-approved spec section 3.4): the source link sits at the right of the Font label, not inside the Font box, because a link inside a button is invalid HTML and cannot be clicked separately.

`src/ui/Details.tsx`:

```tsx
import type { SameStyle, Scope } from './drawers/Drawer';
// DetailsProps: remove onEditTypography; add
//   onOpenFont: () => void;
//   typeScope: Scope;
//   onTypeScope: (scope: Scope) => void;
//   typeSame: SameStyle;
// render:
<TypographySection
  typography={data.typography}
  rootFontSize={data.rootFontSize}
  edit={{
    element: data.element,
    edits,
    locked,
    scope: typeScope,
    matchCount: typeScope === 'same' ? typeSame.get().length : typeSame.count,
    targets: () => (typeScope === 'this' ? [data.element] : typeSame.get()),
    onScope: onTypeScope,
    onOpenFont,
  }}
/>
```

Remove the now-unused `TypeProp` import from Details if tsc reports it.

`src/ui/App.tsx` — `<Details ...>`: replace `onEditTypography={...}` with:

```tsx
onOpenFont={() => selected && setDrawer({ kind: 'typography', focus: 'font-family', element: selected })}
typeScope={typeScope}
onTypeScope={setTypeScope}
typeSame={typeSame}
```

- [ ] **Step 4: Run tests to verify they pass**

Run: `npx vitest run` then `npx tsc --noEmit`
Expected: all pass. Any remaining failure that searched for a Typography pencil: update it to the box or `Edit font`, keeping the test's intent.

- [ ] **Step 5: Commit**

```bash
git add src/ui/ValueField.tsx src/ui/ValueField.test.tsx src/ui/sections/TypographySection.tsx src/ui/sections/TypographySection.test.tsx src/ui/Details.tsx src/ui/App.tsx src/ui/App.test.tsx
git commit -m "feat: typography as editable boxes with the scope switch on the section"
```

---

### Task 4: Docs and build

**Files:**
- Modify: `README.md` (Live edit section, lines 59-71; Manual QA checklist)
- Modify: `test-pages/live-edit.html` only if its on-page instructions mention ✎ pencils

- [ ] **Step 1: Update README Live edit text**

Replace the first paragraph of `## Live edit (Phase 4a)`:

```markdown
Select an element. In the Typography section, edit Size, Weight, Line height and Letter spacing right in their boxes; click the Font box to open the font list. In the Colors section, click a colour's swatch (text, background, border) to open the colour drawer. Click a colour's value box to copy it in the format picked on the Colors header (HEX, RGB, HSL or OKLCH; the panel remembers your choice).
```

Replace the "Apply to" bullet:

```markdown
- Apply to: "This element" or "Same style", on the Typography header (it also sets the font list's scope) and in the colour drawer. Same style means the same font, size, weight, line height and letter spacing for typography and text color, and the same tag and classes for background and border. A same-style edit is one edit: resetting it on any element resets all of them.
```

Add to the Manual QA checklist (next free numbers):

```markdown
- [ ] Typography boxes: typing a size and pressing Enter, ↑/↓, and dragging the "Size" label all change the page; Same style · N applies to all matches.
- [ ] Colors: the HEX/RGB/HSL/OKLCH tabs switch every colour; the choice is kept after closing and reopening the panel; the swatch opens the colour drawer; the value box copies.
```

- [ ] **Step 2: Check the QA page**

Run: `grep -n "✎\|pencil" test-pages/live-edit.html`
If it prints lines, reword them to "box" / "swatch" in the same style. If nothing prints, skip.

- [ ] **Step 3: Full gates**

Run: `npx vitest run`, `npx tsc --noEmit`, `npm run build`
Expected: all pass, build finishes.

- [ ] **Step 4: Commit**

```bash
git add README.md test-pages/live-edit.html
git commit -m "docs: panel boxes in README and QA checklist"
```

---

## Self-review (done while writing)

- Spec coverage: §3 Typography layout, editing, scope → Tasks 1 and 3; §4 Colors tabs, boxes, swatch, var, none, remembered format → Task 2; §5 approach (reuse ValueField, lift scope, useSameStyle) → Tasks 1 and 3; §6 constraints → Global Constraints; §7 acceptance → tests in Tasks 2-3, Task 4 gates and QA checklist.
- Spec clarification recorded in Task 3: source link sits on the Font label row (link inside a button is invalid).
- Names checked across tasks: `useSameStyle(Element | null, …)`, `SameStyle`, `Scope`, `typeScope`/`setTypeScope`/`typeSame`, `ColorFormat`, `colorFormatItem`, `isColorFormat`, `COLOR_FORMATS`, `TypographyEdit`, `onOpenFont`, `onTypeScope`, `onColorFormat`.
