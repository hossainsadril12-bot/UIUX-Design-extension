import { useEffect, useMemo, useState } from 'react';
import { copyText } from '../lib/clipboard';
import { cssSelectorFor, elementCss } from '../lib/element-css';
import { isTrusted } from '../lib/trust';
import { elementLabel, getChildTarget, getParentTarget } from '../lib/element-tree';
import { createInspectDeps, inspectElement } from '../lib/inspect';
import { siblingGaps, type SiblingGap } from '../lib/measure';
import type { ColorFormat } from '../lib/color-format';
import type { EditStore } from '../lib/style-edit';
import type { ColorRole, InspectData } from '../lib/types';
import type { EditableColorRole } from './drawers/ColorDrawer';
import type { SameStyle, Scope } from './drawers/Drawer';
import { Breadcrumb } from './sections/Breadcrumb';
import { ColorSection } from './sections/ColorSection';
import { LayoutSection } from './sections/LayoutSection';
import { TypographySection } from './sections/TypographySection';

export interface DetailsProps {
  hovered: Element | null;
  selected: Element | null;
  onSelect: (el: Element) => void;
  edits: EditStore;
  /** Changes whenever an edit is applied or reset, so values are read again. */
  editVersion: number;
  locked: boolean;
  /** Opens the font drawer from the Font box. */
  onOpenFont: () => void;
  /** Typography scope, shared with the font drawer. */
  typeScope: Scope;
  onTypeScope: (scope: Scope) => void;
  typeSame: SameStyle;
  onEditColor: (role: EditableColorRole) => void;
  colorFormat: ColorFormat;
  onColorFormat: (format: ColorFormat) => void;
}

// One id per element, so per-element UI state (LayoutSection, CopyStyles) resets on a new selection.
const elementIds = new WeakMap<Element, number>();
let nextElementId = 0;
export const elementId = (el: Element) => {
  let id = elementIds.get(el);
  if (id === undefined) {
    id = ++nextElementId;
    elementIds.set(el, id);
  }
  return id;
};

/** Copies the element's own look (colours in the chosen format) as one CSS rule. */
function CopyStyles({ element, format }: { element: Element; format: ColorFormat }) {
  const [copied, setCopied] = useState(false);
  useEffect(() => {
    if (!copied) return;
    const timer = setTimeout(() => setCopied(false), 1200);
    return () => clearTimeout(timer);
  }, [copied]);
  const copy = async () => {
    const view = element.ownerDocument.defaultView ?? window;
    const css = elementCss(view.getComputedStyle(element), cssSelectorFor(element), format);
    if (await copyText(css)) setCopied(true);
  };
  return (
    <div className="flex justify-end px-3 pb-2">
      <button
        type="button"
        aria-label="Copy styles"
        title="Copy this element's CSS (text, colours, spacing, border, radius, shadow, layout)"
        onClick={(e) => {
          if (isTrusted(e.nativeEvent)) void copy();
        }}
        className="rounded-md border border-neutral-200 bg-white px-2 py-1 text-[11px] font-medium hover:border-neutral-400 dark:border-neutral-700 dark:bg-neutral-950"
      >
        {copied ? 'Copied' : 'Copy styles'}
      </button>
    </div>
  );
}

type Result = { data: InspectData; gaps: SiblingGap[] } | { error: string } | null;

function editedRoles(changes: Record<string, string>): ReadonlySet<ColorRole> {
  const roles = new Set<ColorRole>();
  if ('color' in changes) roles.add('text');
  if ('background-color' in changes) roles.add('background');
  if (Object.keys(changes).some((p) => /^border-(top|right|bottom|left)-color$/.test(p))) roles.add('border');
  return roles;
}

export function Details({
  hovered,
  selected,
  onSelect,
  edits,
  editVersion,
  locked,
  onOpenFont,
  typeScope,
  onTypeScope,
  typeSame,
  onEditColor,
  colorFormat,
  onColorFormat,
}: DetailsProps) {
  const result = useMemo<Result>(() => {
    if (!selected || !selected.isConnected) return null;
    try {
      return {
        data: inspectElement(selected, createInspectDeps(selected.ownerDocument)),
        gaps: siblingGaps(selected),
      };
    } catch {
      return { error: 'Could not read this element.' };
    }
    // editVersion is a deliberate dependency: an edit changes computed values.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selected, editVersion]);

  if (!result) {
    return (
      <div className="px-3 py-3 text-neutral-500">
        <p>Hover an element. Click to lock it.</p>
        {hovered && (
          <p className="mt-1 font-mono text-neutral-700 dark:text-neutral-300">{elementLabel(hovered)}</p>
        )}
      </div>
    );
  }
  if ('error' in result) {
    return <p className="px-3 py-3 text-red-600 dark:text-red-400">{result.error}</p>;
  }

  const { data, gaps } = result;
  const step = (direction: 'parent' | 'child') => {
    const next = direction === 'parent' ? getParentTarget(data.element) : getChildTarget(data.element);
    if (next) onSelect(next);
  };

  return (
    <>
      <Breadcrumb crumbs={data.crumbs} onSelect={onSelect} onWheelStep={step} />
      <CopyStyles key={`copy-${elementId(data.element)}`} element={data.element} format={colorFormat} />
      <ColorSection
        colors={data.colors}
        format={colorFormat}
        onFormat={onColorFormat}
        onEdit={onEditColor}
        locked={locked}
        editedRoles={editedRoles(edits.changes(data.element))}
      />
      <TypographySection
        typography={data.typography}
        rootFontSize={data.rootFontSize}
        edit={{
          element: data.element,
          edits,
          locked,
          scope: typeScope,
          matchCount: typeScope === 'same' ? typeSame.get().length : typeSame.count,
          targets: () => (typeScope === 'this' ? [data.element] : typeSame.get()),
          onScope: onTypeScope,
          onOpenFont,
        }}
      />
      <LayoutSection
        key={elementId(data.element)}
        element={data.element}
        box={data.box}
        layout={data.layout}
        rootFontSize={data.rootFontSize}
        gaps={gaps}
        edits={edits}
        disabled={locked}
      />
    </>
  );
}
