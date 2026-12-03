import { describe, expect, it } from 'vitest';
import { getBoxModel, getBoxRects } from './box-model';
import { fakeStyle } from './test-utils';

const style = fakeStyle({
  'margin-top': '4px',
  'margin-right': '8px',
  'margin-bottom': '4px',
  'margin-left': '8px',
  'border-top-width': '1px',
  'border-right-width': '1px',
  'border-bottom-width': '1px',
  'border-left-width': '1px',
  'padding-top': '10px',
  'padding-right': '10px',
  'padding-bottom': '10px',
  'padding-left': '10px',
});
const rect = { top: 100, left: 50, width: 200, height: 100 };

describe('getBoxModel', () => {
  it('reads all edges', () => {
    expect(getBoxModel(style, rect)).toEqual({
      width: 200,
      height: 100,
      margin: { top: 4, right: 8, bottom: 4, left: 8 },
      border: { top: 1, right: 1, bottom: 1, left: 1 },
      padding: { top: 10, right: 10, bottom: 10, left: 10 },
    });
  });
  it('treats missing values as 0', () => {
    expect(getBoxModel(fakeStyle({}), rect).margin).toEqual({ top: 0, right: 0, bottom: 0, left: 0 });
  });
});

describe('getBoxRects', () => {
  it('derives margin, padding and content boxes from the border box', () => {
    const rects = getBoxRects(rect, getBoxModel(style, rect));
    expect(rects.border).toEqual(rect);
    expect(rects.margin).toEqual({ top: 96, left: 42, width: 216, height: 108 });
    expect(rects.padding).toEqual({ top: 101, left: 51, width: 198, height: 98 });
    expect(rects.content).toEqual({ top: 111, left: 61, width: 178, height: 78 });
  });
});
