import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { fakeStyle } from '../test-utils';
import { openCaptureSession, pageBackground, sourceLabel } from './dom-deps';

const frames = () => Array.from(document.documentElement.children).filter((c) => c.localName === 'iframe');

beforeEach(() => {
  // happy-dom has no FontFaceSet; real browsers do.
  Object.defineProperty(document, 'fonts', { value: { forEach: () => {} }, configurable: true });
});

afterEach(() => {
  document.head.innerHTML = '';
  document.body.innerHTML = '';
  frames().forEach((f) => f.remove());
});

describe('pure helpers', () => {
  it('sourceLabel maps font sources to Google, local or other', () => {
    expect(sourceLabel('google')).toBe('google');
    expect(sourceLabel('system')).toBe('local');
    expect(sourceLabel('adobe')).toBe('other');
    expect(sourceLabel('self-hosted')).toBe('other');
  });

  it('pageBackground takes the body colour, then the html colour, then white', () => {
    const clear = fakeStyle({ 'background-color': 'rgba(0, 0, 0, 0)' });
    expect(pageBackground(clear, fakeStyle({ 'background-color': 'rgb(249, 250, 251)' }))).toBe('#f9fafb');
    expect(pageBackground(fakeStyle({ 'background-color': 'rgb(1, 2, 3)' }), clear)).toBe('#010203');
    expect(pageBackground(clear, clear)).toBe('#ffffff');
    expect(pageBackground(null, null)).toBe('#ffffff');
  });
});

describe('openCaptureSession', () => {
  it('builds deps from the live page and removes the frame on dispose', async () => {
    document.head.innerHTML = '<style>.btn:hover { cursor: pointer; } .box { width: 40px; }</style>';
    document.body.innerHTML = '<div id="host"><p>panel</p></div><button class="btn box">Go</button>';
    const host = document.getElementById('host')!;
    const button = document.querySelector('button')!;
    const session = await openCaptureSession(document, host);
    const { deps } = session;
    expect(deps.isExcluded(host)).toBe(true);
    expect(deps.isExcluded(host.querySelector('p')!)).toBe(true);
    expect(deps.isExcluded(button)).toBe(false);
    expect(deps.stateRules).toEqual([{ state: 'hover', base: '.btn', declarations: { cursor: 'pointer' } }]);
    expect(deps.hasDeclaredSize(button)).toEqual({ width: true, height: false });
    expect(deps.fontSource('serif')).toBe('local');
    expect(deps.blockedSheets).toEqual([]);
    expect(deps.baseUrl).toBe(document.baseURI);
    expect(deps.defaults('div', false).getPropertyValue('display')).toBe('block');
    expect(frames()).toHaveLength(1);
    session.dispose();
    expect(frames()).toHaveLength(0);
  });

  it('removes the frame when setup fails after it opened', async () => {
    Object.defineProperty(document, 'fonts', {
      value: {
        forEach: () => {
          throw new Error('fonts unavailable');
        },
      },
      configurable: true,
    });
    await expect(openCaptureSession(document, null)).rejects.toThrow('fonts unavailable');
    expect(frames()).toHaveLength(0);
  });

  it('never captures the default-style frame, so selecting <html> skips it', async () => {
    const session = await openCaptureSession(document, null);
    const frame = frames()[0]!;
    expect(session.deps.isExcluded(frame)).toBe(true);
    expect(session.deps.isExcluded(document.body)).toBe(false);
    session.dispose();
  });
});
