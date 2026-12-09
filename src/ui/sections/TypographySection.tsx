import type { ReactNode } from 'react';
import type { FontSourceKind, TypographyInfo } from '../../lib/types';
import { formatPx, pxToRem } from '../../lib/units';
import { CopyValue } from '../CopyValue';
import type { TypeProp } from '../drawers/TypographyDrawer';
import { Section } from '../Section';

const SOURCE_LABEL: Record<FontSourceKind, string> = {
  google: 'Google Fonts',
  adobe: 'Adobe Fonts',
  'self-hosted': 'Self-hosted',
  system: 'System / local',
};

function Row({
  label,
  children,
  edit,
}: {
  label: string;
  children: ReactNode;
  edit?: { prop: TypeProp; name: string; onEdit?: (p: TypeProp) => void; locked?: boolean; edited?: boolean };
}) {
  return (
    <>
      <dt className="text-neutral-500">{label}</dt>
      <dd
        data-edited={edit?.edited ? 'true' : undefined}
        className={`flex flex-wrap items-center gap-1 ${edit?.edited ? 'text-sky-600 dark:text-sky-400' : ''}`}
      >
        {children}
        {edit?.onEdit && (
          <button
            type="button"
            aria-label={`Edit ${edit.name}`}
            disabled={edit.locked}
            onClick={() => edit.onEdit?.(edit.prop)}
            className="ml-auto rounded px-1 text-neutral-400 hover:bg-neutral-100 hover:text-neutral-700 disabled:opacity-40 dark:hover:bg-neutral-800 dark:hover:text-neutral-200"
          >
            ✎
          </button>
        )}
      </dd>
    </>
  );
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

export interface TypographySectionProps {
  typography: TypographyInfo | null;
  rootFontSize: number;
  onEdit?: (focus: TypeProp) => void;
  locked?: boolean;
  isEdited?: (p: TypeProp) => boolean;
}

export function TypographySection({ typography: t, rootFontSize, onEdit, locked, isEdited }: TypographySectionProps) {
  const edit = (prop: TypeProp, name: string) => ({ prop, name, onEdit, locked, edited: isEdited?.(prop) ?? false });
  if (!t) {
    return (
      <Section title="Typography">
        <p className="text-neutral-500">No direct text in this element.</p>
      </Section>
    );
  }
  return (
    <Section title="Typography">
      <dl className="grid grid-cols-[84px_1fr] items-center gap-x-2 gap-y-1">
        <Row label="Font" edit={edit('font-family', 'font')}>
          <CopyValue value={t.renderedFamily} />
          {t.isFallback && (
            <span className="text-amber-600 dark:text-amber-400">
              Fallback (declared {t.declaredFamilies[0] ?? 'none'})
            </span>
          )}
        </Row>
        <Row label="Declared">
          <CopyValue value={t.declaredFamilies.join(', ')} />
        </Row>
        <Row label="Source">
          {t.source.url ? (
            <a
              href={t.source.url}
              target="_blank"
              rel="noreferrer"
              className="text-sky-600 underline dark:text-sky-400"
            >
              {SOURCE_LABEL[t.source.kind]}
            </a>
          ) : (
            <span>{SOURCE_LABEL[t.source.kind]}</span>
          )}
        </Row>
        <Row label="Size" edit={edit('font-size', 'size')}>
          <CopyValue value={formatPx(t.fontSize)} />
          <CopyValue value={pxToRem(t.fontSize, rootFontSize)} />
        </Row>
        <Row label="Weight" edit={edit('font-weight', 'weight')}>
          <CopyValue value={String(t.fontWeight)} />
        </Row>
        <Row label="Line height" edit={edit('line-height', 'line height')}>
          {t.lineHeight === null ? (
            <span className="font-mono">normal</span>
          ) : (
            <>
              <CopyValue value={formatPx(t.lineHeight)} />
              <CopyValue value={pxToRem(t.lineHeight, rootFontSize)} />
            </>
          )}
        </Row>
        <Row label="Letter spacing" edit={edit('letter-spacing', 'letter spacing')}>
          {t.letterSpacing === null ? (
            <span className="font-mono">normal</span>
          ) : (
            <CopyValue value={formatPx(t.letterSpacing)} />
          )}
        </Row>
        <Row label="Transform">
          <span className="font-mono">{t.textTransform}</span>
        </Row>
        <Row label="Color">
          <CopyValue value={t.color.hex} />
          {t.colorVariable && <CopyValue value={`var(${t.colorVariable})`} />}
        </Row>
        <Row label="Contrast">
          <span className="font-mono">{`${t.contrast.ratio}:1`}</span>
          <Badge ok={t.contrast.aa}>AA</Badge>
          <Badge ok={t.contrast.aaa}>AAA</Badge>
          {t.contrast.largeText && <span className="text-neutral-500">large text</span>}
          {t.contrast.approximate && <span className="text-neutral-500">(approx., image behind)</span>}
        </Row>
      </dl>
    </Section>
  );
}
