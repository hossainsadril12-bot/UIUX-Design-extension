export type ColorFormat = 'hex' | 'rgb' | 'hsl' | 'oklch';

/** Tab order in the Colors section. */
export const COLOR_FORMATS: readonly ColorFormat[] = ['hex', 'rgb', 'hsl', 'oklch'];

/** Guards values read back from storage. */
export const isColorFormat = (v: unknown): v is ColorFormat =>
  typeof v === 'string' && (COLOR_FORMATS as readonly string[]).includes(v);
