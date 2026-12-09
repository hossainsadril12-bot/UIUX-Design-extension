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
