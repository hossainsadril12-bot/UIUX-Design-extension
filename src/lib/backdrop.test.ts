import { describe, expect, it } from 'vitest';
import { backdropContrast, backgroundPaints, isOpaque, splitLayers } from './backdrop';

const TEXT = { r: 10, g: 20, b: 30, a: 1 };

describe('splitLayers', () => {
  it('splits at top-level commas only', () => {
    expect(splitLayers('linear-gradient(rgb(0, 0, 0), rgba(0, 0, 0, 0.5)), url("a,b.png")')).toEqual([
      'linear-gradient(rgb(0, 0, 0), rgba(0, 0, 0, 0.5))',
      'url("a,b.png")',
    ]);
    expect(splitLayers('none')).toEqual([]);
    expect(splitLayers('url("a(.png"), linear-gradient(rgb(0, 0, 0), rgb(1, 1, 1))')).toHaveLength(2);
  });
});

describe('backgroundPaints', () => {
  it('lists image layers top first, then the background colour', () => {
    const paints = backgroundPaints('linear-gradient(rgb(255, 0, 0), rgb(0, 0, 255)), url(x.png)', 'rgb(0, 0, 0)', TEXT);
    expect(paints.map((p) => p.kind)).toEqual(['gradient', 'image', 'solid']);
  });

  it('uses the text colour for a currentcolor stop', () => {
    const [paint] = backgroundPaints('linear-gradient(currentcolor, rgb(255, 255, 255))', '', TEXT);
    expect(paint).toEqual({ kind: 'gradient', stops: [TEXT, { r: 255, g: 255, b: 255, a: 1 }], hard: [false] });
  });

  it('treats a gradient with an unreadable colour as an image, which never ends the walk', () => {
    const [paint] = backgroundPaints('linear-gradient(color(display-p3 1 0 0), rgb(0, 0, 0))', '', TEXT);
    expect(paint).toEqual({ kind: 'image' });
    expect(isOpaque(paint!)).toBe(false);
  });

  it('marks hard stops, where two stops share a position', () => {
    const [paint] = backgroundPaints('linear-gradient(90deg, rgb(255, 0, 0) 50%, rgb(255, 255, 255) 50%)', '', TEXT);
    expect(paint).toMatchObject({ kind: 'gradient', hard: [true] });
  });

  it('marks hard stops written in px and degrees, and repeating stripes', () => {
    for (const layer of [
      'linear-gradient(rgb(255, 0, 0) 20px, rgb(255, 255, 255) 20px)',
      'conic-gradient(rgb(255, 0, 0) 0deg 180deg, rgb(255, 255, 255) 180deg 360deg)',
      'repeating-linear-gradient(45deg, rgb(255, 255, 255) 0px, rgb(255, 255, 255) 10px, rgb(255, 0, 0) 10px, rgb(255, 0, 0) 20px)',
    ]) {
      const [paint] = backgroundPaints(layer, '', TEXT);
      expect(paint && paint.kind === 'gradient' && paint.hard.includes(true)).toBe(true);
    }
  });

  it('does not read a calc() position as a hard stop', () => {
    const [paint] = backgroundPaints('linear-gradient(rgb(255, 0, 0) calc(50% - 10px), rgb(255, 255, 255) 50%)', '', TEXT);
    expect(paint).toMatchObject({ kind: 'gradient', hard: [false] });
  });

  it('treats color-mix stops and non-sRGB interpolation as images', () => {
    expect(backgroundPaints('linear-gradient(color-mix(in srgb, currentcolor 30%, rgb(0, 0, 0)), rgb(0, 0, 0))', '', TEXT)).toEqual([{ kind: 'image' }]);
    expect(backgroundPaints('linear-gradient(in hsl longer hue, rgb(255, 0, 0), rgb(255, 0, 0))', '', TEXT)).toEqual([{ kind: 'image' }]);
  });

  it('treats a gradient with too many stops as an image', () => {
    const stops = Array.from({ length: 40 }, (_, i) => `rgb(${i}, 0, 0)`).join(', ');
    expect(backgroundPaints(`linear-gradient(${stops})`, '', TEXT)).toEqual([{ kind: 'image' }]);
  });
});

describe('backdropContrast', () => {
  it('does not blend across a hard stop', () => {
    // Red and white stripes: grey text between their luminances never meets a drawn colour.
    const paints = backgroundPaints('linear-gradient(90deg, rgb(255, 0, 0) 50%, rgb(255, 255, 255) 50%)', '', TEXT);
    const grey = { r: 200, g: 200, b: 200, a: 1 };
    expect(backdropContrast(grey, paints, false).ratio).toBeGreaterThan(1);
  });

  it('says approximate, not gradient, when more than one gradient takes part', () => {
    const paints = backgroundPaints(
      'linear-gradient(rgba(0, 0, 0, 0.5), rgba(0, 0, 0, 0)), linear-gradient(rgb(255, 0, 0), rgb(0, 0, 255))',
      '',
      TEXT,
    );
    const r = backdropContrast({ r: 255, g: 255, b: 255, a: 1 }, paints, false);
    expect(r.approximate).toBe(true);
    expect(r.gradient).toBe(false);
  });

  it('stays fast on a heavy pattern (10 see-through layers of 30 stops)', () => {
    const stops = Array.from({ length: 30 }, (_, i) => `rgba(${i * 8}, ${255 - i * 8}, 128, 0.5)`).join(', ');
    const layer = `linear-gradient(${stops})`;
    const paints = backgroundPaints(Array.from({ length: 10 }, () => layer).join(', '), 'rgb(255, 255, 255)', TEXT);
    const start = performance.now();
    backdropContrast(TEXT, paints, false);
    expect(performance.now() - start).toBeLessThan(250);
  });
});
