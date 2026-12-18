import type { ScanEntry } from './types';

export interface ScaleChip {
  value: string;
  count: number;
  elements: Element[];
}

export function buildScale(entries: readonly ScanEntry[], kind: 'spacing' | 'radius'): ScaleChip[] {
  const chips = new Map<string, { count: number; elements: Set<Element> }>();
  for (const { element, values } of entries) {
    const list = kind === 'spacing' ? values.spacing.map((n) => `${n}px`) : values.radius;
    for (const value of list) {
      let chip = chips.get(value);
      if (!chip) {
        chip = { count: 0, elements: new Set() };
        chips.set(value, chip);
      }
      chip.count += 1;
      chip.elements.add(element);
    }
  }
  const isPercent = (v: string) => v.endsWith('%');
  return [...chips.entries()]
    .map(([value, c]) => ({ value, count: c.count, elements: [...c.elements] }))
    .sort((a, b) => Number(isPercent(a.value)) - Number(isPercent(b.value)) || parseFloat(a.value) - parseFloat(b.value));
}
