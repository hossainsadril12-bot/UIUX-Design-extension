import type { ColorEntry, ColorRole } from '../../lib/types';
import { FormatList, Swatch } from '../ColorBits';
import { CopyValue } from '../CopyValue';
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

export function ColorSection({ colors }: { colors: ColorEntry[] }) {
  return (
    <Section title="Colors">
      {colors.length === 0 ? (
        <p className="text-neutral-500">No visible colors on this element.</p>
      ) : (
        <ul className="space-y-3">
          {colors.map((c) => (
            <li key={`${c.role}:${c.property}:${c.formats.hex}`}>
              <div className="flex items-center gap-2">
                <Swatch rgba={c.rgba} />
                <span className="font-medium">{ROLE_LABEL[c.role]}</span>
                <span className="truncate text-neutral-500">{c.property}</span>
              </div>
              {c.variable && (
                <div className="mt-1 flex items-center gap-2">
                  <span className="w-[44px] text-neutral-500">Var</span>
                  <CopyValue value={`var(${c.variable})`} />
                </div>
              )}
              <FormatList formats={c.formats} />
            </li>
          ))}
        </ul>
      )}
    </Section>
  );
}
