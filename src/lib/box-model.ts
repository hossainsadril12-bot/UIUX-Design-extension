import type { BoxModel, BoxRects, Corners, Edges, LayoutInfo, RectLike, StyleLike } from './types';

const px = (style: StyleLike, property: string): number => {
  const value = parseFloat(style.getPropertyValue(property));
  return Number.isFinite(value) ? value : 0;
};

const edges = (style: StyleLike, prefix: string, suffix = ''): Edges => ({
  top: px(style, `${prefix}-top${suffix}`),
  right: px(style, `${prefix}-right${suffix}`),
  bottom: px(style, `${prefix}-bottom${suffix}`),
  left: px(style, `${prefix}-left${suffix}`),
});

/** A corner radius in px. An elliptical pair uses its first value; a % resolves against the width. */
const corner = (style: StyleLike, property: string, width: number): number => {
  const first = style.getPropertyValue(property).trim().split(/\s+/)[0] ?? '';
  const value = parseFloat(first);
  if (!Number.isFinite(value)) return 0;
  return first.endsWith('%') ? (value / 100) * width : value;
};

const corners = (style: StyleLike, width: number): Corners => ({
  topLeft: corner(style, 'border-top-left-radius', width),
  topRight: corner(style, 'border-top-right-radius', width),
  bottomRight: corner(style, 'border-bottom-right-radius', width),
  bottomLeft: corner(style, 'border-bottom-left-radius', width),
});

export function getBoxModel(style: StyleLike, rect: RectLike): BoxModel {
  return {
    width: rect.width,
    height: rect.height,
    margin: edges(style, 'margin'),
    border: edges(style, 'border', '-width'),
    padding: edges(style, 'padding'),
    radius: corners(style, rect.width),
  };
}

/** sign 1 grows the rect by the edges, -1 shrinks it. */
function adjust(rect: RectLike, e: Edges, sign: 1 | -1): RectLike {
  return {
    top: rect.top - sign * e.top,
    left: rect.left - sign * e.left,
    width: Math.max(0, rect.width + sign * (e.left + e.right)),
    height: Math.max(0, rect.height + sign * (e.top + e.bottom)),
  };
}

export function getBoxRects(rect: RectLike, box: BoxModel): BoxRects {
  const border: RectLike = { top: rect.top, left: rect.left, width: rect.width, height: rect.height };
  const padding = adjust(border, box.border, -1);
  return {
    margin: adjust(border, box.margin, 1),
    border,
    padding,
    content: adjust(padding, box.padding, -1),
  };
}

export function getLayoutInfo(style: StyleLike): LayoutInfo {
  const display = style.getPropertyValue('display') || 'inline';
  const kind = display === 'flex' || display === 'inline-flex'
    ? 'flex'
    : display === 'grid' || display === 'inline-grid'
      ? 'grid'
      : 'other';
  const direction = style.getPropertyValue('flex-direction');
  const label =
    kind === 'flex' ? `flex ${direction.startsWith('column') ? 'column' : 'row'}` : kind === 'grid' ? 'grid' : display;
  return { display, kind, label, rowGap: px(style, 'row-gap'), columnGap: px(style, 'column-gap') };
}
