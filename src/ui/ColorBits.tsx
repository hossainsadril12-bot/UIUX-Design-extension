import { Fragment } from 'react';
import { toRgbString } from '../lib/color';
import type { ColorFormats, RGBA } from '../lib/types';
import { CopyValue } from './CopyValue';

export function Swatch({ rgba, size = 20 }: { rgba: RGBA; size?: number }) {
  return (
    <span
      className="relative inline-block shrink-0 overflow-hidden rounded border border-black/10 dark:border-white/15"
      style={{
        width: size,
        height: size,
        backgroundImage: 'conic-gradient(#ccc 25%, #fff 0 50%, #ccc 0 75%, #fff 0)',
        backgroundSize: '8px 8px',
      }}
    >
      <span className="absolute inset-0" style={{ backgroundColor: toRgbString(rgba) }} />
    </span>
  );
}

export function FormatList({ formats }: { formats: ColorFormats }) {
  const rows: [string, string][] = [
    ['HEX', formats.hex],
    ['RGB', formats.rgb],
    ['HSL', formats.hsl],
    ['OKLCH', formats.oklch],
  ];
  return (
    <dl className="mt-1 grid grid-cols-[44px_1fr] items-center gap-x-2 gap-y-0.5">
      {rows.map(([name, value]) => (
        <Fragment key={name}>
          <dt className="text-neutral-500">{name}</dt>
          <dd>
            <CopyValue value={value} />
          </dd>
        </Fragment>
      ))}
    </dl>
  );
}
