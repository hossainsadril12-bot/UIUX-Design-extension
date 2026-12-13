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
