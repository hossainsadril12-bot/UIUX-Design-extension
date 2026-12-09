import { fireEvent, render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi, type Mock } from 'vitest';
import type { RGBA } from '../lib/types';

vi.mock('../lib/trust', () => ({ isTrusted: vi.fn(() => true) }));

import { ColorPicker } from './ColorPicker';

const RED = { r: 255, g: 0, b: 0, a: 1 };
let onChange: Mock<(c: RGBA) => void>;

beforeEach(() => {
  onChange = vi.fn<(c: RGBA) => void>();
});

const field = () => screen.getByLabelText('Color value') as HTMLInputElement;

describe('ColorPicker', () => {
  it('commits a typed color on Enter', () => {
    render(<ColorPicker value={RED} swatches={[]} disabled={false} onChange={onChange} />);
    expect(field().value).toBe('#ff0000');
    fireEvent.change(field(), { target: { value: 'oklch(60% 0.2 140)' } });
    fireEvent.keyDown(field(), { key: 'Enter' });
    expect(onChange).toHaveBeenCalledTimes(1);
    expect(onChange.mock.calls[0]?.[0]).toMatchObject({ a: 1 });
  });

  it('reverts invalid text without calling onChange', () => {
    render(<ColorPicker value={RED} swatches={[]} disabled={false} onChange={onChange} />);
    fireEvent.change(field(), { target: { value: 'nope' } });
    fireEvent.blur(field());
    expect(onChange).not.toHaveBeenCalled();
    expect(field().value).toBe('#ff0000');
  });

  it('changes hue and alpha with the sliders', () => {
    render(<ColorPicker value={RED} swatches={[]} disabled={false} onChange={onChange} />);
    fireEvent.change(screen.getByLabelText('Hue'), { target: { value: '120' } });
    expect(onChange).toHaveBeenLastCalledWith({ r: 0, g: 255, b: 0, a: 1 });
    fireEvent.change(screen.getByLabelText('Alpha'), { target: { value: '50' } });
    expect(onChange).toHaveBeenLastCalledWith({ r: 0, g: 255, b: 0, a: 0.5 });
  });

  it('moves saturation and brightness with arrow keys on the square', () => {
    render(<ColorPicker value={RED} swatches={[]} disabled={false} onChange={onChange} />);
    fireEvent.keyDown(screen.getByLabelText('Saturation and brightness'), { key: 'ArrowDown' });
    expect(onChange).toHaveBeenLastCalledWith({ r: 252, g: 0, b: 0, a: 1 });
  });

  it('switches the display format', () => {
    render(<ColorPicker value={RED} swatches={[]} disabled={false} onChange={onChange} />);
    fireEvent.change(screen.getByLabelText('Color format'), { target: { value: 'rgb' } });
    expect(field().value).toBe('rgb(255 0 0)');
  });

  it('uses swatches and the eyedropper', async () => {
    const pick = vi.fn(() => Promise.resolve({ r: 1, g: 2, b: 3, a: 1 }));
    render(
      <ColorPicker value={RED} swatches={[{ r: 0, g: 0, b: 255, a: 1 }]} disabled={false} onChange={onChange} onEyedropper={pick} />,
    );
    fireEvent.click(screen.getByLabelText('Use color #0000ff'));
    expect(onChange).toHaveBeenLastCalledWith({ r: 0, g: 0, b: 255, a: 1 });
    fireEvent.click(screen.getByLabelText('Pick a color from the page'));
    await vi.waitFor(() => expect(onChange).toHaveBeenLastCalledWith({ r: 1, g: 2, b: 3, a: 1 }));
  });

  it('hides the eyedropper without a handler and disables everything when disabled', () => {
    render(<ColorPicker value={RED} swatches={[RED]} disabled onChange={onChange} />);
    expect(screen.queryByLabelText('Pick a color from the page')).toBeNull();
    expect(field().disabled).toBe(true);
    expect((screen.getByLabelText('Hue') as HTMLInputElement).disabled).toBe(true);
    fireEvent.keyDown(screen.getByLabelText('Saturation and brightness'), { key: 'ArrowDown' });
    expect(onChange).not.toHaveBeenCalled();
  });
});
