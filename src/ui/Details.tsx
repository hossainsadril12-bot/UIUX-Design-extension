import { elementLabel } from '../lib/element-tree';

export interface DetailsProps {
  hovered: Element | null;
  selected: Element | null;
  onSelect: (el: Element) => void;
}

export function Details({ hovered, selected }: DetailsProps) {
  const target = selected ?? hovered;
  if (!target) {
    return <p className="px-3 py-3 text-neutral-500">Hover an element. Click to lock it.</p>;
  }
  return (
    <div className="px-3 py-3">
      <p className="font-mono">{elementLabel(target)}</p>
      <p className="mt-1 text-neutral-500">
        {selected ? 'Locked. ↑ parent, ↓ child, Esc exits inspect.' : 'Click to lock.'}
      </p>
    </div>
  );
}
