import type { Segment } from '../lib/measure';
import { formatNumber } from '../lib/units';

const RED = 'rgb(244, 63, 94)';

export function Redlines({ segments }: { segments: Segment[] }) {
  return (
    <>
      {segments
        .filter((s) => s.length > 0)
        .map((s, i) => {
          const horizontal = s.axis === 'x';
          return (
            <div key={i}>
              <div
                data-testid="redline"
                className="absolute"
                style={{
                  left: s.x1,
                  top: s.y1,
                  width: horizontal ? s.length : 1,
                  height: horizontal ? 1 : s.length,
                  backgroundColor: RED,
                }}
              />
              <div
                className="absolute whitespace-nowrap rounded px-1 font-mono text-[10px] font-semibold text-white"
                style={{
                  backgroundColor: RED,
                  left: horizontal ? s.x1 + s.length / 2 : s.x1 + 4,
                  top: horizontal ? s.y1 + 4 : s.y1 + s.length / 2,
                  transform: horizontal ? 'translateX(-50%)' : 'translateY(-50%)',
                }}
              >
                {formatNumber(s.length)}
              </div>
            </div>
          );
        })}
    </>
  );
}
