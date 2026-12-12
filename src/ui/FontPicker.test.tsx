// src/ui/FontPicker.test.tsx
import { act, fireEvent, render, screen, within } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('../lib/trust', () => ({ isTrusted: vi.fn(() => true) }));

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
    expect(screen.getByRole('option', { name: /Space Grotesk/ })).toBeTruthy();
  });

  it('previews on hover, clears on leave and picks on click', () => {
    render(<FontPicker {...props} />);
    open();
    search('space gro');
    const row = screen.getByRole('option', { name: /Space Grotesk/ });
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
    fireEvent.click(screen.getByRole('option', { name: 'Use “My Studio Font” as local font' }));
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
    expect(screen.getByRole('option', { name: /Arial Narrow/ })).toBeTruthy();
    expect(screen.queryByText('Show local fonts')).toBeNull();
  });

  it('hides the local button without the API', () => {
    render(<FontPicker {...props} canListLocal={false} />);
    open();
    expect(screen.getByLabelText('Search fonts')).toBeTruthy();
    expect(screen.queryByText('Show local fonts')).toBeNull();
  });

  it('is disabled when locked', () => {
    render(<FontPicker {...props} disabled />);
    expect((screen.getByLabelText('Font family') as HTMLButtonElement).disabled).toBe(true);
  });

  it('lists rows as options of the listbox (M11)', () => {
    render(<FontPicker {...props} />);
    open();
    const rows = within(screen.getByRole('listbox')).getAllByRole('option');
    expect(rows.length).toBeGreaterThan(0);
    expect(rows[0]!.getAttribute('aria-selected')).toBe('false');
  });

  it('Escape anywhere in the popover closes it and ends the preview (M11)', () => {
    render(<FontPicker {...props} />);
    open();
    search('space gro');
    const row = screen.getByRole('option', { name: /Space Grotesk/ });
    fireEvent.mouseEnter(row);
    fireEvent.keyDown(row, { key: 'Escape' });
    expect(props.onPreview).toHaveBeenLastCalledWith(null);
    expect(screen.queryByLabelText('Search fonts')).toBeNull();
  });

  it('an outside pointer press closes the popover; an inside one does not (M11)', () => {
    render(<FontPicker {...props} />);
    open();
    fireEvent.pointerDown(screen.getByLabelText('Search fonts'));
    expect(screen.getByLabelText('Search fonts')).toBeTruthy();
    fireEvent.pointerDown(document.body);
    expect(screen.queryByLabelText('Search fonts')).toBeNull();
    expect(props.onPreview).toHaveBeenLastCalledWith(null);
  });

  it('hides page and local names the font field cannot accept (M13)', () => {
    render(<FontPicker {...props} pageFamilies={['Inter', '思源黑体', 'Bad"Name']} localFamilies={['游ゴシック', 'Arial']} />);
    open();
    const names = within(screen.getByRole('listbox'))
      .getAllByRole('option')
      .map((o) => o.getAttribute('aria-label'));
    expect(names).toContain('Inter');
    expect(names).toContain('Arial');
    expect(names).not.toContain('思源黑体');
    expect(names).not.toContain('Bad"Name');
    expect(names).not.toContain('游ゴシック');
  });
});

describe('FontPicker inside a closed shadow root', () => {
  // A closed shadow root hides its nodes from composedPath() for listeners outside it
  // (window, document): they only see the host. Emulate that, since happy-dom does not.
  const pressAsClosedShadow = (target: Element, host: Element) => {
    const ev = new PointerEvent('pointerdown', { bubbles: true, composed: true });
    const real = ev.composedPath.bind(ev);
    Object.defineProperty(ev, 'composedPath', {
      value: () => {
        const path = real();
        const ct = ev.currentTarget;
        // currentTarget is null while happy-dom builds the propagation path: keep it whole.
        const outside = ct !== null && (!(ct instanceof Node) || ct === document);
        return outside ? path.slice(path.indexOf(host)) : path;
      },
    });
    act(() => {
      target.dispatchEvent(ev);
    });
  };

  it('keeps the list open for a press inside it and closes for one outside (M11)', () => {
    const host = document.createElement('div');
    const page = document.createElement('p');
    document.body.append(host, page);
    const shadow = host.attachShadow({ mode: 'open' });
    const container = document.createElement('div');
    const other = document.createElement('button');
    shadow.append(container, other);
    render(<FontPicker {...props} />, { container });
    fireEvent.click(within(container).getByLabelText('Font family'));
    pressAsClosedShadow(within(container).getByLabelText('Search fonts'), host);
    expect(within(container).queryByLabelText('Search fonts')).not.toBeNull();
    pressAsClosedShadow(other, host);
    expect(within(container).queryByLabelText('Search fonts')).toBeNull();
    fireEvent.click(within(container).getByLabelText('Font family'));
    pressAsClosedShadow(page, host);
    expect(within(container).queryByLabelText('Search fonts')).toBeNull();
    host.remove();
    page.remove();
  });
});
