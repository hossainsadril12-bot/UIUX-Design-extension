export type SpacingProp =
  | 'padding-top'
  | 'padding-right'
  | 'padding-bottom'
  | 'padding-left'
  | 'margin-top'
  | 'margin-right'
  | 'margin-bottom'
  | 'margin-left'
  | 'row-gap'
  | 'column-gap';

export const SPACING_PROPS: readonly SpacingProp[] = [
  'padding-top',
  'padding-right',
  'padding-bottom',
  'padding-left',
  'margin-top',
  'margin-right',
  'margin-bottom',
  'margin-left',
  'row-gap',
  'column-gap',
];

const LENGTH = /^\s*(-?(?:\d+\.?\d*|\.\d+))\s*(px|rem)?\s*$/i;

/** Parse "12", "12px" or "1.5rem" into CSS px. Returns null for anything else. */
export function parseLength(input: string, rootFontSize: number): number | null {
  const match = LENGTH.exec(input);
  if (!match) return null;
  const n = parseFloat(match[1] ?? '');
  if (!Number.isFinite(n)) return null;
  const px = match[2]?.toLowerCase() === 'rem' ? n * rootFontSize : n;
  return Number.isFinite(px) ? px : null;
}

export function allowsNegative(prop: SpacingProp): boolean {
  return prop.startsWith('margin-');
}

const MAX_SPACING = 100000;

export function clampSpacing(prop: SpacingProp, px: number): number {
  const finite = Number.isFinite(px) ? px : 0;
  const min = allowsNegative(prop) ? -MAX_SPACING : 0;
  const value = Math.min(MAX_SPACING, Math.max(min, finite));
  return Math.round(value * 100) / 100;
}

export function nudge(px: number, direction: 1 | -1, shift: boolean): number {
  return px + direction * (shift ? 10 : 1);
}

export interface EditStore {
  apply(el: Element, property: string, value: string): void;
  reset(el: Element): void;
  resetAll(): void;
  changes(el: Element): Record<string, string>;
  isEdited(el: Element, property?: string): boolean;
  editedCount(): number;
  version(): number;
  subscribe(listener: () => void): () => void;
}

type Styled = Element & ElementCSSInlineStyle;

interface Entry {
  original: string;
  priority: string;
  value: string;
}

const hasInlineStyle = (el: Element): el is Styled =>
  'style' in el && typeof (el as Styled).style?.setProperty === 'function';

function restore(el: Element, props: Map<string, Entry>): void {
  if (!hasInlineStyle(el)) return;
  for (const [property, entry] of props) {
    if (entry.original === '') el.style.removeProperty(property);
    else el.style.setProperty(property, entry.original, entry.priority);
  }
}

export function createEditStore(): EditStore {
  const edits = new Map<Element, Map<string, Entry>>();
  const listeners = new Set<() => void>();
  let version = 0;
  const emit = () => {
    version += 1;
    for (const listener of listeners) listener();
  };

  return {
    apply(el, property, value) {
      if (!hasInlineStyle(el)) return;
      let props = edits.get(el);
      if (!props) {
        props = new Map();
        edits.set(el, props);
      }
      const entry = props.get(property) ?? {
        original: el.style.getPropertyValue(property),
        priority: el.style.getPropertyPriority(property),
        value,
      };
      entry.value = value;
      props.set(property, entry);
      el.style.setProperty(property, value, 'important');
      emit();
    },
    reset(el) {
      const props = edits.get(el);
      if (!props) return;
      restore(el, props);
      edits.delete(el);
      emit();
    },
    resetAll() {
      if (edits.size === 0) return;
      for (const [el, props] of edits) restore(el, props);
      edits.clear();
      emit();
    },
    changes(el) {
      const out: Record<string, string> = {};
      for (const [property, entry] of edits.get(el) ?? []) out[property] = entry.value;
      return out;
    },
    isEdited(el, property) {
      const props = edits.get(el);
      if (!props) return false;
      return property === undefined ? props.size > 0 : props.has(property);
    },
    editedCount: () => edits.size,
    version: () => version,
    subscribe(listener) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
  };
}

const SIDES = ['top', 'right', 'bottom', 'left'] as const;

function collapseSides([t, r, b, l]: [string, string, string, string]): string {
  if (t === r && r === b && b === l) return t;
  if (t === b && r === l) return `${t} ${r}`;
  if (r === l) return `${t} ${r} ${b}`;
  return `${t} ${r} ${b} ${l}`;
}

export function buildCss(changes: Record<string, string>, current: (property: string) => string): string {
  const lines: string[] = [];
  const done = new Set<string>();
  const valueOf = (p: string) => changes[p] ?? current(p);

  for (const box of ['padding', 'margin']) {
    const sides = SIDES.map((s) => `${box}-${s}`);
    if (!sides.some((p) => p in changes)) continue;
    lines.push(`${box}: ${collapseSides(sides.map(valueOf) as [string, string, string, string])};`);
    for (const p of sides) done.add(p);
  }

  if ('row-gap' in changes || 'column-gap' in changes) {
    const row = valueOf('row-gap');
    const column = valueOf('column-gap');
    lines.push(row === column ? `gap: ${row};` : `gap: ${row} ${column};`);
    done.add('row-gap');
    done.add('column-gap');
  }

  for (const [property, value] of Object.entries(changes)) {
    if (!done.has(property)) lines.push(`${property}: ${value};`);
  }
  return lines.join('\n');
}
