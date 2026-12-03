import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { Overlay } from './Overlay';

describe('Overlay', () => {
  it('shows the W × H label of the target element', () => {
    const el = document.createElement('div');
    document.body.appendChild(el);
    el.getBoundingClientRect = () =>
      ({ top: 10, left: 20, width: 100.5, height: 40, bottom: 50, right: 120.5, x: 20, y: 10, toJSON: () => ({}) }) as DOMRect;
    render(<Overlay hovered={el} selected={null} />);
    expect(screen.getByText('100.5 × 40')).toBeTruthy();
  });

  it('renders nothing without a target', () => {
    const { container } = render(<Overlay hovered={null} selected={null} />);
    expect(container.textContent).toBe('');
  });
});
