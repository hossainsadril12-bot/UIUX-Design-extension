import { useEffect, useMemo, useRef, useState } from 'react';
import { parseCssColor } from '../../lib/color';
import { colorValue } from '../../lib/edit-values';
import { hasDirectText } from '../../lib/element-tree';
import { hasEyeDropper, pickWithEyeDropper } from '../../lib/pixel-pick';
import type { EditStore } from '../../lib/style-edit';
import type { RGBA } from '../../lib/types';
import { ColorPicker } from '../ColorPicker';
import { Drawer, useSameStyle, type Scope } from './Drawer';

export type EditableColorRole = 'text' | 'background' | 'border';

export interface ColorDrawerProps {
  element: Element;
  role: EditableColorRole;
  host: Element | null;
  edits: EditStore;
  editVersion: number;
  locked: boolean;
  /** Page colour pick (EyeDropper or screenshot fallback); defaults to EyeDropper only. */
  pickColor?: () => Promise<RGBA | null>;
  /** Cancels a pending pickColor; called when the drawer closes so the pick cannot outlive it. */
  onPickAbort?: () => void;
  onClose: () => void;
}

const TITLE: Record<EditableColorRole, string> = {
  text: 'Edit text color',
  background: 'Edit background color',
  border: 'Edit border color',
};
const SIDES = ['top', 'right', 'bottom', 'left'] as const;
const BLACK: RGBA = { r: 0, g: 0, b: 0, a: 1 };

function propertiesFor(role: EditableColorRole, style: CSSStyleDeclaration): string[] {
  if (role === 'text') return ['color'];
  if (role === 'background') return ['background-color'];
  const withWidth = SIDES.filter((s) => (parseFloat(style.getPropertyValue(`border-${s}-width`)) || 0) > 0);
  return (withWidth.length > 0 ? withWidth : SIDES).map((s) => `border-${s}-color`);
}

export function ColorDrawer({ element, role, host, edits, editVersion, locked, pickColor, onPickAbort, onClose }: ColorDrawerProps) {
  const [scope, setScope] = useState<Scope>('this');
  // Text colour on an element with its own text matches by text style; on a container whose
  // text sits in descendants (for example <a><span>) it matches by tag and classes.
  const same = useSameStyle(element, role === 'text' && hasDirectText(element) ? 'text' : 'box', host);
  const targets = scope === 'this' ? [element] : same.get();
  const pending = useRef<RGBA | null>(null);
  const frame = useRef(0);

  const style = useMemo(
    () => (element.ownerDocument.defaultView ?? window).getComputedStyle(element),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [element, editVersion],
  );
  const properties = propertiesFor(role, style);
  const read = parseCssColor(style.getPropertyValue(properties[0] ?? 'color') || 'transparent') ?? BLACK;
  // A transparent, unedited colour starts the picker opaque, so the first drag is visible.
  // Once edited, the real value is shown (the user may set alpha 0 on purpose).
  const edited = properties.some((p) => edits.isEdited(element, p));
  const value = read.a === 0 && !edited ? { ...read, a: 1 } : read;
  const swatches = ['color', 'background-color', 'border-top-color']
    .map((p) => parseCssColor(style.getPropertyValue(p) || 'transparent'))
    .filter((c): c is RGBA => c !== null && c.a > 0);

  // Latest values for the frame callback and the unmount flush.
  const lockedRef = useRef(locked);
  lockedRef.current = locked;
  const flush = useRef<() => void>(() => {});
  flush.current = () => {
    const next = pending.current;
    pending.current = null;
    if (!next || lockedRef.current) return;
    for (const p of properties) edits.applyTo(targets, p, colorValue(next));
  };

  const abortPick = useRef(onPickAbort);
  abortPick.current = onPickAbort;

  useEffect(
    () => () => {
      abortPick.current?.();
      cancelAnimationFrame(frame.current);
      flush.current(); // do not drop the last change when Done is clicked within a frame
    },
    [],
  );

  const onChange = (c: RGBA) => {
    if (locked) return;
    pending.current = c;
    cancelAnimationFrame(frame.current);
    frame.current = requestAnimationFrame(() => flush.current());
  };

  return (
    <Drawer
      title={TITLE[role]}
      scope={scope}
      matchCount={scope === 'same' ? targets.length : same.count}
      locked={locked}
      resetDisabled={!edited}
      onScope={setScope}
      onReset={() => edits.resetProps(element, properties)}
      onClose={onClose}
    >
      <ColorPicker
        value={value}
        swatches={swatches}
        disabled={locked}
        onChange={onChange}
        onEyedropper={pickColor ?? (hasEyeDropper() ? pickWithEyeDropper : undefined)}
      />
    </Drawer>
  );
}
