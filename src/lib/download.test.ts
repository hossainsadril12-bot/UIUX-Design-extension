import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { downloadText } from './download';

const original = { create: URL.createObjectURL, revoke: URL.revokeObjectURL };
const create = vi.fn((_blob: Blob) => 'blob:pixel-lens/1');
const revoke = vi.fn((_url: string) => {});
let clicked: { href: string; download: string; connected: boolean; inside: boolean }[];
let container: HTMLElement;

beforeEach(() => {
  vi.useFakeTimers();
  create.mockClear();
  revoke.mockClear();
  Object.assign(URL, { createObjectURL: create, revokeObjectURL: revoke });
  document.body.innerHTML = '<div id="panel"></div>';
  container = document.getElementById('panel')!;
  clicked = [];
  vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (this: HTMLAnchorElement) {
    clicked.push({
      href: this.getAttribute('href') ?? '',
      download: this.download,
      connected: this.isConnected,
      inside: container.contains(this),
    });
  });
});

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
  Object.assign(URL, { createObjectURL: original.create, revokeObjectURL: original.revoke });
  document.body.innerHTML = '';
});

describe('downloadText', () => {
  it('saves the text through a Blob URL without any network request', async () => {
    downloadText('div-component.html', '<p>Hi</p>', 'text/html', container);
    expect(clicked).toEqual([{ href: 'blob:pixel-lens/1', download: 'div-component.html', connected: true, inside: true }]);
    const blob = create.mock.calls[0]?.[0];
    expect(blob?.type).toBe('text/html;charset=utf-8');
    expect(await blob?.text()).toBe('<p>Hi</p>');
    expect(container.children).toHaveLength(0);
  });

  it('frees the Blob URL a second later', () => {
    downloadText('a.md', 'x', 'text/markdown', container);
    vi.advanceTimersByTime(999);
    expect(revoke).not.toHaveBeenCalled();
    vi.advanceTimersByTime(1);
    expect(revoke).toHaveBeenCalledWith('blob:pixel-lens/1');
  });

  it('removes the link and still frees the URL when click throws', () => {
    vi.mocked(HTMLAnchorElement.prototype.click).mockImplementation(() => {
      throw new Error('blocked');
    });
    expect(() => downloadText('a.md', 'x', 'text/markdown', container)).toThrow('blocked');
    expect(container.children).toHaveLength(0);
    vi.advanceTimersByTime(1000);
    expect(revoke).toHaveBeenCalledWith('blob:pixel-lens/1');
  });

  it('replaces path separators and control characters in the file name', () => {
    downloadText('../a\\b/c\u0000d\ne.md', 'x', 'text/markdown', container);
    expect(clicked[0]?.download).toBe('..-a-b-c-d-e.md');
  });

  it('falls back to download.txt for an empty name', () => {
    downloadText('', 'x', 'text/markdown', container);
    expect(clicked[0]?.download).toBe('download.txt');
  });
});
