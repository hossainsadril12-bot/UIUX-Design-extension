import { useEffect, useMemo, useRef, useState } from 'react';
import {
  cleanFamilyName,
  FONT_WEIGHTS,
  fontFamilyValue,
  genericOf,
  parseFontSize,
  parseLetterSpacing,
  parseLineHeight,
} from '../../lib/edit-values';
import { createFontAvailability } from '../../lib/font-dom';
import {
  googleFontStatus,
  hasLocalFontAccess,
  listLocalFamilies,
  localFontStatus,
  pageFontFamilies,
  pageFontWeights,
} from '../../lib/font-status';
import { findGoogleFont, fontLinkFor, genericForCategory, GOOGLE_TAG } from '../../lib/google-fonts';
import type { EditStore } from '../../lib/style-edit';
import { parseFontFamilyList } from '../../lib/typography';
import { readRootFontSize, formatNumber } from '../../lib/units';
import { FontPicker, type FontOption } from '../FontPicker';
import { ValueField } from '../ValueField';
import { Drawer, type SameStyle, type Scope } from './Drawer';

export type TypeProp = 'font-family' | 'font-size' | 'font-weight' | 'line-height' | 'letter-spacing';
export const TYPE_PROPS: readonly TypeProp[] = ['font-family', 'font-size', 'font-weight', 'line-height', 'letter-spacing'];

export interface TypographyDrawerProps {
  element: Element;
  host: Element | null;
  edits: EditStore;
  editVersion: number;
  locked: boolean;
  focus: TypeProp;
  /** Typography scope, owned by App and shared with the Typography section. */
  scope: Scope;
  onScope: (scope: Scope) => void;
  same: SameStyle;
  onClose: () => void;
}

const MESSAGE = {
  blocked: 'Font blocked by site. Showing fallback.',
  missing: 'Not installed. Fallback used.',
} as const;

export function TypographyDrawer({ element, edits, editVersion, locked, focus, scope, onScope, same, onClose }: TypographyDrawerProps) {
  const [message, setMessage] = useState<string | null>(null);
  const [localFamilies, setLocalFamilies] = useState<string[] | null>(null);
  const pickToken = useRef(0);
  const unmounted = useRef(false);
  const previewing = useRef(false);
  const targets = scope === 'this' ? [element] : same.get();
  const doc = element.ownerDocument;
  const rootFontSize = readRootFontSize(doc);

  // editVersion: re-read computed values after every edit.
  const style = useMemo(
    () => (doc.defaultView ?? window).getComputedStyle(element),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [element, editVersion],
  );
  const families = parseFontFamilyList(style.getPropertyValue('font-family'));
  const family = families[0] ?? 'browser default';
  const size = parseFloat(style.getPropertyValue('font-size')) || 16;
  const weight = parseInt(style.getPropertyValue('font-weight'), 10) || 400;
  const lineRaw = style.getPropertyValue('line-height');
  const line = parseFloat(lineRaw);
  const letterRaw = style.getPropertyValue('letter-spacing');
  const letter = parseFloat(letterRaw) || 0;
  const google = findGoogleFont(family);
  // Weights the page really has: its own faces when it has any for this family; the Google
  // list's weights only once our stylesheet link for it exists (a name match alone is no proof).
  const pageWeights = pageFontWeights(doc, family);
  const realWeights =
    pageWeights.length === 0 && google && fontLinkFor(doc, google.family) ? google.weights : pageWeights;
  // An odd computed weight (for example 450) gets its own option so the menu is never blank.
  const weightOptions = FONT_WEIGHTS.includes(weight) ? FONT_WEIGHTS : [...FONT_WEIGHTS, weight].sort((x, y) => x - y);

  useEffect(() => setMessage(null), [element]);
  useEffect(() => {
    unmounted.current = false;
    return () => {
      unmounted.current = true;
      if (previewing.current) edits.cancelPreview();
      previewing.current = false;
    };
  }, [edits]);

  const write = (property: TypeProp, value: string | null, tag?: string) => {
    if (value !== null && !locked) edits.applyTo(targets, property, value, tag);
  };
  const tagFor = (option: FontOption) => (option.source === 'google' ? GOOGLE_TAG : undefined);
  const edited = (p: TypeProp) => edits.isEdited(element, p);

  const valueFor = (option: FontOption): string | null => {
    const g = option.source === 'google' ? findGoogleFont(option.family) : null;
    return fontFamilyValue(option.family, g ? genericForCategory(g.category) : genericOf(families));
  };

  // Hover writes go through an edit-store preview, so leaving restores every target's own
  // entry and group exactly (no spread to the group, no split of a group).
  const endPreview = () => {
    if (!previewing.current) return;
    previewing.current = false;
    edits.cancelPreview();
  };

  const onPreview = (option: FontOption | null) => {
    if (!option) {
      endPreview();
      return;
    }
    if (locked) return;
    if (!previewing.current) {
      edits.beginPreview('font-family');
      previewing.current = true;
    }
    write('font-family', valueFor(option), tagFor(option));
  };

  const onPick = async (option: FontOption) => {
    endPreview();
    const token = ++pickToken.current;
    const name = cleanFamilyName(option.family);
    write('font-family', valueFor(option), tagFor(option));
    setMessage(null);
    if (!name) return;
    const status =
      option.source === 'google'
        ? await googleFontStatus(doc, findGoogleFont(name)?.family ?? name)
        : option.source === 'local'
          ? localFontStatus(name, createFontAvailability(doc))
          : 'ok';
    if (unmounted.current || token !== pickToken.current) return;
    if (status !== 'ok') setMessage(MESSAGE[status]);
  };

  return (
    <Drawer
      title="Edit typography"
      scope={scope}
      matchCount={scope === 'same' ? targets.length : same.count}
      locked={locked}
      resetDisabled={!TYPE_PROPS.some(edited)}
      onScope={onScope}
      onReset={() => edits.resetProps(element, TYPE_PROPS)}
      onClose={onClose}
    >
      <FontPicker
        current={family}
        pageFamilies={pageFontFamilies(doc)}
        localFamilies={localFamilies}
        canListLocal={hasLocalFontAccess()}
        disabled={locked}
        autoFocus={focus === 'font-family'}
        onPreview={onPreview}
        onPick={(o) => void onPick(o)}
        onListLocal={() => void listLocalFamilies().then(setLocalFamilies)}
      />
      {message && (
        <p className="rounded-md border border-orange-200 bg-orange-50 px-2.5 py-2 text-[11px] text-orange-800 dark:border-orange-900 dark:bg-orange-950 dark:text-orange-200">
          {message}
        </p>
      )}
      <div className="grid grid-cols-2 gap-1.5">
        <ValueField
          label="Size"
          display={formatNumber(size)}
          number={size}
          step={1}
          edited={edited('font-size')}
          disabled={locked}
          autoFocus={focus === 'font-size'}
          parse={(t) => {
            const px = parseFontSize(t, rootFontSize);
            return px === null ? null : `${px}px`;
          }}
          toValue={(n) => {
            const px = parseFontSize(String(n), rootFontSize);
            return px === null ? null : `${px}px`;
          }}
          onCommit={(v) => write('font-size', v)}
        />
        <label className="flex h-[30px] min-w-0 items-center gap-1.5 rounded-md border border-neutral-200 bg-white px-2 dark:border-neutral-700 dark:bg-neutral-950">
          <span className="flex-none text-[10px] text-neutral-500">Weight</span>
          <select
            aria-label="Weight"
            value={String(weight)}
            disabled={locked}
            autoFocus={focus === 'font-weight'}
            onChange={(e) => write('font-weight', FONT_WEIGHTS.includes(Number(e.target.value)) ? e.target.value : null)}
            className={`w-full min-w-0 bg-transparent font-mono text-xs outline-none ${edited('font-weight') ? 'font-semibold text-sky-600 dark:text-sky-400' : ''}`}
          >
            {weightOptions.map((w) => (
              <option key={w} value={String(w)}>
                {realWeights.includes(w) ? `${w} ●` : String(w)}
              </option>
            ))}
          </select>
        </label>
        <ValueField
          label="Line"
          display={lineRaw === 'normal' || !Number.isFinite(line) ? 'normal' : formatNumber(line)}
          number={Number.isFinite(line) ? line : Math.round(size * 1.2)}
          step={1}
          edited={edited('line-height')}
          disabled={locked}
          autoFocus={focus === 'line-height'}
          parse={(t) => parseLineHeight(t, rootFontSize)}
          toValue={(n) => parseLineHeight(`${n}px`, rootFontSize)}
          onCommit={(v) => write('line-height', v)}
        />
        <ValueField
          label="Letter"
          display={letterRaw === 'normal' ? '0' : formatNumber(letter)}
          number={letter}
          step={0.1}
          edited={edited('letter-spacing')}
          disabled={locked}
          autoFocus={focus === 'letter-spacing'}
          parse={parseLetterSpacing}
          toValue={(n) => parseLetterSpacing(`${n}px`)}
          onCommit={(v) => write('letter-spacing', v)}
        />
      </div>
      <p className="text-[11px] text-neutral-500">Drag a label to scrub. ↑/↓ ±1, Shift ±10. ● = weight the font has.</p>
    </Drawer>
  );
}
