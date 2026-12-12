import { fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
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
});
