import { act, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi, type Mock } from 'vitest';

vi.mock('../../lib/trust', () => ({ isTrusted: vi.fn(() => true) }));
vi.mock('../../lib/font-status', async (orig) => ({
  ...(await orig<typeof import('../../lib/font-status')>()),
  googleFontStatus: vi.fn(() => Promise.resolve('blocked')),
  hasLocalFontAccess: () => false,
}));

import { googleFontStatus } from '../../lib/font-status';
import { createEditStore, type EditStore } from '../../lib/style-edit';
import { TypographyDrawer } from './TypographyDrawer';

let edits: EditStore;
let a: HTMLElement;
let b: HTMLElement;
let onClose: Mock<() => void>;

beforeEach(() => {
  Object.defineProperty(document, 'fonts', { value: { forEach: () => {}, load: () => Promise.resolve([]) }, configurable: true });
  document.body.innerHTML =
    '<style>h1{font-family:Inter,sans-serif;font-size:40px;font-weight:700;line-height:48px}</style><h1 id="a">A</h1><h1 id="b">B</h1><p>body</p>';
  a = document.getElementById('a')!;
  b = document.getElementById('b')!;
  edits = createEditStore();
  onClose = vi.fn();
});
afterEach(() => {
  document.body.innerHTML = '';
});

const renderIt = (locked = false) =>
  render(
    <TypographyDrawer element={a} host={null} edits={edits} editVersion={edits.version()} locked={locked} focus="font-size" onClose={onClose} />,
  );

describe('TypographyDrawer', () => {
  it('edits the size of this element only by default', () => {
    renderIt();
    expect(screen.getByText('Edit typography')).toBeTruthy();
    const size = screen.getByLabelText('Size') as HTMLInputElement;
    expect(size.value).toBe('40');
    fireEvent.change(size, { target: { value: '32' } });
    fireEvent.keyDown(size, { key: 'Enter' });
    expect(a.style.getPropertyValue('font-size')).toBe('32px');
    expect(b.style.getPropertyValue('font-size')).toBe('');
  });

  it('applies to every element with the same text style as one group', () => {
    renderIt();
    fireEvent.click(screen.getByRole('button', { name: /Same style · 2/ }));
    fireEvent.keyDown(screen.getByLabelText('Size'), { key: 'ArrowUp' });
    expect(b.style.getPropertyValue('font-size')).toBe('41px');
    expect(edits.list()).toEqual([expect.objectContaining({ property: 'font-size', count: 2 })]);
  });

  it('writes weight, line-height and letter-spacing through the parsers', () => {
    renderIt();
    fireEvent.change(screen.getByLabelText('Weight'), { target: { value: '300' } });
    expect(a.style.getPropertyValue('font-weight')).toBe('300');
    const line = screen.getByLabelText('Line');
    fireEvent.change(line, { target: { value: '1.5' } });
    fireEvent.keyDown(line, { key: 'Enter' });
    expect(a.style.getPropertyValue('line-height')).toBe('1.5');
    const letter = screen.getByLabelText('Letter');
    fireEvent.change(letter, { target: { value: '0.05em' } });
    fireEvent.keyDown(letter, { key: 'Enter' });
    expect(a.style.getPropertyValue('letter-spacing')).toBe('0.05em');
    fireEvent.change(letter, { target: { value: '1px;color:red' } });
    fireEvent.keyDown(letter, { key: 'Enter' });
    expect(a.style.getPropertyValue('color')).toBe('');
  });

  it('picks a Google font and reports a blocked load', async () => {
    renderIt();
    fireEvent.click(screen.getByLabelText('Font family'));
    fireEvent.change(screen.getByLabelText('Search fonts'), { target: { value: 'Lora' } });
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: /^Lora/ }));
    });
    expect(a.style.getPropertyValue('font-family')).toBe('Lora, serif');
    expect(edits.changes(a)['font-family']).toBe('"Lora", serif');
    expect(await screen.findByText('Font blocked by site. Showing fallback.')).toBeTruthy();
  });

  it('previews a font on hover and restores on leave', () => {
    renderIt();
    fireEvent.click(screen.getByLabelText('Font family'));
    fireEvent.change(screen.getByLabelText('Search fonts'), { target: { value: 'Lora' } });
    fireEvent.mouseEnter(screen.getByRole('button', { name: /^Lora/ }));
    expect(a.style.getPropertyValue('font-family')).toBe('Lora, serif');
    fireEvent.mouseLeave(screen.getByRole('listbox'));
    expect(a.style.getPropertyValue('font-family')).toBe('');
    expect(edits.isEdited(a)).toBe(false);
  });

  it('Reset clears only typography; Done closes; locked disables fields', () => {
    edits.apply(a, 'padding-top', '4px');
    edits.apply(a, 'font-size', '20px');
    const { unmount } = renderIt();
    fireEvent.click(screen.getByText('Reset'));
    expect(edits.changes(a)).toEqual({ 'padding-top': '4px' });
    fireEvent.click(screen.getByText('Done'));
    expect(onClose).toHaveBeenCalled();
    unmount();
    renderIt(true);
    expect((screen.getByLabelText('Size') as HTMLInputElement).disabled).toBe(true);
    expect((screen.getByLabelText('Weight') as HTMLSelectElement).disabled).toBe(true);
  });
});

describe('TypographyDrawer locked (Before shown)', () => {
  const drawer = (locked: boolean) => (
    <TypographyDrawer element={a} host={null} edits={edits} editVersion={edits.version()} locked={locked} focus="font-size" onClose={onClose} />
  );

  it('writes nothing when change and commit events are fired on disabled controls', () => {
    renderIt(true);
    const size = screen.getByLabelText('Size');
    fireEvent.change(size, { target: { value: '32' } });
    fireEvent.keyDown(size, { key: 'Enter' });
    fireEvent.keyDown(size, { key: 'ArrowUp' });
    fireEvent.change(screen.getByLabelText('Weight'), { target: { value: '300' } });
    const line = screen.getByLabelText('Line');
    fireEvent.change(line, { target: { value: '2' } });
    fireEvent.keyDown(line, { key: 'Enter' });
    const letter = screen.getByLabelText('Letter');
    fireEvent.change(letter, { target: { value: '2px' } });
    fireEvent.keyDown(letter, { key: 'Enter' });
    expect(edits.isEdited(a)).toBe(false);
    expect(edits.editedCount()).toBe(0);
  });

  it('refuses a font hover and pick that land after the lock', () => {
    const { rerender } = render(drawer(false));
    fireEvent.click(screen.getByLabelText('Font family'));
    fireEvent.change(screen.getByLabelText('Search fonts'), { target: { value: 'Lora' } });
    const lora = screen.getByRole('button', { name: /^Lora/ });
    rerender(drawer(true));
    fireEvent.mouseEnter(lora);
    fireEvent.click(lora);
    expect(edits.isEdited(a)).toBe(false);
    expect(edits.editedCount()).toBe(0);
  });

  it('refuses a weight change that lands after the lock', () => {
    const { rerender } = render(drawer(false));
    const weight = screen.getByLabelText('Weight');
    rerender(drawer(true));
    fireEvent.change(weight, { target: { value: '300' } });
    expect(edits.editedCount()).toBe(0);
  });
});

describe('TypographyDrawer stale pick status', () => {
  it('ignores the status of a superseded pick', async () => {
    const resolvers: Array<(s: 'ok' | 'blocked') => void> = [];
    vi.mocked(googleFontStatus).mockImplementation(
      () => new Promise((res) => resolvers.push(res as (s: 'ok' | 'blocked') => void)),
    );
    renderIt();
    const pick = (q: string, re: RegExp) => {
      fireEvent.click(screen.getByLabelText('Font family'));
      fireEvent.change(screen.getByLabelText('Search fonts'), { target: { value: q } });
      fireEvent.click(screen.getAllByRole('button', { name: re })[0]!);
    };
    pick('Lora', /^Lora/);
    pick('Roboto', /^Roboto/);
    expect(resolvers).toHaveLength(2);
    await act(async () => {
      resolvers[1]!('ok');
      resolvers[0]!('blocked');
    });
    expect(screen.queryByText('Font blocked by site. Showing fallback.')).toBeNull();
    vi.mocked(googleFontStatus).mockImplementation(() => Promise.resolve('blocked'));
  });
});
