import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { BoxSection } from './BoxSection';

const box = {
  width: 200,
  height: 100,
  margin: { top: 8, right: 16, bottom: 8, left: 16 },
  border: { top: 1, right: 1, bottom: 1, left: 1 },
  padding: { top: 12, right: 12, bottom: 12, left: 12 },
};

describe('BoxSection', () => {
  it('shows size, shorthand values in px and rem, and content size', () => {
    render(<BoxSection box={box} rootFontSize={16} />);
    expect(screen.getByText('200px')).toBeTruthy();
    expect(screen.getByText('100px')).toBeTruthy();
    expect(screen.getByText('8px 16px')).toBeTruthy();
    expect(screen.getByText('0.5rem 1rem')).toBeTruthy();
    expect(screen.getByText('12px')).toBeTruthy();
    expect(screen.getByText('0.75rem')).toBeTruthy();
    expect(screen.getByText('174 × 74')).toBeTruthy();
  });
});
