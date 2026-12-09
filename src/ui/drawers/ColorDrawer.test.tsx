import { fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('../../lib/trust', () => ({ isTrusted: vi.fn(() => true) }));
vi.mock('../../lib/pixel-pick', () => ({ hasEyeDropper: () => false, pickWithEyeDropper: () => Promise.resolve(null) }));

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

const renderIt = (role: 'text' | 'background' | 'border') =>
  render(<ColorDrawer element={a} role={role} host={null} edits={edits} editVersion={0} locked={false} onClose={() => {}} />);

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
    fireEvent.click(screen.getByRole('button', { name: /Same style · 2/ }));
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
