import { isTrusted } from '../../lib/trust';
import { formatColor } from '../../lib/color';
import type { RGBA } from '../../lib/types';
import { FormatList, Swatch } from '../ColorBits';
import { Section } from '../Section';
import type { PickerMode } from '../usePixelPicker';

export interface PickerSectionProps {
  picked: RGBA | null;
  mode: PickerMode;
  onPick: () => void;
}

export function PickerSection({ picked, mode, onPick }: PickerSectionProps) {
  return (
    <Section title="Pixel picker">
      <div className="flex items-center gap-2">
        <button
          type="button"
          onClick={(e) => {
            if (isTrusted(e.nativeEvent)) onPick();
          }}
          disabled={mode !== 'idle'}
          className="rounded-md border border-neutral-300 px-2 py-1 font-medium hover:bg-neutral-100 disabled:opacity-60 dark:border-neutral-700 dark:hover:bg-neutral-800"
        >
          {mode === 'awaiting-click' ? 'Click on the page…' : 'Pick a pixel'}
        </button>
        {picked && <Swatch rgba={picked} />}
      </div>
      {mode === 'awaiting-click' && (
        <p className="mt-1 text-neutral-500">Click anywhere to sample. Esc cancels.</p>
      )}
      {picked && <FormatList formats={formatColor(picked)} />}
    </Section>
  );
}
