import { act, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('../../lib/trust', () => ({ isTrusted: vi.fn(() => true) }));
vi.mock('../../lib/capture/run', () => ({ runCapture: vi.fn() }));
vi.mock('../../lib/theme', () => ({
  promptTargetItem: { getValue: async () => 'html-css', setValue: async () => {} },
  codeFormatItem: { getValue: async () => 'html-css', setValue: async () => {} },
}));

import { runCapture } from '../../lib/capture/run';
import type { CaptureResult } from '../../lib/capture/types';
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

function deferred<T>() {
  let resolve!: (value: T) => void;
  let reject!: (error: unknown) => void;
  const promise = new Promise<T>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

// Lets the 0 ms capture timer fire.
const tick = () => act(() => new Promise<void>((r) => setTimeout(r, 5)));

const scopeButton = (name: string) => screen.getByRole('button', { name });

describe('CopyUISection', () => {
  it('asks the user to move the pointer off a hovered element, then captures', async () => {
    vi.mocked(runCapture).mockResolvedValue({ ok: true, capture: sampleCapture() });
    let hovered = true;
    vi.spyOn(card, 'matches').mockImplementation((selector: string) => selector === ':hover' && hovered);
    render(<CopyUISection selected={card} host={host} editVersion={0} delayMs={0} defaultOpen />);
    await tick();
    expect(screen.getByText('Move the pointer off the element to capture.')).toBeTruthy();
    expect(runCapture).not.toHaveBeenCalled();
    hovered = false;
    act(() => {
      card.dispatchEvent(new Event('pointerleave'));
    });
    await tick();
    expect(runCapture).toHaveBeenCalledTimes(1);
    expect(screen.queryByText('Move the pointer off the element to capture.')).toBeNull();
  });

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
  it('never shows a capture that finishes after the section was closed', async () => {
    const pending = deferred<CaptureResult>();
    vi.mocked(runCapture).mockReturnValueOnce(pending.promise).mockReturnValue(new Promise(() => {}));
    render(<CopyUISection selected={card} host={host} editVersion={0} delayMs={0} defaultOpen />);
    await tick();
    expect(runCapture).toHaveBeenCalledTimes(1);
    fireEvent.click(screen.getByRole('button', { name: 'Hide' }));
    await act(async () => pending.resolve({ ok: true, capture: sampleCapture() }));
    fireEvent.click(screen.getByRole('button', { name: 'Show' }));
    expect(screen.queryByText('10 elements')).toBeNull();
    expect(screen.getByText('Capturing…')).toBeTruthy();
  });

  it('never shows an error from a capture that failed after the section was closed', async () => {
    const pending = deferred<CaptureResult>();
    vi.mocked(runCapture).mockReturnValueOnce(pending.promise).mockReturnValue(new Promise(() => {}));
    render(<CopyUISection selected={card} host={host} editVersion={0} delayMs={0} defaultOpen />);
    await tick();
    expect(runCapture).toHaveBeenCalledTimes(1);
    fireEvent.click(screen.getByRole('button', { name: 'Hide' }));
    await act(async () => pending.reject(new Error('boom')));
    fireEvent.click(screen.getByRole('button', { name: 'Show' }));
    expect(screen.queryByText('Could not capture this page.')).toBeNull();
    expect(screen.getByText('Capturing…')).toBeTruthy();
  });

  it('does not update after it unmounts mid-capture', async () => {
    const spy = vi.spyOn(console, 'error').mockImplementation(() => {});
    const pending = deferred<CaptureResult>();
    vi.mocked(runCapture).mockReturnValueOnce(pending.promise);
    const { unmount } = render(<CopyUISection selected={card} host={host} editVersion={0} delayMs={0} defaultOpen />);
    await tick();
    expect(runCapture).toHaveBeenCalledTimes(1);
    unmount();
    await act(async () => pending.resolve({ ok: true, capture: sampleCapture() }));
    expect(spy).not.toHaveBeenCalled();
    spy.mockRestore();
  });

  it('shows the new selection result, not an error from the old capture', async () => {
    const first = deferred<CaptureResult>();
    vi.mocked(runCapture).mockReturnValueOnce(first.promise).mockResolvedValueOnce({ ok: true, capture: sampleCapture() });
    const { rerender } = render(<CopyUISection selected={card} host={host} editVersion={0} delayMs={0} defaultOpen />);
    await tick();
    expect(runCapture).toHaveBeenCalledTimes(1);
    rerender(<CopyUISection selected={host} host={host} editVersion={0} delayMs={0} defaultOpen />);
    expect(await screen.findByText('10 elements')).toBeTruthy();
    await act(async () => first.reject(new Error('boom')));
    expect(screen.queryByText('Could not capture this page.')).toBeNull();
    expect(screen.getByText('10 elements')).toBeTruthy();
  });

  it('ignores an untrusted click on Selected element', async () => {
    render(<CopyUISection selected={null} host={host} editVersion={0} delayMs={0} defaultOpen />);
    vi.mocked(runCapture).mockResolvedValue({ ok: true, capture: samplePageCapture() });
    fireEvent.click(scopeButton('Whole page'));
    expect(await screen.findByText('5 elements · 2 sections')).toBeTruthy();
    vi.mocked(isTrusted).mockReturnValue(false);
    fireEvent.click(scopeButton('Selected element'));
    await act(async () => {});
    expect(scopeButton('Whole page').getAttribute('aria-pressed')).toBe('true');
    expect(scopeButton('Selected element').getAttribute('aria-pressed')).toBe('false');
  });

  it('does not capture the page by itself when reopened', async () => {
    vi.mocked(runCapture).mockResolvedValue({ ok: true, capture: samplePageCapture() });
    render(<CopyUISection selected={null} host={host} editVersion={0} delayMs={0} defaultOpen />);
    fireEvent.click(scopeButton('Whole page'));
    expect(await screen.findByText('5 elements · 2 sections')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Hide' }));
    vi.mocked(runCapture).mockClear();
    fireEvent.click(screen.getByRole('button', { name: 'Show' }));
    await tick();
    expect(runCapture).not.toHaveBeenCalled();
    expect(screen.queryByText('5 elements · 2 sections')).toBeNull();
    fireEvent.click(scopeButton('Whole page'));
    expect(await screen.findByText('5 elements · 2 sections')).toBeTruthy();
  });

  it('keeps the actions disabled while the element is over the limit', async () => {
    vi.mocked(runCapture).mockResolvedValue({ ok: false, reason: 'too-large', count: 5001 });
    render(<CopyUISection selected={card} host={host} editVersion={0} delayMs={0} defaultOpen />);
    await screen.findByRole('alert');
    expect((screen.getByRole('button', { name: 'Copy prompt' }) as HTMLButtonElement).disabled).toBe(true);
    expect((screen.getByRole('button', { name: 'Download .md' }) as HTMLButtonElement).disabled).toBe(true);
  });
});
