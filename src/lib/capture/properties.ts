/** Computed properties the capture compares with browser defaults, in output order. */
export const CAPTURE_PROPERTIES: readonly string[] = [
  // Box and position
  'display', 'position', 'top', 'right', 'bottom', 'left', 'z-index', 'float', 'clear', 'box-sizing',
  'min-width', 'max-width', 'min-height', 'max-height', 'aspect-ratio',
  'margin-top', 'margin-right', 'margin-bottom', 'margin-left',
  'padding-top', 'padding-right', 'padding-bottom', 'padding-left',
  'border-top-width', 'border-right-width', 'border-bottom-width', 'border-left-width',
  'border-top-style', 'border-right-style', 'border-bottom-style', 'border-left-style',
  'border-top-color', 'border-right-color', 'border-bottom-color', 'border-left-color',
  'border-top-left-radius', 'border-top-right-radius', 'border-bottom-right-radius', 'border-bottom-left-radius',
  'outline-width', 'outline-style', 'outline-color', 'outline-offset',
  'overflow-x', 'overflow-y',
  // Flex and grid
  'flex-direction', 'flex-wrap', 'justify-content', 'align-items', 'align-content', 'justify-items',
  'align-self', 'justify-self', 'flex-grow', 'flex-shrink', 'flex-basis', 'order', 'row-gap', 'column-gap',
  'grid-template-columns', 'grid-template-rows', 'grid-template-areas', 'grid-auto-flow',
  'grid-auto-columns', 'grid-auto-rows', 'grid-column-start', 'grid-column-end', 'grid-row-start', 'grid-row-end',
  // Text
  'color', 'font-family', 'font-size', 'font-weight', 'font-style', 'font-stretch', 'font-variant',
  'line-height', 'letter-spacing', 'word-spacing', 'text-align', 'text-transform', 'text-indent',
  'text-decoration-line', 'text-decoration-style', 'text-decoration-color', 'text-decoration-thickness',
  'text-underline-offset', 'text-shadow', 'text-overflow', 'white-space', 'word-break', 'overflow-wrap',
  'vertical-align', 'list-style-type', 'list-style-position', 'list-style-image',
  // Paint
  'background-color', 'background-image', 'background-size', 'background-position', 'background-repeat',
  'background-clip', 'background-origin', 'background-attachment', 'box-shadow', 'opacity', 'transform',
  'filter', 'backdrop-filter', 'mix-blend-mode', 'visibility', 'cursor', 'object-fit', 'object-position',
  'fill', 'stroke', 'stroke-width',
  // Motion, so state changes animate the same way
  'transition-property', 'transition-duration', 'transition-timing-function', 'transition-delay',
  // Tables
  'border-collapse', 'border-spacing',
];

/** Kept only by the size rule (see styles.ts). */
export const SIZE_PROPERTIES: readonly string[] = ['width', 'height'];

/** Paint properties written onto inner SVG elements as attributes. */
export const SVG_PAINT_PROPERTIES: readonly string[] = [
  'fill', 'fill-opacity', 'fill-rule', 'stroke', 'stroke-width', 'stroke-opacity', 'stroke-linecap',
  'stroke-linejoin', 'stroke-dasharray', 'stroke-dashoffset', 'opacity', 'stop-color', 'stop-opacity',
];

/** Everything read from the default-style frame. */
export const DEFAULT_PROPERTIES: readonly string[] = Array.from(
  new Set([...CAPTURE_PROPERTIES, ...SIZE_PROPERTIES, ...SVG_PAINT_PROPERTIES]),
);
