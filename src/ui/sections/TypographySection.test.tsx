import { fireEvent, render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createEditStore } from '../../lib/style-edit';
import { isTrusted } from '../../lib/trust';
import type { TypographyInfo } from '../../lib/types';
import { TypographySection, type TypographyEdit } from './TypographySection';

vi.mock('../../lib/trust', () => ({ isTrusted: vi.fn(() => true) }));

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
  contrast: { ratio: 8.59, aa: true, aaa: true, largeText: false, approximate: false, gradient: false },
};

const makeEdit = (over: Partial<Omit<TypographyEdit, 'element'>> = {}): TypographyEdit & { element: HTMLElement } => {
  const element = document.createElement('p');
  document.body.appendChild(element);
  return {
    element,
    edits: createEditStore(),
    locked: false,
    scope: 'this',
    matchCount: 3,
    targets: () => [element],
    onScope: () => {},
    onOpenFont: () => {},
    ...over,
  };
};

describe('TypographySection (read-only)', () => {
  it('shows font box, fallback warning, values and contrast', () => {
    render(<TypographySection typography={info} rootFontSize={16} />);
    expect(screen.getByText('sans-serif')).toBeTruthy();
    expect(screen.getByText(/Fallback/)).toBeTruthy();
    expect((screen.getByLabelText('Size') as HTMLInputElement).value).toBe('16');
    expect(screen.getByText('1rem')).toBeTruthy();
    expect((screen.getByLabelText('Line height') as HTMLInputElement).value).toBe('normal');
    expect((screen.getByLabelText('Letter spacing') as HTMLInputElement).value).toBe('0.5');
    expect((screen.getByLabelText('Weight') as HTMLSelectElement).value).toBe('700');
    expect(screen.getByText('8.59:1')).toBeTruthy();
    expect(screen.getByText('AA pass')).toBeTruthy();
    expect(screen.getByText('AAA pass')).toBeTruthy();
    expect(screen.getByText('uppercase')).toBeTruthy();
    expect(screen.queryByText('var(--ink)')).toBeNull(); // text colour lives in Colors now
    expect((screen.getByLabelText('Size') as HTMLInputElement).disabled).toBe(true);
    expect(screen.queryByRole('group', { name: 'Apply typography to' })).toBeNull();
  });

  it('says the contrast is the lowest across a gradient background', () => {
    const contrast = { ...info.contrast, approximate: true, gradient: true };
    render(<TypographySection typography={{ ...info, contrast }} rootFontSize={16} />);
    expect(screen.getByText('(lowest point of gradient)')).toBeTruthy();
    expect(screen.queryByText(/image behind/)).toBeNull();
  });

  it('links the font source next to the Font label, outside the Font box', () => {
    render(<TypographySection typography={info} rootFontSize={16} />);
    const link = screen.getByRole('link', { name: 'Google Fonts' });
    expect(link.getAttribute('href')).toBe('https://fonts.google.com/specimen/Inter');
    expect(link.getAttribute('rel')).toBe('noreferrer');
    expect(link.getAttribute('target')).toBe('_blank');
    expect(link.closest('button')).toBeNull();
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

describe('TypographySection editing', () => {
  beforeEach(() => vi.mocked(isTrusted).mockReturnValue(true));

  it('ignores untrusted clicks and changes', () => {
    vi.mocked(isTrusted).mockReturnValue(false);
    const onScope = vi.fn();
    const onOpenFont = vi.fn();
    const edit = makeEdit({ onScope, onOpenFont });
    render(<TypographySection typography={info} rootFontSize={16} edit={edit} />);
    fireEvent.click(screen.getByRole('button', { name: /Same style/ }));
    fireEvent.click(screen.getByLabelText('Edit font'));
    fireEvent.change(screen.getByLabelText('Weight'), { target: { value: '300' } });
    expect(onScope).not.toHaveBeenCalled();
    expect(onOpenFont).not.toHaveBeenCalled();
    expect(edit.element.style.getPropertyValue('font-weight')).toBe('');
  });

  it('typing a size writes font-size to every target', () => {
    const other = document.createElement('p');
    const edit = makeEdit();
    edit.targets = () => [edit.element, other];
    render(<TypographySection typography={info} rootFontSize={16} edit={edit} />);
    const size = screen.getByLabelText('Size');
    fireEvent.change(size, { target: { value: '20' } });
    fireEvent.keyDown(size, { key: 'Enter' });
    expect(edit.element.style.getPropertyValue('font-size')).toBe('20px');
    expect(other.style.getPropertyValue('font-size')).toBe('20px');
  });

  it('arrow keys nudge line height and letter spacing', () => {
    const edit = makeEdit();
    render(<TypographySection typography={{ ...info, lineHeight: 24 }} rootFontSize={16} edit={edit} />);
    fireEvent.keyDown(screen.getByLabelText('Line height'), { key: 'ArrowUp' });
    expect(edit.element.style.getPropertyValue('line-height')).toBe('25px');
    fireEvent.keyDown(screen.getByLabelText('Letter spacing'), { key: 'ArrowDown' });
    expect(edit.element.style.getPropertyValue('letter-spacing')).toBe('0.4px');
  });

  it('weight list writes font-weight and lists an off-list weight', () => {
    const edit = makeEdit();
    render(<TypographySection typography={{ ...info, fontWeight: 450 }} rootFontSize={16} edit={edit} />);
    const weight = screen.getByLabelText('Weight') as HTMLSelectElement;
    expect(weight.value).toBe('450');
    expect(screen.getByRole('option', { name: '600 Semi Bold' })).toBeTruthy();
    fireEvent.change(weight, { target: { value: '600' } });
    expect(edit.element.style.getPropertyValue('font-weight')).toBe('600');
  });

  it('Font box opens the font drawer', () => {
    const onOpenFont = vi.fn();
    render(<TypographySection typography={info} rootFontSize={16} edit={makeEdit({ onOpenFont })} />);
    fireEvent.click(screen.getByLabelText('Edit font'));
    expect(onOpenFont).toHaveBeenCalled();
  });

  it('scope switch shows the count and reports changes', () => {
    const onScope = vi.fn();
    render(<TypographySection typography={info} rootFontSize={16} edit={makeEdit({ onScope, matchCount: 12 })} />);
    expect(screen.getByRole('button', { name: 'This element' }).getAttribute('aria-pressed')).toBe('true');
    fireEvent.click(screen.getByRole('button', { name: 'Same style · 12' }));
    expect(onScope).toHaveBeenCalledWith('same');
  });

  it('marks edited boxes and locks everything in Before', () => {
    const edit = makeEdit();
    edit.edits.apply(edit.element, 'font-size', '20px');
    const { rerender } = render(<TypographySection typography={info} rootFontSize={16} edit={edit} />);
    expect(screen.getByLabelText('Size').getAttribute('data-edited')).toBe('true');
    rerender(<TypographySection typography={info} rootFontSize={16} edit={{ ...edit, locked: true }} />);
    expect((screen.getByLabelText('Size') as HTMLInputElement).disabled).toBe(true);
    expect((screen.getByLabelText('Weight') as HTMLSelectElement).disabled).toBe(true);
    expect((screen.getByLabelText('Edit font') as HTMLButtonElement).disabled).toBe(true);
    expect((screen.getByRole('button', { name: 'This element' }) as HTMLButtonElement).disabled).toBe(true);
    expect(screen.queryByText('✎')).toBeNull();
  });
});
