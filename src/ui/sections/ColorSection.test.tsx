import { act, fireEvent, render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { formatColor } from '../../lib/color';
import { isTrusted } from '../../lib/trust';
import type { ColorEntry, ColorRole } from '../../lib/types';
import { ColorSection } from './ColorSection';

vi.mock('../../lib/trust', () => ({ isTrusted: vi.fn(() => true) }));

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
  beforeEach(() => vi.mocked(isTrusted).mockReturnValue(true));

  it('ignores untrusted clicks on tabs, swatches and value boxes', () => {
    vi.mocked(isTrusted).mockReturnValue(false);
    const onFormat = vi.fn();
    const onEdit = vi.fn();
    copied.length = 0;
    render(<ColorSection {...base} onFormat={onFormat} onEdit={onEdit} />);
    fireEvent.click(screen.getByRole('button', { name: 'RGB' }));
    fireEvent.click(screen.getByLabelText('Edit text color'));
    fireEvent.click(screen.getAllByRole('button', { name: `Copy ${fmt.hex}` })[0]!);
    expect(onFormat).not.toHaveBeenCalled();
    expect(onEdit).not.toHaveBeenCalled();
    expect(copied).toEqual([]);
  });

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
      fireEvent.click(screen.getAllByRole('button', { name: `Copy ${fmt.rgb}` })[0]!);
    });
    expect(copied.at(-1)).toBe(fmt.rgb);
    expect(screen.getByText('Copied')).toBeTruthy();
  });

  it('shows the CSS variable as its own copy box', async () => {
    render(<ColorSection {...base} />);
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Copy var(--surface)' }));
    });
    expect(copied.at(-1)).toBe('var(--surface)');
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
