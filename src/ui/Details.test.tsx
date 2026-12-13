import { fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('../lib/clipboard', () => ({ copyText: vi.fn(() => Promise.resolve(true)) }));
// happy-dom events are untrusted; tests flip this to simulate trusted/untrusted input.
vi.mock('../lib/trust', () => ({ isTrusted: vi.fn(() => true) }));

import { copyText } from '../lib/clipboard';
import { isTrusted } from '../lib/trust';
import { Details } from './Details';
import { createEditStore } from '../lib/style-edit';

beforeEach(() => {
  // happy-dom has no FontFaceSet; real browsers do.
  Object.defineProperty(document, 'fonts', { value: { forEach: () => {} }, configurable: true });
});

afterEach(() => {
  document.body.innerHTML = '';
});

// Callbacks and settings every Details render needs; the tests here do not use them.
const callbacks = {
  onOpenFont: () => {},
  onEditColor: () => {},
  colorFormat: 'hex' as const,
  onColorFormat: () => {},
  typeScope: 'this' as const,
  onTypeScope: () => {},
  typeSame: { count: null, get: () => [] },
};

describe('Details', () => {
  it('shows the hint when nothing is selected', () => {
    render(<Details hovered={null} selected={null} onSelect={() => {}} edits={createEditStore()} editVersion={0} locked={false} {...callbacks} />);
    expect(screen.getByText('Hover an element. Click to lock it.')).toBeTruthy();
  });

  it('passes the chosen element to onSelect when a breadcrumb is clicked', () => {
    const parent = document.createElement('section');
    parent.id = 'outer';
    const child = document.createElement('p');
    child.textContent = 'hello';
    parent.appendChild(child);
    document.body.appendChild(parent);
    const onSelect = vi.fn();
    render(<Details hovered={null} selected={child} onSelect={onSelect} edits={createEditStore()} editVersion={0} locked={false} {...callbacks} />);
    const nav = screen.getByRole('navigation', { name: 'Element path' });
    const buttons = nav.querySelectorAll('button');
    expect(buttons.length).toBeGreaterThan(1);
    const outer = Array.from(buttons).find((b) => b.textContent?.includes('section'));
    expect(outer).toBeTruthy();
    fireEvent.click(outer!);
    expect(onSelect).toHaveBeenCalledWith(parent);
  });

  it('wheel up on the breadcrumb selects the parent target', () => {
    const parent = document.createElement('section');
    const child = document.createElement('p');
    child.textContent = 'hello';
    parent.appendChild(child);
    document.body.appendChild(parent);
    const onSelect = vi.fn();
    render(<Details hovered={null} selected={child} onSelect={onSelect} edits={createEditStore()} editVersion={0} locked={false} {...callbacks} />);
    fireEvent.wheel(screen.getByRole('navigation', { name: 'Element path' }), { deltaY: -10 });
    expect(onSelect).toHaveBeenCalledTimes(1);
  });

  it('Copy styles copies the selected element as one CSS rule in the chosen colour format', async () => {
    const btn = document.createElement('button');
    btn.className = 'btn primary';
    btn.textContent = 'Go';
    btn.style.color = 'rgb(255, 0, 0)';
    btn.style.padding = '8px 16px';
    document.body.appendChild(btn);
    render(<Details hovered={null} selected={btn} onSelect={() => {}} edits={createEditStore()} editVersion={0} locked={false} {...callbacks} />);
    fireEvent.click(screen.getByRole('button', { name: 'Copy styles' }));
    await screen.findByText('Copied');
    const text = vi.mocked(copyText).mock.calls.at(-1)?.[0] ?? '';
    expect(text.startsWith('.btn {')).toBe(true);
    expect(text).toContain('  color: #ff0000;');
    expect(text).toContain('  padding: 8px 16px;');
  });

  it('Copy styles shows "Copy styles" again when another element is selected', async () => {
    const one = document.createElement('button');
    const two = document.createElement('button');
    document.body.append(one, two);
    const props = { hovered: null, onSelect: () => {}, edits: createEditStore(), editVersion: 0, locked: false, ...callbacks };
    const { rerender } = render(<Details {...props} selected={one} />);
    fireEvent.click(screen.getByRole('button', { name: 'Copy styles' }));
    await screen.findByText('Copied');
    rerender(<Details {...props} selected={two} />);
    expect(screen.queryByText('Copied')).toBeNull();
  });

  it('Copy styles ignores an untrusted click', () => {
    const btn = document.createElement('button');
    btn.className = 'btn';
    document.body.appendChild(btn);
    vi.mocked(copyText).mockClear();
    vi.mocked(isTrusted).mockReturnValueOnce(false);
    render(<Details hovered={null} selected={btn} onSelect={() => {}} edits={createEditStore()} editVersion={0} locked={false} {...callbacks} />);
    fireEvent.click(screen.getByRole('button', { name: 'Copy styles' }));
    expect(copyText).not.toHaveBeenCalled();
  });
});
