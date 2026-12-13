import type { ColorFormat } from '../../lib/color-format';
import type { ColorEntry, ColorRole } from '../../lib/types';
import { ColorBox, FormatTabs } from '../ColorBits';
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
  /** Format every colour box shows and copies. */
  format: ColorFormat;
  onFormat: (format: ColorFormat) => void;
  onEdit?: (role: EditableColorRole) => void;
  locked?: boolean;
  editedRoles?: ReadonlySet<ColorRole>;
}

export function ColorSection({ colors, format, onFormat, onEdit, locked, editedRoles }: ColorSectionProps) {
  // A transparent background has no colour entry but is still editable: show
  // "Background · none", also while an edit has set its alpha to 0.
  const showNone = onEdit !== undefined && !colors.some((c) => c.role === 'background');
  const noneAt = colors.filter((c) => c.role === 'text').length;

  const box = (c: ColorEntry) => {
    const editable = onEdit !== undefined && EDITABLE.has(c.role);
    return (
      <li key={`${c.role}:${c.property}:${c.formats.hex}`} data-role={c.role}>
        <ColorBox
          label={ROLE_LABEL[c.role]}
          property={c.property}
          rgba={c.rgba}
          value={c.formats[format]}
          edited={editedRoles?.has(c.role) ?? false}
          onSwatch={editable ? () => onEdit(c.role as EditableColorRole) : undefined}
          swatchLabel={editable ? `Edit ${c.role} color` : undefined}
          locked={locked}
          variable={c.variable}
        />
      </li>
    );
  };

  return (
    <Section title="Colors" action={<FormatTabs value={format} onChange={onFormat} />}>
      {colors.length === 0 && !showNone ? (
        <p className="text-neutral-500">No visible colors on this element.</p>
      ) : (
        <ul className="space-y-2.5">
          {colors.slice(0, noneAt).map(box)}
          {showNone && onEdit && (
            <li key="background:none" data-role="background">
              <ColorBox
                label="Background"
                property="background-color"
                rgba={null}
                value="none"
                edited={editedRoles?.has('background') ?? false}
                onSwatch={() => onEdit('background')}
                swatchLabel="Edit background color"
                locked={locked}
              />
            </li>
          )}
          {colors.slice(noneAt).map(box)}
        </ul>
      )}
    </Section>
  );
}
