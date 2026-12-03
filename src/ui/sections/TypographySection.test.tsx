import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import type { TypographyInfo } from '../../lib/types';
import { TypographySection } from './TypographySection';

const info: TypographyInfo = {
  declaredFamilies: ['Inter', 'sans-serif'],
  renderedFamily: 'sans-serif',
  isFallback: true,
  fontSize: 16,
  fontWeight: 700,
  lineHeight: null,
  letterSpacing: 0.5,
  textTransform: 'uppercase',
  color: { hex: '#ffffff', rgb: 'rgb(255 255 255)', hsl: 'hsl(0 0% 100%)', oklch: 'oklch(100% 0 0)' },
  colorVariable: '--ink',
  source: { kind: 'google', url: 'https://fonts.google.com/specimen/Inter' },
  contrast: { ratio: 8.59, aa: true, aaa: true, largeText: false, approximate: false },
};

describe('TypographySection', () => {
  it('shows rendered font, fallback warning, sizes and contrast', () => {
    render(<TypographySection typography={info} rootFontSize={16} />);
    expect(screen.getByText('sans-serif')).toBeTruthy();
    expect(screen.getByText(/Fallback/)).toBeTruthy();
    expect(screen.getByText('16px')).toBeTruthy();
    expect(screen.getByText('1rem')).toBeTruthy();
    expect(screen.getByText('normal')).toBeTruthy();
    expect(screen.getByText('var(--ink)')).toBeTruthy();
    expect(screen.getByText('8.59:1')).toBeTruthy();
    expect(screen.getByText('AA pass')).toBeTruthy();
    expect(screen.getByText('AAA pass')).toBeTruthy();
    const link = screen.getByRole('link', { name: 'Google Fonts' });
    expect(link.getAttribute('href')).toBe('https://fonts.google.com/specimen/Inter');
    expect(link.getAttribute('rel')).toBe('noreferrer');
    expect(link.getAttribute('target')).toBe('_blank');
  });

  it('renders no link when the source url is null', () => {
    render(<TypographySection typography={{ ...info, source: { kind: 'system', url: null } }} rootFontSize={16} />);
    expect(screen.queryByRole('link')).toBeNull();
    expect(screen.getByText('System / local')).toBeTruthy();
  });

  it('explains when there is no direct text', () => {
    render(<TypographySection typography={null} rootFontSize={16} />);
    expect(screen.getByText('No direct text in this element.')).toBeTruthy();
  });
});
