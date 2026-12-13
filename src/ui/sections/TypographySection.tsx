import type { ReactNode } from 'react';
import { FONT_WEIGHTS, parseFontSize, parseLetterSpacing, parseLineHeight } from '../../lib/edit-values';
import type { EditStore } from '../../lib/style-edit';
import { isTrusted } from '../../lib/trust';
import type { FontSourceKind, TypographyInfo } from '../../lib/types';
import { formatNumber, pxToRem } from '../../lib/units';
import type { Scope } from '../drawers/Drawer';
import type { TypeProp } from '../drawers/TypographyDrawer';
import { Section } from '../Section';
import { ValueField } from '../ValueField';

const SOURCE_LABEL: Record<FontSourceKind, string> = {
  google: 'Google Fonts',
  adobe: 'Adobe Fonts',
  'self-hosted': 'Self-hosted',
  system: 'System / local',
};

const WEIGHT_NAME: Record<number, string> = {
  100: 'Thin',
  200: 'Extra Light',
  300: 'Light',
  400: 'Regular',
  500: 'Medium',
  600: 'Semi Bold',
  700: 'Bold',
  800: 'Extra Bold',
  900: 'Black',
};

export interface TypographyEdit {
  element: Element;
  edits: EditStore;
  locked: boolean;
  scope: Scope;
  /** null until the same-style scan has run. */
  matchCount: number | null;
  /** Elements an edit goes to: this element, or every same-style match. */
  targets: () => Element[];
  onScope: (scope: Scope) => void;
  onOpenFont: () => void;
}

export interface TypographySectionProps {
  typography: TypographyInfo | null;
  rootFontSize: number;
  /** Absent = read-only (no boxes are editable, no scope switch). */
  edit?: TypographyEdit;
}

function Badge({ ok, children }: { ok: boolean; children: string }) {
  return (
    <span
      className={
        ok
          ? 'rounded bg-emerald-500/15 px-1.5 py-0.5 font-medium text-emerald-700 dark:text-emerald-400'
          : 'rounded bg-red-500/15 px-1.5 py-0.5 font-medium text-red-700 dark:text-red-400'
      }
    >
      {`${children} ${ok ? 'pass' : 'fail'}`}
    </span>
  );
}

const segment = (on: boolean) =>
  `h-[22px] rounded px-2 text-[11px] disabled:opacity-50 ${
    on
      ? 'bg-white font-semibold text-neutral-900 shadow-sm dark:bg-neutral-700 dark:text-white'
      : 'text-neutral-500 hover:text-neutral-800 dark:text-neutral-400 dark:hover:text-neutral-200'
  }`;

function ScopeSwitch({ edit }: { edit: TypographyEdit }) {
  return (
    <div
      role="group"
      aria-label="Apply typography to"
      className="flex gap-0.5 rounded-md border border-neutral-200 bg-neutral-50 p-0.5 dark:border-neutral-700 dark:bg-neutral-950"
    >
      <button type="button" aria-pressed={edit.scope === 'this'} disabled={edit.locked} onClick={(e) => isTrusted(e.nativeEvent) && edit.onScope('this')} className={segment(edit.scope === 'this')}>
        This element
      </button>
      <button type="button" aria-pressed={edit.scope === 'same'} disabled={edit.locked} onClick={(e) => isTrusted(e.nativeEvent) && edit.onScope('same')} className={segment(edit.scope === 'same')}>
        {edit.matchCount === null ? 'Same style' : `Same style · ${edit.matchCount}`}
      </button>
    </div>
  );
}

const unit = (text: string) => <span className="flex-none text-[11px] text-neutral-400">{text}</span>;
const rem = (text: string) => <span className="ml-auto flex-none font-mono text-[10px] text-neutral-400">{text}</span>;
const editedLabel = (on: boolean) => (on ? 'font-medium text-sky-600 dark:text-sky-400' : 'text-neutral-500 dark:text-neutral-400');
const editedBorder = (on: boolean) => (on ? 'border-sky-500' : 'border-neutral-200 dark:border-neutral-700');

function Field({ label, children }: { label: ReactNode; children: ReactNode }) {
  return (
    <div className="flex min-w-0 flex-col gap-1">
      <div className="text-[11px]">{label}</div>
      {children}
    </div>
  );
}

export function TypographySection({ typography: t, rootFontSize, edit }: TypographySectionProps) {
  if (!t) {
    return (
      <Section title="Typography">
        <p className="text-neutral-500">No direct text in this element.</p>
      </Section>
    );
  }
  const readOnly = !edit || edit.locked;
  const edited = (p: TypeProp) => (edit ? edit.edits.isEdited(edit.element, p) : false);
  const write = (p: TypeProp, value: string | null) => {
    if (!edit || edit.locked || value === null) return;
    edit.edits.applyTo(edit.targets(), p, value);
  };
  const sizeValue = (text: string) => {
    const px = parseFontSize(text, rootFontSize);
    return px === null ? null : `${px}px`;
  };
  // An odd computed weight (for example 450) gets its own option so the list is never blank.
  const weights = FONT_WEIGHTS.includes(t.fontWeight) ? FONT_WEIGHTS : [...FONT_WEIGHTS, t.fontWeight].sort((a, b) => a - b);
  const sourceLabel = SOURCE_LABEL[t.source.kind];
  const fontEdited = edited('font-family');
  const weightEdited = edited('font-weight');

  return (
    <Section title="Typography" action={edit ? <ScopeSwitch edit={edit} /> : undefined}>
      <div className="flex flex-col gap-2.5">
        <Field
          label={
            <span className="flex items-center gap-1.5">
              <span className={editedLabel(fontEdited)}>
                Font{fontEdited && ' ●'}
              </span>
              {t.source.url ? (
                <a href={t.source.url} target="_blank" rel="noreferrer" className="ml-auto text-sky-600 underline dark:text-sky-400">
                  {sourceLabel}
                </a>
              ) : (
                <span className="ml-auto text-neutral-500 dark:text-neutral-400">{sourceLabel}</span>
              )}
            </span>
          }
        >
          <button
            type="button"
            aria-label="Edit font"
            data-edited={fontEdited ? 'true' : undefined}
            disabled={readOnly}
            onClick={(e) => {
              if (isTrusted(e.nativeEvent)) edit?.onOpenFont();
            }}
            className={`flex h-8 items-center gap-2 rounded-md border bg-white px-2.5 text-left text-[13px] hover:bg-neutral-50 disabled:cursor-default disabled:hover:bg-white dark:bg-neutral-950 dark:hover:bg-neutral-900 dark:disabled:hover:bg-neutral-950 ${editedBorder(fontEdited)}`}
          >
            <span className="truncate font-medium">{t.renderedFamily}</span>
            {edit && (
              <svg aria-hidden="true" width="12" height="12" viewBox="0 0 12 12" className="ml-auto flex-none text-neutral-400" fill="none" stroke="currentColor" strokeWidth="1.5">
                <path d="M3 4.5l3 3 3-3" />
              </svg>
            )}
          </button>
          {t.isFallback && (
            <span className="text-[11px] text-amber-600 dark:text-amber-400">Fallback (declared {t.declaredFamilies[0] ?? 'none'})</span>
          )}
        </Field>

        <div className="grid grid-cols-2 gap-2">
          <ValueField
            stacked
            label="Size"
            display={formatNumber(t.fontSize)}
            number={t.fontSize}
            step={1}
            edited={edited('font-size')}
            disabled={readOnly}
            suffix={
              <>
                {unit('px')}
                {rem(pxToRem(t.fontSize, rootFontSize))}
              </>
            }
            parse={sizeValue}
            toValue={(n) => sizeValue(String(n))}
            onCommit={(v) => write('font-size', v)}
          />
          <Field label={<span className={editedLabel(weightEdited)}>Weight{weightEdited && ' ●'}</span>}>
            <select
              aria-label="Weight"
              value={String(t.fontWeight)}
              disabled={readOnly}
              onChange={(e) => {
                if (!isTrusted(e.nativeEvent)) return;
                write('font-weight', FONT_WEIGHTS.includes(Number(e.target.value)) ? e.target.value : null);
              }}
              className={`h-[30px] w-full min-w-0 rounded-md border bg-white px-1.5 font-mono text-xs disabled:opacity-60 dark:bg-neutral-950 ${editedBorder(weightEdited)}`}
            >
              {weights.map((w) => (
                <option key={w} value={String(w)}>
                  {WEIGHT_NAME[w] ? `${w} ${WEIGHT_NAME[w]}` : String(w)}
                </option>
              ))}
            </select>
          </Field>
          <ValueField
            stacked
            label="Line height"
            display={t.lineHeight === null ? 'normal' : formatNumber(t.lineHeight)}
            number={t.lineHeight ?? Math.round(t.fontSize * 1.2)}
            step={1}
            edited={edited('line-height')}
            disabled={readOnly}
            suffix={
              t.lineHeight === null ? undefined : (
                <>
                  {unit('px')}
                  {rem(pxToRem(t.lineHeight, rootFontSize))}
                </>
              )
            }
            parse={(text) => parseLineHeight(text, rootFontSize)}
            toValue={(n) => parseLineHeight(`${n}px`, rootFontSize)}
            onCommit={(v) => write('line-height', v)}
          />
          <ValueField
            stacked
            label="Letter spacing"
            display={t.letterSpacing === null ? 'normal' : formatNumber(t.letterSpacing)}
            number={t.letterSpacing ?? 0}
            step={0.1}
            edited={edited('letter-spacing')}
            disabled={readOnly}
            suffix={t.letterSpacing === null ? undefined : unit('px')}
            parse={parseLetterSpacing}
            toValue={(n) => parseLetterSpacing(`${n}px`)}
            onCommit={(v) => write('letter-spacing', v)}
          />
        </div>

        <dl className="grid grid-cols-[72px_1fr] items-center gap-x-2 gap-y-1.5">
          <dt className="text-neutral-500">Declared</dt>
          <dd className="truncate font-mono" title={t.declaredFamilies.join(', ')}>
            {t.declaredFamilies.join(', ')}
          </dd>
          <dt className="text-neutral-500">Transform</dt>
          <dd className="font-mono">{t.textTransform}</dd>
          <dt className="text-neutral-500">Contrast</dt>
          <dd className="flex flex-wrap items-center gap-1">
            <span className="font-mono">{`${t.contrast.ratio}:1`}</span>
            <Badge ok={t.contrast.aa}>AA</Badge>
            <Badge ok={t.contrast.aaa}>AAA</Badge>
            {t.contrast.largeText && <span className="text-neutral-500">large text</span>}
            {t.contrast.gradient ? (
              <span className="text-neutral-500">(lowest point of gradient)</span>
            ) : (
              t.contrast.approximate && <span className="text-neutral-500">(approx., image or pattern behind)</span>
            )}
          </dd>
        </dl>
      </div>
    </Section>
  );
}
