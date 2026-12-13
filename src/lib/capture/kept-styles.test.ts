import { describe, expect, it } from 'vitest';
import { fakeStyle } from '../test-utils';
import { keptStyles, pruneUndrawn, snapshotStyle } from './kept-styles';
import { CAPTURE_PROPERTIES, DEFAULT_PROPERTIES, SVG_PAINT_PROPERTIES } from './properties';

describe('keptStyles', () => {
  it('keeps only values that differ from the default, in property-list order', () => {
    const style = fakeStyle({ color: 'rgb(26, 26, 26)', display: 'flex', 'padding-top': '12px', 'margin-top': '0px' });
    const defaults = fakeStyle({ display: 'block', color: 'rgb(0, 0, 0)', 'padding-top': '0px', 'margin-top': '0px' });
    const kept = keptStyles(style, defaults);
    expect(kept).toEqual({ display: 'flex', 'padding-top': '12px', color: 'rgb(26, 26, 26)' });
    expect(Object.keys(kept)).toEqual(['display', 'padding-top', 'color']);
  });

  it('skips properties the browser does not report', () => {
    expect(keptStyles(fakeStyle({}), fakeStyle({ display: 'block' }))).toEqual({});
  });

  it('accepts its own property list', () => {
    expect(keptStyles(fakeStyle({ fill: 'red', color: 'blue' }), fakeStyle({}), ['fill'])).toEqual({ fill: 'red' });
  });
});

describe('pruneUndrawn', () => {
  it('drops colours of lines that are not drawn', () => {
    const style = fakeStyle({
      'border-top-style': 'none',
      'border-left-style': 'solid',
      'outline-style': 'none',
      'text-decoration-line': 'none',
    });
    const decl = {
      'border-top-color': 'rgb(1, 2, 3)',
      'border-left-color': 'rgb(1, 2, 3)',
      'outline-color': 'red',
      'outline-offset': '2px',
      'text-decoration-color': 'red',
      'text-decoration-thickness': '2px',
    };
    expect(pruneUndrawn(decl, style)).toEqual({ 'border-left-color': 'rgb(1, 2, 3)' });
  });
});

describe('property lists', () => {
  it('have no duplicates and leave width and height to the size rule', () => {
    expect(new Set(CAPTURE_PROPERTIES).size).toBe(CAPTURE_PROPERTIES.length);
    expect(CAPTURE_PROPERTIES).not.toContain('width');
    expect(CAPTURE_PROPERTIES).not.toContain('height');
    expect(new Set(DEFAULT_PROPERTIES).size).toBe(DEFAULT_PROPERTIES.length);
    for (const p of [...CAPTURE_PROPERTIES, ...SVG_PAINT_PROPERTIES, 'width', 'height']) {
      expect(DEFAULT_PROPERTIES).toContain(p);
    }
  });
});

describe('snapshotStyle', () => {
  it('copies the values at call time', () => {
    const values: Record<string, string> = { color: 'red' };
    const snap = snapshotStyle({ getPropertyValue: (p) => values[p] ?? '' }, ['color']);
    values.color = 'blue';
    expect(snap.getPropertyValue('color')).toBe('red');
    expect(snap.getPropertyValue('display')).toBe('');
  });
});
