import type { ReactNode } from 'react';
import type { FontSourceKind, TypographyInfo } from '../../lib/types';
import { formatPx, pxToRem } from '../../lib/units';
import { CopyValue } from '../CopyValue';
import { Section } from '../Section';

const SOURCE_LABEL: Record<FontSourceKind, string> = {
  google: 'Google Fonts',
  adobe: 'Adobe Fonts',
  'self-hosted': 'Self-hosted',
  system: 'System / local',
};

function Row({ label, children }: { label: string; children: ReactNode }) {
  return (
    <>
      <dt className="text-neutral-500">{label}</dt>
      <dd className="flex flex-wrap items-center gap-1">{children}</dd>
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

export function TypographySection({
  typography: t,
  rootFontSize,
}: {
  typography: TypographyInfo | null;
  rootFontSize: number;
}) {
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
        <Row label="Font">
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
        <Row label="Size">
          <CopyValue value={formatPx(t.fontSize)} />
          <CopyValue value={pxToRem(t.fontSize, rootFontSize)} />
        </Row>
        <Row label="Weight">
          <CopyValue value={String(t.fontWeight)} />
        </Row>
        <Row label="Line height">
          {t.lineHeight === null ? (
            <span className="font-mono">normal</span>
          ) : (
            <>
              <CopyValue value={formatPx(t.lineHeight)} />
              <CopyValue value={pxToRem(t.lineHeight, rootFontSize)} />
            </>
          )}
        </Row>
        <Row label="Letter spacing">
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
