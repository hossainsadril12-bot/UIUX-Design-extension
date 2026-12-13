import { fireEvent, render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('../lib/trust', () => ({ isTrusted: vi.fn(() => true) }));

import { isTrusted } from '../lib/trust';
import { ValueField, type ValueFieldProps } from './ValueField';

let onCommit: ReturnType<typeof vi.fn<(v: string) => void>>;
const renderIt = (extra: Partial<ValueFieldProps> = {}) =>
  render(
    <ValueField
      label="Size"
      display="16"
      number={16}
      step={1}
      edited={false}
      disabled={false}
      parse={(t) => (/^\d+$/.test(t) ? `${t}px` : null)}
      toValue={(n) => `${n}px`}
      onCommit={onCommit}
      {...extra}
    />,
  );
const input = () => screen.getByLabelText('Size') as HTMLInputElement;

beforeEach(() => {
  onCommit = vi.fn<(v: string) => void>();
  vi.mocked(isTrusted).mockReturnValue(true);
});

describe('ValueField', () => {
  it('commits typed text on Enter and on blur', () => {
    renderIt();
    fireEvent.change(input(), { target: { value: '18' } });
    fireEvent.keyDown(input(), { key: 'Enter' });
    expect(onCommit).toHaveBeenLastCalledWith('18px');
    fireEvent.change(input(), { target: { value: '20' } });
    fireEvent.blur(input());
    expect(onCommit).toHaveBeenLastCalledWith('20px');
  });

  it('drops invalid text and Escape drafts', () => {
    renderIt();
    fireEvent.change(input(), { target: { value: 'abc' } });
    fireEvent.keyDown(input(), { key: 'Enter' });
    fireEvent.change(input(), { target: { value: '30' } });
    fireEvent.keyDown(input(), { key: 'Escape' });
    fireEvent.blur(input());
    expect(onCommit).not.toHaveBeenCalled();
    expect(input().value).toBe('16');
  });

  it('nudges with arrows and a step', () => {
    renderIt({ step: 0.1, number: 0.5, toValue: (n) => `${n}px` });
    fireEvent.keyDown(input(), { key: 'ArrowUp' });
    expect(onCommit).toHaveBeenLastCalledWith('0.6px');
    fireEvent.keyDown(input(), { key: 'ArrowDown', shiftKey: true });
    expect(onCommit).toHaveBeenLastCalledWith('-0.5px');
  });

  it('scrubs with a trusted drag on the label', () => {
    renderIt();
    const label = screen.getByText('Size');
    fireEvent.pointerDown(label, { clientX: 100, pointerId: 1 });
    fireEvent.pointerMove(label, { clientX: 112, pointerId: 1 });
    expect(onCommit).toHaveBeenLastCalledWith('28px');
    fireEvent.pointerUp(label, { pointerId: 1 });
    fireEvent.pointerMove(label, { clientX: 150, pointerId: 1 });
    expect(onCommit).toHaveBeenCalledTimes(1);
  });

  it('skips scrub moves that do not change the value (M6)', () => {
    renderIt({ step: 0.1, toValue: (n) => `${Math.round(n)}px` });
    const label = screen.getByText('Size');
    fireEvent.pointerDown(label, { clientX: 100, pointerId: 1 });
    fireEvent.pointerMove(label, { clientX: 100, pointerId: 1 });
    fireEvent.pointerMove(label, { clientX: 102, pointerId: 1 });
    expect(onCommit).not.toHaveBeenCalled();
    fireEvent.pointerMove(label, { clientX: 110, pointerId: 1 });
    fireEvent.pointerMove(label, { clientX: 111, pointerId: 1 });
    expect(onCommit).toHaveBeenCalledTimes(1);
    expect(onCommit).toHaveBeenLastCalledWith('17px');
  });

  it('ignores an untrusted scrub and everything when disabled', () => {
    vi.mocked(isTrusted).mockReturnValue(false);
    renderIt();
    const label = screen.getByText('Size');
    fireEvent.pointerDown(label, { clientX: 100, pointerId: 1 });
    fireEvent.pointerMove(label, { clientX: 120, pointerId: 1 });
    expect(onCommit).not.toHaveBeenCalled();
  });

  it('ignores an untrusted move even after a trusted press', () => {
    vi.mocked(isTrusted).mockReturnValueOnce(true).mockReturnValue(false);
    renderIt();
    const label = screen.getByText('Size');
    fireEvent.pointerDown(label, { clientX: 100, pointerId: 1 });
    fireEvent.pointerMove(label, { clientX: 120, pointerId: 1 });
    expect(onCommit).not.toHaveBeenCalled();
  });

  it('is read-only when disabled and marks edited values', () => {
    renderIt({ disabled: true, edited: true });
    expect(input().disabled).toBe(true);
    expect(input().getAttribute('data-edited')).toBe('true');
    fireEvent.keyDown(input(), { key: 'ArrowUp' });
    expect(onCommit).not.toHaveBeenCalled();
  });
});

describe('ValueField stacked', () => {
  it('puts the label above the box and keeps a suffix inside it', () => {
    renderIt({ stacked: true, suffix: <span>1rem</span> });
    const box = input().parentElement!;
    expect(box.textContent).toContain('1rem');
    expect(box.textContent).not.toContain('Size');
    expect(box.previousElementSibling?.textContent).toBe('Size');
    // flex-1 in the column wrapper would shrink the box below its 30px height.
    expect(box.className.split(' ')).not.toContain('flex-1');
    expect(box.className).toContain('h-[30px]');
  });

  it('the stacked label is still the scrub handle', () => {
    renderIt({ stacked: true });
    const label = input().parentElement!.previousElementSibling as HTMLElement;
    fireEvent.pointerDown(label, { clientX: 0, pointerId: 1 });
    fireEvent.pointerMove(label, { clientX: 3, pointerId: 1 });
    expect(onCommit).toHaveBeenLastCalledWith('19px');
  });

  it('marks an edited stacked field on the label and the box', () => {
    renderIt({ stacked: true, edited: true });
    const box = input().parentElement!;
    expect(box.className).toContain('border-sky-500');
    expect(box.previousElementSibling?.textContent).toContain('●');
  });
});
