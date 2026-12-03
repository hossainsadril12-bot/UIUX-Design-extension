import type { StyleLike } from './types';

export function fakeStyle(values: Record<string, string>): StyleLike {
  return { getPropertyValue: (property) => values[property] ?? '' };
}
