import { fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('../../lib/clipboard', () => ({ copyText: vi.fn(() => Promise.resolve(true)) }));
vi.mock('../../lib/trust', () => ({ isTrusted: vi.fn(() => true) }));

import { copyText } from '../../lib/clipboard';
import { isTrusted } from '../../lib/trust';
import { createEditStore, type EditStore } from '../../lib/style-edit';
import type { BoxModel, LayoutInfo } from '../../lib/types';
import { LayoutSection } from './LayoutSection';

const box = (padding = { top: 12, right: 24, bottom: 12, left: 24 }): BoxModel => ({
  width: 176,
  height: 44,
  margin: { top: 16, right: 0, bottom: 16, left: 0 },
  border: { top: 0, right: 0, bottom: 0, left: 0 },
  padding,
  radius: { topLeft: 6, topRight: 6, bottomRight: 6, bottomLeft: 6 },
});
const flex: LayoutInfo = { display: 'flex', kind: 'flex', label: 'flex row', rowGap: 8, columnGap: 8 };
const block: LayoutInfo = { display: 'block', kind: 'other', label: 'block', rowGap: 0, columnGap: 0 };

let el: HTMLElement;
let edits: EditStore;

beforeEach(() => {
  el = document.createElement('button');
  el.setAttribute('style', 'padding: 12px 24px; margin: 16px 0; display: flex; gap: 8px');
  document.body.appendChild(el);
  edits = createEditStore();
  vi.mocked(copyText).mockClear();
});
afterEach(() => {
  document.body.innerHTML = '';
});

const renderIt = (over: Partial<Parameters<typeof LayoutSection>[0]> = {}) =>
  render(<LayoutSection element={el} box={box()} layout={flex} rootFontSize={16} gaps={[]} edits={edits} {...over} />);

describe('LayoutSection', () => {
  it('shows W and H with the rendered size', () => {
    renderIt();
    expect((screen.getByLabelText('width') as HTMLInputElement).value).toBe('176');
    expect((screen.getByLabelText('height') as HTMLInputElement).value).toBe('44');
  });

  it('a content-box element gets width minus padding and border, so it renders at the typed size', () => {
    el.style.border = '2px solid red';
    renderIt({ box: { ...box(), border: { top: 2, right: 2, bottom: 2, left: 2 } } });
    const w = screen.getByLabelText('width');
    fireEvent.change(w, { target: { value: '200' } });
    fireEvent.keyDown(w, { key: 'Enter' });
    // 200 - 24 - 24 padding - 2 - 2 border
    expect(el.style.getPropertyValue('width')).toBe('148px');
    expect(el.style.getPropertyPriority('width')).toBe('important');
  });

  it('a border-box element gets the typed size as is', () => {
    el.style.boxSizing = 'border-box';
    renderIt();
    const h = screen.getByLabelText('height');
    fireEvent.change(h, { target: { value: '60' } });
    fireEvent.keyDown(h, { key: 'Enter' });
    expect(el.style.getPropertyValue('height')).toBe('60px');
  });

  it('keeps W and H enabled for images, which are inline but honour width and height', () => {
    el = document.createElement('img');
    document.body.appendChild(el);
    renderIt({ layout: { ...block, display: 'inline', label: 'inline' } });
    expect((screen.getByLabelText('width') as HTMLInputElement).disabled).toBe(false);
  });

  it('keeps W and H enabled for buttons and SVG shapes', () => {
    for (const node of [document.createElement('button'), document.createElementNS('http://www.w3.org/2000/svg', 'rect')]) {
      el = node as unknown as HTMLElement;
      document.body.appendChild(el);
      const { unmount } = renderIt({ layout: { ...block, display: 'inline', label: 'inline' } });
      expect((screen.getByLabelText('width') as HTMLInputElement).disabled).toBe(false);
      unmount();
    }
    el = document.createElementNS('http://www.w3.org/2000/svg', 'path') as unknown as HTMLElement;
    document.body.appendChild(el);
    renderIt({ layout: { ...block, display: 'inline', label: 'inline' } });
    expect((screen.getByLabelText('width') as HTMLInputElement).disabled).toBe(true);
  });

  it('disables W and H for inline elements, which ignore them', () => {
    el = document.createElement('span');
    document.body.appendChild(el);
    renderIt({ layout: { ...block, display: 'inline', label: 'inline' } });
    expect((screen.getByLabelText('width') as HTMLInputElement).disabled).toBe(true);
    expect((screen.getByLabelText('height') as HTMLInputElement).disabled).toBe(true);
  });

  it('shows four corner radius fields, and editing one writes that corner only', () => {
    renderIt();
    for (const c of ['top left', 'top right', 'bottom right', 'bottom left']) {
      expect((screen.getByLabelText(`radius ${c}`) as HTMLInputElement).value).toBe('6');
    }
    const tl = screen.getByLabelText('radius top left');
    fireEvent.change(tl, { target: { value: '20' } });
    fireEvent.keyDown(tl, { key: 'Enter' });
    expect(el.style.getPropertyValue('border-top-left-radius')).toBe('20px');
    expect(edits.changes(el)).toEqual({ 'border-top-left-radius': '20px' });
  });

  it('Reset in the Layout section also resets radius edits', () => {
    const { rerender } = renderIt();
    const br = screen.getByLabelText('radius bottom right');
    fireEvent.keyDown(br, { key: 'ArrowUp' });
    expect(edits.isEdited(el, 'border-bottom-right-radius')).toBe(true);
    // The app re-renders on every edit; do the same here so Reset sees it.
    rerender(<LayoutSection element={el} box={box()} layout={flex} rootFontSize={16} gaps={[]} edits={edits} />);
    fireEvent.click(screen.getByText('Reset'));
    expect(edits.isEdited(el)).toBe(false);
  });

  it('shows size and layout label, two padding fields and four margin fields', () => {
    renderIt();
    expect(screen.getByText('176 × 44 · flex row')).toBeTruthy();
    expect((screen.getByLabelText('padding horizontal') as HTMLInputElement).value).toBe('24');
    expect((screen.getByLabelText('padding vertical') as HTMLInputElement).value).toBe('12');
    expect(screen.queryByLabelText('padding top')).toBeNull();
    expect((screen.getByLabelText('margin top') as HTMLInputElement).value).toBe('16');
    expect(screen.getByLabelText('margin left')).toBeTruthy();
  });

  it('editing horizontal padding writes both sides as !important and marks the section edited', () => {
    renderIt();
    const h = screen.getByLabelText('padding horizontal');
    fireEvent.change(h, { target: { value: '32' } });
    fireEvent.keyDown(h, { key: 'Enter' });
    expect(el.style.getPropertyValue('padding-left')).toBe('32px');
    expect(el.style.getPropertyValue('padding-right')).toBe('32px');
    expect(el.style.getPropertyPriority('padding-left')).toBe('important');
    expect(edits.changes(el)).toEqual({ 'padding-left': '32px', 'padding-right': '32px' });
  });

  it('opens four padding fields when sides differ or the toggle is pressed', () => {
    const { unmount } = renderIt({ box: box({ top: 1, right: 2, bottom: 3, left: 4 }) });
    expect(screen.getByLabelText('padding top')).toBeTruthy();
    unmount();
    renderIt();
    fireEvent.click(screen.getByLabelText('Edit each side'));
    expect(screen.getByLabelText('padding top')).toBeTruthy();
    expect(screen.getByLabelText('Edit each side').getAttribute('aria-pressed')).toBe('true');
  });

  it('disables the each-side toggle while sides differ', () => {
    renderIt({ box: box({ top: 1, right: 2, bottom: 3, left: 4 }) });
    const toggle = screen.getByLabelText('Edit each side') as HTMLButtonElement;
    expect(toggle.disabled).toBe(true);
    expect(toggle.title).toBe('Sides differ');
    expect(toggle.getAttribute('aria-pressed')).toBe('true');
    expect(screen.getByLabelText('padding top')).toBeTruthy();
  });

  it('shows gap fields only for flex and grid', () => {
    const { unmount } = renderIt();
    expect(screen.getByLabelText('column gap')).toBeTruthy();
    expect(screen.getByLabelText('row gap')).toBeTruthy();
    unmount();
    renderIt({ layout: block });
    expect(screen.queryByLabelText('row gap')).toBeNull();
  });

  it('lists sibling gaps in ↑ ↓ → ← order, "none" for a missing side, and copies on click', async () => {
    const sib = document.createElement('h2');
    renderIt({
      gaps: [
        { side: 'top', element: sib, label: 'h2.title', gap: 24, segment: { axis: 'y', x1: 0, y1: 0, x2: 0, y2: 24, length: 24 } },
      ],
    });
    const card = screen.getByTitle('1.5rem · click to copy');
    expect(card.textContent).toContain('↑ h2.title');
    expect(card.textContent).toContain('24px');
    expect(screen.getByText('↓ none')).toBeTruthy();
    expect(screen.getByText('→ none')).toBeTruthy();
    expect(screen.getByText('← none')).toBeTruthy();
    vi.mocked(isTrusted).mockReturnValueOnce(false);
    fireEvent.click(card);
    expect(copyText).not.toHaveBeenCalled();
    fireEvent.click(card);
    expect(copyText).toHaveBeenCalledWith('24px');
  });

  it('disables W and H for display: contents, which has no box', () => {
    renderIt({ layout: { ...block, display: 'contents', label: 'contents' } });
    expect((screen.getByLabelText('width') as HTMLInputElement).disabled).toBe(true);
  });

  it('Reset clears spacing only and shows the CSS preview', () => {
    edits.apply(el, 'padding-left', '32px');
    edits.apply(el, 'padding-right', '32px');
    edits.apply(el, 'font-size', '20px');
    renderIt();
    expect(screen.getByText('edited')).toBeTruthy();
    expect(screen.getByText('padding: 12px 32px;')).toBeTruthy();
    fireEvent.click(screen.getByText('Reset'));
    expect(el.style.getPropertyValue('padding-left')).toBe('24px');
    expect(edits.changes(el)).toEqual({ 'font-size': '20px' });
  });

  it('disables Reset with no spacing edits and fields when disabled', () => {
    edits.apply(el, 'font-size', '20px');
    render(<LayoutSection element={el} box={box()} layout={flex} rootFontSize={16} gaps={[]} edits={edits} disabled />);
    expect((screen.getByText('Reset') as HTMLButtonElement).disabled).toBe(true);
    expect((screen.getByLabelText('margin top') as HTMLInputElement).disabled).toBe(true);
    expect(screen.queryByText('Reset all')).toBeNull();
    expect(screen.queryByText('Copy CSS')).toBeNull();
  });
});
