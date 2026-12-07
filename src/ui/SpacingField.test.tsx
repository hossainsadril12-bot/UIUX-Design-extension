import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { SpacingField } from './SpacingField';

const setup = (over: Partial<Parameters<typeof SpacingField>[0]> = {}) => {
  const onCommit = vi.fn();
  const label = over.label ?? 'padding horizontal';
  render(
    <SpacingField label={label} property="padding-left" value={24} edited={false} rootFontSize={16} onCommit={onCommit} {...over} />,
  );
  return { onCommit, input: screen.getByLabelText(label) as HTMLInputElement };
};

describe('SpacingField', () => {
  it('shows the value and commits a typed px value on Enter', () => {
    const { onCommit, input } = setup();
    expect(input.value).toBe('24');
    fireEvent.change(input, { target: { value: '32' } });
    expect(onCommit).not.toHaveBeenCalled();
    fireEvent.keyDown(input, { key: 'Enter' });
    expect(onCommit).toHaveBeenCalledWith(32);
  });

  it('converts rem and commits on blur', () => {
    const { onCommit, input } = setup({ value: 16 });
    fireEvent.change(input, { target: { value: '1.5rem' } });
    fireEvent.blur(input);
    expect(onCommit).toHaveBeenCalledWith(24);
  });

  it('reverts invalid text without committing', () => {
    const { onCommit, input } = setup();
    fireEvent.change(input, { target: { value: 'abc' } });
    fireEvent.keyDown(input, { key: 'Enter' });
    expect(onCommit).not.toHaveBeenCalled();
    expect(input.value).toBe('24');
  });

  it('Escape drops the draft', () => {
    const { onCommit, input } = setup();
    fireEvent.change(input, { target: { value: '99' } });
    fireEvent.keyDown(input, { key: 'Escape' });
    expect(input.value).toBe('24');
    fireEvent.blur(input);
    expect(onCommit).not.toHaveBeenCalled();
  });

  it('Escape on a focused field never commits (real blur fires during handler)', () => {
    const { onCommit, input } = setup();
    input.focus();
    fireEvent.change(input, { target: { value: '99' } });
    fireEvent.keyDown(input, { key: 'Escape' });
    expect(onCommit).not.toHaveBeenCalled();
    expect(input.value).toBe('24');
  });

  it('arrows nudge by 1, Shift by 10', () => {
    const { onCommit, input } = setup();
    fireEvent.keyDown(input, { key: 'ArrowUp' });
    expect(onCommit).toHaveBeenLastCalledWith(25);
    fireEvent.keyDown(input, { key: 'ArrowDown', shiftKey: true });
    expect(onCommit).toHaveBeenLastCalledWith(14);
  });

  it('clamps padding at 0', () => {
    const pad = setup({ value: 0 });
    fireEvent.keyDown(pad.input, { key: 'ArrowDown' });
    expect(pad.onCommit).not.toHaveBeenCalled();
  });

  it('margin may go negative', () => {
    const { onCommit, input } = setup({ property: 'margin-left', value: 0, label: 'margin left' });
    fireEvent.keyDown(input, { key: 'ArrowDown' });
    expect(onCommit).toHaveBeenCalledWith(-1);
  });

  it('marks edited values', () => {
    const { input } = setup({ edited: true });
    expect(input.getAttribute('data-edited')).toBe('true');
  });

  it('never commits a non-finite number', () => {
    const { onCommit, input } = setup();
    fireEvent.change(input, { target: { value: '9'.repeat(400) } });
    fireEvent.keyDown(input, { key: 'Enter' });
    fireEvent.change(input, { target: { value: '9'.repeat(307) } });
    fireEvent.keyDown(input, { key: 'Enter' });
    for (const call of onCommit.mock.calls) expect(Number.isFinite(call[0])).toBe(true);
  });
});
