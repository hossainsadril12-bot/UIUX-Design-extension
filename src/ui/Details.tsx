import { useMemo } from 'react';
import { elementLabel, getChildTarget, getParentTarget } from '../lib/element-tree';
import { createInspectDeps, inspectElement } from '../lib/inspect';
import { siblingGaps, type SiblingGap } from '../lib/measure';
import type { EditStore } from '../lib/style-edit';
import type { InspectData } from '../lib/types';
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
}

// One id per element, so per-element UI state in LayoutSection resets on a new selection.
const elementIds = new WeakMap<Element, number>();
let nextElementId = 0;
const elementId = (el: Element) => {
  let id = elementIds.get(el);
  if (id === undefined) {
    id = ++nextElementId;
    elementIds.set(el, id);
  }
  return id;
};

type Result = { data: InspectData; gaps: SiblingGap[] } | { error: string } | null;

export function Details({ hovered, selected, onSelect, edits, editVersion }: DetailsProps) {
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
      <ColorSection colors={data.colors} />
      <TypographySection typography={data.typography} rootFontSize={data.rootFontSize} />
      <LayoutSection
        key={elementId(data.element)}
        element={data.element}
        box={data.box}
        layout={data.layout}
        rootFontSize={data.rootFontSize}
        gaps={gaps}
        edits={edits}
      />
    </>
  );
}
