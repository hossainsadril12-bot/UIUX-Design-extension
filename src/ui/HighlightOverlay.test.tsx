import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { HighlightOverlay, MAX_OUTLINES } from './HighlightOverlay';

const box = (connected = true, size = 10) => {
  const el = document.createElement('div');
  el.getBoundingClientRect = () => ({ top: 1, left: 2, width: size, height: size, right: 0, bottom: 0, x: 0, y: 0, toJSON: () => ({}) });
  if (connected) document.body.appendChild(el);
  return el;
};

describe('HighlightOverlay', () => {
  it('draws one outline per connected, non-empty element', () => {
    render(<HighlightOverlay elements={[box(), box(false), box(true, 0), box()]} />);
    const outlines = screen.getAllByTestId('scan-outline');
    expect(outlines).toHaveLength(2);
    expect(outlines[0]!.style.top).toBe('1px');
    expect(outlines[0]!.style.width).toBe('10px');
  });
  it('draws at most 300 outlines', () => {
    expect(MAX_OUTLINES).toBe(300);
    render(<HighlightOverlay elements={Array.from({ length: 320 }, () => box())} />);
    expect(screen.getAllByTestId('scan-outline')).toHaveLength(300);
  });
  it('draws nothing for null', () => {
    const { container } = render(<HighlightOverlay elements={null} />);
    expect(container.innerHTML).toBe('');
  });
});
