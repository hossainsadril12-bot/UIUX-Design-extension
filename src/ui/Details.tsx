import { useMemo } from 'react';
import { elementLabel, getChildTarget, getParentTarget } from '../lib/element-tree';
import { createInspectDeps, inspectElement } from '../lib/inspect';
import type { InspectData } from '../lib/types';
import { Breadcrumb } from './sections/Breadcrumb';
import { BoxSection } from './sections/BoxSection';
import { ColorSection } from './sections/ColorSection';
import { TypographySection } from './sections/TypographySection';

export interface DetailsProps {
  hovered: Element | null;
  selected: Element | null;
  onSelect: (el: Element) => void;
}

type Result = { data: InspectData } | { error: string } | null;

export function Details({ hovered, selected, onSelect }: DetailsProps) {
  const result = useMemo<Result>(() => {
    if (!selected || !selected.isConnected) return null;
    try {
      return { data: inspectElement(selected, createInspectDeps(selected.ownerDocument)) };
    } catch {
      return { error: 'Could not read this element.' };
    }
  }, [selected]);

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

  const { data } = result;
  const step = (direction: 'parent' | 'child') => {
    const next = direction === 'parent' ? getParentTarget(data.element) : getChildTarget(data.element);
    if (next) onSelect(next);
  };

  return (
    <>
      <Breadcrumb crumbs={data.crumbs} onSelect={onSelect} onWheelStep={step} />
      <ColorSection colors={data.colors} />
      <TypographySection typography={data.typography} rootFontSize={data.rootFontSize} />
      <BoxSection box={data.box} rootFontSize={data.rootFontSize} />
    </>
  );
}
