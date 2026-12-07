import { act, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('../lib/theme', () => ({
  themeItem: { getValue: () => Promise.resolve('dark'), setValue: () => Promise.resolve() },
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

import { isTrusted } from '../lib/trust';
import { createEditStore } from '../lib/style-edit';
import { App } from './App';

let host: HTMLElement;
let onClose: ReturnType<typeof vi.fn<() => void>>;

beforeEach(() => {
  vi.mocked(isTrusted).mockReturnValue(true);
  // happy-dom has no FontFaceSet; real browsers do.
  Object.defineProperty(document, 'fonts', { value: { forEach: () => {} }, configurable: true });
  capture.impl = () => Promise.resolve({ r: 1, g: 2, b: 3, a: 1 });
  document.body.innerHTML = '<div id="host"></div><div id="pageEl"></div>';
  host = document.getElementById('host')!;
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
