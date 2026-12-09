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

export interface ColorSectionProps {
  colors: ColorEntry[];
  onEdit?: (role: EditableColorRole) => void;
  locked?: boolean;
  editedRoles?: ReadonlySet<ColorRole>;
}

export function ColorSection({ colors, onEdit, locked, editedRoles }: ColorSectionProps) {
  return (
    <Section title="Colors">
      {colors.length === 0 ? (
        <p className="text-neutral-500">No visible colors on this element.</p>
      ) : (
        <ul className="space-y-3">
          {colors.map((c) => {
            const edited = editedRoles?.has(c.role) ?? false;
            return (
              <li key={`${c.role}:${c.property}:${c.formats.hex}`} data-edited={edited ? 'true' : undefined}>
                <div className="flex items-center gap-2">
                  <Swatch rgba={c.rgba} />
                  <span className={`font-medium ${edited ? 'text-sky-600 dark:text-sky-400' : ''}`}>{ROLE_LABEL[c.role]}</span>
                  <span className="truncate text-neutral-500">{c.property}</span>
                  {onEdit && EDITABLE.has(c.role) && (
                    <button
                      type="button"
                      aria-label={`Edit ${c.role} color`}
                      disabled={locked}
                      onClick={() => onEdit(c.role as EditableColorRole)}
                      className="ml-auto rounded px-1 text-neutral-400 hover:bg-neutral-100 hover:text-neutral-700 disabled:opacity-40 dark:hover:bg-neutral-800 dark:hover:text-neutral-200"
                    >
                      ✎
                    </button>
                  )}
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
          })}
        </ul>
      )}
    </Section>
  );
}
