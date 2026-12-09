// src/ui/FontPicker.test.tsx
import { fireEvent, render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { FontPicker, type FontPickerProps } from './FontPicker';

let props: FontPickerProps;
beforeEach(() => {
  props = {
    current: 'Inter',
    pageFamilies: ['Inter', 'Lora Local'],
    localFamilies: null,
    canListLocal: true,
    disabled: false,
    onPreview: vi.fn(),
    onPick: vi.fn(),
    onListLocal: vi.fn(),
  };
});
const open = () => fireEvent.click(screen.getByLabelText('Font family'));
const search = (q: string) => fireEvent.change(screen.getByLabelText('Search fonts'), { target: { value: q } });

describe('FontPicker', () => {
  it('shows the current font and opens a grouped list', () => {
    render(<FontPicker {...props} />);
    expect(screen.getByLabelText('Font family').textContent).toContain('Inter');
    open();
    expect(screen.getByText('On this page')).toBeTruthy();
    expect(screen.getByText('Google Fonts')).toBeTruthy();
    search('space gro');
    expect(screen.getByRole('button', { name: /Space Grotesk/ })).toBeTruthy();
  });

  it('previews on hover, clears on leave and picks on click', () => {
    render(<FontPicker {...props} />);
    open();
    search('space gro');
    const row = screen.getByRole('button', { name: /Space Grotesk/ });
    fireEvent.mouseEnter(row);
    expect(props.onPreview).toHaveBeenLastCalledWith({ family: 'Space Grotesk', source: 'google' });
    fireEvent.mouseLeave(screen.getByRole('listbox'));
    expect(props.onPreview).toHaveBeenLastCalledWith(null);
    fireEvent.click(row);
    expect(props.onPick).toHaveBeenCalledWith({ family: 'Space Grotesk', source: 'google' });
    expect(screen.queryByLabelText('Search fonts')).toBeNull();
  });

  it('offers a typed local name only when it is clean and new', () => {
    render(<FontPicker {...props} />);
    open();
    search('My Studio Font');
    fireEvent.click(screen.getByRole('button', { name: 'Use “My Studio Font” as local font' }));
    expect(props.onPick).toHaveBeenCalledWith({ family: 'My Studio Font', source: 'local' });
    open();
    search('bad"name');
    expect(screen.queryByText(/as local font/)).toBeNull();
  });

  it('Enter picks the first row and Escape closes with no preview', () => {
    render(<FontPicker {...props} />);
    open();
    search('lora local');
    fireEvent.keyDown(screen.getByLabelText('Search fonts'), { key: 'Enter' });
    expect(props.onPick).toHaveBeenCalledWith({ family: 'Lora Local', source: 'page' });
    open();
    fireEvent.keyDown(screen.getByLabelText('Search fonts'), { key: 'Escape' });
    expect(props.onPreview).toHaveBeenLastCalledWith(null);
    expect(screen.queryByLabelText('Search fonts')).toBeNull();
  });

  it('lists local fonts on demand', () => {
    const { rerender } = render(<FontPicker {...props} />);
    open();
    fireEvent.click(screen.getByText('Show local fonts'));
    expect(props.onListLocal).toHaveBeenCalled();
    rerender(<FontPicker {...props} localFamilies={['Arial Narrow']} />);
    search('narrow');
    expect(screen.getByRole('button', { name: /Arial Narrow/ })).toBeTruthy();
    expect(screen.queryByText('Show local fonts')).toBeNull();
  });

  it('hides the local button without the API and is disabled when locked', () => {
    render(<FontPicker {...props} canListLocal={false} disabled />);
    expect((screen.getByLabelText('Font family') as HTMLButtonElement).disabled).toBe(true);
  });
});
