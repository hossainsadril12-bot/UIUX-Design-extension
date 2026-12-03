export function capturePoint(
  clientX: number,
  clientY: number,
  imageWidth: number,
  viewportWidth: number,
): { x: number; y: number } {
  const scale = viewportWidth > 0 ? imageWidth / viewportWidth : 1;
  return { x: Math.floor(clientX * scale), y: Math.floor(clientY * scale) };
}
