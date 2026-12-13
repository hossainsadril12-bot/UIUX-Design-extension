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
  | 'column-gap'
  | 'border-top-left-radius'
  | 'border-top-right-radius'
  | 'border-bottom-right-radius'
  | 'border-bottom-left-radius'
  | 'width'
  | 'height';

/** Corner radius longhands in shorthand order: top-left, top-right, bottom-right, bottom-left. */
export const RADIUS_PROPS = [
  'border-top-left-radius',
  'border-top-right-radius',
  'border-bottom-right-radius',
  'border-bottom-left-radius',
] as const;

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
  ...RADIUS_PROPS,
  'width',
  'height',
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

export interface EditSummary {
  id: number;
  property: string;
  value: string;
  count: number;
  element: Element;
  /** Where the value came from, for example 'google' for a row of the bundled Google list. */
  tag?: string;
}

export interface EditStore {
  apply(el: Element, property: string, value: string, tag?: string): void;
  applyTo(els: readonly Element[], property: string, value: string, tag?: string): void;
  /** Snapshot every edit of `property`; cancelPreview restores it exactly (entries and groups). */
  beginPreview(property: string): void;
  cancelPreview(): void;
  reset(el: Element): void;
  resetProps(el: Element, properties: readonly string[]): void;
  resetEdit(id: number): void;
  resetAll(): void;
  changes(el: Element): Record<string, string>;
  isEdited(el: Element, property?: string): boolean;
  editedCount(): number;
  list(): EditSummary[];
  setSuspended(on: boolean): void;
  isSuspended(): boolean;
  version(): number;
  subscribe(listener: () => void): () => void;
}

type Styled = Element & ElementCSSInlineStyle;

interface Entry {
  original: string;
  priority: string;
  group: number;
}

interface Group {
  property: string;
  value: string;
  tag?: string;
  members: Set<Element>;
}

interface PreviewSnapshot {
  property: string;
  entries: Map<Element, Entry>;
  groups: Map<number, Group>;
}

const hasInlineStyle = (el: Element): el is Styled =>
  'style' in el && typeof (el as Styled).style?.setProperty === 'function';

function restoreOne(el: Element, property: string, entry: Entry): void {
  if (!hasInlineStyle(el)) return;
  if (entry.original === '') el.style.removeProperty(property);
  else el.style.setProperty(property, entry.original, entry.priority);
}

function writeOne(el: Element, property: string, value: string): void {
  if (hasInlineStyle(el)) el.style.setProperty(property, value, 'important');
}

export function createEditStore(): EditStore {
  const edits = new Map<Element, Map<string, Entry>>();
  const groups = new Map<number, Group>();
  const listeners = new Set<() => void>();
  let version = 0;
  let nextGroup = 0;
  let suspended = false;
  let preview: PreviewSnapshot | null = null;

  const emit = () => {
    version += 1;
    for (const listener of listeners) listener();
  };

  const leaveGroup = (el: Element, id: number) => {
    const group = groups.get(id);
    if (!group) return;
    group.members.delete(el);
    if (group.members.size === 0) groups.delete(id);
  };

  // A reset during a hover preview also removes the element from the snapshot, so
  // cancelPreview cannot bring the reset edit back.
  const forgetInPreview = (el: Element, property: string) => {
    if (!preview || preview.property !== property) return;
    const saved = preview.entries.get(el);
    if (!saved) return;
    preview.entries.delete(el);
    const group = preview.groups.get(saved.group);
    group?.members.delete(el);
    if (group && group.members.size === 0) preview.groups.delete(saved.group);
  };

  const dropGroup = (id: number): boolean => {
    const group = groups.get(id);
    if (!group) return false;
    for (const el of [...group.members]) {
      forgetInPreview(el, group.property);
      const props = edits.get(el);
      const entry = props?.get(group.property);
      if (props && entry) {
        if (!suspended) restoreOne(el, group.property, entry);
        props.delete(group.property);
        if (props.size === 0) edits.delete(el);
      }
    }
    groups.delete(id);
    return true;
  };

  const groupsOf = (el: Element, properties?: readonly string[]): number[] => {
    const ids: number[] = [];
    for (const [property, entry] of edits.get(el) ?? []) {
      if (!properties || properties.includes(property)) ids.push(entry.group);
    }
    return ids;
  };

  const dropAll = (ids: number[]) => {
    let changed = false;
    for (const id of ids) changed = dropGroup(id) || changed;
    if (changed) emit();
  };

  const applyTo = (els: readonly Element[], property: string, value: string, tag?: string) => {
    if (suspended) return;
    const targets = [...new Set(els)].filter(hasInlineStyle);
    if (targets.length === 0) return;

    const current = new Set(targets.map((el) => edits.get(el)?.get(property)?.group));
    const [onlyId] = current;
    const reuse =
      current.size === 1 && onlyId !== undefined ? groups.get(onlyId) : undefined;

    if (reuse && reuse.members.size === targets.length) {
      reuse.value = value;
      reuse.tag = tag;
    } else {
      const id = ++nextGroup;
      const group: Group = { property, value, tag, members: new Set() };
      groups.set(id, group);
      for (const el of targets) {
        let props = edits.get(el);
        if (!props) {
          props = new Map();
          edits.set(el, props);
        }
        const entry = props.get(property);
        if (entry) {
          leaveGroup(el, entry.group);
          entry.group = id;
        } else {
          props.set(property, {
            original: el.style.getPropertyValue(property),
            priority: el.style.getPropertyPriority(property),
            group: id,
          });
        }
        group.members.add(el);
      }
    }
    for (const el of targets) writeOne(el, property, value);
    emit();
  };

  const beginPreview = (property: string) => {
    if (preview) return;
    const entries = new Map<Element, Entry>();
    for (const [el, props] of edits) {
      const entry = props.get(property);
      if (entry) entries.set(el, { ...entry });
    }
    const saved = new Map<number, Group>();
    for (const [id, g] of groups) {
      if (g.property === property) saved.set(id, { ...g, members: new Set(g.members) });
    }
    preview = { property, entries, groups: saved };
  };

  const cancelPreview = () => {
    const snap = preview;
    preview = null;
    if (!snap) return;
    const { property } = snap;
    for (const [el, props] of [...edits]) {
      const entry = props.get(property);
      if (!entry || snap.entries.has(el)) continue;
      if (!suspended) restoreOne(el, property, entry);
      props.delete(property);
      if (props.size === 0) edits.delete(el);
    }
    for (const [id, g] of [...groups]) if (g.property === property) groups.delete(id);
    for (const [id, g] of snap.groups) groups.set(id, g);
    for (const [el, entry] of snap.entries) {
      let props = edits.get(el);
      if (!props) {
        props = new Map();
        edits.set(el, props);
      }
      props.set(property, entry);
      const group = groups.get(entry.group);
      if (group && !suspended) writeOne(el, property, group.value);
    }
    emit();
  };

  return {
    apply: (el, property, value, tag) => applyTo([el], property, value, tag),
    applyTo,
    beginPreview,
    cancelPreview,
    reset: (el) => dropAll(groupsOf(el)),
    resetProps: (el, properties) => dropAll(groupsOf(el, properties)),
    resetEdit: (id) => dropAll([id]),
    resetAll: () => dropAll([...groups.keys()]),
    changes(el) {
      const out: Record<string, string> = {};
      for (const [property, entry] of edits.get(el) ?? []) {
        const group = groups.get(entry.group);
        if (group) out[property] = group.value;
      }
      return out;
    },
    isEdited(el, property) {
      const props = edits.get(el);
      if (!props) return false;
      return property === undefined ? props.size > 0 : props.has(property);
    },
    editedCount: () => edits.size,
    list: () =>
      [...groups.entries()]
        .sort(([a], [b]) => a - b)
        .flatMap(([id, g]) => {
          const [element] = g.members;
          return element
            ? [{ id, property: g.property, value: g.value, count: g.members.size, element, tag: g.tag }]
            : [];
        }),
    setSuspended(on) {
      if (on === suspended) return;
      suspended = on;
      for (const [el, props] of edits) {
        for (const [property, entry] of props) {
          const group = groups.get(entry.group);
          if (on) restoreOne(el, property, entry);
          else if (group) writeOne(el, property, group.value);
        }
      }
      emit();
    },
    isSuspended: () => suspended,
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

/**
 * border-radius shorthand from the four corner longhands (top-left, top-right, bottom-right,
 * bottom-left). An elliptical corner is computed as "8px 4px"; the shorthand then needs
 * "horizontal / vertical" lists.
 */
export function radiusShorthand(corners: [string, string, string, string]): string {
  const pairs = corners.map((c) => c.trim().split(/\s+/));
  const h = pairs.map((p) => p[0] ?? '0px') as [string, string, string, string];
  const v = pairs.map((p) => p[1] ?? p[0] ?? '0px') as [string, string, string, string];
  const horizontal = collapseSides(h);
  const vertical = collapseSides(v);
  return horizontal === vertical && pairs.every((p) => p.length < 2) ? horizontal : `${horizontal} / ${vertical}`;
}

/** Shortest CSS shorthand for four edge (or corner) values in top, right, bottom, left order. */
export function collapseSides([t, r, b, l]: [string, string, string, string]): string {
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

  if (RADIUS_PROPS.some((p) => p in changes)) {
    // border-radius shorthand takes corners in the same order as edges take sides.
    lines.push(`border-radius: ${radiusShorthand(RADIUS_PROPS.map(valueOf) as [string, string, string, string])};`);
    for (const p of RADIUS_PROPS) done.add(p);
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
