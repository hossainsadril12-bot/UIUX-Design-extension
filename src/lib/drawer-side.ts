export function drawerSide(panelLeft: number, panelWidth: number, viewportWidth: number): 'left' | 'right' {
  const right = viewportWidth - (panelLeft + panelWidth);
  return right >= panelLeft ? 'right' : 'left';
}

const MARGIN = 8;

/**
 * Viewport x for the drawer: beside the panel on the roomier side when it fits there, else on
 * the other side when that fits; when neither fits it is clamped inside the viewport and may
 * overlap the panel.
 */
export function drawerLeft(
  panelLeft: number,
  panelWidth: number,
  drawerWidth: number,
  gap: number,
  viewportWidth: number,
): number {
  const right = panelLeft + panelWidth + gap;
  const left = panelLeft - drawerWidth - gap;
  const fitsRight = right + drawerWidth <= viewportWidth - MARGIN;
  const fitsLeft = left >= MARGIN;
  const preferRight = drawerSide(panelLeft, panelWidth, viewportWidth) === 'right';
  if (preferRight ? fitsRight : fitsLeft) return preferRight ? right : left;
  if (fitsRight) return right;
  if (fitsLeft) return left;
  const wanted = preferRight ? right : left;
  return Math.max(MARGIN, Math.min(wanted, viewportWidth - drawerWidth - MARGIN));
}
