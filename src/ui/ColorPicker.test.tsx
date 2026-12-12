import { fireEvent, render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi, type Mock } from 'vitest';
import { hsvToRgb } from '../lib/color';
import { isTrusted } from '../lib/trust';
import type { RGBA } from '../lib/types';

vi.mock('../lib/trust', () => ({ isTrusted: vi.fn(() => true) }));

import { ColorPicker } from './ColorPicker';

const RED = { r: 255, g: 0, b: 0, a: 1 };
let onChange: Mock<(c: RGBA) => void>;

beforeEach(() => {
  onChange = vi.fn<(c: RGBA) => void>();
  vi.mocked(isTrusted).mockReturnValue(true);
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

const square = () => {
  const el = screen.getByLabelText('Saturation and brightness');
  el.getBoundingClientRect = () => ({ left: 0, top: 0, width: 100, height: 100, right: 100, bottom: 100, x: 0, y: 0, toJSON: () => ({}) });
  return el;
};

describe('ColorPicker review fixes', () => {
  it('Escape discards the typed draft', () => {
    render(<ColorPicker value={RED} swatches={[]} disabled={false} onChange={onChange} />);
    field().focus();
    fireEvent.change(field(), { target: { value: '#00ff00' } });
    fireEvent.keyDown(field(), { key: 'Escape' });
    expect(onChange).not.toHaveBeenCalled();
    expect(field().value).toBe('#ff0000');
  });

  it('ignores a rejected or null eyedropper result', async () => {
    const rejected = vi.fn(() => Promise.reject(new Error('cancelled')));
    const { unmount } = render(<ColorPicker value={RED} swatches={[]} disabled={false} onChange={onChange} onEyedropper={rejected} />);
    fireEvent.click(screen.getByLabelText('Pick a color from the page'));
    await vi.waitFor(() => expect(rejected).toHaveBeenCalled());
    await new Promise((r) => setTimeout(r, 0));
    unmount();
    const none = vi.fn(() => Promise.resolve(null));
    render(<ColorPicker value={RED} swatches={[]} disabled={false} onChange={onChange} onEyedropper={none} />);
    fireEvent.click(screen.getByLabelText('Pick a color from the page'));
    await vi.waitFor(() => expect(none).toHaveBeenCalled());
    await new Promise((r) => setTimeout(r, 0));
    expect(onChange).not.toHaveBeenCalled();
  });

  it('ignores an eyedropper result that arrives after unmount (I-A)', async () => {
    let resolve: (c: RGBA | null) => void = () => {};
    const pending = vi.fn(() => new Promise<RGBA | null>((r) => (resolve = r)));
    const { unmount } = render(<ColorPicker value={RED} swatches={[]} disabled={false} onChange={onChange} onEyedropper={pending} />);
    fireEvent.click(screen.getByLabelText('Pick a color from the page'));
    await vi.waitFor(() => expect(pending).toHaveBeenCalled());
    unmount();
    resolve({ r: 1, g: 2, b: 3, a: 1 });
    await new Promise((r) => setTimeout(r, 0));
    expect(onChange).not.toHaveBeenCalled();
  });

  it('ignores untrusted pointer events on the square', () => {
    vi.mocked(isTrusted).mockReturnValue(false);
    render(<ColorPicker value={RED} swatches={[]} disabled={false} onChange={onChange} />);
    fireEvent.pointerDown(square(), { clientX: 50, clientY: 0 });
    expect(onChange).not.toHaveBeenCalled();
  });

  it('handles trusted pointer down on the square', () => {
    render(<ColorPicker value={RED} swatches={[]} disabled={false} onChange={onChange} />);
    fireEvent.pointerDown(square(), { clientX: 50, clientY: 0 });
    expect(onChange).toHaveBeenLastCalledWith(hsvToRgb({ h: 0, s: 0.5, v: 1, a: 1 }));
  });

  it('ends the drag on pointer cancel and lost capture', () => {
    render(<ColorPicker value={RED} swatches={[]} disabled={false} onChange={onChange} />);
    for (const end of [fireEvent.pointerCancel, fireEvent.lostPointerCapture]) {
      fireEvent.pointerDown(square(), { clientX: 50, clientY: 0 });
      onChange.mockClear();
      end(square());
      fireEvent.pointerMove(square(), { clientX: 20, clientY: 20 });
      expect(onChange).not.toHaveBeenCalled();
    }
  });

  it('tolerates duplicate swatches', () => {
    const err = vi.spyOn(console, 'error').mockImplementation(() => {});
    render(<ColorPicker value={RED} swatches={[RED, RED]} disabled={false} onChange={onChange} />);
    expect(err).not.toHaveBeenCalled();
    err.mockRestore();
  });

  it('exposes slider ARIA values on the square', () => {
    render(<ColorPicker value={RED} swatches={[]} disabled={false} onChange={onChange} />);
    const sq = screen.getByLabelText('Saturation and brightness');
    expect(sq.getAttribute('aria-valuenow')).toBe('100');
    expect(sq.getAttribute('aria-valuemin')).toBe('0');
    expect(sq.getAttribute('aria-valuemax')).toBe('100');
    expect(sq.getAttribute('aria-disabled')).toBe('false');
  });

  it('styles hue and alpha tracks', () => {
    render(<ColorPicker value={RED} swatches={[]} disabled={false} onChange={onChange} />);
    expect((screen.getByLabelText('Hue') as HTMLElement).style.background).toContain('linear-gradient');
    expect((screen.getByLabelText('Alpha') as HTMLElement).style.background).toContain('conic-gradient');
  });

  it('hides the element label without swatches', () => {
    const { rerender } = render(<ColorPicker value={RED} swatches={[]} disabled={false} onChange={onChange} />);
    expect(screen.queryByText('On this element')).toBeNull();
    rerender(<ColorPicker value={RED} swatches={[RED]} disabled={false} onChange={onChange} />);
    expect(screen.getByText('On this element')).toBeTruthy();
  });
});

describe('range inputs', () => {
  it('gives hue and alpha the shared pl-range class', () => {
    render(<ColorPicker value={RED} swatches={[]} disabled={false} onChange={onChange} />);
    expect(screen.getByLabelText('Hue').classList.contains('pl-range')).toBe(true);
    expect(screen.getByLabelText('Alpha').classList.contains('pl-range')).toBe(true);
  });
});
