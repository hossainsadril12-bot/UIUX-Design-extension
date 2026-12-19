import { act, renderHook, waitFor } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import type { ScanResult } from '../../lib/scan/types';

const saved = vi.hoisted(() => ({ value: 3 as unknown, writes: [] as unknown[] }));
vi.mock('../../lib/theme', () => ({
  mergeDeltaEItem: {
    getValue: () => Promise.resolve(saved.value),
    setValue: (v: unknown) => {
      saved.writes.push(v);
      return Promise.resolve();
    },
  },
}));

import { usePageScan } from './usePageScan';

const blue = (id: string) => ({
  element: Object.assign(document.createElement('div'), { id }),
  values: { colors: [{ role: 'background' as const, color: { r: 37, g: 99, b: 235, a: 1 } }], text: null, spacing: [8], radius: [] },
});
const result = (cancelled = false): ScanResult => ({ entries: [blue('a'), blue('b')], done: 2, total: 2, cancelled, finishedAt: 1 });
const host = document.createElement('div');
const makeDeps = () => ({ style: () => ({ getPropertyValue: () => '' }), size: () => ({ width: 1, height: 1 }), renderedFamily: (s: string) => s, skip: () => false });

describe('usePageScan', () => {
  it('starts idle, scans, and builds palette and scales', async () => {
    const scan = vi.fn((_doc, _deps, opts) => {
      opts.onProgress({ done: 1, total: 2 });
      return Promise.resolve(result());
    });
    const { result: hook } = renderHook(() => usePageScan(host, { scan, makeDeps }));
    expect(hook.current.status).toBe('idle');
    act(() => hook.current.start());
    await waitFor(() => expect(hook.current.status).toBe('done'));
    expect(hook.current.palette!.accent[0]!.count).toBe(2);
    expect(hook.current.data!.spacing.map((c) => c.value)).toEqual(['8px']);
  });

  it('loads the saved Merge ΔE and saves a new one without rescanning', async () => {
    const scan = vi.fn(() => Promise.resolve(result()));
    const { result: hook } = renderHook(() => usePageScan(host, { scan, makeDeps }));
    await waitFor(() => expect(hook.current.mergeDeltaE).toBe(3));
    act(() => hook.current.start());
    await waitFor(() => expect(hook.current.status).toBe('done'));
    act(() => hook.current.setMergeDeltaE(0));
    expect(hook.current.mergeDeltaE).toBe(0);
    expect(saved.writes).toContain(0);
    expect(scan).toHaveBeenCalledTimes(1);
  });

  it('marks a cancelled scan and passes isCancelled to the walker', async () => {
    let isCancelled: () => boolean = () => false;
    const scan = vi.fn((_d, _deps, opts) => {
      isCancelled = opts.isCancelled;
      return new Promise<ScanResult>((resolve) => setTimeout(() => resolve(result(isCancelled())), 0));
    });
    const { result: hook } = renderHook(() => usePageScan(host, { scan, makeDeps }));
    act(() => hook.current.start());
    act(() => hook.current.cancel());
    expect(isCancelled()).toBe(true);
    await waitFor(() => expect(hook.current.status).toBe('cancelled'));
    expect(hook.current.data!.result.entries).toHaveLength(2);
  });

  it('goes to error when a scan rejects and lets start run again', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const scan = vi.fn().mockRejectedValueOnce(new Error('boom')).mockResolvedValue(result());
    const { result: hook } = renderHook(() => usePageScan(host, { scan, makeDeps }));
    act(() => hook.current.start());
    await waitFor(() => expect(hook.current.status).toBe('error'));
    expect(warn).toHaveBeenCalledWith('[Pixel Lens] page scan failed', expect.any(Error));
    warn.mockRestore();
    act(() => hook.current.start());
    await waitFor(() => expect(hook.current.status).toBe('done'));
    expect(scan).toHaveBeenCalledTimes(2);
  });

  it('recovers when makeDeps throws synchronously', async () => {
    const bad = vi.fn().mockImplementationOnce(() => { throw new Error('deps'); }).mockImplementation(makeDeps);
    const scan = vi.fn(() => Promise.resolve(result()));
    const { result: hook } = renderHook(() => usePageScan(host, { scan, makeDeps: bad }));
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    act(() => hook.current.start());
    expect(hook.current.status).toBe('error');
    warn.mockRestore();
    act(() => hook.current.start());
    await waitFor(() => expect(hook.current.status).toBe('done'));
  });

  it('ignores an invalid merge value', async () => {
    saved.writes.length = 0;
    const { result: hook } = renderHook(() => usePageScan(host, { scan: vi.fn(), makeDeps }));
    await waitFor(() => expect(hook.current.mergeDeltaE).toBe(3));
    act(() => hook.current.setMergeDeltaE(Number.NaN));
    act(() => hook.current.setMergeDeltaE(99));
    expect(hook.current.mergeDeltaE).toBe(3);
    expect(saved.writes).toEqual([]);
  });

  it('ignores start while a scan is running and clears old data on rescan', async () => {
    let finish: (r: ScanResult) => void = () => {};
    const scan = vi.fn(() => new Promise<ScanResult>((resolve) => (finish = resolve)));
    const { result: hook } = renderHook(() => usePageScan(host, { scan, makeDeps }));
    act(() => hook.current.start());
    act(() => hook.current.start());
    expect(scan).toHaveBeenCalledTimes(1);
    await act(async () => finish(result()));
    expect(hook.current.data).not.toBeNull();
    act(() => hook.current.start());
    expect(hook.current.data).toBeNull();
    expect(hook.current.status).toBe('scanning');
  });
});
