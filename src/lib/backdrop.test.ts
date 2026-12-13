import { describe, expect, it } from 'vitest';
import { backgroundPaints, isOpaque, splitLayers } from './backdrop';

const TEXT = { r: 10, g: 20, b: 30, a: 1 };

describe('splitLayers', () => {
  it('splits at top-level commas only', () => {
    expect(splitLayers('linear-gradient(rgb(0, 0, 0), rgba(0, 0, 0, 0.5)), url("a,b.png")')).toEqual([
      'linear-gradient(rgb(0, 0, 0), rgba(0, 0, 0, 0.5))',
      'url("a,b.png")',
    ]);
    expect(splitLayers('none')).toEqual([]);
  });
});

describe('backgroundPaints', () => {
  it('lists image layers top first, then the background colour', () => {
    const paints = backgroundPaints('linear-gradient(rgb(255, 0, 0), rgb(0, 0, 255)), url(x.png)', 'rgb(0, 0, 0)', TEXT);
    expect(paints.map((p) => p.kind)).toEqual(['gradient', 'image', 'solid']);
  });

  it('uses the text colour for a currentcolor stop', () => {
    const [paint] = backgroundPaints('linear-gradient(currentcolor, rgb(255, 255, 255))', '', TEXT);
    expect(paint).toEqual({ kind: 'gradient', stops: [{ r: 255, g: 255, b: 255, a: 1 }, TEXT] });
  });

  it('treats a gradient with an unreadable colour as an image, which never ends the walk', () => {
    const [paint] = backgroundPaints('linear-gradient(color(display-p3 1 0 0), rgb(0, 0, 0))', '', TEXT);
    expect(paint).toEqual({ kind: 'image' });
    expect(isOpaque(paint!)).toBe(false);
  });
});
