import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { mergeDeltaEItem } from '../../lib/theme';
import { createScanDeps } from '../../lib/scan/dom-deps';
import { DEFAULT_MERGE_DELTA_E, isMergeDeltaE } from '../../lib/scan/merge-delta';
import { aggregateColors, buildPalette, type ColorUsage, type Palette } from '../../lib/scan/palette';
import { collectRootColorVars } from '../../lib/scan/root-vars';
import { buildScale, type ScaleChip } from '../../lib/scan/scales';
import { buildTypeStyles, type TypeStyleRow } from '../../lib/scan/type-styles';
import type { ScanProgress, ScanResult } from '../../lib/scan/types';
import { runScan } from '../../lib/scan/walk';

const ignoreStorageError = () => {};

export type ScanStatus = 'idle' | 'scanning' | 'done' | 'cancelled' | 'error';

export interface PageScanData {
  result: ScanResult;
  usages: ColorUsage[];
  varNames: Map<string, string>;
  typeStyles: TypeStyleRow[];
  spacing: ScaleChip[];
  radius: ScaleChip[];
}

export interface PageScan {
  status: ScanStatus;
  progress: ScanProgress;
  data: PageScanData | null;
  /** Rebuilt from data.usages whenever mergeDeltaE changes; no rescan. */
  palette: Palette | null;
  mergeDeltaE: number;
  setMergeDeltaE: (value: number) => void;
  start: () => void; // also used for Rescan; replaces data
  cancel: () => void;
}

export function usePageScan(
  host: HTMLElement,
  deps: { scan?: typeof runScan; makeDeps?: typeof createScanDeps } = {},
): PageScan {
  const scan = deps.scan ?? runScan;
  const makeDeps = deps.makeDeps ?? createScanDeps;
  const [status, setStatus] = useState<ScanStatus>('idle');
  const [progress, setProgress] = useState<ScanProgress>({ done: 0, total: 0 });
  const [data, setData] = useState<PageScanData | null>(null);
  const [mergeDeltaE, setMerge] = useState(DEFAULT_MERGE_DELTA_E);
  const running = useRef(false);
  const cancelled = useRef(false);
  const mounted = useRef(true);

  useEffect(() => {
    mounted.current = true;
    cancelled.current = false;
    void mergeDeltaEItem.getValue().then((v) => {
      if (mounted.current && isMergeDeltaE(v)) setMerge(v);
    }, ignoreStorageError);
    return () => {
      mounted.current = false;
      cancelled.current = true;
    };
  }, []);

  const start = useCallback(() => {
    if (running.current) return;
    running.current = true;
    cancelled.current = false;
    setData(null);
    setProgress({ done: 0, total: 0 });
    setStatus('scanning');
    const fail = (err: unknown) => {
      running.current = false;
      console.warn('[Pixel Lens] page scan failed', err);
      if (mounted.current) setStatus('error');
    };
    let pending: Promise<ScanResult>;
    try {
      pending = scan(document, makeDeps(document, host), {
        onProgress: (p) => mounted.current && setProgress(p),
        isCancelled: () => cancelled.current,
      });
    } catch (err) {
      fail(err);
      return;
    }
    void pending.then((result) => {
      running.current = false;
      if (!mounted.current) return;
      const rootStyle = getComputedStyle(document.documentElement);
      setData({
        result,
        usages: aggregateColors(result.entries),
        varNames: collectRootColorVars(document, (n) => rootStyle.getPropertyValue(n).trim()),
        typeStyles: buildTypeStyles(result.entries),
        spacing: buildScale(result.entries, 'spacing'),
        radius: buildScale(result.entries, 'radius'),
      });
      setStatus(result.cancelled ? 'cancelled' : 'done');
    }).catch(fail);
  }, [scan, makeDeps, host]);

  const cancel = useCallback(() => {
    cancelled.current = true;
  }, []);

  const setMergeDeltaE = useCallback((value: number) => {
    if (!isMergeDeltaE(value)) return;
    setMerge(value);
    void mergeDeltaEItem.setValue(value).catch(ignoreStorageError);
  }, []);

  const palette = useMemo(
    () => (data ? buildPalette(data.usages, { mergeDeltaE, varNames: data.varNames }) : null),
    [data, mergeDeltaE],
  );

  return { status, progress, data, palette, mergeDeltaE, setMergeDeltaE, start, cancel };
}
