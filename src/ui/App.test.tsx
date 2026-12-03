import { act, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('../lib/theme', () => ({
  themeItem: { getValue: () => Promise.resolve('dark'), setValue: () => Promise.resolve() },
}));

vi.mock('../lib/pixel-pick', () => ({
  hasEyeDropper: () => false,
  pickWithEyeDropper: () => Promise.resolve(null),
  captureTabPixel: () => Promise.resolve({ r: 1, g: 2, b: 3, a: 1 }),
  nextFrames: () => Promise.resolve(),
}));

import { App } from './App';

let host: HTMLElement;
let onClose: ReturnType<typeof vi.fn<() => void>>;

beforeEach(() => {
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
      render(<App host={host} onClose={onClose} />);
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
      render(<App host={host} onClose={onClose} />);
    });
    key(document.body, 'i');
    expect(pressed()).toBe('false');
  });

  it('fallback picker: click overlay samples a pixel; Esc cancels first', async () => {
    await act(async () => {
      render(<App host={host} onClose={onClose} />, { container: host });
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
      render(<App host={host} onClose={onClose} />);
    });
    key(document.body, 'Escape');
    expect(pressed()).toBe('false');
    expect(onClose).not.toHaveBeenCalled();
    key(document.body, 'Escape');
    expect(onClose).toHaveBeenCalledTimes(1);
  });
});
