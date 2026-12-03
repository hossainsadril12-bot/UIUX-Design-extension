import { act, renderHook } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { useInspector } from './useInspector';

let page: HTMLElement;
let host: HTMLElement;

beforeEach(() => {
  document.body.innerHTML = '<button id="page">Page</button><div id="host"><button id="own">Own</button></div>';
  page = document.getElementById('page')!;
  host = document.getElementById('host')!;
  document.elementFromPoint = vi.fn(() => page);
});

const click = () => new MouseEvent('click', { bubbles: true, cancelable: true, clientX: 5, clientY: 5, detail: 1 });

describe('useInspector', () => {
  it('locks the element under the pointer and blocks the page click', () => {
    const { result } = renderHook(() => useInspector(host, true));
    const event = click();
    act(() => {
      page.dispatchEvent(event);
    });
    expect(result.current.selected).toBe(page);
    expect(event.defaultPrevented).toBe(true);
  });

  it('ignores clicks inside the panel host', () => {
    const { result } = renderHook(() => useInspector(host, true));
    const event = click();
    act(() => {
      document.getElementById('own')!.dispatchEvent(event);
    });
    expect(result.current.selected).toBeNull();
    expect(event.defaultPrevented).toBe(false);
  });

  it('blocks keyboard-activated clicks (detail 0) without changing the selection', () => {
    const { result } = renderHook(() => useInspector(host, true));
    const first = click();
    act(() => {
      page.dispatchEvent(first);
    });
    expect(result.current.selected).toBe(page);
    const other = document.getElementById('host')!.parentElement!.appendChild(document.createElement('a'));
    document.elementFromPoint = vi.fn(() => other);
    const kb = new MouseEvent('click', { bubbles: true, cancelable: true, detail: 0, clientX: 0, clientY: 0 });
    act(() => {
      page.dispatchEvent(kb);
    });
    expect(kb.defaultPrevented).toBe(true);
    expect(result.current.selected).toBe(page);
  });

  it('does nothing when inactive', () => {
    const { result } = renderHook(() => useInspector(host, false));
    const event = click();
    act(() => {
      page.dispatchEvent(event);
    });
    expect(result.current.selected).toBeNull();
    expect(event.defaultPrevented).toBe(false);
  });
});
