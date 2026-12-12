import { act, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('../../lib/trust', () => ({ isTrusted: vi.fn(() => true) }));
vi.mock('../../lib/pixel-pick', () => ({ hasEyeDropper: () => false, pickWithEyeDropper: () => Promise.resolve(null) }));

import type { RGBA } from '../../lib/types';
const captured: { onChange: ((c: RGBA) => void) | null } = { onChange: null };
vi.mock('../ColorPicker', async (orig) => {
  const real = await orig<typeof import('../ColorPicker')>();
  return {
    ColorPicker: (props: Parameters<typeof real.ColorPicker>[0]) => {
      captured.onChange = props.onChange;
      return real.ColorPicker(props);
    },
  };
});

import { createEditStore, type EditStore } from '../../lib/style-edit';
import { ColorDrawer } from './ColorDrawer';

let edits: EditStore;
let a: HTMLElement;
let b: HTMLElement;

beforeEach(() => {
  vi.stubGlobal('requestAnimationFrame', (cb: FrameRequestCallback) => {
    cb(0);
    return 0;
  });
  document.body.innerHTML =
    '<style>.btn{color:#ffffff;background-color:#3b82f6;border-top:2px solid #111111}</style><button id="a" class="btn">A</button><button id="b" class="btn">B</button>';
  a = document.getElementById('a')!;
  b = document.getElementById('b')!;
  edits = createEditStore();
});
afterEach(() => {
  vi.unstubAllGlobals();
  document.body.innerHTML = '';
});

const drawer = (role: 'text' | 'background' | 'border', locked: boolean) => (
  <ColorDrawer element={a} role={role} host={null} edits={edits} editVersion={0} locked={locked} onClose={() => {}} />
);
const renderIt = (role: 'text' | 'background' | 'border') => render(drawer(role, false));
const RED: RGBA = { r: 255, g: 0, b: 0, a: 1 };

const type = (value: string) => {
  const field = screen.getByLabelText('Color value');
  fireEvent.change(field, { target: { value } });
  fireEvent.keyDown(field, { key: 'Enter' });
};

describe('ColorDrawer', () => {
  it('edits the text color of this element', () => {
    renderIt('text');
    expect(screen.getByText('Edit text color')).toBeTruthy();
    expect((screen.getByLabelText('Color value') as HTMLInputElement).value).toBe('#ffffff');
    type('#e11d48');
    expect(a.style.getPropertyValue('color')).toBe('#e11d48');
    expect(b.style.getPropertyValue('color')).toBe('');
  });

  it('background with same style matches tag and classes', () => {
    renderIt('background');
    fireEvent.click(screen.getByRole('button', { name: /^Same style/ }));
    expect(screen.getByRole('button', { name: /Same style · 2/ })).toBeTruthy();
    type('#000000');
    expect(b.style.getPropertyValue('background-color')).toBe('#000000');
  });

  it('border writes only sides that have a width', () => {
    renderIt('border');
    type('#ff0000');
    expect(edits.changes(a)).toEqual({ 'border-top-color': '#ff0000' });
  });

  it('rejects junk typed into the field', () => {
    renderIt('text');
    type('red; background: url(x)');
    expect(edits.isEdited(a)).toBe(false);
  });
});

describe('ColorDrawer locked (Before shown)', () => {
  it('writes nothing when the text field is driven while disabled', () => {
    render(drawer('text', true));
    type('#e11d48');
    expect(edits.isEdited(a)).toBe(false);
    expect(edits.editedCount()).toBe(0);
  });

  it('writes nothing when a change reaches the drawer while locked', () => {
    render(drawer('text', true));
    act(() => captured.onChange!(RED));
    expect(edits.editedCount()).toBe(0);
  });

  it('drops a frame scheduled just before the lock', () => {
    const frames: FrameRequestCallback[] = [];
    vi.stubGlobal('requestAnimationFrame', (cb: FrameRequestCallback) => frames.push(cb));
    const { rerender } = render(drawer('text', false));
    act(() => captured.onChange!(RED));
    rerender(drawer('text', true));
    frames.forEach((f) => f(0));
    expect(edits.editedCount()).toBe(0);
  });

  it('flushes the pending color when unmounted before the frame runs', () => {
    vi.stubGlobal('requestAnimationFrame', () => 1);
    const { unmount } = render(drawer('text', false));
    act(() => captured.onChange!(RED));
    expect(edits.editedCount()).toBe(0);
    unmount();
    expect(edits.changes(a)).toEqual({ color: '#ff0000' });
  });

  it('does not flush a pending color on unmount while locked', () => {
    vi.stubGlobal('requestAnimationFrame', () => 1);
    const { rerender, unmount } = render(drawer('text', false));
    act(() => captured.onChange!(RED));
    rerender(drawer('text', true));
    unmount();
    expect(edits.editedCount()).toBe(0);
  });
});

describe('ColorDrawer transparent background (I1)', () => {
  it('starts the picker opaque, so the first drag writes an opaque colour', () => {
    document.body.innerHTML = '<div id="t">T</div>';
    a = document.getElementById('t')!;
    renderIt('background');
    expect((screen.getByLabelText('Alpha') as HTMLInputElement).value).toBe('100');
    fireEvent.change(screen.getByLabelText('Hue'), { target: { value: '120' } });
    const written = edits.changes(a)['background-color'];
    expect(written).toMatch(/^#[0-9a-f]{6}$/);
  });

  it('keeps alpha 0 once the user sets it on an edited background', () => {
    document.body.innerHTML = '<div id="t">T</div>';
    a = document.getElementById('t')!;
    const { rerender } = renderIt('background');
    fireEvent.change(screen.getByLabelText('Hue'), { target: { value: '120' } });
    fireEvent.change(screen.getByLabelText('Alpha'), { target: { value: '0' } });
    rerender(<ColorDrawer element={a} role="background" host={null} edits={edits} editVersion={edits.version()} locked={false} onClose={() => {}} />);
    expect((screen.getByLabelText('Alpha') as HTMLInputElement).value).toBe('0');
    expect(edits.changes(a)['background-color']).toMatch(/^#[0-9a-f]{6}00$/);
  });
});

describe('ColorDrawer text colour on a container (M8)', () => {
  it('matches same-style containers by tag and classes, not the inner text spans', () => {
    document.body.innerHTML =
      '<a id="l1" class="nav" href="#"><span>One</span></a><a id="l2" class="nav" href="#"><span>Two</span></a>';
    a = document.getElementById('l1')!;
    renderIt('text');
    fireEvent.click(screen.getByRole('button', { name: /^Same style/ }));
    expect(screen.getByRole('button', { name: /Same style · 2/ })).toBeTruthy();
    type('#ff0000');
    expect(document.getElementById('l2')!.style.getPropertyValue('color')).toBe('#ff0000');
    expect(document.querySelector('span')!.style.getPropertyValue('color')).toBe('');
  });
});
