import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const prefs = vi.hoisted(() => ({ format: 'hex' as string, saved: [] as string[], invalidated: false }));
// After the extension is reloaded, an old content script's storage calls reject.
const stored = <T,>(value: () => T) =>
  prefs.invalidated ? Promise.reject(new Error('Extension context invalidated.')) : Promise.resolve(value());
vi.mock('../lib/theme', () => ({
  themeItem: { getValue: () => stored(() => 'dark'), setValue: () => stored(() => undefined) },
  colorFormatItem: {
    getValue: () => stored(() => prefs.format),
    setValue: (v: string) => stored(() => void prefs.saved.push(v)),
  },
  promptTargetItem: { getValue: () => stored(() => 'html-css'), setValue: () => stored(() => undefined) },
  codeFormatItem: { getValue: () => stored(() => 'html-css'), setValue: () => stored(() => undefined) },
  mergeDeltaEItem: { getValue: () => stored(() => 2), setValue: () => stored(() => undefined) },
}));

const capture = vi.hoisted(() => ({
  impl: (): Promise<unknown> => Promise.resolve({ r: 1, g: 2, b: 3, a: 1 }),
}));

vi.mock('../lib/pixel-pick', () => ({
  hasEyeDropper: () => false,
  pickWithEyeDropper: () => Promise.resolve(null),
  captureTabPixel: () => capture.impl(),
  nextFrames: () => Promise.resolve(),
}));

// happy-dom events are untrusted; tests flip this to simulate trusted/untrusted input.
vi.mock('../lib/trust', () => ({ isTrusted: vi.fn(() => true) }));

// App tests must not open the real default-style frame; a capture that never ends stays in "Capturing…".
vi.mock('../lib/capture/run', () => ({ runCapture: vi.fn(() => new Promise(() => {})) }));

vi.mock('../lib/match', async (orig) => {
  const real = await orig<typeof import('../lib/match')>();
  return { ...real, findSameStyle: vi.fn(real.findSameStyle) };
});

const scanEl = vi.hoisted(() => ({ el: null as Element | null, value: null as { el: Element; scan: unknown } | null }));
vi.mock('./page/usePageScan', () => ({
  usePageScan: () => {
    const el = scanEl.el!;
    if (scanEl.value && scanEl.value.el === el) return scanEl.value.scan;
    const scan = {
      status: 'done',
      progress: { done: 1, total: 1 },
      data: {
        result: { entries: [], done: 1, total: 1, cancelled: false, finishedAt: Date.now() },
        usages: [],
        varNames: new Map(),
        typeStyles: [],
        spacing: [{ value: '8px', count: 1, elements: [el] }],
        radius: [],
      },
      palette: { accent: [], text: [], background: [], border: [] },
      mergeDeltaE: 2,
      setMergeDeltaE: () => {},
      start: () => {},
      cancel: () => {},
    };
    scanEl.value = { el, scan };
    return scan;
  },
}));

const drawerElements = vi.hoisted(() => [] as Element[]);
vi.mock('./drawers/TypographyDrawer', async (orig) => {
  const real = await orig<typeof import('./drawers/TypographyDrawer')>();
  return {
    ...real,
    TypographyDrawer: (props: Parameters<typeof real.TypographyDrawer>[0]) => {
      drawerElements.push(props.element);
      return real.TypographyDrawer(props);
    },
  };
});

import { runCapture } from '../lib/capture/run';
import { findSameStyle } from '../lib/match';
import { isTrusted } from '../lib/trust';
import { createEditStore } from '../lib/style-edit';
import { App } from './App';

let host: HTMLElement;
let onClose: ReturnType<typeof vi.fn<() => void>>;

beforeEach(() => {
  vi.mocked(isTrusted).mockReturnValue(true);
  prefs.format = 'hex';
  prefs.saved = [];
  prefs.invalidated = false;
  // happy-dom has no FontFaceSet; real browsers do.
  Object.defineProperty(document, 'fonts', { value: { forEach: () => {} }, configurable: true });
  capture.impl = () => Promise.resolve({ r: 1, g: 2, b: 3, a: 1 });
  document.body.innerHTML = '<div id="host"></div><div id="pageEl"></div>';
  host = document.getElementById('host')!;
  const chipEl = document.createElement('div');
  chipEl.getBoundingClientRect = () =>
    ({ left: 10, top: 10, width: 50, height: 20, right: 60, bottom: 30, x: 10, y: 10, toJSON: () => ({}) }) as DOMRect;
  document.body.appendChild(chipEl);
  scanEl.el = chipEl;
  document.elementFromPoint = vi.fn(() => null);
  onClose = vi.fn<() => void>();
});

afterEach(() => {
  document.body.innerHTML = '';
});

const pressed = () => screen.getByTitle('Inspect (I)').getAttribute('aria-pressed');
const key = (target: EventTarget, k: string) =>
  act(() => {
    target.dispatchEvent(
      new KeyboardEvent('keydown', { key: k, bubbles: true, cancelable: true, composed: true }),
    );
  });

describe('App storage after the extension is reloaded', () => {
  it('keeps working without unhandled rejections when storage calls fail', async () => {
    prefs.invalidated = true;
    const unhandled = vi.fn();
    window.addEventListener('unhandledrejection', unhandled);
    process.on('unhandledRejection', unhandled);
    try {
      await act(async () => {
        render(<App host={host} edits={createEditStore()} onClose={onClose} />, { container: host });
      });
      await act(async () => {
        fireEvent.click(screen.getByText('Light'));
      });
      await new Promise((r) => setTimeout(r, 0));
      expect(screen.getByText('Dark')).toBeTruthy();
      expect(unhandled).not.toHaveBeenCalled();
    } finally {
      window.removeEventListener('unhandledrejection', unhandled);
      process.off('unhandledRejection', unhandled);
    }
  });
});

describe('App key handling', () => {
  it('does not toggle inspect for a key typed in an input inside a shadow root', async () => {
    await act(async () => {
      render(<App host={host} edits={createEditStore()} onClose={onClose} />);
    });
    const shadow = document.getElementById('pageEl')!.attachShadow({ mode: 'open' });
    const input = document.createElement('input');
    shadow.appendChild(input);
    expect(pressed()).toBe('true');
    // happy-dom does not retarget events across shadow boundaries, so emulate the
    // browser: listeners outside the shadow root see the shadow host as e.target,
    // while composedPath()[0] is still the real input.
    const event = new KeyboardEvent('keydown', { key: 'i', bubbles: true, cancelable: true, composed: true });
    Object.defineProperty(event, 'target', { get: () => shadow.host });
    act(() => {
      input.dispatchEvent(event);
    });
    expect(event.composedPath()[0]).toBe(input);
    expect(pressed()).toBe('true');
  });

  it('toggles inspect for the same key from document.body', async () => {
    await act(async () => {
      render(<App host={host} edits={createEditStore()} onClose={onClose} />);
    });
    key(document.body, 'i');
    expect(pressed()).toBe('false');
  });

  it('fallback picker: click overlay samples a pixel; Esc cancels first', async () => {
    await act(async () => {
      render(<App host={host} edits={createEditStore()} onClose={onClose} />, { container: host });
    });
    await act(async () => {
      screen.getByText('Pick a pixel').click();
    });
    expect(screen.getByLabelText('Click to sample a pixel')).toBeTruthy();
    key(document.body, 'Escape');
    expect(screen.queryByLabelText('Click to sample a pixel')).toBeNull();
    expect(pressed()).toBe('true');
    expect(onClose).not.toHaveBeenCalled();

    await act(async () => {
      screen.getByText('Pick a pixel').click();
    });
    await act(async () => {
      screen.getByLabelText('Click to sample a pixel').click();
    });
    expect(screen.getByText('#010203')).toBeTruthy();
    expect(screen.queryByLabelText('Click to sample a pixel')).toBeNull();
  });

  it('Esc exits inspect, a second Esc closes', async () => {
    await act(async () => {
      render(<App host={host} edits={createEditStore()} onClose={onClose} />);
    });
    key(document.body, 'Escape');
    expect(pressed()).toBe('false');
    expect(onClose).not.toHaveBeenCalled();
    key(document.body, 'Escape');
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('Esc while capturing neither exits inspect nor closes the panel (M1)', async () => {
    let resolve!: (v: unknown) => void;
    capture.impl = () => new Promise((r) => (resolve = r));
    await act(async () => {
      render(<App host={host} edits={createEditStore()} onClose={onClose} />, { container: host });
    });
    await act(async () => {
      screen.getByText('Pick a pixel').click();
    });
    await act(async () => {
      screen.getByLabelText('Click to sample a pixel').click();
    });
    key(document.body, 'Escape');
    key(document.body, 'Escape');
    expect(pressed()).toBe('true');
    expect(onClose).not.toHaveBeenCalled();
    await act(async () => {
      resolve({ r: 1, g: 2, b: 3, a: 1 });
    });
  });

  it('ignores untrusted keydown (I1c)', async () => {
    await act(async () => {
      render(<App host={host} edits={createEditStore()} onClose={onClose} />);
    });
    vi.mocked(isTrusted).mockReturnValue(false);
    key(document.body, 'i');
    key(document.body, 'Escape');
    expect(pressed()).toBe('true');
    expect(onClose).not.toHaveBeenCalled();
  });

  it('ignores an untrusted click on Pick a pixel (I1c)', async () => {
    await act(async () => {
      render(<App host={host} edits={createEditStore()} onClose={onClose} />, { container: host });
    });
    vi.mocked(isTrusted).mockReturnValue(false);
    await act(async () => {
      screen.getByText('Pick a pixel').click();
    });
    expect(screen.queryByLabelText('Click to sample a pixel')).toBeNull();
  });

  it('ignores an untrusted click on the sample overlay (I1c)', async () => {
    await act(async () => {
      render(<App host={host} edits={createEditStore()} onClose={onClose} />, { container: host });
    });
    await act(async () => {
      screen.getByText('Pick a pixel').click();
    });
    vi.mocked(isTrusted).mockReturnValue(false);
    await act(async () => {
      screen.getByLabelText('Click to sample a pixel').click();
    });
    expect(screen.getByLabelText('Click to sample a pixel')).toBeTruthy();
    expect(screen.queryByText('#010203')).toBeNull();
  });
});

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

const MEASURING = 'Measuring · M/Esc to exit';

function setupTwo() {
  const a = document.getElementById('pageEl')!;
  const wrap = document.createElement('section');
  const b = document.createElement('div');
  b.id = 'pageB';
  wrap.appendChild(b);
  document.body.appendChild(wrap);
  const rect = (l: number, t: number, w: number, h: number) =>
    ({ left: l, top: t, width: w, height: h, right: l + w, bottom: t + h, x: l, y: t, toJSON: () => ({}) }) as DOMRect;
  a.getBoundingClientRect = () => rect(0, 0, 100, 50);
  b.getBoundingClientRect = () => rect(200, 120, 60, 40);
  return { a, b };
}

const flushRaf = () => {
  vi.spyOn(window, 'requestAnimationFrame').mockImplementation((cb) => {
    cb(0);
    return 1;
  });
};

const hover = (el: Element) => {
  document.elementFromPoint = vi.fn(() => el);
  act(() => {
    el.dispatchEvent(new MouseEvent('pointermove', { bubbles: true, clientX: 210, clientY: 130 }));
  });
};

const altKey = (type: 'keydown' | 'keyup') =>
  act(() => {
    document.body.dispatchEvent(new KeyboardEvent(type, { key: 'Alt', altKey: type === 'keydown', bubbles: true, composed: true }));
  });

const redlines = () => screen.queryAllByTestId('redline').length;
const dashedOutlines = () => document.querySelectorAll('div.border-dashed.border-sky-400').length;

describe('App Alt/M measuring reaches the overlay', () => {
  afterEach(() => vi.restoreAllMocks());

  const open = async () => {
    flushRaf();
    await act(async () => {
      render(<App host={host} edits={createEditStore()} onClose={onClose} />);
    });
    const { a, b } = setupTwo();
    selectPageEl();
    hover(b);
    return { a, b };
  };

  it('Alt-hover adds A-to-B redlines; Alt keyup removes them', async () => {
    await open();
    const base = redlines();
    altKey('keydown');
    expect(redlines()).toBeGreaterThan(base);
    expect(dashedOutlines()).toBe(1);
    altKey('keyup');
    expect(redlines()).toBe(base);
  });

  it('window blur removes Alt measuring', async () => {
    await open();
    const base = redlines();
    altKey('keydown');
    expect(redlines()).toBeGreaterThan(base);
    act(() => {
      window.dispatchEvent(new Event('blur'));
    });
    expect(redlines()).toBe(base);
  });

  it('M mode (no Alt) with B hovered shows A-to-B redlines', async () => {
    await open();
    const base = redlines();
    key(document.body, 'm');
    expect(screen.getByText(MEASURING)).toBeTruthy();
    expect(redlines()).toBeGreaterThan(base);
  });

  it('ignores an untrusted Alt', async () => {
    await open();
    const base = redlines();
    vi.mocked(isTrusted).mockReturnValue(false);
    altKey('keydown');
    expect(redlines()).toBe(base);
  });

  it('turning inspect off ends measuring', async () => {
    await open();
    key(document.body, 'm');
    expect(screen.getByText(MEASURING)).toBeTruthy();
    key(document.body, 'i');
    expect(screen.queryByText(MEASURING)).toBeNull();
    expect(pressed()).toBe('false');
  });
});

describe('App shadow key target and selection reset', () => {
  it('keys typed in a panel field inside the shadow root do not toggle inspect or measure', async () => {
    const shadow = host.attachShadow({ mode: 'open' });
    const container = document.createElement('div');
    shadow.appendChild(container);
    await act(async () => {
      render(<App host={host} edits={createEditStore()} onClose={onClose} />, { container });
    });
    selectPageEl();
    const field = shadow.querySelector('input[aria-label="margin top"]') as HTMLInputElement;
    field.focus();
    expect(shadow.activeElement).toBe(field);
    for (const k of ['i', 'm']) {
      const event = new KeyboardEvent('keydown', { key: k, bubbles: true, cancelable: true, composed: true });
      // happy-dom does not bubble out of a shadow root, so dispatch at the host: that is what
      // window listeners see after retargeting. The real source is the focused panel field.
      Object.defineProperty(event, 'composedPath', { value: () => [host, document.body, document.documentElement, document, window] });
      act(() => {
        host.dispatchEvent(event);
      });
    }
    expect(within(container).getByTitle('Inspect (I)').getAttribute('aria-pressed')).toBe('true');
    expect(within(container).queryByText(MEASURING)).toBeNull();
  });

  it('Edit each side resets when another element is selected', async () => {
    await act(async () => {
      render(<App host={host} edits={createEditStore()} onClose={onClose} />, { container: host });
    });
    const { b } = setupTwo();
    selectPageEl();
    const toggle = () => screen.getByLabelText('Edit each side');
    act(() => toggle().click());
    expect(toggle().getAttribute('aria-pressed')).toBe('true');
    document.elementFromPoint = vi.fn(() => b);
    act(() => {
      b.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true, detail: 1, clientX: 210, clientY: 130 }));
    });
    expect(toggle().getAttribute('aria-pressed')).toBe('false');
  });
});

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
    expect(el.style.getPropertyValue('color')).toBe('#ff0000');
    key(document.body, 'B');
    expect(edits.isSuspended()).toBe(true);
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

describe('edit drawer and Before/After', () => {
  const renderSelected = async (edits = createEditStore()) => {
    const el = document.getElementById('pageEl')!;
    el.textContent = 'Hello';
    document.elementFromPoint = vi.fn(() => el);
    await act(async () => {
      render(<App host={host} edits={edits} onClose={onClose} />, { container: host });
    });
    act(() => {
      el.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true, detail: 1, clientX: 5, clientY: 5 }));
    });
    return { el, edits };
  };

  it('opens the typography drawer from a pencil and Esc closes it first', async () => {
    await renderSelected();
    fireEvent.click(screen.getByLabelText('Edit font'));
    expect(screen.getByText('Edit typography')).toBeTruthy();
    key(document.body, 'Escape');
    expect(screen.queryByText('Edit typography')).toBeNull();
    expect(pressed()).toBe('true');
  });

  it('opens the text color drawer and edits the page', async () => {
    // happy-dom reports no computed color, so give the element one for the Text row to appear.
    document.getElementById('pageEl')!.style.color = 'rgb(10, 20, 30)';
    const { el } = await renderSelected();
    fireEvent.click(screen.getByLabelText('Edit text color'));
    const field = screen.getByLabelText('Color value');
    fireEvent.change(field, { target: { value: '#ff0000' } });
    fireEvent.keyDown(field, { key: 'Enter' });
    await act(async () => {
      await new Promise((r) => requestAnimationFrame(() => r(null)));
    });
    expect(el.style.getPropertyValue('color')).toBe('#ff0000'); // happy-dom does not normalise colors
  });

  it('Before toggle suspends edits and locks pencils', async () => {
    const edits = createEditStore();
    const { el } = await renderSelected(edits);
    edits.apply(el, 'color', '#ff0000');
    fireEvent.click(screen.getByRole('button', { name: 'Before' }));
    expect(edits.isSuspended()).toBe(true);
    expect((screen.getByLabelText('Edit font') as HTMLButtonElement).disabled).toBe(true);
    fireEvent.click(screen.getByRole('button', { name: 'After' }));
    expect(edits.isSuspended()).toBe(false);
  });

  it('loads the saved colour format and saves a new choice', async () => {
    prefs.format = 'hsl';
    document.getElementById('pageEl')!.style.color = 'rgb(10, 20, 30)';
    await renderSelected();
    expect(screen.getByRole('button', { name: 'HSL' }).getAttribute('aria-pressed')).toBe('true');
    fireEvent.click(screen.getByRole('button', { name: 'RGB' }));
    expect(prefs.saved.at(-1)).toBe('rgb');
    expect(screen.getByRole('button', { name: 'RGB' }).getAttribute('aria-pressed')).toBe('true');
  });

  it('a bad stored colour format leaves HEX selected', async () => {
    prefs.format = 'HEX';
    await renderSelected();
    expect(screen.getByRole('button', { name: 'HEX' }).getAttribute('aria-pressed')).toBe('true');
  });

  it('a Same style box edit changes every match and is one edit; Reset all restores; Before locks', async () => {
    const twin = document.createElement('div');
    twin.textContent = 'Hello';
    document.body.appendChild(twin);
    const { el, edits } = await renderSelected();
    fireEvent.click(within(screen.getByRole('group', { name: 'Apply typography to' })).getByRole('button', { name: /Same style/ }));
    const size = screen.getByLabelText('Size');
    fireEvent.change(size, { target: { value: '22' } });
    fireEvent.keyDown(size, { key: 'Enter' });
    expect(el.style.getPropertyValue('font-size')).toBe('22px');
    expect(twin.style.getPropertyValue('font-size')).toBe('22px');
    expect(edits.list()).toEqual([expect.objectContaining({ property: 'font-size' })]);
    expect(edits.list()[0]!.count).toBeGreaterThanOrEqual(2);
    expect(screen.getByText('Edits · 1')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Before' }));
    expect((screen.getByLabelText('Size') as HTMLInputElement).disabled).toBe(true);
    fireEvent.click(screen.getByRole('button', { name: 'After' }));
    fireEvent.click(screen.getByRole('button', { name: 'Reset all' }));
    expect(el.style.getPropertyValue('font-size')).toBe('');
    expect(twin.style.getPropertyValue('font-size')).toBe('');
  });

  it('a new selection while Same style is on does not scan during render (M6)', async () => {
    const { el } = await renderSelected();
    fireEvent.click(within(screen.getByRole('group', { name: 'Apply typography to' })).getByRole('button', { name: /Same style/ }));
    const other = document.createElement('p');
    other.textContent = 'Other';
    document.body.appendChild(other);
    document.elementFromPoint = vi.fn(() => other);
    vi.mocked(findSameStyle).mockClear();
    act(() => {
      other.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true, detail: 1, clientX: 5, clientY: 5 }));
    });
    expect(findSameStyle).not.toHaveBeenCalled();
    expect(el).toBeTruthy();
  });

  it('the typography scope resets to This element on a new selection', async () => {
    const { el } = await renderSelected();
    const sectionScope = () => screen.getByRole('group', { name: 'Apply typography to' });
    fireEvent.click(within(sectionScope()).getByRole('button', { name: /Same style/ }));
    expect(within(sectionScope()).getByRole('button', { name: /Same style/ }).getAttribute('aria-pressed')).toBe('true');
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
    expect(within(sectionScope()).getByRole('button', { name: 'This element' }).getAttribute('aria-pressed')).toBe('true');
    other.remove();
  });

  it('the section scope and the font drawer scope are the same', async () => {
    await renderSelected();
    fireEvent.click(within(screen.getByRole('group', { name: 'Apply typography to' })).getByRole('button', { name: /Same style/ }));
    fireEvent.click(screen.getByLabelText('Edit font'));
    const drawerScope = screen.getByRole('group', { name: 'Apply to' });
    expect(within(drawerScope).getByRole('button', { name: /Same style/ }).getAttribute('aria-pressed')).toBe('true');
    fireEvent.click(within(drawerScope).getByRole('button', { name: 'This element' }));
    expect(
      within(screen.getByRole('group', { name: 'Apply typography to' })).getByRole('button', { name: 'This element' }).getAttribute('aria-pressed'),
    ).toBe('true');
  });

  it('editing size in the panel box changes the page without opening a drawer', async () => {
    const { el } = await renderSelected();
    const size = screen.getByLabelText('Size');
    fireEvent.change(size, { target: { value: '22' } });
    fireEvent.keyDown(size, { key: 'Enter' });
    expect(el.style.getPropertyValue('font-size')).toBe('22px');
    expect(screen.queryByText('Edit typography')).toBeNull();
  });

  it('hides the inspect overlay while an edit drawer is open, and shows it again on close', async () => {
    await renderSelected();
    const sizeLabel = () => screen.queryByText(/^\S+ × \S+$/);
    expect(sizeLabel()).toBeTruthy();
    fireEvent.click(screen.getByLabelText('Edit background color'));
    expect(screen.getByText('Edit background color')).toBeTruthy();
    expect(sizeLabel()).toBeNull();
    key(document.body, 'Escape');
    expect(screen.queryByText('Edit background color')).toBeNull();
    expect(sizeLabel()).toBeTruthy();
  });

  it('hides the inspect overlay while the pointer is over the panel, and shows it again on leave', async () => {
    await renderSelected();
    const sizeLabel = () => screen.queryByText(/^\S+ × \S+$/);
    const panel = screen.getByTestId('panel-area');
    expect(sizeLabel()).toBeTruthy();
    fireEvent.mouseOver(panel);
    expect(sizeLabel()).toBeNull();
    fireEvent.mouseOut(panel);
    expect(sizeLabel()).toBeTruthy();
  });

  it('keeps the overlay hidden while a panel field has focus, even after the pointer leaves', async () => {
    await renderSelected();
    const sizeLabel = () => screen.queryByText(/^\S+ × \S+$/);
    const panel = screen.getByTestId('panel-area');
    const field = screen.getByLabelText('margin top');
    fireEvent.mouseOver(panel);
    fireEvent.focus(field);
    fireEvent.mouseOut(panel);
    expect(sizeLabel()).toBeNull();
    fireEvent.blur(field);
    expect(sizeLabel()).toBeTruthy();
  });

  it('shows the overlay again when the pointer moves on the page, even if a panel field kept focus', async () => {
    const { el } = await renderSelected();
    const sizeLabel = () => screen.queryByText(/^\S+ × \S+$/);
    const panel = screen.getByTestId('panel-area');
    fireEvent.mouseOver(panel);
    fireEvent.focus(screen.getByLabelText('margin top'));
    fireEvent.mouseOut(panel);
    expect(sizeLabel()).toBeNull();
    fireEvent.mouseMove(el);
    expect(sizeLabel()).toBeTruthy();
  });

  it('shows the overlay again when Before disables the focused field', async () => {
    await renderSelected();
    const sizeLabel = () => screen.queryByText(/^\S+ × \S+$/);
    const panel = screen.getByTestId('panel-area');
    fireEvent.mouseOver(panel);
    fireEvent.focus(screen.getByLabelText('margin top'));
    fireEvent.click(screen.getByRole('button', { name: 'Before' }));
    fireEvent.mouseOut(panel);
    expect(sizeLabel()).toBeTruthy();
  });

  it('ignores untrusted pointer events over the panel', async () => {
    await renderSelected();
    const sizeLabel = () => screen.queryByText(/^\S+ × \S+$/);
    vi.mocked(isTrusted).mockReturnValue(false);
    fireEvent.mouseOver(screen.getByTestId('panel-area'));
    expect(sizeLabel()).toBeTruthy();
  });

  it('a transparent element still offers its background for editing (I1)', async () => {
    await renderSelected();
    fireEvent.click(screen.getByLabelText('Edit background color'));
    expect(screen.getByText('Edit background color')).toBeTruthy();
  });

  it('Esc with the Edits list open closes only the list (M11)', async () => {
    const { el, edits } = await renderSelected();
    act(() => edits.apply(el, 'font-size', '20px'));
    const toggle = screen.getByText('Edits · 1');
    fireEvent.click(toggle);
    toggle.focus();
    key(toggle, 'Escape');
    expect(screen.queryByLabelText('Reset font-size 20px')).toBeNull();
    expect(pressed()).toBe('true');
  });

  it('Firefox eyedropper in the colour drawer uses the screenshot pixel pick (M12)', async () => {
    document.getElementById('pageEl')!.style.color = 'rgb(10, 20, 30)';
    const { el } = await renderSelected();
    fireEvent.click(screen.getByLabelText('Edit text color'));
    await act(async () => {
      fireEvent.click(screen.getByLabelText('Pick a color from the page'));
    });
    expect(screen.getByText('Edit text color')).toBeTruthy();
    await act(async () => {
      screen.getByLabelText('Click to sample a pixel').click();
    });
    await act(async () => {
      await new Promise((r) => requestAnimationFrame(() => r(null)));
    });
    expect(screen.queryByLabelText('Click to sample a pixel')).toBeNull();
    expect(el.style.getPropertyValue('color')).toBe('#010203');
    expect(screen.getByText('Edit text color')).toBeTruthy();
  });

  it('Esc cancels a drawer pixel pick first and writes nothing (M12)', async () => {
    document.getElementById('pageEl')!.style.color = 'rgb(10, 20, 30)';
    const { el, edits } = await renderSelected();
    fireEvent.click(screen.getByLabelText('Edit text color'));
    await act(async () => {
      fireEvent.click(screen.getByLabelText('Pick a color from the page'));
    });
    await act(async () => {
      key(document.body, 'Escape');
    });
    expect(screen.queryByLabelText('Click to sample a pixel')).toBeNull();
    expect(screen.getByText('Edit text color')).toBeTruthy();
    expect(edits.isEdited(el)).toBe(false);
  });

  it('closing the drawer cancels its pending pixel pick and writes nothing (I-A)', async () => {
    document.getElementById('pageEl')!.style.color = 'rgb(10, 20, 30)';
    const { el, edits } = await renderSelected();
    fireEvent.click(screen.getByLabelText('Edit text color'));
    await act(async () => {
      fireEvent.click(screen.getByLabelText('Pick a color from the page'));
    });
    expect(screen.getByLabelText('Click to sample a pixel')).toBeTruthy();
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Done' }));
    });
    expect(screen.queryByText('Edit text color')).toBeNull();
    expect(screen.queryByLabelText('Click to sample a pixel')).toBeNull();
    await act(async () => {
      await new Promise((r) => requestAnimationFrame(() => r(null)));
    });
    expect(edits.isEdited(el)).toBe(false);
  });

  it('Esc in a drawer field during a pixel pick cancels the pick with the drawer (I-A)', async () => {
    document.getElementById('pageEl')!.style.color = 'rgb(10, 20, 30)';
    const { el, edits } = await renderSelected();
    fireEvent.click(screen.getByLabelText('Edit text color'));
    await act(async () => {
      fireEvent.click(screen.getByLabelText('Pick a color from the page'));
    });
    const field = screen.getByLabelText('Color value');
    await act(async () => {
      fireEvent.keyDown(field, { key: 'Escape' });
    });
    expect(screen.queryByText('Edit text color')).toBeNull();
    expect(screen.queryByLabelText('Click to sample a pixel')).toBeNull();
    fireEvent.click(screen.getByLabelText('Edit background color'));
    await act(async () => {
      await new Promise((r) => requestAnimationFrame(() => r(null)));
    });
    expect(edits.isEdited(el)).toBe(false);
  });

  it('closes the drawer when the selection changes', async () => {
    const { el } = await renderSelected();
    fireEvent.click(screen.getByLabelText('Edit font'));
    expect(screen.getByText('Edit typography')).toBeTruthy();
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

  it('never renders the open drawer for the newly selected element (M6)', async () => {
    const { el } = await renderSelected();
    fireEvent.click(screen.getByLabelText('Edit font'));
    expect(drawerElements).toContain(el);
    const other = document.createElement('p');
    other.textContent = 'Other';
    document.body.appendChild(other);
    document.elementFromPoint = vi.fn(() => other);
    act(() => {
      other.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true, detail: 1, clientX: 9, clientY: 9 }));
    });
    expect(drawerElements).not.toContain(other);
  });
});

describe('App Copy UI', () => {
  it('shows the collapsed Copy UI section; Show opens both scopes with disabled actions', async () => {
    await act(async () => {
      render(<App host={host} edits={createEditStore()} onClose={onClose} />, { container: host });
    });
    expect(screen.getByRole('heading', { name: 'Copy UI' })).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Whole page' })).toBeNull();
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Show' }));
    });
    expect(screen.getByRole('button', { name: 'Selected element' }).getAttribute('aria-pressed')).toBe('true');
    expect(screen.getByRole('button', { name: 'Whole page' })).toBeTruthy();
    expect((screen.getByRole('button', { name: 'Copy prompt' }) as HTMLButtonElement).disabled).toBe(true);
  });

  it('captures nothing while closed; Show captures the selected element with the panel host excluded', async () => {
    vi.mocked(runCapture).mockClear();
    await act(async () => {
      render(<App host={host} edits={createEditStore()} onClose={onClose} />, { container: host });
    });
    selectPageEl();
    expect(runCapture).not.toHaveBeenCalled();
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Show' }));
    });
    // The element capture is debounced by 300 ms.
    await waitFor(() => expect(runCapture).toHaveBeenCalledTimes(1));
    expect(runCapture).toHaveBeenCalledWith(
      { scope: 'element', element: document.getElementById('pageEl') },
      host,
    );
  });
});

describe('App Element / Page tabs', () => {
  const open = async () => {
    await act(async () => {
      render(<App host={host} edits={createEditStore()} onClose={onClose} />, { container: host });
    });
  };

  it('opens on the Element tab and switches to the Page tab, stopping inspect', async () => {
    await open();
    expect(screen.getByRole('tab', { name: 'Element' }).getAttribute('aria-selected')).toBe('true');
    fireEvent.click(screen.getByRole('tab', { name: 'Page' }));
    expect(screen.getByRole('button', { name: 'Copy as CSS variables' })).toBeTruthy();
    expect(pressed()).toBe('false');
  });

  it('pressing I on the Page tab returns to the Element tab and starts inspect', async () => {
    await open();
    fireEvent.click(screen.getByRole('tab', { name: 'Page' }));
    key(document.body, 'i');
    expect(screen.getByRole('tab', { name: 'Element' }).getAttribute('aria-selected')).toBe('true');
    expect(pressed()).toBe('true');
  });

  it('shows hover outlines while the pointer is on the panel, and clears them on leaving the tab', async () => {
    await open();
    fireEvent.click(screen.getByRole('tab', { name: 'Page' }));
    fireEvent.mouseEnter(screen.getByTestId('panel-area'));
    fireEvent.mouseEnter(screen.getByRole('button', { name: /^8\b/ }));
    expect(screen.getAllByTestId('scan-outline').length).toBeGreaterThan(0);
    fireEvent.click(screen.getByRole('tab', { name: 'Element' }));
    expect(screen.queryAllByTestId('scan-outline')).toHaveLength(0);
    fireEvent.click(screen.getByRole('tab', { name: 'Page' }));
    expect(screen.queryAllByTestId('scan-outline')).toHaveLength(0);
  });

  it('does not draw the inspect overlay on the Page tab for a locked selection', async () => {
    await open();
    selectPageEl();
    expect(screen.getByText('0 × 0')).toBeTruthy();
    fireEvent.click(screen.getByRole('tab', { name: 'Page' }));
    expect(screen.queryByText('0 × 0')).toBeNull();
  });

  it('keeps the tabs outside the scrolling area, so they stay visible in a long panel', async () => {
    await open();
    const scroll = screen.getByTestId('panel-scroll');
    expect(scroll.previousElementSibling).toBe(screen.getByRole('tablist'));
    fireEvent.click(screen.getByRole('tab', { name: 'Page' }));
    expect(screen.getByTestId('panel-scroll').contains(screen.getByRole('button', { name: 'Copy as CSS variables' }))).toBe(true);
    expect(screen.getByTestId('panel-scroll').contains(screen.getByRole('tablist'))).toBe(false);
  });

  it('starts at the top of the other tab after switching from a scrolled tab', async () => {
    await open();
    screen.getByTestId('panel-scroll').scrollTop = 200;
    fireEvent.click(screen.getByRole('tab', { name: 'Page' }));
    expect(screen.getByTestId('panel-scroll').scrollTop).toBe(0);
  });

  it('an untrusted tab click does not switch tabs', async () => {
    await open();
    vi.mocked(isTrusted).mockReturnValue(false);
    fireEvent.click(screen.getByRole('tab', { name: 'Page' }));
    expect(screen.getByRole('tab', { name: 'Element' }).getAttribute('aria-selected')).toBe('true');
  });
});
