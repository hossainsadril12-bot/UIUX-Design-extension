import { act, fireEvent, render, renderHook, screen } from '@testing-library/react';
import { useState } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi, type Mock } from 'vitest';

vi.mock('../../lib/trust', () => ({ isTrusted: vi.fn(() => true) }));
vi.mock('../../lib/font-status', async (orig) => ({
  ...(await orig<typeof import('../../lib/font-status')>()),
  googleFontStatus: vi.fn(() => Promise.resolve('blocked')),
  hasLocalFontAccess: () => false,
}));

vi.mock('../../lib/match', async (orig) => {
  const real = await orig<typeof import('../../lib/match')>();
  return { ...real, findSameStyle: vi.fn(real.findSameStyle) };
});

import { googleFontStatus } from '../../lib/font-status';
import { findSameStyle } from '../../lib/match';
import { familiesInEdits, syncFontLinks } from '../../lib/google-fonts';
import { createEditStore, type EditStore } from '../../lib/style-edit';
import { useSameStyle, type Scope } from './Drawer';
import { TypographyDrawer, type TypographyDrawerProps } from './TypographyDrawer';

// The scope and same-style matches now live in App; this harness plays App's part.
function Harness(
  props: Omit<TypographyDrawerProps, 'scope' | 'onScope' | 'same'> & { initial?: Scope; onScopeSpy?: (s: Scope) => void },
) {
  const { initial, onScopeSpy, ...rest } = props;
  const [scope, setScope] = useState<Scope>(initial ?? 'this');
  const same = useSameStyle(rest.element, 'text', rest.host);
  return (
    <TypographyDrawer
      {...rest}
      scope={scope}
      onScope={(s) => {
        onScopeSpy?.(s);
        setScope(s);
      }}
      same={same}
    />
  );
}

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
    <Harness element={a} host={null} edits={edits} editVersion={edits.version()} locked={locked} focus="font-size" onClose={onClose} />,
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
    fireEvent.click(screen.getByRole('button', { name: /^Same style/ }));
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
      fireEvent.click(screen.getByRole('option', { name: /^Lora/ }));
    });
    expect(a.style.getPropertyValue('font-family')).toBe('Lora, serif');
    expect(edits.changes(a)['font-family']).toBe('"Lora", serif');
    expect(await screen.findByText('Font blocked by site. Showing fallback.')).toBeTruthy();
  });

  it('previews a font on hover and restores on leave', () => {
    renderIt();
    fireEvent.click(screen.getByLabelText('Font family'));
    fireEvent.change(screen.getByLabelText('Search fonts'), { target: { value: 'Lora' } });
    fireEvent.mouseEnter(screen.getByRole('option', { name: /^Lora/ }));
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
    <Harness element={a} host={null} edits={edits} editVersion={edits.version()} locked={locked} focus="font-size" onClose={onClose} />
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
    const lora = screen.getByRole('option', { name: /^Lora/ });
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
      fireEvent.click(screen.getAllByRole('option', { name: re })[0]!);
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

describe('TypographyDrawer hover preview restore (I3)', () => {
  const hoverLoraThenLeave = () => {
    fireEvent.click(screen.getByLabelText('Font family'));
    fireEvent.change(screen.getByLabelText('Search fonts'), { target: { value: 'Lora' } });
    fireEvent.mouseEnter(screen.getAllByRole('option', { name: /^Lora/ })[0]!);
    fireEvent.mouseLeave(screen.getByRole('listbox'));
  };

  it('scenario A: an element edit hovered under Same style does not spread to the group', () => {
    edits.apply(a, 'font-family', '"Inter", sans-serif');
    renderIt();
    fireEvent.click(screen.getByRole('button', { name: /^Same style/ }));
    hoverLoraThenLeave();
    expect(edits.changes(a)).toEqual({ 'font-family': '"Inter", sans-serif' });
    expect(edits.isEdited(b)).toBe(false);
    expect(b.style.getPropertyValue('font-family')).toBe('');
  });

  it('scenario B: hovering on This element does not split a same-style group', () => {
    edits.applyTo([a, b], 'font-family', '"Inter", sans-serif');
    renderIt();
    hoverLoraThenLeave();
    expect(edits.list()).toEqual([expect.objectContaining({ property: 'font-family', value: '"Inter", sans-serif', count: 2 })]);
  });

  it('cancels a running preview when the drawer unmounts', () => {
    const { unmount } = renderIt();
    fireEvent.click(screen.getByLabelText('Font family'));
    fireEvent.change(screen.getByLabelText('Search fonts'), { target: { value: 'Lora' } });
    fireEvent.mouseEnter(screen.getAllByRole('option', { name: /^Lora/ })[0]!);
    unmount();
    expect(edits.editedCount()).toBe(0);
  });
});

describe('TypographyDrawer weight dots (M-B)', () => {
  const dotted = () =>
    Array.from((screen.getByLabelText('Weight') as HTMLSelectElement).options)
      .filter((o) => o.textContent?.endsWith('●'))
      .map((o) => o.value);
  const faces = (list: { family: string; weight: string }[]) =>
    Object.defineProperty(document, 'fonts', {
      value: { forEach: (cb: (f: { family: string; weight: string }) => void) => list.forEach((f) => cb(f)), load: () => Promise.resolve([]) },
      configurable: true,
    });

  it('a page self-hosting a Google-named family shows only its own weights', () => {
    faces([{ family: 'Inter', weight: '400' }]);
    renderIt();
    expect(dotted()).toEqual(['400']);
  });

  it('a Google-named family with no page faces and no link of ours shows no dots', () => {
    renderIt();
    expect(dotted()).toEqual([]);
  });

  it('shows the Google weights once our stylesheet link exists', () => {
    syncFontLinks(document, ['Inter']);
    renderIt();
    expect(dotted().length).toBeGreaterThan(1);
    syncFontLinks(document, []);
  });
});

describe('TypographyDrawer Google font links (I2)', () => {
  it('adds a fonts.googleapis.com link only for a Google row, never for a page font of the same name', async () => {
    Object.defineProperty(document, 'fonts', {
      value: { forEach: (cb: (f: { family: string; weight: string }) => void) => cb({ family: 'Roboto', weight: '400' }), load: () => Promise.resolve([]) },
      configurable: true,
    });
    const stop = edits.subscribe(() => syncFontLinks(document, familiesInEdits(edits.list())));
    const fontLinks = () => document.head.querySelectorAll('link[href*="fonts.googleapis.com"]').length;
    renderIt();
    const rows = () => {
      fireEvent.click(screen.getByLabelText('Font family'));
      fireEvent.change(screen.getByLabelText('Search fonts'), { target: { value: 'Roboto' } });
      return screen.getAllByRole('option', { name: /^Roboto$/ });
    };
    const [pageRow] = rows();
    fireEvent.mouseEnter(pageRow!);
    expect(edits.isEdited(a, 'font-family')).toBe(true);
    expect(fontLinks()).toBe(0);
    await act(async () => {
      fireEvent.click(pageRow!);
    });
    expect(edits.changes(a)['font-family']).toBe('"Roboto", sans-serif');
    expect(fontLinks()).toBe(0);
    const googleRow = rows()[1]!;
    fireEvent.mouseEnter(googleRow);
    expect(fontLinks()).toBe(1);
    stop();
    document.head.innerHTML = '';
  });
});

describe('TypographyDrawer focus, weight and Escape', () => {
  it('focuses the Font family trigger when opened from the font pencil (M1)', () => {
    render(<Harness element={a} host={null} edits={edits} editVersion={0} locked={false} focus="font-family" onClose={onClose} />);
    expect(document.activeElement).toBe(screen.getByLabelText('Font family'));
  });

  it('shows an odd weight such as 450 instead of a blank menu (M10)', () => {
    a.style.fontWeight = '450';
    renderIt();
    expect((screen.getByLabelText('Weight') as HTMLSelectElement).value).toBe('450');
  });

  it('Esc in a text field closes the drawer on the first press (M2)', () => {
    renderIt();
    const size = screen.getByLabelText('Size');
    fireEvent.change(size, { target: { value: '99' } });
    fireEvent.keyDown(size, { key: 'Escape' });
    expect(onClose).toHaveBeenCalledTimes(1);
    expect(a.style.getPropertyValue('font-size')).toBe('');
  });

  it('Esc on the Weight menu closes the drawer (M2)', () => {
    renderIt();
    fireEvent.keyDown(screen.getByLabelText('Weight'), { key: 'Escape' });
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('Esc in the font search closes only the font list (M2)', () => {
    renderIt();
    fireEvent.click(screen.getByLabelText('Font family'));
    fireEvent.keyDown(screen.getByLabelText('Search fonts'), { key: 'Escape' });
    expect(screen.queryByLabelText('Search fonts')).toBeNull();
    expect(onClose).not.toHaveBeenCalled();
  });
});

describe('TypographyDrawer lazy same-style scan (M6)', () => {
  it('does not scan during the first render; the count arrives after paint', async () => {
    vi.mocked(findSameStyle).mockClear();
    renderIt();
    expect(findSameStyle).not.toHaveBeenCalled();
    expect(await screen.findByRole('button', { name: /Same style · 2/ })).toBeTruthy();
    expect(findSameStyle).toHaveBeenCalledTimes(1);
  });

  it('scans at once when Same style is chosen before the count arrives', () => {
    vi.mocked(findSameStyle).mockClear();
    renderIt();
    fireEvent.click(screen.getByRole('button', { name: /^Same style/ }));
    expect(screen.getByRole('button', { name: /Same style · 2/ })).toBeTruthy();
    fireEvent.keyDown(screen.getByLabelText('Size'), { key: 'ArrowUp' });
    expect(b.style.getPropertyValue('font-size')).toBe('41px');
  });
});

describe('TypographyDrawer controlled scope', () => {
  it('uses the scope it is given and reports scope changes', () => {
    const spy = vi.fn();
    render(
      <Harness element={a} host={null} edits={edits} editVersion={0} locked={false} focus="font-size" onClose={onClose} initial="same" onScopeSpy={spy} />,
    );
    expect(screen.getByRole('button', { name: /Same style/ }).getAttribute('aria-pressed')).toBe('true');
    fireEvent.click(screen.getByRole('button', { name: 'This element' }));
    expect(spy).toHaveBeenCalledWith('this');
  });

  it('useSameStyle with no element scans nothing', () => {
    vi.mocked(findSameStyle).mockClear();
    const { result } = renderHook(() => useSameStyle(null, 'text', null));
    expect(result.current.count).toBeNull();
    expect(result.current.get()).toEqual([]);
    expect(findSameStyle).not.toHaveBeenCalled();
  });
});
