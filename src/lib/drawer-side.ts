export function drawerSide(panelLeft: number, panelWidth: number, viewportWidth: number): 'left' | 'right' {
  const right = viewportWidth - (panelLeft + panelWidth);
  return right >= panelLeft ? 'right' : 'left';
}
