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

  it('shows the full type style as a tooltip, because a long label is cut off', () => {
    renderTab(scanOf());
    expect(screen.getByText('Inter 48/56 Bold').getAttribute('title')).toBe('Inter 48/56 Bold');
  });

  it('shows the error view with a Rescan button', () => {
    const scan = scanOf({ status: 'error', data: null, palette: null });
    renderTab(scan);
    expect(screen.getByText('Could not scan this page.')).toBeTruthy();
    expect(screen.queryByText(/Scanning page/)).toBeNull();
    expect(screen.queryByRole('button', { name: 'Cancel' })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Rescan' }));
    expect(scan.start).toHaveBeenCalledTimes(1);
  });

  it('ignores an untrusted Rescan in the error view', () => {
    vi.mocked(isTrusted).mockReturnValue(false);
    const scan = scanOf({ status: 'error', data: null, palette: null });
    renderTab(scan);
    fireEvent.click(screen.getByRole('button', { name: 'Rescan' }));
    expect(scan.start).not.toHaveBeenCalled();
  });

  it('clears the highlight when a hovered row unmounts', () => {
    const onHighlight = vi.fn();
    const view = renderTab(scanOf(), onHighlight);
    fireEvent.mouseEnter(screen.getByRole('button', { name: /#2563eb/ }));
    onHighlight.mockClear();
    view.rerender(
      <PageTab scan={scanOf({ palette: { accent: [], text: [], background: [], border: [] } })} colorFormat="hex" onColorFormat={vi.fn()} onHighlight={onHighlight} host="example.com" today={() => '2026-12-15'} />,
    );
    expect(onHighlight).toHaveBeenCalledWith(null);
  });

  it('re-highlights the new elements when a hovered row gets a new list', () => {
    const onHighlight = vi.fn();
    const view = renderTab(scanOf(), onHighlight);
    fireEvent.mouseEnter(screen.getByRole('button', { name: /^8\b/ }));
    onHighlight.mockClear();
    const next = scanOf();
    const only = [entries[1]!.element];
    next.data!.spacing = [{ value: '8px', count: 1, elements: only }, ...next.data!.spacing.slice(1)];
    view.rerender(
      <PageTab scan={next} colorFormat="hex" onColorFormat={vi.fn()} onHighlight={onHighlight} host="example.com" today={() => '2026-12-15'} />,
    );
    expect(onHighlight).toHaveBeenLastCalledWith(only);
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
