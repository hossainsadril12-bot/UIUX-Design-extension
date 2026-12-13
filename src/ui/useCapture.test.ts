import { act, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('../lib/capture/run', () => ({ runCapture: vi.fn() }));
vi.mock('../lib/trust', () => ({ isTrusted: vi.fn(() => true) }));

import { runCapture } from '../lib/capture/run';
import { isTrusted } from '../lib/trust';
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
  describe('a capture that is no longer wanted', () => {
    const elementProps: Props = { scope: 'element', selected: a, editVersion: 0, pageRequest: 0 };
    const start = async () => {
      const pending = deferred<CaptureResult>();
      vi.mocked(runCapture).mockReturnValueOnce(pending.promise);
      const view = renderCapture({ ...elementProps, selected: a }, 0);
      await act(() => vi.advanceTimersByTimeAsync(0));
      expect(runCapture).toHaveBeenCalledTimes(1);
      return { pending, ...view };
    };

    it('is never shown when its inputs are cleared and it resolves', async () => {
      const { pending, result, rerender } = await start();
      rerender({ ...elementProps, selected: null });
      await act(async () => pending.resolve({ ok: true, capture: sampleCapture() }));
      expect(result.current).toEqual({ status: 'idle' });
    });

    it('is never shown as an error when its inputs are cleared and it rejects', async () => {
      const { pending, result, rerender } = await start();
      rerender({ ...elementProps, selected: null });
      await act(async () => pending.reject(new Error('boom')));
      expect(result.current).toEqual({ status: 'idle' });
    });

    it('does not update state after unmount', async () => {
      const spy = vi.spyOn(console, 'error').mockImplementation(() => {});
      const { pending, result, unmount } = await start();
      unmount();
      await act(async () => pending.resolve({ ok: true, capture: sampleCapture() }));
      expect(result.current).toEqual({ status: 'working' });
      expect(spy).not.toHaveBeenCalled();
      spy.mockRestore();
    });

    it('does not show the old capture error once the selection changed', async () => {
      const second = deferred<CaptureResult>();
      const { pending, result, rerender } = await start();
      vi.mocked(runCapture).mockReturnValueOnce(second.promise);
      rerender({ ...elementProps, selected: b });
      await act(() => vi.advanceTimersByTimeAsync(0));
      await act(async () => pending.reject(new Error('boom')));
      expect(result.current).toEqual({ status: 'working' });
      const latest = sampleCapture();
      await act(async () => second.resolve({ ok: true, capture: latest }));
      expect(result.current).toEqual({ status: 'done', capture: latest });
    });
  });

  it('never returns a finished result for inputs other than the ones that produced it', async () => {
    vi.mocked(runCapture).mockResolvedValue({ ok: true, capture: sampleCapture() });
    const seen: Array<{ el: Element | null; status: string }> = [];
    const { rerender } = renderHook(
      (p: Props) => {
        const state = useCapture(p.scope, p.selected, host, p.editVersion, p.pageRequest, 0);
        seen.push({ el: p.selected, status: state.status });
        return state;
      },
      { initialProps: { scope: 'element', selected: a, editVersion: 0, pageRequest: 0 } as Props },
    );
    await act(() => vi.advanceTimersByTimeAsync(0));
    expect(seen.at(-1)).toEqual({ el: a, status: 'done' });
    vi.mocked(runCapture).mockReturnValue(new Promise(() => {}));
    rerender({ scope: 'element', selected: b, editVersion: 0, pageRequest: 0 });
    rerender({ scope: 'element', selected: null, editVersion: 0, pageRequest: 0 });
    expect(seen.filter((s) => s.el === b).map((s) => s.status)).not.toContain('done');
    expect(seen.filter((s) => s.el === null).map((s) => s.status)).not.toContain('done');
  });

  describe('hovered element', () => {
    let hovered: boolean;
    const renderHovered = (selected: Element | null = a) =>
      renderHook((p: Props) => useCapture(p.scope, p.selected, host, p.editVersion, p.pageRequest, 300, () => hovered), {
        initialProps: { scope: 'element', selected, editVersion: 0, pageRequest: 0 } as Props,
      });

    beforeEach(() => {
      hovered = true;
      vi.mocked(isTrusted).mockReturnValue(true);
      vi.mocked(runCapture).mockResolvedValue({ ok: true, capture: sampleCapture() });
    });

    it('waits while the pointer is over the element, then captures after it leaves', async () => {
      const { result } = renderHovered();
      await act(() => vi.advanceTimersByTimeAsync(1000));
      expect(result.current).toEqual({ status: 'waiting' });
      expect(runCapture).not.toHaveBeenCalled();
      hovered = false;
      act(() => {
        a.dispatchEvent(new Event('pointerleave'));
      });
      expect(result.current).toEqual({ status: 'working' });
      await act(() => vi.advanceTimersByTimeAsync(300));
      expect(runCapture).toHaveBeenCalledWith({ scope: 'element', element: a }, host);
      expect(result.current.status).toBe('done');
    });

    it('also starts when the pointer moves outside the element, but not while it moves inside', async () => {
      a.innerHTML = '<span id="inner"></span>';
      renderHovered();
      await act(() => vi.advanceTimersByTimeAsync(1000));
      act(() => {
        document.getElementById('inner')!.dispatchEvent(new Event('pointermove', { bubbles: true }));
      });
      await act(() => vi.advanceTimersByTimeAsync(1000));
      expect(runCapture).not.toHaveBeenCalled();
      hovered = false;
      act(() => {
        b.dispatchEvent(new Event('pointermove', { bubbles: true }));
      });
      await act(() => vi.advanceTimersByTimeAsync(300));
      expect(runCapture).toHaveBeenCalledTimes(1);
    });

    it('ignores an untrusted pointer event', async () => {
      vi.mocked(isTrusted).mockReturnValue(false);
      const { result } = renderHovered();
      await act(() => vi.advanceTimersByTimeAsync(1000));
      act(() => {
        a.dispatchEvent(new Event('pointerleave'));
      });
      await act(() => vi.advanceTimersByTimeAsync(1000));
      expect(result.current).toEqual({ status: 'waiting' });
      expect(runCapture).not.toHaveBeenCalled();
    });

    it('removes its listeners when the inputs change or the hook unmounts', async () => {
      const add = vi.spyOn(a, 'addEventListener');
      const remove = vi.spyOn(a, 'removeEventListener');
      const docRemove = vi.spyOn(document, 'removeEventListener');
      const { unmount } = renderHovered();
      await act(() => vi.advanceTimersByTimeAsync(10));
      expect(add).toHaveBeenCalledWith('pointerleave', expect.any(Function));
      unmount();
      expect(remove).toHaveBeenCalledWith('pointerleave', add.mock.calls[0]![1]);
      expect(docRemove).toHaveBeenCalledWith('pointermove', expect.any(Function));
      hovered = false;
      a.dispatchEvent(new Event('pointerleave'));
      await vi.advanceTimersByTimeAsync(1000);
      expect(runCapture).not.toHaveBeenCalled();
    });

    it('captures straight away when the element is not hovered', async () => {
      hovered = false;
      renderHovered();
      await act(() => vi.advanceTimersByTimeAsync(300));
      expect(runCapture).toHaveBeenCalledTimes(1);
    });

    it('goes back to waiting when the pointer returns before the timer fires', async () => {
      hovered = false;
      const { result } = renderHovered();
      await act(() => vi.advanceTimersByTimeAsync(100));
      expect(result.current).toEqual({ status: 'working' });
      hovered = true;
      await act(() => vi.advanceTimersByTimeAsync(200));
      expect(result.current).toEqual({ status: 'waiting' });
      expect(runCapture).not.toHaveBeenCalled();
      hovered = false;
      act(() => {
        a.dispatchEvent(new Event('pointerleave'));
      });
      await act(() => vi.advanceTimersByTimeAsync(300));
      expect(runCapture).toHaveBeenCalledTimes(1);
    });

    it('does not wait for a whole-page capture', async () => {
      renderHook(() => useCapture('page', null, host, 0, 1, 300, () => true));
      await act(() => vi.advanceTimersByTimeAsync(0));
      expect(runCapture).toHaveBeenCalledWith({ scope: 'page', doc: document }, host);
    });
  });
});
