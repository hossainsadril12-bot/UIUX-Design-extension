import { toHex } from '../color';
import type { RGBA } from '../types';
import { deltaE2000, isColorful } from './delta-e';
import type { ColorRole, ScanEntry } from './types';

export type PaletteGroup = 'accent' | 'text' | 'background' | 'border';
export const PALETTE_GROUPS: readonly PaletteGroup[] = ['accent', 'text', 'background', 'border'];

/** One exact colour (r, g, b, a) and where it is used. */
export interface ColorUsage {
  color: RGBA;
  /** toHex(color), lower case; the identity of the colour. */
  key: string;
  counts: Record<ColorRole, number>;
  elements: Record<ColorRole, Element[]>;
}

export interface PaletteVariant {
  color: RGBA;
  key: string;
  count: number;
  /** ΔE2000 to the row's lead (0 for the lead itself). */
  deltaE: number;
  elements: Element[];
}

export interface PaletteRow {
  lead: RGBA;
  key: string;
  /** Sum of the variants' counts. */
  count: number;
  varName: string | null;
  /** Lead first, then the other members in usage order. Length 1 = not merged. */
  variants: PaletteVariant[];
  /** Union of the variants' elements, deduplicated, document order kept. */
  elements: Element[];
  /** Per-role counts (Accent rows: every role that contributed; other rows: their own role). */
  roleCounts: Partial<Record<ColorRole, number>>;
}

export type Palette = Record<PaletteGroup, PaletteRow[]>;

const ROLES: readonly ColorRole[] = ['text', 'background', 'border', 'shadow'];

export function aggregateColors(entries: readonly ScanEntry[]): ColorUsage[] {
  const byKey = new Map<string, ColorUsage>();
  for (const { element, values } of entries) {
    for (const { role, color } of values.colors) {
      const key = toHex(color).toLowerCase();
      let usage = byKey.get(key);
      if (!usage) {
        usage = {
          color,
          key,
          counts: { text: 0, background: 0, border: 0, shadow: 0 },
          elements: { text: [], background: [], border: [], shadow: [] },
        };
        byKey.set(key, usage);
      }
      usage.counts[role] += 1;
      usage.elements[role].push(element);
    }
  }
  return [...byKey.values()];
}

interface Member {
  usage: ColorUsage;
  count: number;
  elements: Element[];
  roleCounts: Partial<Record<ColorRole, number>>;
}

function membersFor(group: PaletteGroup, usages: readonly ColorUsage[]): Member[] {
  const out: Member[] = [];
  for (const usage of usages) {
    const colorful = isColorful(usage.color);
    if (group === 'accent') {
      if (!colorful) continue;
      const roleCounts: Partial<Record<ColorRole, number>> = {};
      let count = 0;
      const elements: Element[] = [];
      for (const role of ROLES) {
        if (usage.counts[role] > 0) roleCounts[role] = usage.counts[role];
        count += usage.counts[role];
        for (const el of usage.elements[role]) elements.push(el);
      }
      out.push({ usage, count, elements, roleCounts });
    } else {
      if (colorful || usage.counts[group] === 0) continue;
      out.push({
        usage,
        count: usage.counts[group],
        elements: usage.elements[group],
        roleCounts: { [group]: usage.counts[group] },
      });
    }
  }
  // Stable sort: ties keep first-seen order.
  return out.sort((a, b) => b.count - a.count);
}

const union = (lists: Element[][]): Element[] => [...new Set(lists.flat())];

function mergeRoles(target: Partial<Record<ColorRole, number>>, add: Partial<Record<ColorRole, number>>) {
  for (const role of ROLES) {
    const n = add[role];
    if (n) target[role] = (target[role] ?? 0) + n;
  }
}

export function buildPalette(
  usages: readonly ColorUsage[],
  options: { mergeDeltaE: number; varNames: ReadonlyMap<string, string> },
): Palette {
  const build = (group: PaletteGroup): PaletteRow[] => {
    const rows: PaletteRow[] = [];
    for (const m of membersFor(group, usages)) {
      const variant: PaletteVariant = {
        color: m.usage.color,
        key: m.usage.key,
        count: m.count,
        deltaE: 0,
        elements: m.elements,
      };
      const home =
        options.mergeDeltaE > 0
          ? rows.find((r) => {
              if (Math.abs(r.lead.a - m.usage.color.a) >= 0.01) return false;
              const d = deltaE2000(r.lead, m.usage.color);
              if (d >= options.mergeDeltaE) return false;
              variant.deltaE = d;
              return true;
            })
          : undefined;
      if (home) {
        home.variants.push(variant);
        home.count += m.count;
        home.elements = union(home.variants.map((v) => v.elements));
        mergeRoles(home.roleCounts, m.roleCounts);
      } else {
        rows.push({
          lead: m.usage.color,
          key: m.usage.key,
          count: m.count,
          varName: options.varNames.get(m.usage.key) ?? null,
          variants: [variant],
          elements: union([m.elements]),
          roleCounts: { ...m.roleCounts },
        });
      }
    }
    return rows.sort((a, b) => b.count - a.count);
  };
  return { accent: build('accent'), text: build('text'), background: build('background'), border: build('border') };
}
