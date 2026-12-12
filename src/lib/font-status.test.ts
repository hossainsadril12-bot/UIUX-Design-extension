// src/lib/font-status.test.ts
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  ALL_WEIGHTS,
  googleFontStatus,
  hasLocalFontAccess,
  listLocalFamilies,
  localFontStatus,
  pageFontFamilies,
  pageFontWeights,
  waitForLink,
} from './font-status';
import { FONT_LINK_ATTR, fontLinkFor, syncFontLinks } from './google-fonts';

afterEach(() => {
  document.head.innerHTML = '';
  vi.useRealTimers();
});

const fakeDoc = (faces: { family: string; weight: string }[], load: () => Promise<unknown[]> = () => Promise.resolve([])) =>
  ({
    fonts: { forEach: (cb: (f: { family: string; weight: string }) => void) => faces.forEach(cb), load },
    querySelectorAll: (s: string) => document.querySelectorAll(s),
  }) as unknown as Document;

const addLink = (family: string) => {
  const link = document.createElement('link');
  link.setAttribute(FONT_LINK_ATTR, family);
  document.head.appendChild(link);
  return link;
};

describe('waitForLink', () => {
  it('resolves true on load and false on error', async () => {
    const a = addLink('A');
    const pa = waitForLink(a, 1000);
    a.dispatchEvent(new Event('load'));
    expect(await pa).toBe(true);
    const b = addLink('B');
    const pb = waitForLink(b, 1000);
    b.dispatchEvent(new Event('error'));
    expect(await pb).toBe(false);
  });
  it('resolves false on timeout', async () => {
    vi.useFakeTimers();
    const p = waitForLink(addLink('C'), 50);
    vi.advanceTimersByTime(60);
    expect(await p).toBe(false);
  });
});

describe('googleFontStatus', () => {
  const ownLink = (family: string) => {
    syncFontLinks(document, ['Lora', 'Inter']);
    return fontLinkFor(document, family)!;
  };

  it('ok when the link loads and faces load', async () => {
    const link = ownLink('Lora');
    const doc = fakeDoc([], () => Promise.resolve([{}]));
    const p = googleFontStatus(doc, 'Lora', 1000);
    link.dispatchEvent(new Event('load'));
    expect(await p).toBe('ok');
  });
  it('blocked when the link is missing, fails, or no faces load', async () => {
    expect(await googleFontStatus(fakeDoc([]), 'Lora', 10)).toBe('blocked');
    const link = ownLink('Lora');
    const p = googleFontStatus(fakeDoc([]), 'Lora', 1000);
    link.dispatchEvent(new Event('load'));
    expect(await p).toBe('blocked');
    const bad = ownLink('Inter');
    const p2 = googleFontStatus(fakeDoc([], () => Promise.reject(new Error('csp'))), 'Inter', 1000);
    bad.dispatchEvent(new Event('load'));
    expect(await p2).toBe('blocked');
  });

  it('ignores a page-planted link that carries our attribute (M4)', async () => {
    const planted = addLink('Lora');
    const p = googleFontStatus(fakeDoc([], () => Promise.resolve([{}])), 'Lora', 10);
    planted.dispatchEvent(new Event('load'));
    expect(await p).toBe('blocked');
  });
});

describe('weights and families', () => {
  it('lists all nine weights', () => {
    expect(ALL_WEIGHTS).toEqual([100, 200, 300, 400, 500, 600, 700, 800, 900]);
  });
  it('reads single weights and ranges for one family', () => {
    const doc = fakeDoc([
      { family: '"Inter"', weight: '400' },
      { family: 'Inter', weight: '700' },
      { family: 'Lora', weight: '300 500' },
    ]);
    expect(pageFontWeights(doc, 'inter')).toEqual([400, 700]);
    expect(pageFontWeights(doc, 'Lora')).toEqual([300, 400, 500]);
    expect(pageFontWeights(doc, 'Nope')).toEqual([]);
  });
  it('reads keyword weights normal and bold (M5)', () => {
    const doc = fakeDoc([
      { family: 'Inter', weight: 'normal' },
      { family: 'Inter', weight: 'bold' },
      { family: 'Lora', weight: 'normal bold' },
    ]);
    expect(pageFontWeights(doc, 'Inter')).toEqual([400, 700]);
    expect(pageFontWeights(doc, 'Lora')).toEqual([400, 500, 600, 700]);
  });
  it('lists page families without quotes or duplicates', () => {
    const doc = fakeDoc([
      { family: '"Inter"', weight: '400' },
      { family: 'Inter', weight: '700' },
      { family: 'Lora', weight: '400' },
      { family: 'serif', weight: '400' },
    ]);
    expect(pageFontFamilies(doc)).toEqual(['Inter', 'Lora']);
  });
  it('localFontStatus uses the availability check', () => {
    expect(localFontStatus('Arial', () => true)).toBe('ok');
    expect(localFontStatus('Nope', () => false)).toBe('missing');
  });
});

describe('local fonts', () => {
  it('detects the API and lists unique sorted families', async () => {
    const win = { queryLocalFonts: () => Promise.resolve([{ family: 'Zed' }, { family: 'Arial' }, { family: 'Zed' }]) } as unknown as Window;
    expect(hasLocalFontAccess(win)).toBe(true);
    expect(hasLocalFontAccess({} as Window)).toBe(false);
    expect(await listLocalFamilies(win)).toEqual(['Arial', 'Zed']);
  });
  it('returns [] when permission is denied', async () => {
    const win = { queryLocalFonts: () => Promise.reject(new Error('denied')) } as unknown as Window;
    expect(await listLocalFamilies(win)).toEqual([]);
  });
});
