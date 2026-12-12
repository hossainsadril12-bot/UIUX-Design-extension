import type { ColorEntry, ColorRole } from '../../lib/types';
import { FormatList, Swatch } from '../ColorBits';
import { CopyValue } from '../CopyValue';
import type { EditableColorRole } from '../drawers/ColorDrawer';
import { Section } from '../Section';

const ROLE_LABEL: Record<ColorRole, string> = {
  text: 'Text',
  background: 'Background',
  border: 'Border',
  outline: 'Outline',
  shadow: 'Shadow',
  gradient: 'Gradient',
  fill: 'Fill',
  stroke: 'Stroke',
};

const EDITABLE: ReadonlySet<ColorRole> = new Set(['text', 'background', 'border']);

const pencilClass =
  'ml-auto rounded px-1 text-neutral-400 hover:bg-neutral-100 hover:text-neutral-700 disabled:opacity-40 dark:hover:bg-neutral-800 dark:hover:text-neutral-200';

export interface ColorSectionProps {
  colors: ColorEntry[];
  onEdit?: (role: EditableColorRole) => void;
  locked?: boolean;
  editedRoles?: ReadonlySet<ColorRole>;
}

function Pencil({ role, locked, onEdit }: { role: EditableColorRole; locked?: boolean; onEdit: (role: EditableColorRole) => void }) {
  return (
    <button type="button" aria-label={`Edit ${role} color`} disabled={locked} onClick={() => onEdit(role)} className={pencilClass}>
      ✎
    </button>
  );
}

const labelClass = (edited: boolean) => `font-medium ${edited ? 'text-sky-600 dark:text-sky-400' : ''}`;

export function ColorSection({ colors, onEdit, locked, editedRoles }: ColorSectionProps) {
  // A transparent background has no colour entry but is still editable: show
  // "Background · none", also while an edit has set its alpha to 0.
  const showNone = onEdit !== undefined && !colors.some((c) => c.role === 'background');
  const noneAt = colors.filter((c) => c.role === 'text').length;
  const bgEdited = editedRoles?.has('background') ?? false;

  const row = (c: ColorEntry) => {
    const edited = editedRoles?.has(c.role) ?? false;
    return (
      <li key={`${c.role}:${c.property}:${c.formats.hex}`} data-edited={edited ? 'true' : undefined}>
        <div className="flex items-center gap-2">
          <Swatch rgba={c.rgba} />
          <span className={labelClass(edited)}>{ROLE_LABEL[c.role]}</span>
          <span className="truncate text-neutral-500">{c.property}</span>
          {onEdit && EDITABLE.has(c.role) && <Pencil role={c.role as EditableColorRole} locked={locked} onEdit={onEdit} />}
        </div>
        {c.variable && (
          <div className="mt-1 flex items-center gap-2">
            <span className="w-[44px] text-neutral-500">Var</span>
            <CopyValue value={`var(${c.variable})`} />
          </div>
        )}
        <FormatList formats={c.formats} />
      </li>
    );
  };

  return (
    <Section title="Colors">
      {colors.length === 0 && !showNone ? (
        <p className="text-neutral-500">No visible colors on this element.</p>
      ) : (
        <ul className="space-y-3">
          {colors.slice(0, noneAt).map(row)}
          {showNone && onEdit && (
            <li key="background:none" data-edited={bgEdited ? 'true' : undefined}>
              <div className="flex items-center gap-2">
                <span aria-hidden="true" className="inline-block h-4 w-4 flex-none rounded border border-dashed border-neutral-400" />
                <span className={labelClass(bgEdited)}>Background</span>
                <span className="truncate text-neutral-500">none</span>
                <Pencil role="background" locked={locked} onEdit={onEdit} />
              </div>
            </li>
          )}
          {colors.slice(noneAt).map(row)}
        </ul>
      )}
    </Section>
  );
}
