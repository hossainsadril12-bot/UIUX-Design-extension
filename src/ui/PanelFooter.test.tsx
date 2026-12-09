import { fireEvent, render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('../lib/clipboard', () => ({ copyText: vi.fn(() => Promise.resolve(true)) }));

import { copyText } from '../lib/clipboard';
import { createEditStore, type EditStore } from '../lib/style-edit';
import { PanelFooter } from './PanelFooter';

let edits: EditStore;
let a: HTMLElement;
let b: HTMLElement;

beforeEach(() => {
  document.body.innerHTML = '<h1 id="a" class="title">A</h1><h1 id="b">B</h1>';
  a = document.getElementById('a')!;
  b = document.getElementById('b')!;
  edits = createEditStore();
  vi.mocked(copyText).mockClear();
});

describe('PanelFooter', () => {
  it('lists edits and resets one', () => {
    edits.applyTo([a, b], 'font-size', '18px');
    edits.apply(a, 'color', '#ff0000');
    render(<PanelFooter edits={edits} selected={a} locked={false} />);
    fireEvent.click(screen.getByText('Edits · 2'));
    expect(screen.getByText('font-size 18px · 2 elements')).toBeTruthy();
    expect(screen.getByText('color #ff0000 · h1#a')).toBeTruthy();
    fireEvent.click(screen.getByLabelText('Reset font-size 18px'));
    expect(b.style.getPropertyValue('font-size')).toBe('');
  });

  it('Copy CSS copies the selected element changes; Reset all clears', () => {
    edits.apply(a, 'font-size', '18px');
    render(<PanelFooter edits={edits} selected={a} locked={false} />);
    fireEvent.click(screen.getByText('Copy CSS'));
    expect(copyText).toHaveBeenCalledWith('font-size: 18px;');
    fireEvent.click(screen.getByText('Reset all'));
    expect(edits.list()).toEqual([]);
  });

  it('disables buttons with nothing to do or when locked', () => {
    const { unmount } = render(<PanelFooter edits={edits} selected={null} locked={false} />);
    expect((screen.getByText('Reset all') as HTMLButtonElement).disabled).toBe(true);
    expect((screen.getByText('Copy CSS') as HTMLButtonElement).disabled).toBe(true);
    unmount();
    edits.apply(a, 'font-size', '18px');
    render(<PanelFooter edits={edits} selected={a} locked />);
    expect((screen.getByText('Reset all') as HTMLButtonElement).disabled).toBe(true);
  });
});
