import { act, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('../lib/capture/run', () => ({ runCapture: vi.fn() }));

import { runCapture } from '../lib/capture/run';
import { sampleCapture, samplePageCapture } from '../lib/capture/test-fixtures';
import type { CaptureResult } from '../lib/capture/types';
import { useCapture, type CaptureScope } from './useCapture';

function deferred<T>() {
  let resolve!: (value: T) => void;
  let reject!: (error: unknown) => void;
  const promise = new Promise<T>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

type Props = { scope: CaptureScope; selected: Element | null; editVersion: number; pageRequest: number };
let host: HTMLElement;
let a: HTMLElement;
let b: HTMLElement;

const renderCapture = (initial: Props, delayMs = 300) =>
  renderHook((p: Props) => useCapture(p.scope, p.selected, host, p.editVersion, p.pageRequest, delayMs), {
    initialProps: initial,
  });

beforeEach(() => {
  vi.useFakeTimers();
  vi.mocked(runCapture).mockReset();
  document.body.innerHTML = '<div id="host"></div><div id="a"></div><div id="b"></div>';
  host = document.getElementById('host')!;
  a = document.getElementById('a')!;
  b = document.getElementById('b')!;
});

afterEach(() => {
  vi.useRealTimers();
  document.body.innerHTML = '';
});

describe('useCapture', () => {
  it('is idle with no selection', () => {
    const { result } = renderCapture({ scope: 'element', selected: null, editVersion: 0, pageRequest: 0 });
    expect(result.current).toEqual({ status: 'idle' });
    expect(runCapture).not.toHaveBeenCalled();
  });

  it('captures the selection after the delay', async () => {
    const capture = sampleCapture();
    vi.mocked(runCapture).mockResolvedValue({ ok: true, capture });
    const { result } = renderCapture({ scope: 'element', selected: a, editVersion: 0, pageRequest: 0 });
    expect(result.current).toEqual({ status: 'working' });
    await act(() => vi.advanceTimersByTimeAsync(299));
    expect(runCapture).not.toHaveBeenCalled();
    await act(() => vi.advanceTimersByTimeAsync(1));
    expect(runCapture).toHaveBeenCalledWith({ scope: 'element', element: a }, host);
    expect(result.current).toEqual({ status: 'done', capture });
  });

  it('reports a capture over the limit and a failed capture', async () => {
    vi.mocked(runCapture).mockResolvedValueOnce({ ok: false, reason: 'too-large', count: 5001 });
    const { result, rerender } = renderCapture({ scope: 'element', selected: a, editVersion: 0, pageRequest: 0 }, 0);
    await act(() => vi.advanceTimersByTimeAsync(0));
    expect(result.current).toEqual({ status: 'too-large', count: 5001 });
    vi.mocked(runCapture).mockRejectedValueOnce(new Error('boom'));
    rerender({ scope: 'element', selected: b, editVersion: 0, pageRequest: 0 });
    await act(() => vi.advanceTimersByTimeAsync(0));
    expect(result.current).toEqual({ status: 'error' });
  });

  it('ignores a result that arrives after the selection changed', async () => {
    const first = deferred<CaptureResult>();
    const second = deferred<CaptureResult>();
    vi.mocked(runCapture).mockReturnValueOnce(first.promise).mockReturnValueOnce(second.promise);
    const { result, rerender } = renderCapture({ scope: 'element', selected: a, editVersion: 0, pageRequest: 0 }, 0);
    await act(() => vi.advanceTimersByTimeAsync(0));
    rerender({ scope: 'element', selected: b, editVersion: 0, pageRequest: 0 });
    await act(() => vi.advanceTimersByTimeAsync(0));
    const latest = sampleCapture();
    await act(async () => second.resolve({ ok: true, capture: latest }));
    await act(async () => first.resolve({ ok: true, capture: samplePageCapture() }));
    expect(result.current).toEqual({ status: 'done', capture: latest });
  });

  it('captures again after an edit in element scope', async () => {
    vi.mocked(runCapture).mockResolvedValue({ ok: true, capture: sampleCapture() });
    const { rerender } = renderCapture({ scope: 'element', selected: a, editVersion: 0, pageRequest: 0 }, 0);
    await act(() => vi.advanceTimersByTimeAsync(0));
    rerender({ scope: 'element', selected: a, editVersion: 1, pageRequest: 0 });
    await act(() => vi.advanceTimersByTimeAsync(0));
    expect(runCapture).toHaveBeenCalledTimes(2);
  });

  it('in page scope captures the document once per request and ignores selection and edits', async () => {
    vi.mocked(runCapture).mockResolvedValue({ ok: true, capture: samplePageCapture() });
    const { rerender } = renderCapture({ scope: 'page', selected: null, editVersion: 0, pageRequest: 1 });
    await act(() => vi.advanceTimersByTimeAsync(0));
    expect(runCapture).toHaveBeenCalledWith({ scope: 'page', doc: document }, host);
    rerender({ scope: 'page', selected: a, editVersion: 3, pageRequest: 1 });
    await act(() => vi.advanceTimersByTimeAsync(300));
    expect(runCapture).toHaveBeenCalledTimes(1);
    rerender({ scope: 'page', selected: a, editVersion: 3, pageRequest: 2 });
    await act(() => vi.advanceTimersByTimeAsync(0));
    expect(runCapture).toHaveBeenCalledTimes(2);
  });
});
