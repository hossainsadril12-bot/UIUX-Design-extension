import { beforeEach, describe, expect, it } from 'vitest';
import { contrastRatio } from './contrast';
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

const WHITE = { r: 255, g: 255, b: 255, a: 1 };

describe('contrast on a gradient background', () => {
  it('measures text against the gradient stops and reports the worst one', () => {
    document.body.innerHTML = `
      <section id="hero" style="background-color: rgb(255, 255, 255); background-image: linear-gradient(135deg, rgb(79, 70, 229), rgb(147, 51, 234));">
        <h1 id="title" style="color: rgb(255, 255, 255); font-size: 16px;">Hi</h1>
      </section>`;
    const t = inspectElement(document.getElementById('title')!, deps()).typography!;
    const worst = Math.min(
      contrastRatio(WHITE, { r: 79, g: 70, b: 229, a: 1 }),
      contrastRatio(WHITE, { r: 147, g: 51, b: 234, a: 1 }),
    );
    expect(t.contrast.ratio).toBe(Math.round(worst * 100) / 100);
    expect(t.contrast.ratio).toBeGreaterThan(4.5);
    expect(t.contrast.gradient).toBe(true);
    expect(t.contrast.approximate).toBe(true);
  });

  it('blends see-through gradient stops with the background below them', () => {
    document.body.innerHTML = `
      <div style="background-color: rgb(0, 0, 0);">
        <p id="text" style="color: rgb(255, 255, 255); background-image: linear-gradient(rgba(255, 255, 255, 0), rgba(255, 255, 255, 0.5));">Hi</p>
      </div>`;
    const t = inspectElement(document.getElementById('text')!, deps()).typography!;
    // Worst stop: 50% white over black = rgb(128, 128, 128).
    expect(t.contrast.ratio).toBe(Math.round(contrastRatio(WHITE, { r: 128, g: 128, b: 128, a: 1 }) * 100) / 100);
    expect(t.contrast.gradient).toBe(true);
  });

  it('reports 1:1 when the text colour lies inside the gradient', () => {
    document.body.innerHTML = `
      <div style="background-image: linear-gradient(rgb(255, 255, 255), rgb(0, 0, 0));">
        <p id="text" style="color: rgb(118, 118, 118);">Hi</p>
      </div>`;
    const t = inspectElement(document.getElementById('text')!, deps()).typography!;
    expect(t.contrast.ratio).toBe(1);
    expect(t.contrast.aa).toBe(false);
    expect(t.contrast.gradient).toBe(true);
  });

  it('finds a dip between two stops (dark text on red to blue)', () => {
    document.body.innerHTML = `
      <div style="background-image: linear-gradient(rgb(255, 0, 0), rgb(0, 0, 255));">
        <p id="text" style="color: rgb(0, 0, 0);">Hi</p>
      </div>`;
    const t = inspectElement(document.getElementById('text')!, deps()).typography!;
    const stopsOnly = contrastRatio({ r: 0, g: 0, b: 0, a: 1 }, { r: 0, g: 0, b: 255, a: 1 });
    expect(t.contrast.ratio).toBeLessThan(stopsOnly - 0.3);
  });

  it('puts a see-through nearer background above the gradient and the gradient element colour below it', () => {
    document.body.innerHTML = `
      <section style="background-color: rgb(0, 0, 0); background-image: linear-gradient(rgba(255, 255, 255, 0.5), rgba(255, 255, 255, 0.5));">
        <div style="background-color: rgba(0, 0, 0, 0.5);">
          <p id="text" style="color: rgb(255, 255, 255);">Hi</p>
        </div>
      </section>`;
    const t = inspectElement(document.getElementById('text')!, deps()).typography!;
    // Black, then 50% white (128), then 50% black on top: 64.
    expect(t.contrast.ratio).toBe(Math.round(contrastRatio(WHITE, { r: 64, g: 64, b: 64, a: 1 }) * 100) / 100);
  });

  it('keeps the image note when a photo sits under a gradient overlay', () => {
    document.body.innerHTML = `
      <div style="background-image: linear-gradient(rgba(0, 0, 0, 0.6), rgba(0, 0, 0, 0.6)), url(hero.jpg);">
        <p id="text" style="color: rgb(255, 255, 255);">Hi</p>
      </div>`;
    const t = inspectElement(document.getElementById('text')!, deps()).typography!;
    expect(t.contrast.approximate).toBe(true);
    expect(t.contrast.gradient).toBe(false);
  });

  it('uses the top gradient layer over the one below it', () => {
    document.body.innerHTML = `
      <div style="background-image: linear-gradient(rgba(0, 0, 0, 0.5), rgba(0, 0, 0, 0.5)), linear-gradient(rgb(0, 0, 255), rgb(0, 0, 255));">
        <p id="text" style="color: rgb(0, 0, 0);">Hi</p>
      </div>`;
    const t = inspectElement(document.getElementById('text')!, deps()).typography!;
    // Half black over blue: rgb(0, 0, 128).
    expect(t.contrast.ratio).toBe(Math.round(contrastRatio({ r: 0, g: 0, b: 0, a: 1 }, { r: 0, g: 0, b: 128, a: 1 }) * 100) / 100);
  });

  it('keeps an image background as approximate, not gradient', () => {
    document.body.innerHTML = `
      <div style="background-color: rgb(0, 0, 0); background-image: url(photo.png);">
        <p id="text" style="color: rgb(255, 255, 255);">Hi</p>
      </div>`;
    const t = inspectElement(document.getElementById('text')!, deps()).typography!;
    expect(t.contrast.ratio).toBe(21);
    expect(t.contrast.approximate).toBe(true);
    expect(t.contrast.gradient).toBe(false);
  });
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

  it('has no typography for an element without direct text, but a text color for descendant text (M8)', () => {
    const card = document.getElementById('card')!;
    card.style.color = 'rgb(0, 128, 0)';
    const data = inspectElement(card, deps());
    expect(data.typography).toBeNull();
    expect(data.colors.map((c) => `${c.role}:${c.formats.hex}`)).toEqual(['text:#008000', 'background:#0000ff']);
  });

  it('offers a text color on a link whose text sits in a span (M8)', () => {
    document.body.innerHTML = '<a id="link" href="#" style="color: rgb(255, 0, 0);"><span>Go</span></a>';
    const data = inspectElement(document.getElementById('link')!, deps());
    expect(data.colors.map((c) => `${c.role}:${c.formats.hex}`)).toContain('text:#ff0000');
  });

  it('has no text color when no visible text exists below the element', () => {
    document.body.innerHTML =
      '<div id="empty" style="background-color: rgb(0, 0, 255);"><span> </span><script>var x = 1;</script></div>';
    const data = inspectElement(document.getElementById('empty')!, deps());
    expect(data.colors.map((c) => c.role)).toEqual(['background']);
  });
});
