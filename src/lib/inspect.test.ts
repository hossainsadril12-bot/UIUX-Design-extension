import { beforeEach, describe, expect, it } from 'vitest';
import { inspectElement, type InspectDeps } from './inspect';

const deps = (): InspectDeps => ({
  getStyle: (el) => window.getComputedStyle(el),
  rules: [],
  fontInputs: { stylesheetHrefs: [], fontFaces: [], webFontFamilies: [] },
  isFontAvailable: () => false,
  rootFontSize: 16,
});

beforeEach(() => {
  document.body.innerHTML = `
    <div id="card" style="background-color: rgb(0, 0, 255);">
      <p id="text" style="color: rgb(255, 255, 255); font-family: Inter, sans-serif; font-size: 16px; font-weight: 700; padding: 8px; border: 2px solid rgb(255, 0, 0);">Hello</p>
    </div>`;
});

describe('inspectElement', () => {
  it('reads box, colors and typography for a text element', () => {
    const data = inspectElement(document.getElementById('text')!, deps());

    expect(data.tag).toBe('p');
    expect(data.label).toBe('p#text');
    expect(data.crumbs.map((c) => c.label)).toEqual(['body', 'div#card', 'p#text']);
    expect(data.box.padding.top).toBe(8);
    expect(data.box.border.left).toBe(2);
    expect(data.rootFontSize).toBe(16);

    const roles = data.colors.map((c) => `${c.role}:${c.formats.hex}`);
    expect(roles).toContain('text:#ffffff');
    expect(roles).toContain('border:#ff0000');
    expect(roles.filter((r) => r.startsWith('border:'))).toHaveLength(1);
    expect(roles.some((r) => r.startsWith('background:'))).toBe(false);

    expect(data.typography).not.toBeNull();
    const t = data.typography!;
    expect(t.declaredFamilies).toEqual(['Inter', 'sans-serif']);
    expect(t.renderedFamily).toBe('sans-serif');
    expect(t.isFallback).toBe(true);
    expect(t.fontSize).toBe(16);
    expect(t.fontWeight).toBe(700);
    expect(t.color.hex).toBe('#ffffff');
    expect(t.source).toEqual({ kind: 'system', url: null });
    expect(t.contrast.ratio).toBe(8.59);
    expect(t.contrast.aa).toBe(true);
    expect(t.contrast.approximate).toBe(false);
  });

  it('has no typography and no text color for an element without direct text', () => {
    const data = inspectElement(document.getElementById('card')!, deps());
    expect(data.typography).toBeNull();
    expect(data.colors.map((c) => `${c.role}:${c.formats.hex}`)).toEqual(['background:#0000ff']);
  });
});
