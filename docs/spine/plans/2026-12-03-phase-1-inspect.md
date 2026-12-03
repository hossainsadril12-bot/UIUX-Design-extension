# Pixel Lens Phase 1 (Inspect) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use subagent-driven-dev (recommended) or executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Ship a Chrome + Firefox extension whose floating panel inspects any element on any page: hover/click selection, W×H and box model overlay, colors (HEX/RGB/HSL/OKLCH + CSS variable), typography (declared vs rendered font, source, contrast), a pixel picker, and click-to-copy for every value.

**Architecture:** WXT builds one codebase for both browsers (Manifest V3). A background script toggles the panel when the toolbar icon or Alt+Shift+I fires. A content script mounts a React app inside a WXT shadow-root UI, so site CSS cannot reach it. All reading and math lives in small pure modules under `src/lib/` (unit-tested with Vitest + happy-dom). Thin DOM adapters feed them, and React components under `src/ui/` only render their results.

**Tech Stack:** WXT 0.21.x, TypeScript 7, React 19, Tailwind CSS 3.4 (PostCSS), Vitest 5 + happy-dom + @testing-library/react, npm.

## Global Constraints

Copied from `SPEC.md`. Every task must respect them.

- Browsers: **Chrome** and **Firefox**.
- Framework: **WXT** (one codebase, builds both browsers, Manifest V3).
- Language: **TypeScript**. UI: **React + Tailwind CSS**. Package manager: **npm**.
- Panel is rendered inside a **Shadow DOM** so site CSS never breaks it.
- The user vibe codes, so prefer common, AI-friendly patterns.
- **Floating, draggable panel** drawn on top of the page (same code path in both browsers).
- Default dark theme, Figma Dev Mode feel, with a **light/dark toggle**.
- Open via toolbar icon or keyboard shortcut **Alt+Shift+I**.
- Single-key shortcuts while panel is open: `I` = inspect, `Esc` = exit. (`M` = measure is Phase 2. Do not bind it in this plan.)
- All values in **CSS px, corrected for browser zoom**, with **rem** shown beside px for type and spacing. (`getBoundingClientRect()` and `getComputedStyle()` already return CSS px that do not change with browser zoom. Use only those sources for sizes.)
- Color formats: HEX, RGB, HSL, OKLCH, plus the **CSS variable name** when the site uses one.
- Personal tool for now (loaded unpacked). Keep code clean enough to publish to the Chrome Web Store later.
- Known limits (accepted): no `chrome://` pages, settings pages or the Web Store. No cross-origin iframes. EyeDropper is Chrome-only, and Firefox uses the screenshot fallback.
- Source files use relative imports inside `src/lib` and `src/ui` (so Vitest needs no WXT plugin). Entrypoints may use `@/` and `#imports`.
- Every commit message ends with the trailer `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`.

**Security constraints** (from the `security-standard` skill, section 1 and 2, as they apply to a client-only extension):

- **No secrets in code.** API keys, tokens, passwords, signing secrets and connection strings live only in git-ignored env files and the host's secret store. Never in source, tests, docs, fixtures, client bundles or commit history.
- **No claim without proof.** A security fix is reported as fixed only when a test demonstrates it.
- No new dependency without need. Any new dependency has no known High/Critical advisory (run `npm audit` in Task 1 and Task 14).
- Project rules for this extension (stricter, allowed by the standard):
  - Page data never leaves the device. The extension makes **no network requests** of its own.
  - No remote code, no `eval`, no `new Function`, no `dangerouslySetInnerHTML`. Page strings are rendered only as React text.
  - Permissions are exactly `storage`, `activeTab` and host permission `<all_urls>`. Adding any other permission needs the owner's OK.
  - External links in the panel use `target="_blank" rel="noreferrer"`.

---

## File Structure and Seams

Each module below is one responsibility. The seam is the exported interface. The implementer must not rename or reshape a seam without updating this plan.

| File | Responsibility | Seam (exports) |
|---|---|---|
| `src/lib/types.ts` | Shared data types | `RGBA`, `ColorFormats`, `Edges`, `RectLike`, `BoxModel`, `BoxRects`, `StyleLike`, `ColorRole`, `ColorEntry`, `Crumb`, `FontSourceKind`, `FontSource`, `FontFaceInput`, `FontInputs`, `ContrastResult`, `TypographyInfo`, `InspectData` |
| `src/lib/messages.ts` | Extension message shapes | `ToContentMessage`, `ToBackgroundMessage`, `CaptureResponse`, `isToggleMessage`, `isCaptureMessage` |
| `src/lib/test-utils.ts` | Test helper | `fakeStyle` |
| `src/lib/color.ts` | Parse and format colors | `parseCssColor`, `formatColor`, `toHex`, `toRgbString`, `toHslString`, `toOklchString`, `toHsl`, `toOklch`, `srgbChannelToLinear`, `extractColorTokens` |
| `src/lib/contrast.ts` | WCAG contrast and compositing | `relativeLuminance`, `compositeOver`, `contrastRatio`, `isLargeText`, `resolveBackground`, `evaluateContrast` |
| `src/lib/units.ts` | px/rem formatting | `formatNumber`, `formatPx`, `pxToRem`, `edgesShorthand`, `readRootFontSize` |
| `src/lib/box-model.ts` | Box model math | `getBoxModel`, `getBoxRects` |
| `src/lib/element-tree.ts` | Wrapper skipping, tree moves, breadcrumb | `GetStyle`, `hasDirectText`, `isInvisibleWrapper`, `getParentTarget`, `getChildTarget`, `elementLabel`, `getBreadcrumb` |
| `src/lib/css-rules.ts` | Walk readable stylesheets | `walkRules`, `collectStyleRules` |
| `src/lib/css-vars.ts` | Find the CSS variable behind a color | `extractVarName`, `candidateProperties`, `findColorVariable` |
| `src/lib/typography.ts` | Font family logic (pure) | `parseFontFamilyList`, `isGenericFamily`, `normalizeFamily`, `detectRenderedFont`, `extractUrls`, `findFontSource` |
| `src/lib/font-dom.ts` | Font DOM adapter | `collectFontInputs`, `createFontAvailability` |
| `src/lib/inspect.ts` | Compose everything for one element | `InspectDeps`, `createInspectDeps`, `collectColors`, `inspectElement` |
| `src/lib/keyboard.ts` | Key to action mapping | `KeyAction`, `KeyInput`, `KeyState`, `mapKey`, `isEditableTarget` |
| `src/lib/clipboard.ts` | Copy text | `copyText` |
| `src/lib/theme.ts` | Persisted theme | `Theme`, `themeItem` |
| `src/lib/pixel-math.ts` | Screenshot coordinate math | `capturePoint` |
| `src/lib/pixel-pick.ts` | EyeDropper / screenshot picking | `hasEyeDropper`, `pickWithEyeDropper`, `captureTabPixel`, `nextFrames` |
| `src/ui/*` | React rendering only | listed per task |
| `src/entrypoints/background.ts` | Toolbar/shortcut toggle, tab capture | none (entrypoint) |
| `src/entrypoints/content/index.tsx` | Mount/unmount shadow-root UI | none (entrypoint) |

---

### Task 1: Scaffold the WXT project and toggle an empty panel

**Files:**
- Create: `package.json`, `wxt.config.ts`, `tsconfig.json`, `vitest.config.ts`, `tailwind.config.cjs`, `postcss.config.cjs`, `.gitignore`
- Create: `src/lib/types.ts`, `src/lib/messages.ts`, `src/lib/test-utils.ts`
- Create: `src/entrypoints/background.ts`, `src/entrypoints/content/index.tsx`, `src/entrypoints/content/style.css`, `src/ui/App.tsx`
- Test: `src/lib/messages.test.ts`

**Interfaces:**
- Consumes: nothing.
- Produces: every type in `src/lib/types.ts` (below, exact). `isToggleMessage(value: unknown): value is ToContentMessage`, `isCaptureMessage(value: unknown): value is ToBackgroundMessage`, `type CaptureResponse = { ok: true; dataUrl: string } | { ok: false; error: string }`, `fakeStyle(values: Record<string, string>): StyleLike`. `App` props `{ host: HTMLElement; onClose: () => void }`.

- [ ] **Step 1: Initialise git**

Run: `git init -b main`
Expected: `Initialized empty Git repository`

- [ ] **Step 2: Write `package.json`**

```json
{
  "name": "pixel-lens",
  "private": true,
  "version": "0.1.0",
  "type": "module",
  "scripts": {
    "dev": "wxt",
    "dev:firefox": "wxt -b firefox",
    "build": "wxt build",
    "build:firefox": "wxt build -b firefox",
    "zip": "wxt zip",
    "compile": "tsc --noEmit",
    "test": "vitest run",
    "postinstall": "wxt prepare"
  }
}
```

- [ ] **Step 3: Write the config files**

`wxt.config.ts`:

```ts
import { defineConfig } from 'wxt';

export default defineConfig({
  srcDir: 'src',
  modules: ['@wxt-dev/module-react'],
  manifestVersion: 3,
  manifest: ({ browser }) => ({
    name: 'Pixel Lens',
    description: 'Inspect colors, typography and measurements on any website.',
    permissions: ['storage', 'activeTab'],
    host_permissions: ['<all_urls>'],
    action: { default_title: 'Pixel Lens (Alt+Shift+I)' },
    commands: {
      _execute_action: {
        suggested_key: { default: 'Alt+Shift+I' },
        description: 'Toggle Pixel Lens',
      },
    },
    ...(browser === 'firefox'
      ? { browser_specific_settings: { gecko: { id: 'pixel-lens@local' } } }
      : {}),
  }),
});
```

`tsconfig.json`:

```json
{
  "extends": "./.wxt/tsconfig.json",
  "compilerOptions": {
    "jsx": "react-jsx",
    "strict": true
  }
}
```

`vitest.config.ts`:

```ts
import { defineConfig } from 'vitest/config';

export default defineConfig({
  oxc: { jsx: { runtime: 'automatic' } },
  test: {
    environment: 'happy-dom',
    globals: true,
    include: ['src/**/*.test.{ts,tsx}'],
  },
});
```

`tailwind.config.cjs`:

```js
/** @type {import('tailwindcss').Config} */
module.exports = {
  content: ['./src/**/*.{ts,tsx}'],
  darkMode: 'class',
  theme: { extend: {} },
  plugins: [],
};
```

`postcss.config.cjs` (the inline plugin turns `rem` into `px`, because inside a shadow root `rem` follows the *site's* root font size and would resize the panel on sites like `html { font-size: 62.5% }`):

```js
const remToPx = () => ({
  postcssPlugin: 'pixel-lens-rem-to-px',
  Declaration(decl) {
    if (decl.value.includes('rem')) {
      decl.value = decl.value.replace(/(-?\d*\.?\d+)rem\b/g, (_, n) => `${parseFloat(n) * 16}px`);
    }
  },
});
remToPx.postcss = true;

module.exports = {
  plugins: [require('tailwindcss'), remToPx()],
};
```

`.gitignore`:

```
node_modules/
.output/
.wxt/
*.log
.env
.env.*
```

- [ ] **Step 4: Install dependencies**

Run:

```bash
npm install react react-dom
npm install -D wxt @wxt-dev/module-react typescript @types/react @types/react-dom tailwindcss@^3.4 postcss vitest happy-dom @testing-library/react @testing-library/dom
```

Expected: install finishes, `wxt prepare` runs (postinstall) and creates `.wxt/`.

Run: `npm audit --omit=dev`
Expected: no High or Critical advisories. If there are any, stop and report them to the owner.

- [ ] **Step 5: Write shared types**

`src/lib/types.ts`:

```ts
/** r, g, b are integers 0–255. a is 0–1. */
export interface RGBA {
  r: number;
  g: number;
  b: number;
  a: number;
}

export interface ColorFormats {
  hex: string;
  rgb: string;
  hsl: string;
  oklch: string;
}

export interface Edges {
  top: number;
  right: number;
  bottom: number;
  left: number;
}

export interface RectLike {
  top: number;
  left: number;
  width: number;
  height: number;
}

/** width/height are the border-box size in CSS px. */
export interface BoxModel {
  width: number;
  height: number;
  margin: Edges;
  border: Edges;
  padding: Edges;
}

export interface BoxRects {
  margin: RectLike;
  border: RectLike;
  padding: RectLike;
  content: RectLike;
}

/** The part of CSSStyleDeclaration this project reads. */
export interface StyleLike {
  getPropertyValue(property: string): string;
}

export type ColorRole =
  | 'text'
  | 'background'
  | 'border'
  | 'outline'
  | 'shadow'
  | 'gradient'
  | 'fill'
  | 'stroke';

export interface ColorEntry {
  role: ColorRole;
  property: string;
  rgba: RGBA;
  formats: ColorFormats;
  /** e.g. "--brand", or null when no variable was found. */
  variable: string | null;
}

export interface Crumb {
  element: Element;
  label: string;
}

export type FontSourceKind = 'google' | 'adobe' | 'self-hosted' | 'system';

export interface FontSource {
  kind: FontSourceKind;
  url: string | null;
}

export interface FontFaceInput {
  family: string;
  src: string;
  /** URL that relative src urls resolve against. */
  baseUrl: string;
}

export interface FontInputs {
  stylesheetHrefs: string[];
  fontFaces: FontFaceInput[];
  /** Families registered in document.fonts (includes cross-origin faces). */
  webFontFamilies: string[];
}

export interface ContrastResult {
  /** Rounded to 2 decimals. */
  ratio: number;
  aa: boolean;
  aaa: boolean;
  largeText: boolean;
  /** True when a background image/gradient sits behind the text. */
  approximate: boolean;
}

export interface TypographyInfo {
  declaredFamilies: string[];
  renderedFamily: string;
  isFallback: boolean;
  fontSize: number;
  fontWeight: number;
  /** null = "normal". */
  lineHeight: number | null;
  /** null = "normal". */
  letterSpacing: number | null;
  textTransform: string;
  color: ColorFormats;
  colorVariable: string | null;
  source: FontSource;
  contrast: ContrastResult;
}

export interface InspectData {
  element: Element;
  tag: string;
  label: string;
  crumbs: Crumb[];
  box: BoxModel;
  colors: ColorEntry[];
  typography: TypographyInfo | null;
  rootFontSize: number;
}
```

`src/lib/test-utils.ts`:

```ts
import type { StyleLike } from './types';

export function fakeStyle(values: Record<string, string>): StyleLike {
  return { getPropertyValue: (property) => values[property] ?? '' };
}
```

- [ ] **Step 6: Write the failing message test**

`src/lib/messages.test.ts`:

```ts
import { describe, expect, it } from 'vitest';
import { isCaptureMessage, isToggleMessage } from './messages';

describe('isToggleMessage', () => {
  it('accepts the toggle message', () => {
    expect(isToggleMessage({ type: 'toggle-panel' })).toBe(true);
  });
  it('rejects other values', () => {
    expect(isToggleMessage({ type: 'other' })).toBe(false);
    expect(isToggleMessage(null)).toBe(false);
    expect(isToggleMessage('toggle-panel')).toBe(false);
  });
});

describe('isCaptureMessage', () => {
  it('accepts the capture message', () => {
    expect(isCaptureMessage({ type: 'capture-visible-tab' })).toBe(true);
  });
  it('rejects other values', () => {
    expect(isCaptureMessage({ type: 'toggle-panel' })).toBe(false);
    expect(isCaptureMessage(undefined)).toBe(false);
  });
});
```

- [ ] **Step 7: Run test to verify it fails**

Run: `npx vitest run src/lib/messages.test.ts`
Expected: FAIL, cannot resolve `./messages`.

- [ ] **Step 8: Implement messages**

`src/lib/messages.ts`:

```ts
export type ToContentMessage = { type: 'toggle-panel' };
export type ToBackgroundMessage = { type: 'capture-visible-tab' };
export type CaptureResponse = { ok: true; dataUrl: string } | { ok: false; error: string };

function hasType(value: unknown, type: string): boolean {
  return (
    typeof value === 'object' &&
    value !== null &&
    (value as { type?: unknown }).type === type
  );
}

export function isToggleMessage(value: unknown): value is ToContentMessage {
  return hasType(value, 'toggle-panel');
}

export function isCaptureMessage(value: unknown): value is ToBackgroundMessage {
  return hasType(value, 'capture-visible-tab');
}
```

- [ ] **Step 9: Run test to verify it passes**

Run: `npx vitest run src/lib/messages.test.ts`
Expected: PASS (4 tests).

- [ ] **Step 10: Write the entrypoints and placeholder App**

`src/entrypoints/background.ts`:

```ts
import { browser, defineBackground } from '#imports';

export default defineBackground(() => {
  browser.action.onClicked.addListener((tab) => {
    if (tab.id === undefined) return;
    browser.tabs.sendMessage(tab.id, { type: 'toggle-panel' }).catch(() => {
      // No content script: restricted page, or tab opened before install. Reload the tab.
    });
  });
});
```

`src/entrypoints/content/style.css`:

```css
@tailwind base;
@tailwind components;
@tailwind utilities;
```

`src/entrypoints/content/index.tsx`:

```tsx
import './style.css';
import ReactDOM from 'react-dom/client';
import {
  browser,
  createShadowRootUi,
  defineContentScript,
  type ShadowRootContentScriptUi,
} from '#imports';
import { isToggleMessage } from '@/lib/messages';
import { App } from '@/ui/App';

export default defineContentScript({
  matches: ['<all_urls>'],
  cssInjectionMode: 'ui',
  main(ctx) {
    let ui: ShadowRootContentScriptUi<ReactDOM.Root> | null = null;
    let opening = false;

    const close = () => {
      ui?.remove();
      ui = null;
    };

    const open = async () => {
      opening = true;
      try {
        ui = await createShadowRootUi(ctx, {
          name: 'pixel-lens-ui',
          position: 'inline',
          anchor: 'body',
          append: 'last',
          onMount(container, _shadow, shadowHost) {
            const root = ReactDOM.createRoot(container);
            root.render(<App host={shadowHost} onClose={close} />);
            return root;
          },
          onRemove(root) {
            root?.unmount();
          },
        });
        ui.mount();
      } finally {
        opening = false;
      }
    };

    browser.runtime.onMessage.addListener((message: unknown) => {
      if (!isToggleMessage(message) || opening) return;
      if (ui) close();
      else void open();
    });
  },
});
```

`src/ui/App.tsx` (placeholder, replaced in Task 10):

```tsx
export interface AppProps {
  host: HTMLElement;
  onClose: () => void;
}

export function App({ onClose }: AppProps) {
  return (
    <div className="pointer-events-auto fixed right-4 top-4 z-[2147483647] rounded-lg bg-neutral-900 p-4 font-sans text-sm text-white">
      Pixel Lens{' '}
      <button type="button" className="underline" onClick={onClose}>
        Close
      </button>
    </div>
  );
}
```

- [ ] **Step 11: Verify type check and both builds**

Run: `npm run compile`
Expected: exit 0.

Run: `npm run build`
Expected: `.output/chrome-mv3/manifest.json` exists, with `"manifest_version": 3`, the `_execute_action` command and `Alt+Shift+I`.

Run: `npm run build:firefox`
Expected: `.output/firefox-mv3/manifest.json` exists, with `browser_specific_settings.gecko.id` = `pixel-lens@local`.

- [ ] **Step 12: Manual smoke test in Chrome**

Run: `npm run dev`. WXT opens Chrome with the extension loaded. Open `https://example.com`, click the toolbar icon, and confirm the "Pixel Lens Close" box appears top-right. Press Alt+Shift+I and confirm it toggles. Click Close and confirm it disappears.

- [ ] **Step 13: Commit**

```bash
git add .
git commit -m "chore: scaffold WXT extension with panel toggle" -m "Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 2: Color parsing and formatting

**Files:**
- Create: `src/lib/color.ts`
- Test: `src/lib/color.test.ts`

**Interfaces:**
- Consumes: `RGBA`, `ColorFormats` from `src/lib/types.ts`.
- Produces:
  - `parseCssColor(input: string): RGBA | null`. Parses hex (3/4/6/8), `rgb()/rgba()`, `hsl()/hsla()`, `oklch()`, `oklab()`, `color(srgb …)`, `transparent`. Everything else returns `null`.
  - `formatColor(c: RGBA): ColorFormats`
  - `toHex(c: RGBA): string`, `toRgbString(c: RGBA): string`, `toHslString(c: RGBA): string`, `toOklchString(c: RGBA): string`
  - `toHsl(c: RGBA): { h: number; s: number; l: number }`, `toOklch(c: RGBA): { l: number; c: number; h: number }`
  - `srgbChannelToLinear(channel: number): number` (channel 0–255)
  - `extractColorTokens(value: string): string[]` (color substrings inside shadows/gradients)

- [ ] **Step 1: Write the failing tests**

`src/lib/color.test.ts`:

```ts
import { describe, expect, it } from 'vitest';
import { extractColorTokens, formatColor, parseCssColor } from './color';

describe('parseCssColor', () => {
  it('parses hex forms', () => {
    expect(parseCssColor('#f00')).toEqual({ r: 255, g: 0, b: 0, a: 1 });
    expect(parseCssColor('#3B82F6')).toEqual({ r: 59, g: 130, b: 246, a: 1 });
    expect(parseCssColor('#ff000080')?.a).toBeCloseTo(0.502, 3);
  });

  it('parses legacy and modern rgb', () => {
    expect(parseCssColor('rgb(255, 0, 0)')).toEqual({ r: 255, g: 0, b: 0, a: 1 });
    expect(parseCssColor('rgba(0, 0, 0, 0.5)')).toEqual({ r: 0, g: 0, b: 0, a: 0.5 });
    expect(parseCssColor('rgb(0 128 255 / 50%)')).toEqual({ r: 0, g: 128, b: 255, a: 0.5 });
  });

  it('parses hsl', () => {
    expect(parseCssColor('hsl(120 100% 50%)')).toEqual({ r: 0, g: 255, b: 0, a: 1 });
    expect(parseCssColor('hsla(240, 100%, 50%, 0.25)')).toEqual({ r: 0, g: 0, b: 255, a: 0.25 });
  });

  it('parses oklch close to sRGB red', () => {
    const c = parseCssColor('oklch(62.8% 0.2577 29.23)');
    expect(c).not.toBeNull();
    expect(Math.abs(c!.r - 255)).toBeLessThanOrEqual(1);
    expect(c!.g).toBeLessThanOrEqual(1);
    expect(c!.b).toBeLessThanOrEqual(1);
  });

  it('parses color(srgb) and transparent', () => {
    expect(parseCssColor('color(srgb 1 0 0)')).toEqual({ r: 255, g: 0, b: 0, a: 1 });
    expect(parseCssColor('transparent')).toEqual({ r: 0, g: 0, b: 0, a: 0 });
  });

  it('returns null for unsupported input', () => {
    expect(parseCssColor('red')).toBeNull();
    expect(parseCssColor('lab(50 20 30)')).toBeNull();
    expect(parseCssColor('')).toBeNull();
    expect(parseCssColor('rgb(a, b, c)')).toBeNull();
  });
});

describe('formatColor', () => {
  it('formats opaque red', () => {
    expect(formatColor({ r: 255, g: 0, b: 0, a: 1 })).toEqual({
      hex: '#ff0000',
      rgb: 'rgb(255 0 0)',
      hsl: 'hsl(0 100% 50%)',
      oklch: 'oklch(62.8% 0.258 29.2)',
    });
  });

  it('formats white with zero chroma and hue', () => {
    expect(formatColor({ r: 255, g: 255, b: 255, a: 1 }).oklch).toBe('oklch(100% 0 0)');
  });

  it('includes alpha', () => {
    const f = formatColor({ r: 0, g: 0, b: 0, a: 0.5 });
    expect(f.hex).toBe('#00000080');
    expect(f.rgb).toBe('rgb(0 0 0 / 0.5)');
    expect(f.hsl).toBe('hsl(0 0% 0% / 0.5)');
  });
});

describe('extractColorTokens', () => {
  it('finds colors in a box-shadow list', () => {
    expect(
      extractColorTokens('rgba(0, 0, 0, 0.1) 0px 1px 2px 0px, rgb(255, 0, 0) 0px 0px 0px 1px'),
    ).toEqual(['rgba(0, 0, 0, 0.1)', 'rgb(255, 0, 0)']);
  });

  it('finds colors in a gradient', () => {
    expect(
      extractColorTokens('linear-gradient(90deg, rgb(225, 29, 72) 0%, oklch(0.6 0.2 260) 100%)'),
    ).toEqual(['rgb(225, 29, 72)', 'oklch(0.6 0.2 260)']);
  });

  it('returns an empty list for none', () => {
    expect(extractColorTokens('none')).toEqual([]);
  });
});
```

- [ ] **Step 2: Run tests to verify they fail**

Run: `npx vitest run src/lib/color.test.ts`
Expected: FAIL, cannot resolve `./color`.

- [ ] **Step 3: Implement `color.ts`**

`src/lib/color.ts`:

```ts
import type { ColorFormats, RGBA } from './types';

const clamp = (n: number, min: number, max: number): number => Math.min(max, Math.max(min, n));
const round = (n: number, digits = 0): number => {
  const factor = 10 ** digits;
  return Math.round(n * factor) / factor;
};
const to255 = (n: number): number => clamp(Math.round(n), 0, 255);

export function srgbChannelToLinear(channel: number): number {
  const v = channel / 255;
  return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
}

function linearToSrgbChannel(v: number): number {
  const c = v <= 0.0031308 ? v * 12.92 : 1.055 * v ** (1 / 2.4) - 0.055;
  return to255(c * 255);
}

function parseHex(value: string): RGBA | null {
  const hex = value.slice(1);
  if (!/^[0-9a-f]+$/.test(hex)) return null;
  const full =
    hex.length === 3 || hex.length === 4
      ? hex
          .split('')
          .map((c) => c + c)
          .join('')
      : hex;
  if (full.length !== 6 && full.length !== 8) return null;
  const byte = (i: number) => parseInt(full.slice(i, i + 2), 16);
  return { r: byte(0), g: byte(2), b: byte(4), a: full.length === 8 ? byte(6) / 255 : 1 };
}

function splitArgs(body: string): { channels: string[]; alpha: string | null } {
  const slash = body.indexOf('/');
  const main = slash === -1 ? body : body.slice(0, slash);
  let alpha = slash === -1 ? null : body.slice(slash + 1).trim();
  const channels = main.split(/[\s,]+/).filter(Boolean);
  if (slash === -1 && body.includes(',') && channels.length === 4) {
    alpha = channels.pop() ?? null;
  }
  return { channels, alpha };
}

/** Number token. "50%" becomes 0.5 * percentScale. "none" is 0. */
function num(token: string, percentScale: number): number {
  if (token === 'none') return 0;
  if (token.endsWith('%')) return (parseFloat(token) / 100) * percentScale;
  return parseFloat(token);
}

function hue(token: string): number {
  if (token === 'none') return 0;
  if (token.endsWith('grad')) return parseFloat(token) * 0.9;
  if (token.endsWith('turn')) return parseFloat(token) * 360;
  if (token.endsWith('rad')) return (parseFloat(token) * 180) / Math.PI;
  return parseFloat(token);
}

function alphaOf(token: string | null): number {
  if (token === null) return 1;
  return clamp(num(token, 1), 0, 1);
}

function hslToRgb(h: number, s: number, l: number, a: number): RGBA {
  const sat = clamp(s, 0, 100) / 100;
  const light = clamp(l, 0, 100) / 100;
  const hh = ((h % 360) + 360) % 360;
  const k = (n: number) => (n + hh / 30) % 12;
  const chroma = sat * Math.min(light, 1 - light);
  const f = (n: number) => light - chroma * Math.max(-1, Math.min(k(n) - 3, 9 - k(n), 1));
  return { r: to255(f(0) * 255), g: to255(f(8) * 255), b: to255(f(4) * 255), a };
}

function oklabToRgb(L: number, a: number, b: number, alpha: number): RGBA {
  const l_ = L + 0.3963377774 * a + 0.2158037573 * b;
  const m_ = L - 0.1055613458 * a - 0.0638541728 * b;
  const s_ = L - 0.0894841775 * a - 1.291485548 * b;
  const l = l_ ** 3;
  const m = m_ ** 3;
  const s = s_ ** 3;
  return {
    r: linearToSrgbChannel(4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s),
    g: linearToSrgbChannel(-1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s),
    b: linearToSrgbChannel(-0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s),
    a: alpha,
  };
}

function rgbToOklab(color: RGBA): { L: number; a: number; b: number } {
  const lr = srgbChannelToLinear(color.r);
  const lg = srgbChannelToLinear(color.g);
  const lb = srgbChannelToLinear(color.b);
  const l = Math.cbrt(0.4122214708 * lr + 0.5363325363 * lg + 0.0514459929 * lb);
  const m = Math.cbrt(0.2119034982 * lr + 0.6806995451 * lg + 0.1073969566 * lb);
  const s = Math.cbrt(0.0883024619 * lr + 0.2817188376 * lg + 0.6299787005 * lb);
  return {
    L: 0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s,
    a: 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s,
    b: 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s,
  };
}

export function parseCssColor(input: string): RGBA | null {
  const value = input.trim().toLowerCase();
  if (value === 'transparent') return { r: 0, g: 0, b: 0, a: 0 };
  if (value.startsWith('#')) return parseHex(value);
  const match = /^([a-z]+)\((.*)\)$/.exec(value);
  if (!match) return null;
  const fn = match[1];
  const { channels, alpha } = splitArgs(match[2]);
  const a = alphaOf(alpha);
  let result: RGBA | null = null;

  if ((fn === 'rgb' || fn === 'rgba') && channels.length === 3) {
    const [r, g, b] = channels.map((t) => to255(num(t, 255)));
    result = { r, g, b, a };
  } else if ((fn === 'hsl' || fn === 'hsla') && channels.length === 3) {
    result = hslToRgb(hue(channels[0]), num(channels[1], 100), num(channels[2], 100), a);
  } else if (fn === 'oklch' && channels.length === 3) {
    const L = num(channels[0], 1);
    const C = num(channels[1], 0.4);
    const H = (hue(channels[2]) * Math.PI) / 180;
    result = oklabToRgb(L, C * Math.cos(H), C * Math.sin(H), a);
  } else if (fn === 'oklab' && channels.length === 3) {
    result = oklabToRgb(num(channels[0], 1), num(channels[1], 0.4), num(channels[2], 0.4), a);
  } else if (fn === 'color' && channels.length === 4 && channels[0] === 'srgb') {
    const [r, g, b] = channels.slice(1).map((t) => to255(num(t, 1) * 255));
    result = { r, g, b, a };
  }

  if (!result || [result.r, result.g, result.b, result.a].some((n) => !Number.isFinite(n))) {
    return null;
  }
  return result;
}

export function toHsl(color: RGBA): { h: number; s: number; l: number } {
  const rn = color.r / 255;
  const gn = color.g / 255;
  const bn = color.b / 255;
  const max = Math.max(rn, gn, bn);
  const min = Math.min(rn, gn, bn);
  const l = (max + min) / 2;
  const d = max - min;
  if (d === 0) return { h: 0, s: 0, l: l * 100 };
  const s = d / (1 - Math.abs(2 * l - 1));
  let h: number;
  if (max === rn) h = ((gn - bn) / d) % 6;
  else if (max === gn) h = (bn - rn) / d + 2;
  else h = (rn - gn) / d + 4;
  return { h: (h * 60 + 360) % 360, s: s * 100, l: l * 100 };
}

export function toOklch(color: RGBA): { l: number; c: number; h: number } {
  const { L, a, b } = rgbToOklab(color);
  const c = Math.sqrt(a * a + b * b);
  const h = c < 1e-4 ? 0 : ((Math.atan2(b, a) * 180) / Math.PI + 360) % 360;
  return { l: L, c, h };
}

const hexByte = (n: number) => n.toString(16).padStart(2, '0');
const alphaPart = (a: number) => (a < 1 ? ` / ${round(a, 2)}` : '');

export function toHex(c: RGBA): string {
  const base = `#${hexByte(c.r)}${hexByte(c.g)}${hexByte(c.b)}`;
  return c.a < 1 ? `${base}${hexByte(Math.round(c.a * 255))}` : base;
}

export function toRgbString(c: RGBA): string {
  return `rgb(${c.r} ${c.g} ${c.b}${alphaPart(c.a)})`;
}

export function toHslString(c: RGBA): string {
  const { h, s, l } = toHsl(c);
  return `hsl(${round(h)} ${round(s)}% ${round(l)}%${alphaPart(c.a)})`;
}

export function toOklchString(c: RGBA): string {
  const { l, c: chroma, h } = toOklch(c);
  return `oklch(${round(l * 100, 1)}% ${round(chroma, 3)} ${round(h, 1)}${alphaPart(c.a)})`;
}

export function formatColor(c: RGBA): ColorFormats {
  return { hex: toHex(c), rgb: toRgbString(c), hsl: toHslString(c), oklch: toOklchString(c) };
}

export function extractColorTokens(value: string): string[] {
  return value.match(/#[0-9a-f]{3,8}\b|(?:rgba?|hsla?|oklch|oklab|lab|lch|color)\([^()]*\)/gi) ?? [];
}
```

- [ ] **Step 4: Run tests to verify they pass**

Run: `npx vitest run src/lib/color.test.ts`
Expected: PASS (all tests).

- [ ] **Step 5: Commit**

```bash
git add src/lib/color.ts src/lib/color.test.ts
git commit -m "feat: parse and format CSS colors (hex, rgb, hsl, oklch)" -m "Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 3: WCAG contrast and background compositing

**Files:**
- Create: `src/lib/contrast.ts`
- Test: `src/lib/contrast.test.ts`

**Interfaces:**
- Consumes: `srgbChannelToLinear` from `./color`. `RGBA`, `ContrastResult` from `./types`.
- Produces:
  - `relativeLuminance(c: RGBA): number`
  - `compositeOver(top: RGBA, bottom: RGBA): RGBA`
  - `contrastRatio(a: RGBA, b: RGBA): number` (unrounded, opaque inputs)
  - `isLargeText(fontSizePx: number, fontWeight: number): boolean`
  - `resolveBackground(layers: RGBA[]): RGBA`. Layers are ordered from the element outward. The result is composited over white and is opaque.
  - `evaluateContrast(fg: RGBA, bg: RGBA, largeText: boolean, approximate: boolean): ContrastResult`

- [ ] **Step 1: Write the failing tests**

`src/lib/contrast.test.ts`:

```ts
import { describe, expect, it } from 'vitest';
import {
  compositeOver,
  contrastRatio,
  evaluateContrast,
  isLargeText,
  resolveBackground,
} from './contrast';

const black = { r: 0, g: 0, b: 0, a: 1 };
const white = { r: 255, g: 255, b: 255, a: 1 };
const gray777 = { r: 119, g: 119, b: 119, a: 1 };
const gray767 = { r: 118, g: 118, b: 118, a: 1 };

describe('contrastRatio', () => {
  it('is 21 for black on white', () => {
    expect(contrastRatio(black, white)).toBeCloseTo(21, 5);
  });
  it('is symmetric', () => {
    expect(contrastRatio(white, gray777)).toBeCloseTo(contrastRatio(gray777, white), 10);
  });
});

describe('evaluateContrast', () => {
  it('fails AA for #777 on white at normal size', () => {
    const r = evaluateContrast(gray777, white, false, false);
    expect(r.ratio).toBe(4.48);
    expect(r.aa).toBe(false);
    expect(r.aaa).toBe(false);
  });
  it('passes AA for #777 on white as large text', () => {
    expect(evaluateContrast(gray777, white, true, false).aa).toBe(true);
  });
  it('passes AA for #767676 on white', () => {
    const r = evaluateContrast(gray767, white, false, true);
    expect(r.ratio).toBe(4.54);
    expect(r.aa).toBe(true);
    expect(r.approximate).toBe(true);
  });
  it('composites a translucent foreground first', () => {
    const r = evaluateContrast({ r: 0, g: 0, b: 0, a: 0 }, white, false, false);
    expect(r.ratio).toBe(1);
  });
});

describe('compositeOver', () => {
  it('mixes half red over blue', () => {
    expect(compositeOver({ r: 255, g: 0, b: 0, a: 0.5 }, { r: 0, g: 0, b: 255, a: 1 })).toEqual({
      r: 128,
      g: 0,
      b: 128,
      a: 1,
    });
  });
});

describe('resolveBackground', () => {
  it('defaults to white', () => {
    expect(resolveBackground([])).toEqual(white);
  });
  it('composites translucent layers over white', () => {
    expect(resolveBackground([{ r: 0, g: 0, b: 0, a: 0.5 }])).toEqual({ r: 128, g: 128, b: 128, a: 1 });
  });
  it('uses the outermost opaque layer under inner layers', () => {
    expect(resolveBackground([{ r: 255, g: 255, b: 255, a: 0.5 }, black])).toEqual({
      r: 128,
      g: 128,
      b: 128,
      a: 1,
    });
  });
});

describe('isLargeText', () => {
  it('follows WCAG thresholds', () => {
    expect(isLargeText(24, 400)).toBe(true);
    expect(isLargeText(18.66, 700)).toBe(true);
    expect(isLargeText(18.66, 400)).toBe(false);
    expect(isLargeText(16, 700)).toBe(false);
  });
});
```

- [ ] **Step 2: Run tests to verify they fail**

Run: `npx vitest run src/lib/contrast.test.ts`
Expected: FAIL, cannot resolve `./contrast`.

- [ ] **Step 3: Implement `contrast.ts`**

`src/lib/contrast.ts`:

```ts
import { srgbChannelToLinear } from './color';
import type { ContrastResult, RGBA } from './types';

const WHITE: RGBA = { r: 255, g: 255, b: 255, a: 1 };

export function relativeLuminance(c: RGBA): number {
  return (
    0.2126 * srgbChannelToLinear(c.r) +
    0.7152 * srgbChannelToLinear(c.g) +
    0.0722 * srgbChannelToLinear(c.b)
  );
}

export function compositeOver(top: RGBA, bottom: RGBA): RGBA {
  const a = top.a + bottom.a * (1 - top.a);
  if (a === 0) return { r: 0, g: 0, b: 0, a: 0 };
  const mix = (t: number, b: number) => Math.round((t * top.a + b * bottom.a * (1 - top.a)) / a);
  return { r: mix(top.r, bottom.r), g: mix(top.g, bottom.g), b: mix(top.b, bottom.b), a };
}

export function contrastRatio(a: RGBA, b: RGBA): number {
  const la = relativeLuminance(a);
  const lb = relativeLuminance(b);
  const hi = Math.max(la, lb);
  const lo = Math.min(la, lb);
  return (hi + 0.05) / (lo + 0.05);
}

export function isLargeText(fontSizePx: number, fontWeight: number): boolean {
  return fontSizePx >= 24 || (fontSizePx >= 18.66 && fontWeight >= 700);
}

export function resolveBackground(layers: RGBA[]): RGBA {
  let result = WHITE;
  for (let i = layers.length - 1; i >= 0; i--) {
    result = compositeOver(layers[i], result);
  }
  return result;
}

export function evaluateContrast(
  fg: RGBA,
  bg: RGBA,
  largeText: boolean,
  approximate: boolean,
): ContrastResult {
  const solidBg = compositeOver(bg, WHITE);
  const solidFg = compositeOver(fg, solidBg);
  const ratio = contrastRatio(solidFg, solidBg);
  return {
    ratio: Math.round(ratio * 100) / 100,
    aa: ratio >= (largeText ? 3 : 4.5),
    aaa: ratio >= (largeText ? 4.5 : 7),
    largeText,
    approximate,
  };
}
```

- [ ] **Step 4: Run tests to verify they pass**

Run: `npx vitest run src/lib/contrast.test.ts`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add src/lib/contrast.ts src/lib/contrast.test.ts
git commit -m "feat: WCAG contrast ratio and background compositing" -m "Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 4: Units and box model math

**Files:**
- Create: `src/lib/units.ts`, `src/lib/box-model.ts`
- Test: `src/lib/units.test.ts`, `src/lib/box-model.test.ts`

**Interfaces:**
- Consumes: `Edges`, `RectLike`, `BoxModel`, `BoxRects`, `StyleLike` from `./types`. `fakeStyle` from `./test-utils` (tests only).
- Produces:
  - `formatNumber(n: number, digits?: number): string` (default 2 decimals, trailing zeros dropped)
  - `formatPx(px: number): string`, e.g. `"12.35px"`
  - `pxToRem(px: number, rootFontSize: number): string`, e.g. `"1.5rem"` (3 decimals max)
  - `edgesShorthand(edges: Edges, format: (n: number) => string): string`, CSS 1–4 value shorthand
  - `readRootFontSize(doc?: Document): number` (falls back to 16)
  - `getBoxModel(style: StyleLike, rect: RectLike): BoxModel`
  - `getBoxRects(rect: RectLike, box: BoxModel): BoxRects`

- [ ] **Step 1: Write the failing tests**

`src/lib/units.test.ts`:

```ts
import { describe, expect, it } from 'vitest';
import { edgesShorthand, formatNumber, formatPx, pxToRem } from './units';

describe('units', () => {
  it('formats numbers', () => {
    expect(formatNumber(12.3456)).toBe('12.35');
    expect(formatNumber(4)).toBe('4');
    expect(formatNumber(-0)).toBe('0');
  });
  it('formats px', () => {
    expect(formatPx(12.3456)).toBe('12.35px');
    expect(formatPx(0)).toBe('0px');
  });
  it('converts px to rem', () => {
    expect(pxToRem(24, 16)).toBe('1.5rem');
    expect(pxToRem(10, 16)).toBe('0.625rem');
    expect(pxToRem(10, 0)).toBe('0rem');
  });
  it('builds CSS shorthand', () => {
    expect(edgesShorthand({ top: 0, right: 0, bottom: 0, left: 0 }, formatPx)).toBe('0px');
    expect(edgesShorthand({ top: 8, right: 16, bottom: 8, left: 16 }, formatPx)).toBe('8px 16px');
    expect(edgesShorthand({ top: 1, right: 2, bottom: 3, left: 2 }, formatPx)).toBe('1px 2px 3px');
    expect(edgesShorthand({ top: 1, right: 2, bottom: 3, left: 4 }, formatPx)).toBe('1px 2px 3px 4px');
    expect(
      edgesShorthand({ top: 8, right: 16, bottom: 8, left: 16 }, (n) => pxToRem(n, 16)),
    ).toBe('0.5rem 1rem');
  });
});
```

`src/lib/box-model.test.ts`:

```ts
import { describe, expect, it } from 'vitest';
import { getBoxModel, getBoxRects } from './box-model';
import { fakeStyle } from './test-utils';

const style = fakeStyle({
  'margin-top': '4px',
  'margin-right': '8px',
  'margin-bottom': '4px',
  'margin-left': '8px',
  'border-top-width': '1px',
  'border-right-width': '1px',
  'border-bottom-width': '1px',
  'border-left-width': '1px',
  'padding-top': '10px',
  'padding-right': '10px',
  'padding-bottom': '10px',
  'padding-left': '10px',
});
const rect = { top: 100, left: 50, width: 200, height: 100 };

describe('getBoxModel', () => {
  it('reads all edges', () => {
    expect(getBoxModel(style, rect)).toEqual({
      width: 200,
      height: 100,
      margin: { top: 4, right: 8, bottom: 4, left: 8 },
      border: { top: 1, right: 1, bottom: 1, left: 1 },
      padding: { top: 10, right: 10, bottom: 10, left: 10 },
    });
  });
  it('treats missing values as 0', () => {
    expect(getBoxModel(fakeStyle({}), rect).margin).toEqual({ top: 0, right: 0, bottom: 0, left: 0 });
  });
});

describe('getBoxRects', () => {
  it('derives margin, padding and content boxes from the border box', () => {
    const rects = getBoxRects(rect, getBoxModel(style, rect));
    expect(rects.border).toEqual(rect);
    expect(rects.margin).toEqual({ top: 96, left: 42, width: 216, height: 108 });
    expect(rects.padding).toEqual({ top: 101, left: 51, width: 198, height: 98 });
    expect(rects.content).toEqual({ top: 111, left: 61, width: 178, height: 78 });
  });
});
```

- [ ] **Step 2: Run tests to verify they fail**

Run: `npx vitest run src/lib/units.test.ts src/lib/box-model.test.ts`
Expected: FAIL, modules not found.

- [ ] **Step 3: Implement `units.ts` and `box-model.ts`**

`src/lib/units.ts`:

```ts
import type { Edges } from './types';

export function formatNumber(n: number, digits = 2): string {
  const factor = 10 ** digits;
  return String(Math.round(n * factor) / factor);
}

export function formatPx(px: number): string {
  return `${formatNumber(px)}px`;
}

export function pxToRem(px: number, rootFontSize: number): string {
  if (!(rootFontSize > 0)) return '0rem';
  return `${formatNumber(px / rootFontSize, 3)}rem`;
}

export function edgesShorthand(edges: Edges, format: (n: number) => string): string {
  const [t, r, b, l] = [edges.top, edges.right, edges.bottom, edges.left].map(format);
  if (t === r && r === b && b === l) return t;
  if (t === b && r === l) return `${t} ${r}`;
  if (r === l) return `${t} ${r} ${b}`;
  return `${t} ${r} ${b} ${l}`;
}

export function readRootFontSize(doc: Document = document): number {
  const view = doc.defaultView ?? window;
  const value = parseFloat(view.getComputedStyle(doc.documentElement).fontSize);
  return Number.isFinite(value) && value > 0 ? value : 16;
}
```

`src/lib/box-model.ts`:

```ts
import type { BoxModel, BoxRects, Edges, RectLike, StyleLike } from './types';

const px = (style: StyleLike, property: string): number => {
  const value = parseFloat(style.getPropertyValue(property));
  return Number.isFinite(value) ? value : 0;
};

const edges = (style: StyleLike, prefix: string, suffix = ''): Edges => ({
  top: px(style, `${prefix}-top${suffix}`),
  right: px(style, `${prefix}-right${suffix}`),
  bottom: px(style, `${prefix}-bottom${suffix}`),
  left: px(style, `${prefix}-left${suffix}`),
});

export function getBoxModel(style: StyleLike, rect: RectLike): BoxModel {
  return {
    width: rect.width,
    height: rect.height,
    margin: edges(style, 'margin'),
    border: edges(style, 'border', '-width'),
    padding: edges(style, 'padding'),
  };
}

/** sign 1 grows the rect by the edges, -1 shrinks it. */
function adjust(rect: RectLike, e: Edges, sign: 1 | -1): RectLike {
  return {
    top: rect.top - sign * e.top,
    left: rect.left - sign * e.left,
    width: Math.max(0, rect.width + sign * (e.left + e.right)),
    height: Math.max(0, rect.height + sign * (e.top + e.bottom)),
  };
}

export function getBoxRects(rect: RectLike, box: BoxModel): BoxRects {
  const border: RectLike = { top: rect.top, left: rect.left, width: rect.width, height: rect.height };
  const padding = adjust(border, box.border, -1);
  return {
    margin: adjust(border, box.margin, 1),
    border,
    padding,
    content: adjust(padding, box.padding, -1),
  };
}
```

- [ ] **Step 4: Run tests to verify they pass**

Run: `npx vitest run src/lib/units.test.ts src/lib/box-model.test.ts`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add src/lib/units.ts src/lib/units.test.ts src/lib/box-model.ts src/lib/box-model.test.ts
git commit -m "feat: px/rem formatting and box model math" -m "Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 5: Element tree (wrapper skipping, parent/child moves, breadcrumb)

**Files:**
- Create: `src/lib/element-tree.ts`
- Test: `src/lib/element-tree.test.ts`

**Interfaces:**
- Consumes: `parseCssColor` from `./color`. `Crumb`, `StyleLike` from `./types`. `fakeStyle` (tests).
- Produces:
  - `type GetStyle = (el: Element) => StyleLike`
  - `hasDirectText(el: Element): boolean`
  - `isInvisibleWrapper(el: Element, style: StyleLike): boolean`. True when the element has visual children, no direct text, zero padding, zero border, a transparent background, no background-image and no box-shadow.
  - `getParentTarget(el: Element, getStyle?: GetStyle): Element | null`. Skips wrappers, stops at `<body>`, and returns null above body.
  - `getChildTarget(el: Element, getStyle?: GetStyle): Element | null`. First visual child, descending through wrappers.
  - `elementLabel(el: Element): string`, e.g. `button#buy`, `span.a.b` (max 2 classes)
  - `getBreadcrumb(el: Element): Crumb[]`. Runs from `<body>` down to `el`.

- [ ] **Step 1: Write the failing tests**

`src/lib/element-tree.test.ts`:

```ts
import { beforeEach, describe, expect, it } from 'vitest';
import {
  elementLabel,
  getBreadcrumb,
  getChildTarget,
  getParentTarget,
  hasDirectText,
  isInvisibleWrapper,
} from './element-tree';
import { fakeStyle } from './test-utils';

const getStyle = (el: Element) =>
  fakeStyle(el.hasAttribute('data-padded') ? { 'padding-top': '8px' } : {});

const make = (html: string): Element => {
  const holder = document.createElement('div');
  holder.innerHTML = html;
  return holder.firstElementChild!;
};

describe('isInvisibleWrapper', () => {
  it('is true for a plain div around an element', () => {
    expect(isInvisibleWrapper(make('<div><span>x</span></div>'), fakeStyle({}))).toBe(true);
  });
  it('is false when the element has direct text', () => {
    expect(isInvisibleWrapper(make('<div>hi <span>x</span></div>'), fakeStyle({}))).toBe(false);
  });
  it('is false for a leaf element', () => {
    expect(isInvisibleWrapper(make('<div></div>'), fakeStyle({}))).toBe(false);
  });
  it('is false with padding, border, background, image or shadow', () => {
    const el = make('<div><span>x</span></div>');
    expect(isInvisibleWrapper(el, fakeStyle({ 'padding-left': '4px' }))).toBe(false);
    expect(isInvisibleWrapper(el, fakeStyle({ 'border-top-width': '1px' }))).toBe(false);
    expect(isInvisibleWrapper(el, fakeStyle({ 'background-color': 'rgb(255, 255, 255)' }))).toBe(false);
    expect(isInvisibleWrapper(el, fakeStyle({ 'background-image': 'linear-gradient(red, blue)' }))).toBe(false);
    expect(isInvisibleWrapper(el, fakeStyle({ 'box-shadow': 'rgb(0, 0, 0) 0px 1px 2px 0px' }))).toBe(false);
  });
  it('treats rgba(0, 0, 0, 0) as transparent', () => {
    const el = make('<div><span>x</span></div>');
    expect(isInvisibleWrapper(el, fakeStyle({ 'background-color': 'rgba(0, 0, 0, 0)' }))).toBe(true);
  });
  it('ignores script and style children', () => {
    expect(isInvisibleWrapper(make('<div><style></style></div>'), fakeStyle({}))).toBe(false);
  });
});

describe('tree moves', () => {
  beforeEach(() => {
    document.body.innerHTML = `
      <main id="main" data-padded>
        <div id="w1"><div id="w2"><button id="btn" class="btn primary large">Buy</button></div></div>
      </main>`;
  });

  it('moves to the parent and skips wrappers', () => {
    expect(getParentTarget(document.getElementById('btn')!, getStyle)?.id).toBe('main');
  });
  it('moves from a top-level element to body, then stops', () => {
    expect(getParentTarget(document.getElementById('main')!, getStyle)).toBe(document.body);
    expect(getParentTarget(document.body, getStyle)).toBeNull();
  });
  it('moves to the first child and skips wrappers', () => {
    expect(getChildTarget(document.getElementById('main')!, getStyle)?.id).toBe('btn');
    expect(getChildTarget(document.getElementById('btn')!, getStyle)).toBeNull();
  });
  it('builds a breadcrumb from body', () => {
    const labels = getBreadcrumb(document.getElementById('btn')!).map((c) => c.label);
    expect(labels).toEqual(['body', 'main#main', 'div#w1', 'div#w2', 'button#btn']);
  });
});

describe('labels and text', () => {
  it('labels with up to two classes', () => {
    expect(elementLabel(make('<span class="a b c"></span>'))).toBe('span.a.b');
    expect(elementLabel(make('<p></p>'))).toBe('p');
  });
  it('detects direct text', () => {
    expect(hasDirectText(make('<p>Hello</p>'))).toBe(true);
    expect(hasDirectText(make('<p>  <b>x</b> </p>'))).toBe(false);
  });
});
```

- [ ] **Step 2: Run tests to verify they fail**

Run: `npx vitest run src/lib/element-tree.test.ts`
Expected: FAIL, module not found.

- [ ] **Step 3: Implement `element-tree.ts`**

`src/lib/element-tree.ts`:

```ts
import { parseCssColor } from './color';
import type { Crumb, StyleLike } from './types';

export type GetStyle = (el: Element) => StyleLike;

const NON_VISUAL = new Set(['SCRIPT', 'STYLE', 'TEMPLATE', 'NOSCRIPT', 'LINK', 'META']);
const SIDES = ['top', 'right', 'bottom', 'left'];

const defaultGetStyle: GetStyle = (el) =>
  (el.ownerDocument.defaultView ?? window).getComputedStyle(el);

export function hasDirectText(el: Element): boolean {
  return Array.from(el.childNodes).some(
    (node) => node.nodeType === 3 && (node.textContent ?? '').trim() !== '',
  );
}

function visualChildren(el: Element): Element[] {
  return Array.from(el.children).filter((child) => !NON_VISUAL.has(child.tagName.toUpperCase()));
}

const allZero = (style: StyleLike, properties: string[]): boolean =>
  properties.every((p) => (parseFloat(style.getPropertyValue(p)) || 0) === 0);

export function isInvisibleWrapper(el: Element, style: StyleLike): boolean {
  if (visualChildren(el).length === 0 || hasDirectText(el)) return false;
  if (!allZero(style, SIDES.map((s) => `padding-${s}`))) return false;
  if (!allZero(style, SIDES.map((s) => `border-${s}-width`))) return false;
  const bg = parseCssColor(style.getPropertyValue('background-color') || 'transparent');
  if (!bg || bg.a > 0) return false;
  const image = style.getPropertyValue('background-image');
  if (image && image !== 'none') return false;
  const shadow = style.getPropertyValue('box-shadow');
  if (shadow && shadow !== 'none') return false;
  return true;
}

export function getParentTarget(el: Element, getStyle: GetStyle = defaultGetStyle): Element | null {
  const doc = el.ownerDocument;
  let current = el.parentElement;
  while (current && current !== doc.body && isInvisibleWrapper(current, getStyle(current))) {
    current = current.parentElement;
  }
  if (!current || current === doc.documentElement) return null;
  return current;
}

export function getChildTarget(el: Element, getStyle: GetStyle = defaultGetStyle): Element | null {
  let current: Element | undefined = visualChildren(el)[0];
  while (current && isInvisibleWrapper(current, getStyle(current))) {
    current = visualChildren(current)[0];
  }
  return current ?? null;
}

export function elementLabel(el: Element): string {
  const tag = el.tagName.toLowerCase();
  if (el.id) return `${tag}#${el.id}`;
  const classes = Array.from(el.classList).slice(0, 2);
  return classes.length > 0 ? `${tag}.${classes.join('.')}` : tag;
}

export function getBreadcrumb(el: Element): Crumb[] {
  const root = el.ownerDocument.documentElement;
  const crumbs: Crumb[] = [];
  let current: Element | null = el;
  while (current && current !== root) {
    crumbs.unshift({ element: current, label: elementLabel(current) });
    current = current.parentElement;
  }
  return crumbs;
}
```

- [ ] **Step 4: Run tests to verify they pass**

Run: `npx vitest run src/lib/element-tree.test.ts`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add src/lib/element-tree.ts src/lib/element-tree.test.ts
git commit -m "feat: element tree moves with invisible-wrapper skipping and breadcrumb" -m "Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 6: Stylesheet walker and CSS variable lookup

**Files:**
- Create: `src/lib/css-rules.ts`, `src/lib/css-vars.ts`
- Test: `src/lib/css-vars.test.ts`

**Interfaces:**
- Consumes: nothing beyond the DOM.
- Produces:
  - `walkRules(doc: Document, visit: (rule: CSSRule) => void): void`. Visits every readable rule. It skips cross-origin sheets (they throw), disabled sheets, and `@media` blocks that do not match. It follows `@import` and other grouping rules.
  - `collectStyleRules(doc: Document): CSSStyleRule[]` (document order)
  - `extractVarName(value: string): string | null`. `'var(--brand, #fff)'` gives `'--brand'`.
  - `candidateProperties(property: string): string[]`. Longhand first, then shorthands that can carry it.
  - `findColorVariable(el: Element, property: string, rules: CSSStyleRule[]): string | null`. Best effort: inline style wins, then the *last* matching rule that declares the property (specificity is ignored). For `color`, `fill` and `stroke` it walks up to ancestors when the element does not declare the property.

- [ ] **Step 1: Write the failing tests**

`src/lib/css-vars.test.ts`:

```ts
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { collectStyleRules } from './css-rules';
import { candidateProperties, extractVarName, findColorVariable } from './css-vars';

let styleEl: HTMLStyleElement;

beforeEach(() => {
  styleEl = document.createElement('style');
  styleEl.textContent = `
    :root { --brand: #3b82f6; }
    .btn { background-color: var(--brand); color: white; }
    .btn.alt { background-color: #000000; }
    .card { border-top-color: var(--line, #cccccc); }
    .text-scope { color: var(--ink); }
    @media (min-width: 1px) { .m { color: var(--media); } }
    @media (max-width: 1px) { .m { color: var(--never); } }
  `;
  document.head.appendChild(styleEl);
  document.body.innerHTML = `
    <button id="b1" class="btn">One</button>
    <button id="b2" class="btn alt">Two</button>
    <div id="card" class="card">Card</div>
    <div class="text-scope"><span id="child">Child</span></div>
    <p id="m" class="m">Media</p>
    <p id="inline" style="color: var(--inline)">Inline</p>`;
});

afterEach(() => {
  styleEl.remove();
});

const byId = (id: string) => document.getElementById(id)!;

describe('extractVarName', () => {
  it('reads the first variable name', () => {
    expect(extractVarName('var(--brand, #fff)')).toBe('--brand');
    expect(extractVarName('1px solid var( --line )')).toBe('--line');
    expect(extractVarName('rgb(0, 0, 0)')).toBeNull();
  });
});

describe('candidateProperties', () => {
  it('includes shorthands', () => {
    expect(candidateProperties('background-color')).toEqual(['background-color', 'background']);
    expect(candidateProperties('border-left-color')).toEqual([
      'border-left-color',
      'border-color',
      'border-left',
      'border',
    ]);
    expect(candidateProperties('color')).toEqual(['color']);
  });
});

describe('findColorVariable', () => {
  it('finds a variable on a matching rule', () => {
    const rules = collectStyleRules(document);
    expect(findColorVariable(byId('b1'), 'background-color', rules)).toBe('--brand');
  });
  it('lets a later literal value override an earlier variable', () => {
    const rules = collectStyleRules(document);
    expect(findColorVariable(byId('b2'), 'background-color', rules)).toBeNull();
  });
  it('finds border variables', () => {
    const rules = collectStyleRules(document);
    expect(findColorVariable(byId('card'), 'border-top-color', rules)).toBe('--line');
  });
  it('inherits color variables from ancestors', () => {
    const rules = collectStyleRules(document);
    expect(findColorVariable(byId('child'), 'color', rules)).toBe('--ink');
  });
  it('respects media queries', () => {
    const rules = collectStyleRules(document);
    expect(findColorVariable(byId('m'), 'color', rules)).toBe('--media');
  });
  it('reads inline styles first', () => {
    const rules = collectStyleRules(document);
    expect(findColorVariable(byId('inline'), 'color', rules)).toBe('--inline');
  });
  it('does not inherit non-inherited properties', () => {
    const rules = collectStyleRules(document);
    expect(findColorVariable(byId('child'), 'background-color', rules)).toBeNull();
  });
});
```

- [ ] **Step 2: Run tests to verify they fail**

Run: `npx vitest run src/lib/css-vars.test.ts`
Expected: FAIL, modules not found.

- [ ] **Step 3: Implement `css-rules.ts` and `css-vars.ts`**

`src/lib/css-rules.ts`:

```ts
const STYLE_RULE = 1;
const IMPORT_RULE = 3;
const MEDIA_RULE = 4;

export function walkRules(doc: Document, visit: (rule: CSSRule) => void): void {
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
      return; // cross-origin stylesheet
    }
    walk(rules);
  };

  const walk = (rules: CSSRuleList): void => {
    for (const rule of Array.from(rules)) {
      visit(rule);
      if (rule.type === IMPORT_RULE) {
        const sheet = (rule as CSSImportRule).styleSheet;
        if (sheet) readSheet(sheet);
        continue;
      }
      if (rule.type === MEDIA_RULE && !mediaMatches((rule as CSSMediaRule).media.mediaText)) {
        continue;
      }
      if (rule.type !== STYLE_RULE && 'cssRules' in rule) {
        walk((rule as CSSGroupingRule).cssRules);
      }
    }
  };

  for (const sheet of Array.from(doc.styleSheets)) readSheet(sheet);
}

export function collectStyleRules(doc: Document): CSSStyleRule[] {
  const out: CSSStyleRule[] = [];
  walkRules(doc, (rule) => {
    if (rule.type === STYLE_RULE) out.push(rule as CSSStyleRule);
  });
  return out;
}
```

`src/lib/css-vars.ts`:

```ts
const INHERITED = new Set(['color', 'fill', 'stroke']);

export function extractVarName(value: string): string | null {
  const match = /var\(\s*(--[\w-]+)/.exec(value);
  return match ? match[1] : null;
}

export function candidateProperties(property: string): string[] {
  if (property === 'background-color') return ['background-color', 'background'];
  if (property === 'outline-color') return ['outline-color', 'outline'];
  const border = /^border-(top|right|bottom|left)-color$/.exec(property);
  if (border) return [property, 'border-color', `border-${border[1]}`, 'border'];
  return [property];
}

/** undefined = not declared here. null = declared without a variable. */
function readDeclaration(style: CSSStyleDeclaration, properties: string[]): string | null | undefined {
  for (const p of properties) {
    const value = style.getPropertyValue(p);
    if (value.trim() !== '') return extractVarName(value);
  }
  return undefined;
}

function declaredVariable(
  el: Element,
  properties: string[],
  rules: CSSStyleRule[],
): string | null | undefined {
  const inline = (el as HTMLElement).style as CSSStyleDeclaration | undefined;
  if (inline) {
    const fromInline = readDeclaration(inline, properties);
    if (fromInline !== undefined) return fromInline;
  }
  let found: string | null | undefined;
  for (const rule of rules) {
    let matches = false;
    try {
      matches = el.matches(rule.selectorText);
    } catch {
      matches = false;
    }
    if (!matches) continue;
    const result = readDeclaration(rule.style, properties);
    if (result !== undefined) found = result;
  }
  return found;
}

export function findColorVariable(
  el: Element,
  property: string,
  rules: CSSStyleRule[],
): string | null {
  const properties = candidateProperties(property);
  let current: Element | null = el;
  while (current) {
    const result = declaredVariable(current, properties, rules);
    if (result !== undefined) return result;
    if (!INHERITED.has(property)) return null;
    current = current.parentElement;
  }
  return null;
}
```

- [ ] **Step 4: Run tests to verify they pass**

Run: `npx vitest run src/lib/css-vars.test.ts`
Expected: PASS. If the media test fails only because happy-dom's `matchMedia` does not evaluate `min-width`, set the window size in the test (`window.happyDOM.setViewport({ width: 1024, height: 768 })` in `beforeEach`). Report that in the task report. Do not change the production code for it.

- [ ] **Step 5: Commit**

```bash
git add src/lib/css-rules.ts src/lib/css-vars.ts src/lib/css-vars.test.ts
git commit -m "feat: find CSS variables behind element colors" -m "Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 7: Typography (font families, rendered font, font source)

**Files:**
- Create: `src/lib/typography.ts`, `src/lib/font-dom.ts`
- Test: `src/lib/typography.test.ts`

**Interfaces:**
- Consumes: `FontInputs`, `FontSource` from `./types`. `walkRules` from `./css-rules` (font-dom only).
- Produces (pure, `typography.ts`):
  - `parseFontFamilyList(value: string): string[]` (unquoted names)
  - `isGenericFamily(family: string): boolean`
  - `normalizeFamily(family: string): string` (trimmed, unquoted, lowercase)
  - `detectRenderedFont(families: string[], isAvailable: (family: string) => boolean): { rendered: string; isFallback: boolean }`
  - `extractUrls(src: string): string[]`
  - `findFontSource(family: string, inputs: FontInputs): FontSource`
- Produces (DOM adapter, `font-dom.ts`, verified manually in Task 14):
  - `collectFontInputs(doc?: Document): FontInputs`
  - `createFontAvailability(doc?: Document): (family: string) => boolean`

- [ ] **Step 1: Write the failing tests**

`src/lib/typography.test.ts`:

```ts
import { describe, expect, it } from 'vitest';
import {
  detectRenderedFont,
  extractUrls,
  findFontSource,
  isGenericFamily,
  parseFontFamilyList,
} from './typography';
import type { FontInputs } from './types';

const empty: FontInputs = { stylesheetHrefs: [], fontFaces: [], webFontFamilies: [] };

describe('parseFontFamilyList', () => {
  it('splits and unquotes', () => {
    expect(parseFontFamilyList('"Inter Variable", Inter, system-ui, sans-serif')).toEqual([
      'Inter Variable',
      'Inter',
      'system-ui',
      'sans-serif',
    ]);
    expect(parseFontFamilyList("'Helvetica Neue',Arial")).toEqual(['Helvetica Neue', 'Arial']);
    expect(parseFontFamilyList('"Comma, Font", serif')).toEqual(['Comma, Font', 'serif']);
    expect(parseFontFamilyList('')).toEqual([]);
  });
});

describe('isGenericFamily', () => {
  it('knows generic families', () => {
    expect(isGenericFamily('Sans-Serif')).toBe(true);
    expect(isGenericFamily('ui-monospace')).toBe(true);
    expect(isGenericFamily('Inter')).toBe(false);
  });
});

describe('detectRenderedFont', () => {
  it('returns the first available family', () => {
    expect(detectRenderedFont(['Inter', 'Arial', 'sans-serif'], (f) => f === 'Inter')).toEqual({
      rendered: 'Inter',
      isFallback: false,
    });
  });
  it('flags a fallback', () => {
    expect(detectRenderedFont(['Inter', 'Arial', 'sans-serif'], (f) => f === 'Arial')).toEqual({
      rendered: 'Arial',
      isFallback: true,
    });
  });
  it('falls back to a generic family', () => {
    expect(detectRenderedFont(['Inter', 'sans-serif'], () => false)).toEqual({
      rendered: 'sans-serif',
      isFallback: true,
    });
  });
  it('reports the browser default when nothing matches', () => {
    expect(detectRenderedFont(['Nope'], () => false)).toEqual({
      rendered: 'browser default',
      isFallback: true,
    });
  });
});

describe('extractUrls', () => {
  it('reads every url()', () => {
    expect(extractUrls('url("/a.woff2") format("woff2"), url(b.woff)')).toEqual(['/a.woff2', 'b.woff']);
  });
});

describe('findFontSource', () => {
  const google: FontInputs = {
    ...empty,
    stylesheetHrefs: [
      'https://fonts.googleapis.com/css2?family=Inter:wght@400;700&family=Roboto+Mono&display=swap',
    ],
    webFontFamilies: ['Inter', 'Roboto Mono'],
  };

  it('detects Google Fonts from the stylesheet link', () => {
    expect(findFontSource('Inter', google)).toEqual({
      kind: 'google',
      url: 'https://fonts.google.com/specimen/Inter',
    });
    expect(findFontSource('Roboto Mono', google)).toEqual({
      kind: 'google',
      url: 'https://fonts.google.com/specimen/Roboto+Mono',
    });
  });

  it('detects self-hosted fonts and resolves the url', () => {
    const inputs: FontInputs = {
      ...empty,
      fontFaces: [
        {
          family: '"Brand Sans"',
          src: 'url("../fonts/brand.woff2") format("woff2")',
          baseUrl: 'https://example.com/css/site.css',
        },
      ],
      webFontFamilies: ['Brand Sans'],
    };
    expect(findFontSource('Brand Sans', inputs)).toEqual({
      kind: 'self-hosted',
      url: 'https://example.com/fonts/brand.woff2',
    });
  });

  it('detects Adobe Fonts from a Typekit stylesheet', () => {
    const inputs: FontInputs = {
      ...empty,
      stylesheetHrefs: ['https://use.typekit.net/abc1234.css'],
      webFontFamilies: ['proxima-nova'],
    };
    expect(findFontSource('proxima-nova', inputs)).toEqual({
      kind: 'adobe',
      url: 'https://fonts.adobe.com/search?query=proxima-nova',
    });
  });

  it('reports system fonts', () => {
    expect(findFontSource('Arial', empty)).toEqual({ kind: 'system', url: null });
    expect(findFontSource('sans-serif', google)).toEqual({ kind: 'system', url: null });
  });

  it('reports an unreadable web font as self-hosted without a url', () => {
    expect(findFontSource('Mystery', { ...empty, webFontFamilies: ['Mystery'] })).toEqual({
      kind: 'self-hosted',
      url: null,
    });
  });
});
```

- [ ] **Step 2: Run tests to verify they fail**

Run: `npx vitest run src/lib/typography.test.ts`
Expected: FAIL, module not found.

- [ ] **Step 3: Implement `typography.ts`**

`src/lib/typography.ts`:

```ts
import type { FontInputs, FontSource } from './types';

const GENERIC = new Set([
  'serif',
  'sans-serif',
  'monospace',
  'cursive',
  'fantasy',
  'system-ui',
  'ui-serif',
  'ui-sans-serif',
  'ui-monospace',
  'ui-rounded',
  'math',
  'emoji',
  'fangsong',
]);

const unquote = (family: string): string => family.trim().replace(/^["']|["']$/g, '');

export function normalizeFamily(family: string): string {
  return unquote(family).toLowerCase();
}

export function isGenericFamily(family: string): boolean {
  return GENERIC.has(normalizeFamily(family));
}

export function parseFontFamilyList(value: string): string[] {
  const out: string[] = [];
  let current = '';
  let quote: string | null = null;
  for (const ch of value) {
    if (quote) {
      if (ch === quote) quote = null;
      else current += ch;
    } else if (ch === '"' || ch === "'") {
      quote = ch;
    } else if (ch === ',') {
      out.push(current);
      current = '';
    } else {
      current += ch;
    }
  }
  out.push(current);
  return out.map((f) => f.trim().replace(/\s+/g, ' ')).filter((f) => f !== '');
}

export function detectRenderedFont(
  families: string[],
  isAvailable: (family: string) => boolean,
): { rendered: string; isFallback: boolean } {
  for (const family of families) {
    if (isGenericFamily(family) || isAvailable(family)) {
      return { rendered: family, isFallback: family !== families[0] };
    }
  }
  return { rendered: 'browser default', isFallback: true };
}

export function extractUrls(src: string): string[] {
  return Array.from(src.matchAll(/url\(\s*(['"]?)(.*?)\1\s*\)/g), (m) => m[2]);
}

function googleFamilies(hrefs: string[]): Set<string> {
  const names = new Set<string>();
  for (const href of hrefs) {
    let url: URL;
    try {
      url = new URL(href);
    } catch {
      continue;
    }
    if (url.hostname !== 'fonts.googleapis.com') continue;
    for (const param of url.searchParams.getAll('family')) {
      for (const part of param.split('|')) names.add(normalizeFamily(part.split(':')[0]));
    }
  }
  return names;
}

const resolveUrl = (raw: string, base: string): string => {
  try {
    return new URL(raw, base).href;
  } catch {
    return raw;
  }
};

const adobeUrl = (family: string) =>
  `https://fonts.adobe.com/search?query=${encodeURIComponent(unquote(family))}`;

export function findFontSource(family: string, inputs: FontInputs): FontSource {
  if (isGenericFamily(family)) return { kind: 'system', url: null };
  const name = normalizeFamily(family);
  const faces = inputs.fontFaces.filter((f) => normalizeFamily(f.family) === name);
  const urls = faces.flatMap((f) => extractUrls(f.src).map((u) => resolveUrl(u, f.baseUrl)));

  if (googleFamilies(inputs.stylesheetHrefs).has(name) || urls.some((u) => u.includes('fonts.gstatic.com'))) {
    return {
      kind: 'google',
      url: `https://fonts.google.com/specimen/${unquote(family).replace(/ /g, '+')}`,
    };
  }
  if (urls.some((u) => u.includes('typekit.net'))) return { kind: 'adobe', url: adobeUrl(family) };
  if (urls.length > 0) return { kind: 'self-hosted', url: urls[0] };

  const isWebFont = inputs.webFontFamilies.some((f) => normalizeFamily(f) === name);
  if (!isWebFont) return { kind: 'system', url: null };
  if (inputs.stylesheetHrefs.some((h) => h.includes('typekit.net'))) {
    return { kind: 'adobe', url: adobeUrl(family) };
  }
  return { kind: 'self-hosted', url: null };
}
```

- [ ] **Step 4: Run tests to verify they pass**

Run: `npx vitest run src/lib/typography.test.ts`
Expected: PASS.

- [ ] **Step 5: Implement the DOM adapter `font-dom.ts`**

This adapter needs real canvas text measuring, which happy-dom lacks. It is verified in the browser in Task 14.

`src/lib/font-dom.ts`:

```ts
import { walkRules } from './css-rules';
import { normalizeFamily } from './typography';
import type { FontFaceInput, FontInputs } from './types';

const FONT_FACE_RULE = 5;
const IMPORT_RULE = 3;

export function collectFontInputs(doc: Document = document): FontInputs {
  const hrefs = new Set<string>();
  doc.querySelectorAll<HTMLLinkElement>('link[rel~="stylesheet"][href]').forEach((link) => {
    hrefs.add(link.href);
  });
  for (const sheet of Array.from(doc.styleSheets)) {
    if (sheet.href) hrefs.add(sheet.href);
  }

  const fontFaces: FontFaceInput[] = [];
  walkRules(doc, (rule) => {
    if (rule.type === IMPORT_RULE) {
      const href = (rule as CSSImportRule).href;
      try {
        hrefs.add(new URL(href, rule.parentStyleSheet?.href ?? doc.baseURI).href);
      } catch {
        // ignore malformed @import
      }
    }
    if (rule.type === FONT_FACE_RULE) {
      const style = (rule as CSSFontFaceRule).style;
      fontFaces.push({
        family: style.getPropertyValue('font-family'),
        src: style.getPropertyValue('src'),
        baseUrl: rule.parentStyleSheet?.href ?? doc.baseURI,
      });
    }
  });

  const webFontFamilies: string[] = [];
  doc.fonts.forEach((face) => webFontFamilies.push(face.family));

  return { stylesheetHrefs: Array.from(hrefs), fontFaces, webFontFamilies };
}

const SAMPLE = 'mmmmmmmmmmlliWW@#0123456789';
const BASES = ['monospace', 'serif', 'sans-serif'];

export function createFontAvailability(doc: Document = document): (family: string) => boolean {
  const cache = new Map<string, boolean>();
  const ctx = doc.createElement('canvas').getContext('2d');
  const width = (font: string): number => {
    if (!ctx) return 0;
    ctx.font = font;
    return ctx.measureText(SAMPLE).width;
  };

  return (family) => {
    const key = normalizeFamily(family);
    const cached = cache.get(key);
    if (cached !== undefined) return cached;

    const faces: FontFace[] = [];
    doc.fonts.forEach((face) => {
      if (normalizeFamily(face.family) === key) faces.push(face);
    });

    let available: boolean;
    if (faces.length > 0) {
      available = faces.some((face) => face.status === 'loaded');
    } else {
      const quoted = `"${family.replace(/"/g, '')}"`;
      available = BASES.some((base) => width(`72px ${quoted}, ${base}`) !== width(`72px ${base}`));
    }
    cache.set(key, available);
    return available;
  };
}
```

- [ ] **Step 6: Type-check**

Run: `npm run compile`
Expected: exit 0.

- [ ] **Step 7: Commit**

```bash
git add src/lib/typography.ts src/lib/typography.test.ts src/lib/font-dom.ts
git commit -m "feat: detect rendered font, fallbacks and font source" -m "Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 8: Inspect composer

**Files:**
- Create: `src/lib/inspect.ts`
- Test: `src/lib/inspect.test.ts`

**Interfaces:**
- Consumes: `parseCssColor`, `formatColor`, `extractColorTokens` (Task 2). `evaluateContrast`, `isLargeText`, `resolveBackground` (Task 3). `getBoxModel` (Task 4), `readRootFontSize` (Task 4). `hasDirectText`, `elementLabel`, `getBreadcrumb` (Task 5). `collectStyleRules` (Task 6), `findColorVariable` (Task 6). `parseFontFamilyList`, `detectRenderedFont`, `findFontSource` (Task 7). `collectFontInputs`, `createFontAvailability` (Task 7).
- Produces:
  - `interface InspectDeps { getStyle: (el: Element) => StyleLike; rules: CSSStyleRule[]; fontInputs: FontInputs; isFontAvailable: (family: string) => boolean; rootFontSize: number }`
  - `createInspectDeps(doc?: Document): InspectDeps`
  - `collectColors(el: Element, style: StyleLike, deps: InspectDeps): ColorEntry[]`. One entry per `role + hex`. Fully transparent colors are dropped.
  - `inspectElement(el: Element, deps: InspectDeps): InspectData`

- [ ] **Step 1: Write the failing tests**

`src/lib/inspect.test.ts`:

```ts
import { beforeEach, describe, expect, it } from 'vitest';
import { inspectElement, type InspectDeps } from './inspect';

const deps = (): InspectDeps => ({
  getStyle: (el) => window.getComputedStyle(el),
  rules: [],
  fontInputs: { stylesheetHrefs: [], fontFaces: [], webFontFamilies: [] },
  isFontAvailable: () => false,
  rootFontSize: 16,
});

beforeEach(() => {
  document.body.innerHTML = `
    <div id="card" style="background-color: rgb(0, 0, 255);">
      <p id="text" style="color: rgb(255, 255, 255); font-family: Inter, sans-serif; font-size: 16px; font-weight: 700; padding: 8px; border: 2px solid rgb(255, 0, 0);">Hello</p>
    </div>`;
});

describe('inspectElement', () => {
  it('reads box, colors and typography for a text element', () => {
    const data = inspectElement(document.getElementById('text')!, deps());

    expect(data.tag).toBe('p');
    expect(data.label).toBe('p#text');
    expect(data.crumbs.map((c) => c.label)).toEqual(['body', 'div#card', 'p#text']);
    expect(data.box.padding.top).toBe(8);
    expect(data.box.border.left).toBe(2);
    expect(data.rootFontSize).toBe(16);

    const roles = data.colors.map((c) => `${c.role}:${c.formats.hex}`);
    expect(roles).toContain('text:#ffffff');
    expect(roles).toContain('border:#ff0000');
    expect(roles.filter((r) => r.startsWith('border:'))).toHaveLength(1);
    expect(roles.some((r) => r.startsWith('background:'))).toBe(false);

    expect(data.typography).not.toBeNull();
    const t = data.typography!;
    expect(t.declaredFamilies).toEqual(['Inter', 'sans-serif']);
    expect(t.renderedFamily).toBe('sans-serif');
    expect(t.isFallback).toBe(true);
    expect(t.fontSize).toBe(16);
    expect(t.fontWeight).toBe(700);
    expect(t.color.hex).toBe('#ffffff');
    expect(t.source).toEqual({ kind: 'system', url: null });
    expect(t.contrast.ratio).toBe(8.59);
    expect(t.contrast.aa).toBe(true);
    expect(t.contrast.approximate).toBe(false);
  });

  it('has no typography and no text color for an element without direct text', () => {
    const data = inspectElement(document.getElementById('card')!, deps());
    expect(data.typography).toBeNull();
    expect(data.colors.map((c) => `${c.role}:${c.formats.hex}`)).toEqual(['background:#0000ff']);
  });
});
```

- [ ] **Step 2: Run tests to verify they fail**

Run: `npx vitest run src/lib/inspect.test.ts`
Expected: FAIL, module not found.

- [ ] **Step 3: Implement `inspect.ts`**

`src/lib/inspect.ts`:

```ts
import { getBoxModel } from './box-model';
import { extractColorTokens, formatColor, parseCssColor } from './color';
import { evaluateContrast, isLargeText, resolveBackground } from './contrast';
import { collectStyleRules } from './css-rules';
import { findColorVariable } from './css-vars';
import { elementLabel, getBreadcrumb, hasDirectText } from './element-tree';
import { collectFontInputs, createFontAvailability } from './font-dom';
import { detectRenderedFont, findFontSource, parseFontFamilyList } from './typography';
import type {
  ColorEntry,
  ColorRole,
  FontInputs,
  InspectData,
  RGBA,
  StyleLike,
  TypographyInfo,
} from './types';
import { readRootFontSize } from './units';

export interface InspectDeps {
  getStyle: (el: Element) => StyleLike;
  rules: CSSStyleRule[];
  fontInputs: FontInputs;
  isFontAvailable: (family: string) => boolean;
  rootFontSize: number;
}

const SVG_NS = 'http://www.w3.org/2000/svg';
const SIDES = ['top', 'right', 'bottom', 'left'] as const;
const BLACK: RGBA = { r: 0, g: 0, b: 0, a: 1 };

export function createInspectDeps(doc: Document = document): InspectDeps {
  const view = doc.defaultView ?? window;
  return {
    getStyle: (el) => view.getComputedStyle(el),
    rules: collectStyleRules(doc),
    fontInputs: collectFontInputs(doc),
    isFontAvailable: createFontAvailability(doc),
    rootFontSize: readRootFontSize(doc),
  };
}

function makeEntry(
  role: ColorRole,
  property: string,
  raw: string,
  el: Element,
  deps: InspectDeps,
): ColorEntry | null {
  const rgba = parseCssColor(raw || 'transparent');
  if (!rgba || rgba.a === 0) return null;
  return {
    role,
    property,
    rgba,
    formats: formatColor(rgba),
    variable: findColorVariable(el, property, deps.rules),
  };
}

const px = (value: string): number => parseFloat(value) || 0;

export function collectColors(el: Element, style: StyleLike, deps: InspectDeps): ColorEntry[] {
  const get = (p: string) => style.getPropertyValue(p);
  const entries: (ColorEntry | null)[] = [];

  if (hasDirectText(el)) entries.push(makeEntry('text', 'color', get('color'), el, deps));
  entries.push(makeEntry('background', 'background-color', get('background-color'), el, deps));
  for (const side of SIDES) {
    if (px(get(`border-${side}-width`)) > 0) {
      entries.push(makeEntry('border', `border-${side}-color`, get(`border-${side}-color`), el, deps));
    }
  }
  const outlineStyle = get('outline-style');
  if (outlineStyle && outlineStyle !== 'none' && px(get('outline-width')) > 0) {
    entries.push(makeEntry('outline', 'outline-color', get('outline-color'), el, deps));
  }
  for (const property of ['box-shadow', 'text-shadow']) {
    for (const token of extractColorTokens(get(property))) {
      entries.push(makeEntry('shadow', property, token, el, deps));
    }
  }
  for (const token of extractColorTokens(get('background-image'))) {
    entries.push(makeEntry('gradient', 'background-image', token, el, deps));
  }
  if (el.namespaceURI === SVG_NS) {
    entries.push(makeEntry('fill', 'fill', get('fill'), el, deps));
    entries.push(makeEntry('stroke', 'stroke', get('stroke'), el, deps));
  }

  const seen = new Set<string>();
  return entries.filter((entry): entry is ColorEntry => {
    if (!entry) return false;
    const key = `${entry.role}:${entry.formats.hex}`;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

function backgroundLayers(
  el: Element,
  getStyle: InspectDeps['getStyle'],
): { layers: RGBA[]; approximate: boolean } {
  const layers: RGBA[] = [];
  let approximate = false;
  let current: Element | null = el;
  while (current) {
    const style = getStyle(current);
    const image = style.getPropertyValue('background-image');
    if (image && image !== 'none') approximate = true;
    const bg = parseCssColor(style.getPropertyValue('background-color') || 'transparent');
    if (bg && bg.a > 0) {
      layers.push(bg);
      if (bg.a >= 1) break;
    }
    current = current.parentElement;
  }
  return { layers, approximate };
}

function readTypography(el: Element, style: StyleLike, deps: InspectDeps): TypographyInfo {
  const get = (p: string) => style.getPropertyValue(p);
  const declaredFamilies = parseFontFamilyList(get('font-family'));
  const { rendered, isFallback } = detectRenderedFont(declaredFamilies, deps.isFontAvailable);
  const fontSize = px(get('font-size'));
  const fontWeight = parseInt(get('font-weight'), 10) || 400;
  const lineHeightRaw = get('line-height');
  const letterSpacingRaw = get('letter-spacing');
  const lineHeight = parseFloat(lineHeightRaw);
  const letterSpacing = parseFloat(letterSpacingRaw);
  const color = parseCssColor(get('color') || 'transparent') ?? BLACK;
  const { layers, approximate } = backgroundLayers(el, deps.getStyle);

  return {
    declaredFamilies,
    renderedFamily: rendered,
    isFallback,
    fontSize,
    fontWeight,
    lineHeight: lineHeightRaw === 'normal' || !Number.isFinite(lineHeight) ? null : lineHeight,
    letterSpacing:
      letterSpacingRaw === 'normal' || !Number.isFinite(letterSpacing) ? null : letterSpacing,
    textTransform: get('text-transform') || 'none',
    color: formatColor(color),
    colorVariable: findColorVariable(el, 'color', deps.rules),
    source: findFontSource(rendered, deps.fontInputs),
    contrast: evaluateContrast(
      color,
      resolveBackground(layers),
      isLargeText(fontSize, fontWeight),
      approximate,
    ),
  };
}

export function inspectElement(el: Element, deps: InspectDeps): InspectData {
  const style = deps.getStyle(el);
  const rect = el.getBoundingClientRect();
  return {
    element: el,
    tag: el.tagName.toLowerCase(),
    label: elementLabel(el),
    crumbs: getBreadcrumb(el),
    box: getBoxModel(style, rect),
    colors: collectColors(el, style, deps),
    typography: hasDirectText(el) ? readTypography(el, style, deps) : null,
    rootFontSize: deps.rootFontSize,
  };
}
```

- [ ] **Step 4: Run tests to verify they pass**

Run: `npx vitest run src/lib/inspect.test.ts`
Expected: PASS.

- [ ] **Step 5: Run the full suite and type check**

Run: `npm test && npm run compile`
Expected: all tests PASS, tsc exit 0.

- [ ] **Step 6: Commit**

```bash
git add src/lib/inspect.ts src/lib/inspect.test.ts
git commit -m "feat: compose element inspection data" -m "Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 9: Keyboard mapping and clipboard

**Files:**
- Create: `src/lib/keyboard.ts`, `src/lib/clipboard.ts`
- Test: `src/lib/keyboard.test.ts`, `src/lib/clipboard.test.ts`

**Interfaces:**
- Consumes: nothing.
- Produces:
  - `type KeyAction = 'toggle-inspect' | 'exit' | 'select-parent' | 'select-child'`
  - `interface KeyInput { key: string; altKey: boolean; ctrlKey: boolean; metaKey: boolean; targetIsEditable: boolean }`
  - `interface KeyState { inspecting: boolean; hasSelection: boolean }`
  - `mapKey(input: KeyInput, state: KeyState): KeyAction | null`
  - `isEditableTarget(target: EventTarget | null): boolean`
  - `copyText(text: string, doc?: Document): Promise<boolean>`

- [ ] **Step 1: Write the failing tests**

`src/lib/keyboard.test.ts`:

```ts
import { describe, expect, it } from 'vitest';
import { isEditableTarget, mapKey, type KeyInput } from './keyboard';

const key = (k: string, extra: Partial<KeyInput> = {}): KeyInput => ({
  key: k,
  altKey: false,
  ctrlKey: false,
  metaKey: false,
  targetIsEditable: false,
  ...extra,
});
const state = { inspecting: true, hasSelection: true };

describe('mapKey', () => {
  it('maps I to toggle-inspect in either case', () => {
    expect(mapKey(key('i'), state)).toBe('toggle-inspect');
    expect(mapKey(key('I'), state)).toBe('toggle-inspect');
  });
  it('maps Escape to exit', () => {
    expect(mapKey(key('Escape'), state)).toBe('exit');
  });
  it('maps arrows only with a selection', () => {
    expect(mapKey(key('ArrowUp'), state)).toBe('select-parent');
    expect(mapKey(key('ArrowDown'), state)).toBe('select-child');
    expect(mapKey(key('ArrowUp'), { inspecting: true, hasSelection: false })).toBeNull();
  });
  it('ignores modified keys, editable targets and unbound keys', () => {
    expect(mapKey(key('i', { ctrlKey: true }), state)).toBeNull();
    expect(mapKey(key('i', { metaKey: true }), state)).toBeNull();
    expect(mapKey(key('i', { altKey: true }), state)).toBeNull();
    expect(mapKey(key('i', { targetIsEditable: true }), state)).toBeNull();
    expect(mapKey(key('Escape', { targetIsEditable: true }), state)).toBeNull();
    expect(mapKey(key('m'), state)).toBeNull();
  });
});

describe('isEditableTarget', () => {
  it('detects form fields and contenteditable', () => {
    expect(isEditableTarget(document.createElement('input'))).toBe(true);
    expect(isEditableTarget(document.createElement('textarea'))).toBe(true);
    expect(isEditableTarget(document.createElement('select'))).toBe(true);
    const div = document.createElement('div');
    div.setAttribute('contenteditable', 'true');
    expect(isEditableTarget(div)).toBe(true);
  });
  it('rejects other targets', () => {
    expect(isEditableTarget(document.createElement('button'))).toBe(false);
    expect(isEditableTarget(null)).toBe(false);
    expect(isEditableTarget(window)).toBe(false);
  });
});
```

`src/lib/clipboard.test.ts`:

```ts
import { afterEach, describe, expect, it, vi } from 'vitest';
import { copyText } from './clipboard';

const setClipboard = (writeText: (text: string) => Promise<void>) => {
  Object.defineProperty(navigator, 'clipboard', { value: { writeText }, configurable: true });
};

afterEach(() => {
  vi.restoreAllMocks();
});

describe('copyText', () => {
  it('uses the async clipboard API', async () => {
    const writeText = vi.fn(async () => undefined);
    setClipboard(writeText);
    await expect(copyText('#ff0000')).resolves.toBe(true);
    expect(writeText).toHaveBeenCalledWith('#ff0000');
  });

  it('falls back to execCommand and cleans up', async () => {
    setClipboard(async () => {
      throw new Error('denied');
    });
    const exec = vi.fn(() => true);
    document.execCommand = exec;
    await expect(copyText('16px')).resolves.toBe(true);
    expect(exec).toHaveBeenCalledWith('copy');
    expect(document.querySelector('textarea')).toBeNull();
  });

  it('returns false when both methods fail', async () => {
    setClipboard(async () => {
      throw new Error('denied');
    });
    document.execCommand = vi.fn(() => false);
    await expect(copyText('x')).resolves.toBe(false);
  });
});
```

- [ ] **Step 2: Run tests to verify they fail**

Run: `npx vitest run src/lib/keyboard.test.ts src/lib/clipboard.test.ts`
Expected: FAIL, modules not found.

- [ ] **Step 3: Implement both modules**

`src/lib/keyboard.ts`:

```ts
export type KeyAction = 'toggle-inspect' | 'exit' | 'select-parent' | 'select-child';

export interface KeyInput {
  key: string;
  altKey: boolean;
  ctrlKey: boolean;
  metaKey: boolean;
  targetIsEditable: boolean;
}

export interface KeyState {
  inspecting: boolean;
  hasSelection: boolean;
}

export function mapKey(input: KeyInput, state: KeyState): KeyAction | null {
  if (input.altKey || input.ctrlKey || input.metaKey || input.targetIsEditable) return null;
  switch (input.key) {
    case 'i':
    case 'I':
      return 'toggle-inspect';
    case 'Escape':
      return 'exit';
    case 'ArrowUp':
      return state.hasSelection ? 'select-parent' : null;
    case 'ArrowDown':
      return state.hasSelection ? 'select-child' : null;
    default:
      return null;
  }
}

export function isEditableTarget(target: EventTarget | null): boolean {
  if (!target || (target as Node).nodeType !== 1) return false;
  const el = target as HTMLElement;
  const tag = el.tagName.toUpperCase();
  if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return true;
  if (el.isContentEditable) return true;
  const attr = el.getAttribute('contenteditable');
  return attr === '' || attr === 'true' || attr === 'plaintext-only';
}
```

`src/lib/clipboard.ts`:

```ts
export async function copyText(text: string, doc: Document = document): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    // Clipboard API missing or denied: use the legacy path below.
  }
  const area = doc.createElement('textarea');
  area.value = text;
  area.setAttribute('readonly', '');
  area.style.cssText = 'position:fixed;top:0;left:0;opacity:0;pointer-events:none;';
  doc.body.appendChild(area);
  area.select();
  let ok = false;
  try {
    ok = doc.execCommand('copy');
  } catch {
    ok = false;
  }
  area.remove();
  return ok;
}
```

- [ ] **Step 4: Run tests to verify they pass**

Run: `npx vitest run src/lib/keyboard.test.ts src/lib/clipboard.test.ts`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add src/lib/keyboard.ts src/lib/keyboard.test.ts src/lib/clipboard.ts src/lib/clipboard.test.ts
git commit -m "feat: keyboard action mapping and copy-to-clipboard" -m "Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 10: Panel shell (draggable, theme toggle)

**Files:**
- Create: `src/lib/theme.ts`, `src/ui/useDraggable.ts`, `src/ui/Panel.tsx`
- Modify: `src/ui/App.tsx` (full replacement below)
- Test: `src/ui/useDraggable.test.ts`

**Interfaces:**
- Consumes: `AppProps` from Task 1.
- Produces:
  - `type Theme = 'dark' | 'light'`, `themeItem` (WXT storage item, key `local:pixelLens.theme`, fallback `'dark'`)
  - `interface Point { x: number; y: number }`
  - `clampPosition(pos: Point, size: { width: number; height: number }, viewport: { width: number; height: number }, margin?: number): Point`
  - `useDraggable(initial: Point): { ref: React.RefObject<HTMLDivElement | null>; position: Point; handleProps: { onPointerDown; onPointerMove; onPointerUp } }`
  - `Panel` props `{ theme: Theme; onToggleTheme: () => void; inspecting: boolean; onToggleInspect: () => void; onClose: () => void; children: ReactNode }`

- [ ] **Step 1: Write the failing test**

`src/ui/useDraggable.test.ts`:

```ts
import { describe, expect, it } from 'vitest';
import { clampPosition } from './useDraggable';

const size = { width: 320, height: 400 };
const viewport = { width: 1280, height: 800 };

describe('clampPosition', () => {
  it('keeps a position inside the viewport', () => {
    expect(clampPosition({ x: 100, y: 100 }, size, viewport)).toEqual({ x: 100, y: 100 });
  });
  it('clamps to the left/top margin', () => {
    expect(clampPosition({ x: -50, y: -20 }, size, viewport)).toEqual({ x: 8, y: 8 });
  });
  it('clamps to the right/bottom edge', () => {
    expect(clampPosition({ x: 5000, y: 5000 }, size, viewport)).toEqual({ x: 952, y: 392 });
  });
  it('pins to the margin when the panel is larger than the viewport', () => {
    expect(clampPosition({ x: 50, y: 50 }, { width: 2000, height: 2000 }, viewport)).toEqual({
      x: 8,
      y: 8,
    });
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npx vitest run src/ui/useDraggable.test.ts`
Expected: FAIL, module not found.

- [ ] **Step 3: Implement theme, drag hook and Panel**

`src/lib/theme.ts`:

```ts
import { storage } from '#imports';

export type Theme = 'dark' | 'light';

export const themeItem = storage.defineItem<Theme>('local:pixelLens.theme', {
  fallback: 'dark',
});
```

`src/ui/useDraggable.ts`:

```ts
import { useEffect, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react';

export interface Point {
  x: number;
  y: number;
}

export function clampPosition(
  pos: Point,
  size: { width: number; height: number },
  viewport: { width: number; height: number },
  margin = 8,
): Point {
  const maxX = Math.max(margin, viewport.width - size.width - margin);
  const maxY = Math.max(margin, viewport.height - size.height - margin);
  return {
    x: Math.min(Math.max(margin, pos.x), maxX),
    y: Math.min(Math.max(margin, pos.y), maxY),
  };
}

export function useDraggable(initial: Point) {
  const [position, setPosition] = useState<Point>(initial);
  const ref = useRef<HTMLDivElement | null>(null);
  const drag = useRef<{ dx: number; dy: number } | null>(null);

  const clampToViewport = (pos: Point): Point => {
    const rect = ref.current?.getBoundingClientRect();
    const size = rect ? { width: rect.width, height: rect.height } : { width: 0, height: 0 };
    return clampPosition(pos, size, { width: window.innerWidth, height: window.innerHeight });
  };

  useEffect(() => {
    const onResize = () => setPosition((p) => clampToViewport(p));
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);

  const onPointerDown = (e: ReactPointerEvent<HTMLElement>) => {
    if (e.button !== 0 || (e.target as Element).closest('button')) return;
    drag.current = { dx: e.clientX - position.x, dy: e.clientY - position.y };
    e.currentTarget.setPointerCapture(e.pointerId);
  };

  const onPointerMove = (e: ReactPointerEvent<HTMLElement>) => {
    if (!drag.current) return;
    setPosition(clampToViewport({ x: e.clientX - drag.current.dx, y: e.clientY - drag.current.dy }));
  };

  const onPointerUp = (e: ReactPointerEvent<HTMLElement>) => {
    drag.current = null;
    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }
  };

  return { ref, position, handleProps: { onPointerDown, onPointerMove, onPointerUp } };
}
```

`src/ui/Panel.tsx`:

```tsx
import type { ReactNode } from 'react';
import type { Theme } from '../lib/theme';
import { useDraggable } from './useDraggable';

const PANEL_WIDTH = 320;

export interface PanelProps {
  theme: Theme;
  onToggleTheme: () => void;
  inspecting: boolean;
  onToggleInspect: () => void;
  onClose: () => void;
  children: ReactNode;
}

const iconButton =
  'rounded-md px-2 py-1 text-neutral-600 hover:bg-neutral-100 hover:text-neutral-900 dark:text-neutral-400 dark:hover:bg-neutral-800 dark:hover:text-neutral-100';

export function Panel({
  theme,
  onToggleTheme,
  inspecting,
  onToggleInspect,
  onClose,
  children,
}: PanelProps) {
  const { ref, position, handleProps } = useDraggable({
    x: Math.max(8, window.innerWidth - PANEL_WIDTH - 16),
    y: 16,
  });

  return (
    <div
      ref={ref}
      style={{ left: position.x, top: position.y, width: PANEL_WIDTH }}
      className="pointer-events-auto fixed flex max-h-[calc(100vh-32px)] flex-col overflow-hidden rounded-xl border border-neutral-200 bg-white font-sans text-xs text-neutral-900 shadow-2xl dark:border-neutral-800 dark:bg-neutral-900 dark:text-neutral-100"
    >
      <header
        {...handleProps}
        className="flex cursor-grab select-none items-center gap-1 border-b border-neutral-200 px-3 py-2 active:cursor-grabbing dark:border-neutral-800"
      >
        <span className="mr-1 text-[13px] font-semibold">Pixel Lens</span>
        <button
          type="button"
          aria-pressed={inspecting}
          title="Inspect (I)"
          onClick={onToggleInspect}
          className={
            inspecting
              ? 'rounded-md bg-sky-500 px-2 py-1 font-medium text-white'
              : iconButton
          }
        >
          Inspect
        </button>
        <span className="flex-1" />
        <button type="button" title="Toggle theme" onClick={onToggleTheme} className={iconButton}>
          {theme === 'dark' ? 'Light' : 'Dark'}
        </button>
        <button
          type="button"
          aria-label="Close Pixel Lens"
          title="Close"
          onClick={onClose}
          className={iconButton}
        >
          ✕
        </button>
      </header>
      <div className="flex-1 overflow-y-auto">{children}</div>
    </div>
  );
}
```

`src/ui/App.tsx` (replace the whole file):

```tsx
import { useEffect, useState } from 'react';
import { themeItem, type Theme } from '../lib/theme';
import { Panel } from './Panel';

export interface AppProps {
  host: HTMLElement;
  onClose: () => void;
}

export function App({ onClose }: AppProps) {
  const [theme, setTheme] = useState<Theme>('dark');
  const [inspecting, setInspecting] = useState(true);

  useEffect(() => {
    void themeItem.getValue().then(setTheme);
  }, []);

  const toggleTheme = () => {
    const next: Theme = theme === 'dark' ? 'light' : 'dark';
    setTheme(next);
    void themeItem.setValue(next);
  };

  return (
    <div className={theme === 'dark' ? 'dark' : undefined}>
      <div className="pointer-events-none fixed inset-0 z-[2147483647]">
        <Panel
          theme={theme}
          onToggleTheme={toggleTheme}
          inspecting={inspecting}
          onToggleInspect={() => setInspecting((v) => !v)}
          onClose={onClose}
        >
          <p className="px-3 py-3 text-neutral-500">Hover an element. Click to lock it.</p>
        </Panel>
      </div>
    </div>
  );
}
```

- [ ] **Step 4: Run test and type check**

Run: `npx vitest run src/ui/useDraggable.test.ts && npm run compile`
Expected: PASS, tsc exit 0.

- [ ] **Step 5: Manual check in Chrome**

Run `npm run dev`, open any site and toggle the panel. Confirm:
- The panel appears top-right, dark.
- Dragging the header moves the panel, and it cannot leave the viewport.
- The Light/Dark button switches the theme. Close and reopen the panel: the theme persists.
- On a site with `html { font-size: 62.5% }` (for example, add it with DevTools), the panel size does not change.

- [ ] **Step 6: Commit**

```bash
git add src/lib/theme.ts src/ui/useDraggable.ts src/ui/useDraggable.test.ts src/ui/Panel.tsx src/ui/App.tsx
git commit -m "feat: draggable panel shell with persisted light/dark theme" -m "Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 11: Inspector (hover, click lock, keyboard, box model overlay)

**Files:**
- Create: `src/ui/useInspector.ts`, `src/ui/Overlay.tsx`, `src/ui/Details.tsx` (minimal, replaced in Task 12)
- Modify: `src/ui/App.tsx` (full replacement below)
- Test: `src/ui/useInspector.test.tsx`, `src/ui/Overlay.test.tsx`

**Interfaces:**
- Consumes: `getBoxModel`, `getBoxRects` (Task 4), `formatNumber` (Task 4). `getParentTarget`, `getChildTarget`, `elementLabel` (Task 5). `mapKey`, `isEditableTarget` (Task 9). `Panel`, `themeItem` (Task 10).
- Produces:
  - `useInspector(host: HTMLElement, active: boolean): { hovered: Element | null; selected: Element | null; setSelected: (el: Element | null) => void }`. While active it blocks page clicks (capture phase) everywhere except inside `host`.
  - `Overlay` props `{ hovered: Element | null; selected: Element | null }`
  - `Details` props `{ hovered: Element | null; selected: Element | null; onSelect: (el: Element) => void }` (kept the same in Task 12)

- [ ] **Step 1: Write the failing tests**

`src/ui/useInspector.test.tsx`:

```tsx
import { act, renderHook } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { useInspector } from './useInspector';

let page: HTMLElement;
let host: HTMLElement;

beforeEach(() => {
  document.body.innerHTML = '<button id="page">Page</button><div id="host"><button id="own">Own</button></div>';
  page = document.getElementById('page')!;
  host = document.getElementById('host')!;
  document.elementFromPoint = vi.fn(() => page);
});

const click = () => new MouseEvent('click', { bubbles: true, cancelable: true, clientX: 5, clientY: 5 });

describe('useInspector', () => {
  it('locks the element under the pointer and blocks the page click', () => {
    const { result } = renderHook(() => useInspector(host, true));
    const event = click();
    act(() => {
      page.dispatchEvent(event);
    });
    expect(result.current.selected).toBe(page);
    expect(event.defaultPrevented).toBe(true);
  });

  it('ignores clicks inside the panel host', () => {
    const { result } = renderHook(() => useInspector(host, true));
    const event = click();
    act(() => {
      document.getElementById('own')!.dispatchEvent(event);
    });
    expect(result.current.selected).toBeNull();
    expect(event.defaultPrevented).toBe(false);
  });

  it('does nothing when inactive', () => {
    const { result } = renderHook(() => useInspector(host, false));
    const event = click();
    act(() => {
      page.dispatchEvent(event);
    });
    expect(result.current.selected).toBeNull();
    expect(event.defaultPrevented).toBe(false);
  });
});
```

`src/ui/Overlay.test.tsx`:

```tsx
import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { Overlay } from './Overlay';

describe('Overlay', () => {
  it('shows the W × H label of the target element', () => {
    const el = document.createElement('div');
    document.body.appendChild(el);
    el.getBoundingClientRect = () =>
      ({ top: 10, left: 20, width: 100.5, height: 40, bottom: 50, right: 120.5, x: 20, y: 10, toJSON: () => ({}) }) as DOMRect;
    render(<Overlay hovered={el} selected={null} />);
    expect(screen.getByText('100.5 × 40')).toBeTruthy();
  });

  it('renders nothing without a target', () => {
    const { container } = render(<Overlay hovered={null} selected={null} />);
    expect(container.textContent).toBe('');
  });
});
```

- [ ] **Step 2: Run tests to verify they fail**

Run: `npx vitest run src/ui/useInspector.test.tsx src/ui/Overlay.test.tsx`
Expected: FAIL, modules not found.

- [ ] **Step 3: Implement `useInspector.ts`**

`src/ui/useInspector.ts`:

```ts
import { useEffect, useState } from 'react';

const BLOCKED_EVENTS = ['pointerdown', 'pointerup', 'mousedown', 'mouseup', 'dblclick'] as const;

export interface InspectorState {
  hovered: Element | null;
  selected: Element | null;
  setSelected: (el: Element | null) => void;
}

export function useInspector(host: HTMLElement, active: boolean): InspectorState {
  const [hovered, setHovered] = useState<Element | null>(null);
  const [selected, setSelected] = useState<Element | null>(null);

  useEffect(() => {
    if (!active) {
      setHovered(null);
      return;
    }

    const isOwn = (e: Event) => e.composedPath().includes(host);
    const pageElementAt = (x: number, y: number): Element | null => {
      const el = document.elementFromPoint(x, y);
      return !el || el === host || host.contains(el) ? null : el;
    };

    let frame = 0;
    const onMove = (e: PointerEvent) => {
      cancelAnimationFrame(frame);
      if (isOwn(e)) {
        setHovered(null);
        return;
      }
      const { clientX, clientY } = e;
      frame = requestAnimationFrame(() => setHovered(pageElementAt(clientX, clientY)));
    };

    const block = (e: Event) => {
      if (isOwn(e)) return;
      e.preventDefault();
      e.stopImmediatePropagation();
    };

    const onClick = (e: MouseEvent) => {
      if (isOwn(e)) return;
      block(e);
      const el = pageElementAt(e.clientX, e.clientY);
      if (el) setSelected(el);
    };

    window.addEventListener('pointermove', onMove, true);
    window.addEventListener('click', onClick, true);
    for (const type of BLOCKED_EVENTS) window.addEventListener(type, block, true);

    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener('pointermove', onMove, true);
      window.removeEventListener('click', onClick, true);
      for (const type of BLOCKED_EVENTS) window.removeEventListener(type, block, true);
    };
  }, [active, host]);

  return { hovered, selected, setSelected };
}
```

- [ ] **Step 4: Implement `Overlay.tsx`**

`src/ui/Overlay.tsx`:

```tsx
import { useEffect, useState } from 'react';
import { getBoxModel, getBoxRects } from '../lib/box-model';
import type { Edges, RectLike } from '../lib/types';
import { formatNumber } from '../lib/units';

const MARGIN_COLOR = 'rgba(246, 178, 107, 0.55)';
const BORDER_COLOR = 'rgba(255, 229, 153, 0.65)';
const PADDING_COLOR = 'rgba(147, 196, 125, 0.55)';
const CONTENT_COLOR = 'rgba(111, 168, 220, 0.55)';

const place = (r: RectLike) => ({ top: r.top, left: r.left, width: r.width, height: r.height });

function useViewportTick(enabled: boolean): void {
  const [, setTick] = useState(0);
  useEffect(() => {
    if (!enabled) return;
    let frame = 0;
    const bump = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => setTick((t) => t + 1));
    };
    window.addEventListener('scroll', bump, true);
    window.addEventListener('resize', bump);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener('scroll', bump, true);
      window.removeEventListener('resize', bump);
    };
  }, [enabled]);
}

function Ring({ rect, edges, color }: { rect: RectLike; edges: Edges; color: string }) {
  return (
    <div
      className="absolute box-border border-solid"
      style={{
        ...place(rect),
        borderColor: color,
        borderTopWidth: Math.max(0, edges.top),
        borderRightWidth: Math.max(0, edges.right),
        borderBottomWidth: Math.max(0, edges.bottom),
        borderLeftWidth: Math.max(0, edges.left),
      }}
    />
  );
}

function SizeLabel({ rect }: { rect: DOMRect }) {
  const top = rect.top >= 24 ? rect.top - 22 : rect.bottom + 4;
  return (
    <div
      className="absolute whitespace-nowrap rounded bg-neutral-900 px-1.5 py-0.5 font-mono text-[11px] text-white shadow"
      style={{ top, left: Math.max(4, rect.left) }}
    >
      {formatNumber(rect.width)} × {formatNumber(rect.height)}
    </div>
  );
}

function BoxOverlay({ element }: { element: Element }) {
  if (!element.isConnected) return null;
  const rect = element.getBoundingClientRect();
  const box = getBoxModel(window.getComputedStyle(element), rect);
  const rects = getBoxRects(rect, box);
  return (
    <>
      <Ring rect={rects.margin} edges={box.margin} color={MARGIN_COLOR} />
      <Ring rect={rects.border} edges={box.border} color={BORDER_COLOR} />
      <Ring rect={rects.padding} edges={box.padding} color={PADDING_COLOR} />
      <div className="absolute" style={{ ...place(rects.content), backgroundColor: CONTENT_COLOR }} />
      <SizeLabel rect={rect} />
    </>
  );
}

export interface OverlayProps {
  hovered: Element | null;
  selected: Element | null;
}

export function Overlay({ hovered, selected }: OverlayProps) {
  useViewportTick(hovered !== null || selected !== null);
  const target = selected ?? hovered;
  const showHoverOutline =
    selected !== null && hovered !== null && hovered !== selected && hovered.isConnected;
  return (
    <>
      {target && <BoxOverlay element={target} />}
      {showHoverOutline && (
        <div
          className="absolute border border-dashed border-sky-400"
          style={place(hovered.getBoundingClientRect())}
        />
      )}
    </>
  );
}
```

- [ ] **Step 5: Implement minimal `Details.tsx` and wire `App.tsx`**

`src/ui/Details.tsx`:

```tsx
import { elementLabel } from '../lib/element-tree';

export interface DetailsProps {
  hovered: Element | null;
  selected: Element | null;
  onSelect: (el: Element) => void;
}

export function Details({ hovered, selected }: DetailsProps) {
  const target = selected ?? hovered;
  if (!target) {
    return <p className="px-3 py-3 text-neutral-500">Hover an element. Click to lock it.</p>;
  }
  return (
    <div className="px-3 py-3">
      <p className="font-mono">{elementLabel(target)}</p>
      <p className="mt-1 text-neutral-500">
        {selected ? 'Locked. ↑ parent, ↓ child, Esc exits inspect.' : 'Click to lock.'}
      </p>
    </div>
  );
}
```

`src/ui/App.tsx` (replace the whole file):

```tsx
import { useEffect, useState } from 'react';
import { getChildTarget, getParentTarget } from '../lib/element-tree';
import { isEditableTarget, mapKey } from '../lib/keyboard';
import { themeItem, type Theme } from '../lib/theme';
import { Details } from './Details';
import { Overlay } from './Overlay';
import { Panel } from './Panel';
import { useInspector } from './useInspector';

export interface AppProps {
  host: HTMLElement;
  onClose: () => void;
}

export function App({ host, onClose }: AppProps) {
  const [theme, setTheme] = useState<Theme>('dark');
  const [inspecting, setInspecting] = useState(true);
  const { hovered, selected, setSelected } = useInspector(host, inspecting);

  useEffect(() => {
    void themeItem.getValue().then(setTheme);
  }, []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const action = mapKey(
        {
          key: e.key,
          altKey: e.altKey,
          ctrlKey: e.ctrlKey,
          metaKey: e.metaKey,
          targetIsEditable: isEditableTarget(e.composedPath()[0] ?? null),
        },
        { inspecting, hasSelection: selected !== null },
      );
      if (!action) return;
      e.preventDefault();
      e.stopImmediatePropagation();
      if (action === 'toggle-inspect') setInspecting((v) => !v);
      else if (action === 'exit') {
        if (inspecting) setInspecting(false);
        else onClose();
      } else if (selected) {
        const next = action === 'select-parent' ? getParentTarget(selected) : getChildTarget(selected);
        if (next) setSelected(next);
      }
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [inspecting, selected, onClose, setSelected]);

  const toggleTheme = () => {
    const next: Theme = theme === 'dark' ? 'light' : 'dark';
    setTheme(next);
    void themeItem.setValue(next);
  };

  return (
    <div className={theme === 'dark' ? 'dark' : undefined}>
      <div className="pointer-events-none fixed inset-0 z-[2147483647]">
        <Overlay hovered={hovered} selected={selected} />
        <Panel
          theme={theme}
          onToggleTheme={toggleTheme}
          inspecting={inspecting}
          onToggleInspect={() => setInspecting((v) => !v)}
          onClose={onClose}
        >
          <Details hovered={hovered} selected={selected} onSelect={setSelected} />
        </Panel>
      </div>
    </div>
  );
}
```

- [ ] **Step 6: Run tests and type check**

Run: `npm test && npm run compile`
Expected: all PASS, tsc exit 0.

- [ ] **Step 7: Manual check in Chrome**

Run `npm run dev` and toggle the panel on `https://example.com`. Confirm:
- Hovering shows margin (orange), border (yellow), padding (green) and content (blue) areas plus a `W × H` label.
- Clicking a link does **not** navigate, and it locks that element.
- ↑ moves to the parent and ↓ moves to the child.
- `I` toggles inspect. `Esc` exits inspect, and a second `Esc` closes the panel.
- Typing `i` in a page input does not toggle inspect.
- Scrolling keeps the overlay on the element.
- Clicking panel buttons works while inspecting.

- [ ] **Step 8: Commit**

```bash
git add src/ui/useInspector.ts src/ui/useInspector.test.tsx src/ui/Overlay.tsx src/ui/Overlay.test.tsx src/ui/Details.tsx src/ui/App.tsx
git commit -m "feat: hover/click inspector with box model overlay and keyboard navigation" -m "Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 12: Detail sections (breadcrumb, colors, typography, box, click-to-copy)

**Files:**
- Create: `src/ui/CopyValue.tsx`, `src/ui/Section.tsx`, `src/ui/ColorBits.tsx`, `src/ui/sections/Breadcrumb.tsx`, `src/ui/sections/ColorSection.tsx`, `src/ui/sections/TypographySection.tsx`, `src/ui/sections/BoxSection.tsx`
- Modify: `src/ui/Details.tsx` (full replacement below, same props)
- Test: `src/ui/CopyValue.test.tsx`, `src/ui/sections/BoxSection.test.tsx`, `src/ui/sections/TypographySection.test.tsx`

**Interfaces:**
- Consumes: `copyText` (Task 9). `formatPx`, `pxToRem`, `formatNumber`, `edgesShorthand` (Task 4). `toRgbString` (Task 2). `inspectElement`, `createInspectDeps` (Task 8). `getParentTarget`, `getChildTarget`, `elementLabel` (Task 5). Types from Task 1. `DetailsProps` (Task 11).
- Produces:
  - `CopyValue` props `{ value: string; label?: string }`
  - `Section` props `{ title: string; children: ReactNode }`
  - `Swatch` props `{ rgba: RGBA; size?: number }`, `FormatList` props `{ formats: ColorFormats }`
  - `Breadcrumb` props `{ crumbs: Crumb[]; onSelect: (el: Element) => void; onWheelStep: (direction: 'parent' | 'child') => void }`
  - `ColorSection` props `{ colors: ColorEntry[] }`
  - `TypographySection` props `{ typography: TypographyInfo | null; rootFontSize: number }`
  - `BoxSection` props `{ box: BoxModel; rootFontSize: number }`

- [ ] **Step 1: Write the failing tests**

`src/ui/CopyValue.test.tsx`:

```tsx
import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

vi.mock('../lib/clipboard', () => ({ copyText: vi.fn(async () => true) }));

import { copyText } from '../lib/clipboard';
import { CopyValue } from './CopyValue';

describe('CopyValue', () => {
  it('copies the value and shows confirmation', async () => {
    render(<CopyValue value="#ff0000" />);
    fireEvent.click(screen.getByRole('button', { name: '#ff0000' }));
    expect(copyText).toHaveBeenCalledWith('#ff0000');
    expect(await screen.findByText('Copied')).toBeTruthy();
  });

  it('shows a custom label but copies the value', () => {
    render(<CopyValue value="16px" label="16" />);
    fireEvent.click(screen.getByRole('button', { name: '16' }));
    expect(copyText).toHaveBeenCalledWith('16px');
  });
});
```

`src/ui/sections/BoxSection.test.tsx`:

```tsx
import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { BoxSection } from './BoxSection';

const box = {
  width: 200,
  height: 100,
  margin: { top: 8, right: 16, bottom: 8, left: 16 },
  border: { top: 1, right: 1, bottom: 1, left: 1 },
  padding: { top: 12, right: 12, bottom: 12, left: 12 },
};

describe('BoxSection', () => {
  it('shows size, shorthand values in px and rem, and content size', () => {
    render(<BoxSection box={box} rootFontSize={16} />);
    expect(screen.getByText('200px')).toBeTruthy();
    expect(screen.getByText('100px')).toBeTruthy();
    expect(screen.getByText('8px 16px')).toBeTruthy();
    expect(screen.getByText('0.5rem 1rem')).toBeTruthy();
    expect(screen.getByText('12px')).toBeTruthy();
    expect(screen.getByText('0.75rem')).toBeTruthy();
    expect(screen.getByText('176 × 74')).toBeTruthy();
  });
});
```

`src/ui/sections/TypographySection.test.tsx`:

```tsx
import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import type { TypographyInfo } from '../../lib/types';
import { TypographySection } from './TypographySection';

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

describe('TypographySection', () => {
  it('shows rendered font, fallback warning, sizes and contrast', () => {
    render(<TypographySection typography={info} rootFontSize={16} />);
    expect(screen.getByText('sans-serif')).toBeTruthy();
    expect(screen.getByText(/Fallback/)).toBeTruthy();
    expect(screen.getByText('16px')).toBeTruthy();
    expect(screen.getByText('1rem')).toBeTruthy();
    expect(screen.getByText('normal')).toBeTruthy();
    expect(screen.getByText('var(--ink)')).toBeTruthy();
    expect(screen.getByText('8.59:1')).toBeTruthy();
    expect(screen.getByText('AA pass')).toBeTruthy();
    expect(screen.getByText('AAA pass')).toBeTruthy();
    const link = screen.getByRole('link', { name: 'Google Fonts' });
    expect(link.getAttribute('href')).toBe('https://fonts.google.com/specimen/Inter');
    expect(link.getAttribute('rel')).toBe('noreferrer');
  });

  it('explains when there is no direct text', () => {
    render(<TypographySection typography={null} rootFontSize={16} />);
    expect(screen.getByText('No direct text in this element.')).toBeTruthy();
  });
});
```

- [ ] **Step 2: Run tests to verify they fail**

Run: `npx vitest run src/ui/CopyValue.test.tsx src/ui/sections`
Expected: FAIL, modules not found.

- [ ] **Step 3: Implement the shared bits**

`src/ui/CopyValue.tsx`:

```tsx
import { useEffect, useState } from 'react';
import { copyText } from '../lib/clipboard';

export interface CopyValueProps {
  value: string;
  label?: string;
}

export function CopyValue({ value, label }: CopyValueProps) {
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!copied) return;
    const timer = setTimeout(() => setCopied(false), 1200);
    return () => clearTimeout(timer);
  }, [copied]);

  return (
    <button
      type="button"
      title={`Copy ${value}`}
      onClick={async () => {
        if (await copyText(value)) setCopied(true);
      }}
      className="rounded px-1 text-left font-mono hover:bg-neutral-100 dark:hover:bg-neutral-800"
    >
      {copied ? 'Copied' : (label ?? value)}
    </button>
  );
}
```

`src/ui/Section.tsx`:

```tsx
import type { ReactNode } from 'react';

export function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="border-t border-neutral-200 px-3 py-2.5 dark:border-neutral-800">
      <h3 className="mb-2 text-[11px] font-semibold text-neutral-500 dark:text-neutral-400">{title}</h3>
      {children}
    </section>
  );
}
```

`src/ui/ColorBits.tsx`:

```tsx
import { Fragment } from 'react';
import { toRgbString } from '../lib/color';
import type { ColorFormats, RGBA } from '../lib/types';
import { CopyValue } from './CopyValue';

export function Swatch({ rgba, size = 20 }: { rgba: RGBA; size?: number }) {
  return (
    <span
      className="relative inline-block shrink-0 overflow-hidden rounded border border-black/10 dark:border-white/15"
      style={{
        width: size,
        height: size,
        backgroundImage: 'conic-gradient(#ccc 25%, #fff 0 50%, #ccc 0 75%, #fff 0)',
        backgroundSize: '8px 8px',
      }}
    >
      <span className="absolute inset-0" style={{ backgroundColor: toRgbString(rgba) }} />
    </span>
  );
}

export function FormatList({ formats }: { formats: ColorFormats }) {
  const rows: [string, string][] = [
    ['HEX', formats.hex],
    ['RGB', formats.rgb],
    ['HSL', formats.hsl],
    ['OKLCH', formats.oklch],
  ];
  return (
    <dl className="mt-1 grid grid-cols-[44px_1fr] items-center gap-x-2 gap-y-0.5">
      {rows.map(([name, value]) => (
        <Fragment key={name}>
          <dt className="text-neutral-500">{name}</dt>
          <dd>
            <CopyValue value={value} />
          </dd>
        </Fragment>
      ))}
    </dl>
  );
}
```

- [ ] **Step 4: Implement the sections**

`src/ui/sections/Breadcrumb.tsx`:

```tsx
import { Fragment, useRef } from 'react';
import type { Crumb } from '../../lib/types';

export interface BreadcrumbProps {
  crumbs: Crumb[];
  onSelect: (el: Element) => void;
  onWheelStep: (direction: 'parent' | 'child') => void;
}

export function Breadcrumb({ crumbs, onSelect, onWheelStep }: BreadcrumbProps) {
  const lastStep = useRef(0);
  return (
    <nav
      aria-label="Element path"
      title="Scroll here to move to the parent or child"
      onWheel={(e) => {
        const now = performance.now();
        if (e.deltaY === 0 || now - lastStep.current < 150) return;
        lastStep.current = now;
        onWheelStep(e.deltaY < 0 ? 'parent' : 'child');
      }}
      className="flex flex-wrap items-center gap-0.5 px-3 py-2 font-mono text-[11px]"
    >
      {crumbs.map((crumb, i) => {
        const isLast = i === crumbs.length - 1;
        return (
          <Fragment key={i}>
            {i > 0 && <span className="text-neutral-400">›</span>}
            <button
              type="button"
              onClick={() => onSelect(crumb.element)}
              className={
                isLast
                  ? 'rounded px-0.5 font-semibold text-sky-600 dark:text-sky-400'
                  : 'rounded px-0.5 text-neutral-500 hover:text-neutral-900 dark:hover:text-neutral-100'
              }
            >
              {crumb.label}
            </button>
          </Fragment>
        );
      })}
    </nav>
  );
}
```

`src/ui/sections/ColorSection.tsx`:

```tsx
import type { ColorEntry, ColorRole } from '../../lib/types';
import { FormatList, Swatch } from '../ColorBits';
import { CopyValue } from '../CopyValue';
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

export function ColorSection({ colors }: { colors: ColorEntry[] }) {
  return (
    <Section title="Colors">
      {colors.length === 0 ? (
        <p className="text-neutral-500">No visible colors on this element.</p>
      ) : (
        <ul className="space-y-3">
          {colors.map((c) => (
            <li key={`${c.role}:${c.property}:${c.formats.hex}`}>
              <div className="flex items-center gap-2">
                <Swatch rgba={c.rgba} />
                <span className="font-medium">{ROLE_LABEL[c.role]}</span>
                <span className="truncate text-neutral-500">{c.property}</span>
              </div>
              {c.variable && (
                <div className="mt-1 flex items-center gap-2">
                  <span className="w-[44px] text-neutral-500">Var</span>
                  <CopyValue value={`var(${c.variable})`} />
                </div>
              )}
              <FormatList formats={c.formats} />
            </li>
          ))}
        </ul>
      )}
    </Section>
  );
}
```

`src/ui/sections/TypographySection.tsx`:

```tsx
import type { ReactNode } from 'react';
import type { FontSourceKind, TypographyInfo } from '../../lib/types';
import { formatPx, pxToRem } from '../../lib/units';
import { CopyValue } from '../CopyValue';
import { Section } from '../Section';

const SOURCE_LABEL: Record<FontSourceKind, string> = {
  google: 'Google Fonts',
  adobe: 'Adobe Fonts',
  'self-hosted': 'Self-hosted',
  system: 'System / local',
};

function Row({ label, children }: { label: string; children: ReactNode }) {
  return (
    <>
      <dt className="text-neutral-500">{label}</dt>
      <dd className="flex flex-wrap items-center gap-1">{children}</dd>
    </>
  );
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

export function TypographySection({
  typography: t,
  rootFontSize,
}: {
  typography: TypographyInfo | null;
  rootFontSize: number;
}) {
  if (!t) {
    return (
      <Section title="Typography">
        <p className="text-neutral-500">No direct text in this element.</p>
      </Section>
    );
  }
  return (
    <Section title="Typography">
      <dl className="grid grid-cols-[84px_1fr] items-center gap-x-2 gap-y-1">
        <Row label="Font">
          <CopyValue value={t.renderedFamily} />
          {t.isFallback && (
            <span className="text-amber-600 dark:text-amber-400">
              Fallback (declared {t.declaredFamilies[0] ?? 'none'})
            </span>
          )}
        </Row>
        <Row label="Declared">
          <CopyValue value={t.declaredFamilies.join(', ')} />
        </Row>
        <Row label="Source">
          {t.source.url ? (
            <a
              href={t.source.url}
              target="_blank"
              rel="noreferrer"
              className="text-sky-600 underline dark:text-sky-400"
            >
              {SOURCE_LABEL[t.source.kind]}
            </a>
          ) : (
            <span>{SOURCE_LABEL[t.source.kind]}</span>
          )}
        </Row>
        <Row label="Size">
          <CopyValue value={formatPx(t.fontSize)} />
          <CopyValue value={pxToRem(t.fontSize, rootFontSize)} />
        </Row>
        <Row label="Weight">
          <CopyValue value={String(t.fontWeight)} />
        </Row>
        <Row label="Line height">
          {t.lineHeight === null ? (
            <span className="font-mono">normal</span>
          ) : (
            <>
              <CopyValue value={formatPx(t.lineHeight)} />
              <CopyValue value={pxToRem(t.lineHeight, rootFontSize)} />
            </>
          )}
        </Row>
        <Row label="Letter spacing">
          {t.letterSpacing === null ? (
            <span className="font-mono">normal</span>
          ) : (
            <CopyValue value={formatPx(t.letterSpacing)} />
          )}
        </Row>
        <Row label="Transform">
          <span className="font-mono">{t.textTransform}</span>
        </Row>
        <Row label="Color">
          <CopyValue value={t.color.hex} />
          {t.colorVariable && <CopyValue value={`var(${t.colorVariable})`} />}
        </Row>
        <Row label="Contrast">
          <span className="font-mono">{`${t.contrast.ratio}:1`}</span>
          <Badge ok={t.contrast.aa}>AA</Badge>
          <Badge ok={t.contrast.aaa}>AAA</Badge>
          {t.contrast.largeText && <span className="text-neutral-500">large text</span>}
          {t.contrast.approximate && <span className="text-neutral-500">(approx., image behind)</span>}
        </Row>
      </dl>
    </Section>
  );
}
```

`src/ui/sections/BoxSection.tsx`:

```tsx
import type { ReactNode } from 'react';
import type { BoxModel, Edges } from '../../lib/types';
import { edgesShorthand, formatNumber, formatPx, pxToRem } from '../../lib/units';
import { CopyValue } from '../CopyValue';
import { Section } from '../Section';

const edgeText = (n: number) => (n === 0 ? '–' : formatNumber(n));

function Layer({
  name,
  edges,
  className,
  children,
}: {
  name: string;
  edges: Edges;
  className: string;
  children: ReactNode;
}) {
  return (
    <div className={`relative rounded border px-7 py-5 text-center font-mono text-[10px] ${className}`}>
      <span className="absolute left-1.5 top-0.5 font-sans text-neutral-500">{name}</span>
      <span className="absolute left-1/2 top-0.5 -translate-x-1/2">{edgeText(edges.top)}</span>
      <span className="absolute right-1.5 top-1/2 -translate-y-1/2">{edgeText(edges.right)}</span>
      <span className="absolute bottom-0.5 left-1/2 -translate-x-1/2">{edgeText(edges.bottom)}</span>
      <span className="absolute left-1.5 top-1/2 -translate-y-1/2">{edgeText(edges.left)}</span>
      {children}
    </div>
  );
}

export function BoxSection({ box, rootFontSize }: { box: BoxModel; rootFontSize: number }) {
  const contentWidth = box.width - box.border.left - box.border.right - box.padding.left - box.padding.right;
  const contentHeight = box.height - box.border.top - box.border.bottom - box.padding.top - box.padding.bottom;
  const rem = (n: number) => pxToRem(n, rootFontSize);
  const rows: [string, Edges][] = [
    ['Margin', box.margin],
    ['Border', box.border],
    ['Padding', box.padding],
  ];

  return (
    <Section title="Box">
      <div className="mb-2 flex items-center gap-3">
        <span className="text-neutral-500">W</span>
        <CopyValue value={formatPx(box.width)} />
        <span className="text-neutral-500">H</span>
        <CopyValue value={formatPx(box.height)} />
      </div>
      <Layer name="margin" edges={box.margin} className="border-dashed border-orange-400 bg-orange-400/10">
        <Layer name="border" edges={box.border} className="border-yellow-400 bg-yellow-300/10">
          <Layer name="padding" edges={box.padding} className="border-green-500 bg-green-400/10">
            <div className="rounded bg-sky-400/25 px-2 py-1">
              {`${formatNumber(Math.max(0, contentWidth))} × ${formatNumber(Math.max(0, contentHeight))}`}
            </div>
          </Layer>
        </Layer>
      </Layer>
      <dl className="mt-2 grid grid-cols-[56px_1fr] items-center gap-x-2 gap-y-0.5">
        {rows.map(([name, edges]) => (
          <div key={name} className="contents">
            <dt className="text-neutral-500">{name}</dt>
            <dd className="flex flex-wrap gap-1">
              <CopyValue value={edgesShorthand(edges, formatPx)} />
              <CopyValue value={edgesShorthand(edges, rem)} />
            </dd>
          </div>
        ))}
      </dl>
    </Section>
  );
}
```

- [ ] **Step 5: Replace `Details.tsx`**

`src/ui/Details.tsx` (replace the whole file, same props as Task 11):

```tsx
import { useMemo } from 'react';
import { elementLabel, getChildTarget, getParentTarget } from '../lib/element-tree';
import { createInspectDeps, inspectElement } from '../lib/inspect';
import type { InspectData } from '../lib/types';
import { Breadcrumb } from './sections/Breadcrumb';
import { BoxSection } from './sections/BoxSection';
import { ColorSection } from './sections/ColorSection';
import { TypographySection } from './sections/TypographySection';

export interface DetailsProps {
  hovered: Element | null;
  selected: Element | null;
  onSelect: (el: Element) => void;
}

type Result = { data: InspectData } | { error: string } | null;

export function Details({ hovered, selected, onSelect }: DetailsProps) {
  const result = useMemo<Result>(() => {
    if (!selected || !selected.isConnected) return null;
    try {
      return { data: inspectElement(selected, createInspectDeps(selected.ownerDocument)) };
    } catch {
      return { error: 'Could not read this element.' };
    }
  }, [selected]);

  if (!result) {
    return (
      <div className="px-3 py-3 text-neutral-500">
        <p>Hover an element. Click to lock it.</p>
        {hovered && (
          <p className="mt-1 font-mono text-neutral-700 dark:text-neutral-300">{elementLabel(hovered)}</p>
        )}
      </div>
    );
  }
  if ('error' in result) {
    return <p className="px-3 py-3 text-red-600 dark:text-red-400">{result.error}</p>;
  }

  const { data } = result;
  const step = (direction: 'parent' | 'child') => {
    const next = direction === 'parent' ? getParentTarget(data.element) : getChildTarget(data.element);
    if (next) onSelect(next);
  };

  return (
    <>
      <Breadcrumb crumbs={data.crumbs} onSelect={onSelect} onWheelStep={step} />
      <ColorSection colors={data.colors} />
      <TypographySection typography={data.typography} rootFontSize={data.rootFontSize} />
      <BoxSection box={data.box} rootFontSize={data.rootFontSize} />
    </>
  );
}
```

- [ ] **Step 6: Run tests and type check**

Run: `npm test && npm run compile`
Expected: all PASS, tsc exit 0.

- [ ] **Step 7: Manual check in Chrome**

Run `npm run dev` and lock a heading on `https://example.com`. Confirm:
- The breadcrumb, Colors, Typography and Box sections render.
- Clicking any value shows "Copied", and the value pastes correctly.
- Clicking a breadcrumb item selects that element. Scrolling over the breadcrumb moves the selection up and down.

- [ ] **Step 8: Commit**

```bash
git add src/ui
git commit -m "feat: color, typography and box detail sections with click-to-copy" -m "Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 13: Pixel picker (EyeDropper in Chrome, screenshot fallback in Firefox)

**Files:**
- Create: `src/lib/pixel-math.ts`, `src/lib/pixel-pick.ts`, `src/ui/usePixelPicker.ts`, `src/ui/sections/PickerSection.tsx`
- Modify: `src/entrypoints/background.ts` (full replacement), `src/ui/App.tsx` (full replacement)
- Test: `src/lib/pixel-math.test.ts`

**Interfaces:**
- Consumes: `parseCssColor`, `formatColor` (Task 2). `isCaptureMessage`, `CaptureResponse` (Task 1). `Swatch`, `FormatList`, `Section` (Task 12). Everything App used in Task 11.
- Produces:
  - `capturePoint(clientX: number, clientY: number, imageWidth: number, viewportWidth: number): { x: number; y: number }`
  - `hasEyeDropper(win?: Window): boolean`, `pickWithEyeDropper(): Promise<RGBA | null>`, `captureTabPixel(clientX: number, clientY: number): Promise<RGBA | null>`, `nextFrames(count: number): Promise<void>`
  - `type PickerMode = 'idle' | 'awaiting-click' | 'capturing'`
  - `usePixelPicker(): { picked: RGBA | null; mode: PickerMode; start: () => Promise<void>; sampleAt: (x: number, y: number) => Promise<void>; cancel: () => void }`
  - `PickerSection` props `{ picked: RGBA | null; mode: PickerMode; onPick: () => void }`

- [ ] **Step 1: Write the failing test**

`src/lib/pixel-math.test.ts`:

```ts
import { describe, expect, it } from 'vitest';
import { capturePoint } from './pixel-math';

describe('capturePoint', () => {
  it('scales client coordinates to screenshot pixels', () => {
    expect(capturePoint(100.6, 50.2, 2560, 1280)).toEqual({ x: 201, y: 100 });
  });
  it('uses scale 1 when the viewport width is unknown', () => {
    expect(capturePoint(10.7, 20.2, 800, 0)).toEqual({ x: 10, y: 20 });
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npx vitest run src/lib/pixel-math.test.ts`
Expected: FAIL, module not found.

- [ ] **Step 3: Implement `pixel-math.ts`**

`src/lib/pixel-math.ts`:

```ts
export function capturePoint(
  clientX: number,
  clientY: number,
  imageWidth: number,
  viewportWidth: number,
): { x: number; y: number } {
  const scale = viewportWidth > 0 ? imageWidth / viewportWidth : 1;
  return { x: Math.floor(clientX * scale), y: Math.floor(clientY * scale) };
}
```

- [ ] **Step 4: Run test to verify it passes**

Run: `npx vitest run src/lib/pixel-math.test.ts`
Expected: PASS.

- [ ] **Step 5: Implement picking, background capture and UI**

`src/lib/pixel-pick.ts`:

```ts
import { browser } from '#imports';
import { parseCssColor } from './color';
import type { CaptureResponse } from './messages';
import { capturePoint } from './pixel-math';
import type { RGBA } from './types';

interface EyeDropperLike {
  open(): Promise<{ sRGBHex: string }>;
}

export function hasEyeDropper(win: Window = window): boolean {
  return 'EyeDropper' in win;
}

export async function pickWithEyeDropper(): Promise<RGBA | null> {
  const Ctor = (window as unknown as { EyeDropper: new () => EyeDropperLike }).EyeDropper;
  try {
    const { sRGBHex } = await new Ctor().open();
    return parseCssColor(sRGBHex);
  } catch {
    return null; // user pressed Esc
  }
}

export function nextFrames(count: number): Promise<void> {
  return new Promise((resolve) => {
    const step = (left: number) => {
      if (left === 0) resolve();
      else requestAnimationFrame(() => step(left - 1));
    };
    step(count);
  });
}

export async function captureTabPixel(clientX: number, clientY: number): Promise<RGBA | null> {
  const response = (await browser.runtime.sendMessage({ type: 'capture-visible-tab' })) as
    | CaptureResponse
    | undefined;
  if (!response?.ok) return null;

  const image = new Image();
  image.src = response.dataUrl;
  await image.decode();

  const canvas = document.createElement('canvas');
  canvas.width = image.naturalWidth;
  canvas.height = image.naturalHeight;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) return null;
  ctx.drawImage(image, 0, 0);

  const { x, y } = capturePoint(clientX, clientY, image.naturalWidth, window.innerWidth);
  if (x < 0 || y < 0 || x >= canvas.width || y >= canvas.height) return null;
  const [r, g, b] = ctx.getImageData(x, y, 1, 1).data;
  return { r, g, b, a: 1 };
}
```

`src/entrypoints/background.ts` (replace the whole file):

```ts
import { browser, defineBackground } from '#imports';
import { isCaptureMessage, type CaptureResponse } from '@/lib/messages';

export default defineBackground(() => {
  browser.action.onClicked.addListener((tab) => {
    if (tab.id === undefined) return;
    browser.tabs.sendMessage(tab.id, { type: 'toggle-panel' }).catch(() => {
      // No content script: restricted page, or tab opened before install. Reload the tab.
    });
  });

  browser.runtime.onMessage.addListener((message: unknown, sender, sendResponse) => {
    if (!isCaptureMessage(message)) return;
    const windowId = sender.tab?.windowId;
    if (windowId === undefined) {
      sendResponse({ ok: false, error: 'No sender tab' } satisfies CaptureResponse);
      return;
    }
    browser.tabs
      .captureVisibleTab(windowId, { format: 'png' })
      .then((dataUrl) => sendResponse({ ok: true, dataUrl } satisfies CaptureResponse))
      .catch((err: unknown) =>
        sendResponse({ ok: false, error: String(err) } satisfies CaptureResponse),
      );
    return true; // keep the channel open for the async response
  });
});
```

`src/ui/usePixelPicker.ts`:

```ts
import { useState } from 'react';
import { captureTabPixel, hasEyeDropper, nextFrames, pickWithEyeDropper } from '../lib/pixel-pick';
import type { RGBA } from '../lib/types';

export type PickerMode = 'idle' | 'awaiting-click' | 'capturing';

export function usePixelPicker() {
  const [picked, setPicked] = useState<RGBA | null>(null);
  const [mode, setMode] = useState<PickerMode>('idle');

  const start = async () => {
    if (hasEyeDropper()) {
      const color = await pickWithEyeDropper();
      if (color) setPicked(color);
      return;
    }
    setMode('awaiting-click');
  };

  const sampleAt = async (x: number, y: number) => {
    setMode('capturing');
    await nextFrames(2); // let the hidden UI paint before the screenshot
    try {
      const color = await captureTabPixel(x, y);
      if (color) setPicked(color);
    } finally {
      setMode('idle');
    }
  };

  const cancel = () => setMode('idle');

  return { picked, mode, start, sampleAt, cancel };
}
```

`src/ui/sections/PickerSection.tsx`:

```tsx
import { formatColor } from '../../lib/color';
import type { RGBA } from '../../lib/types';
import { FormatList, Swatch } from '../ColorBits';
import { Section } from '../Section';
import type { PickerMode } from '../usePixelPicker';

export interface PickerSectionProps {
  picked: RGBA | null;
  mode: PickerMode;
  onPick: () => void;
}

export function PickerSection({ picked, mode, onPick }: PickerSectionProps) {
  return (
    <Section title="Pixel picker">
      <div className="flex items-center gap-2">
        <button
          type="button"
          onClick={onPick}
          disabled={mode !== 'idle'}
          className="rounded-md border border-neutral-300 px-2 py-1 font-medium hover:bg-neutral-100 disabled:opacity-60 dark:border-neutral-700 dark:hover:bg-neutral-800"
        >
          {mode === 'awaiting-click' ? 'Click on the page…' : 'Pick a pixel'}
        </button>
        {picked && <Swatch rgba={picked} />}
      </div>
      {mode === 'awaiting-click' && (
        <p className="mt-1 text-neutral-500">Click anywhere to sample. Esc cancels.</p>
      )}
      {picked && <FormatList formats={formatColor(picked)} />}
    </Section>
  );
}
```

`src/ui/App.tsx` (replace the whole file):

```tsx
import { useEffect, useState } from 'react';
import { getChildTarget, getParentTarget } from '../lib/element-tree';
import { isEditableTarget, mapKey } from '../lib/keyboard';
import { themeItem, type Theme } from '../lib/theme';
import { Details } from './Details';
import { Overlay } from './Overlay';
import { Panel } from './Panel';
import { PickerSection } from './sections/PickerSection';
import { useInspector } from './useInspector';
import { usePixelPicker } from './usePixelPicker';

export interface AppProps {
  host: HTMLElement;
  onClose: () => void;
}

export function App({ host, onClose }: AppProps) {
  const [theme, setTheme] = useState<Theme>('dark');
  const [inspecting, setInspecting] = useState(true);
  const picker = usePixelPicker();
  const { hovered, selected, setSelected } = useInspector(host, inspecting && picker.mode === 'idle');

  useEffect(() => {
    void themeItem.getValue().then(setTheme);
  }, []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const action = mapKey(
        {
          key: e.key,
          altKey: e.altKey,
          ctrlKey: e.ctrlKey,
          metaKey: e.metaKey,
          targetIsEditable: isEditableTarget(e.composedPath()[0] ?? null),
        },
        { inspecting, hasSelection: selected !== null },
      );
      if (!action) return;
      e.preventDefault();
      e.stopImmediatePropagation();
      if (action === 'exit') {
        if (picker.mode === 'awaiting-click') picker.cancel();
        else if (inspecting) setInspecting(false);
        else onClose();
      } else if (picker.mode !== 'idle') {
        return;
      } else if (action === 'toggle-inspect') {
        setInspecting((v) => !v);
      } else if (selected) {
        const next = action === 'select-parent' ? getParentTarget(selected) : getChildTarget(selected);
        if (next) setSelected(next);
      }
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [inspecting, selected, onClose, setSelected, picker]);

  const toggleTheme = () => {
    const next: Theme = theme === 'dark' ? 'light' : 'dark';
    setTheme(next);
    void themeItem.setValue(next);
  };

  return (
    <div
      className={theme === 'dark' ? 'dark' : undefined}
      style={{ visibility: picker.mode === 'capturing' ? 'hidden' : undefined }}
    >
      <div className="pointer-events-none fixed inset-0 z-[2147483647]">
        <Overlay hovered={hovered} selected={selected} />
        {picker.mode === 'awaiting-click' && (
          <div
            aria-label="Click to sample a pixel"
            className="pointer-events-auto absolute inset-0 cursor-crosshair"
            onClick={(e) => void picker.sampleAt(e.clientX, e.clientY)}
          />
        )}
        <Panel
          theme={theme}
          onToggleTheme={toggleTheme}
          inspecting={inspecting}
          onToggleInspect={() => setInspecting((v) => !v)}
          onClose={onClose}
        >
          <PickerSection picked={picker.picked} mode={picker.mode} onPick={() => void picker.start()} />
          <Details hovered={hovered} selected={selected} onSelect={setSelected} />
        </Panel>
      </div>
    </div>
  );
}
```

- [ ] **Step 6: Run tests, type check and builds**

Run: `npm test && npm run compile && npm run build && npm run build:firefox`
Expected: all PASS, tsc exit 0, both builds succeed.

- [ ] **Step 7: Commit**

```bash
git add src/lib/pixel-math.ts src/lib/pixel-math.test.ts src/lib/pixel-pick.ts src/ui/usePixelPicker.ts src/ui/sections/PickerSection.tsx src/ui/App.tsx src/entrypoints/background.ts
git commit -m "feat: pixel picker with EyeDropper and Firefox screenshot fallback" -m "Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 14: QA page, README and two-browser verification

**Files:**
- Create: `test-pages/inspect.html`, `README.md`

**Interfaces:**
- Consumes: the whole extension.
- Produces: a repeatable manual test page and run instructions.

- [ ] **Step 1: Write the QA page**

`test-pages/inspect.html`:

```html
<!doctype html>
<html lang="en">
  <head>
    <meta charset="utf-8" />
    <title>Pixel Lens test page</title>
    <link rel="preconnect" href="https://fonts.googleapis.com" />
    <link href="https://fonts.googleapis.com/css2?family=Inter:wght@400;700&display=swap" rel="stylesheet" />
    <style>
      :root { --brand: #3b82f6; --ink: #111827; --line: #d1d5db; --surface: #ffffff; }
      body { margin: 0; font-family: Inter, sans-serif; color: var(--ink); background: #f3f4f6; }
      main { max-width: 720px; margin: 40px auto; padding: 24px; background: var(--surface); }
      .btn { padding: 12px 20px; border: 0; border-radius: 8px; background-color: var(--brand); color: #fff; font-size: 16px; font-weight: 700; }
      .card { margin-top: 24px; padding: 16px; border: 1px solid var(--line); box-shadow: 0 1px 2px rgba(0, 0, 0, 0.1), 0 4px 12px rgba(59, 130, 246, 0.25); }
      .hero { margin-top: 24px; height: 120px; background-image: linear-gradient(90deg, #e11d48, #3b82f6); }
      .hero p { margin: 0; padding: 48px 16px; color: #ffffff; }
      .fallback { font-family: "NotARealFont", Georgia, serif; font-size: 20px; line-height: 1.5; letter-spacing: 0.02em; text-transform: uppercase; }
      .low-contrast { color: #9ca3af; }
      .rem { font-size: 1.25rem; margin: 1rem 0; }
      .icon { fill: #10b981; stroke: #065f46; stroke-width: 2; }
    </style>
  </head>
  <body>
    <main>
      <h1>Pixel Lens test page</h1>
      <div><div><button class="btn">Primary action</button></div></div>
      <section class="card">
        <p>Card with a variable border and two shadows.</p>
        <p class="low-contrast">Low contrast text (should fail AA).</p>
      </section>
      <div class="hero"><p>Text on a gradient (contrast is approximate)</p></div>
      <p class="fallback">Fallback font text</p>
      <p class="rem">1.25rem text with 1rem margin</p>
      <svg width="48" height="48" viewBox="0 0 48 48"><circle class="icon" cx="24" cy="24" r="20" /></svg>
      <canvas id="swatch" width="160" height="40"></canvas>
      <p><a href="https://example.com">A link that must not navigate while inspecting</a></p>
      <p><input placeholder="Type i here: inspect mode must not toggle" /></p>
    </main>
    <script>
      const ctx = document.getElementById('swatch').getContext('2d');
      ctx.fillStyle = '#f59e0b';
      ctx.fillRect(0, 0, 80, 40);
      ctx.fillStyle = '#7c3aed';
      ctx.fillRect(80, 0, 80, 40);
    </script>
  </body>
</html>
```

- [ ] **Step 2: Write the README**

`README.md`:

````markdown
# Pixel Lens

A browser extension for UI/UX designers. Inspect colors, typography and measurements on any website.

Phase 1 (this build): Inspect mode. Hover and click elements to see:
- the size and box model,
- colors in HEX, RGB, HSL and OKLCH, with CSS variable names,
- typography: declared vs rendered font, font source and WCAG contrast,
- a pixel picker.

Click any value to copy it.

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

Manual test page: `npx --yes serve test-pages -l 4321`, then open `http://localhost:4321/inspect`.

## Known limits

- Extensions cannot run on `chrome://` pages, browser settings pages or the Web Store.
- Elements inside cross-origin iframes cannot be inspected.
- CSS variable names come from readable (same-origin) stylesheets only. Specificity is not computed, so the last matching rule wins.
- Tabs that were open before the extension was installed need a reload.
````

- [ ] **Step 3: Run the full automated checks**

Run: `npm test && npm run compile && npm run build && npm run build:firefox && npm audit --omit=dev`
Expected: all tests PASS, tsc exit 0, both builds succeed, no High/Critical advisories.

- [ ] **Step 4: Manual verification in Chrome**

Run `npx --yes serve test-pages -l 4321` in one terminal and `npm run dev` in another. Open `http://localhost:4321/inspect`. For each item, record pass/fail in the task report:

1. Alt+Shift+I opens the panel, and the toolbar icon toggles it.
2. Hovering shows the box model overlay with a W×H label. Zoom the browser to 150%: the W×H values stay the same as at 100%.
3. Lock the **Primary action** button:
   - Background shows `#3b82f6` with `var(--brand)`, and text shows `#ffffff`.
   - Font is Inter with source "Google Fonts", linked to `https://fonts.google.com/specimen/Inter`.
   - Contrast is about 3.68:1. Because the button text is 16px bold, it is not large text, so the result is AA fail.
4. Press ↑ on the button: the selection goes straight to `main` (the two wrapper divs are skipped).
5. Lock the card `section`: border `#d1d5db` with `var(--line)`, and two shadow colors.
6. Lock the low-contrast paragraph: AA fail.
7. Lock the gradient text: contrast marked "(approx., image behind)". Lock the `.hero` div: two gradient colors.
8. Lock the fallback paragraph:
   - Declared family `NotARealFont`, rendered `Georgia` (or `serif`), with the Fallback warning.
   - 20px / 1.25rem, line height 30px, letter spacing 0.4px, transform uppercase.
9. Lock the `.rem` paragraph: size 20px / 1.25rem, and margin shows `16px 0px` with `1rem 0rem`.
10. Lock the SVG circle: fill `#10b981` and stroke `#065f46`.
11. Pixel picker: pick the orange half of the canvas, and get `#f59e0b`.
12. Clicking the example.com link while inspecting does not navigate.
13. Typing `i` in the input does not toggle inspect.
14. Click-to-copy works for a HEX value and a rem value.
15. Light/Dark toggle works and persists after closing and reopening.
16. On `https://github.com` and one heavy site of your choice, the panel looks correct (site CSS does not leak in).

- [ ] **Step 5: Manual verification in Firefox**

Stop the Chrome dev server and run `npm run dev:firefox`. Grant all-sites access as described in the README. Repeat checks 1–16. For check 11, Firefox has no EyeDropper: click "Pick a pixel", then click the purple half of the canvas, and get `#7c3aed`. While sampling, the panel must hide and then come back.

- [ ] **Step 6: Commit**

```bash
git add test-pages/inspect.html README.md
git commit -m "docs: README and manual QA page for Phase 1" -m "Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

## Spec Coverage (Phase 1)

| Spec item | Task |
|---|---|
| WXT + TS + React + Tailwind, Chrome + Firefox, MV3 | 1 |
| Shadow DOM panel | 1, 10 |
| Floating draggable panel, dark default, light/dark toggle | 10 |
| Toolbar icon + Alt+Shift+I | 1 |
| `I` inspect, `Esc` exit | 9, 11 |
| Hover outline, click lock | 11 |
| Arrow keys / scroll to parent or child | 9, 11, 12 (scroll over the breadcrumb, so page scrolling still works) |
| Breadcrumb path | 5, 12 |
| Skip invisible wrappers | 5 |
| W×H, padding/margin overlay | 4, 11, 12 |
| CSS px corrected for zoom, rem beside px | 4, 12, 14 (zoom check) |
| Colors: text, background, border, shadow, gradient, SVG fill/stroke | 8 |
| Pixel picking: EyeDropper / Firefox screenshot | 13 |
| HEX, RGB, HSL, OKLCH + CSS variable name | 2, 6, 12 |
| Declared vs rendered font, size/weight/line-height/letter-spacing/transform/color | 7, 8, 12 |
| Font source with link | 7, 12 |
| Contrast vs background, WCAG AA/AAA | 3, 8, 12 |
| Click-to-copy any value | 9, 12 |

**Deferred on purpose (later phases or nice-to-have):** nearest Tailwind class (nice-to-have), `M` measure and redlines (Phase 2), page scan, palette and contrast between two picked colors (Phase 3), live edit (Phase 4), grid tools, saved edits and export (Phase 5).
