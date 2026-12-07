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
  return match[2]?.toLowerCase() === 'rem' ? n * rootFontSize : n;
}

export function allowsNegative(prop: SpacingProp): boolean {
  return prop.startsWith('margin-');
}

export function clampSpacing(prop: SpacingProp, px: number): number {
  const value = allowsNegative(prop) ? px : Math.max(0, px);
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
