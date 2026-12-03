import { describe, expect, it, vi } from 'vitest';
import { handleCapture, type CaptureSender } from './capture-handler';

const OWN = 'ext-id';
const run = (message: unknown, sender: CaptureSender) => {
  const capture = vi.fn(() => Promise.resolve('data:image/png;base64,AAA'));
  const sendResponse = vi.fn();
  const keep = handleCapture(message, sender, sendResponse, capture, OWN);
  return { capture, sendResponse, keep };
};

describe('handleCapture', () => {
  it('captures only the sender window and keeps the channel open (positive control)', async () => {
    const { capture, sendResponse, keep } = run(
      { type: 'capture-visible-tab' },
      { id: OWN, tab: { windowId: 7, active: true } },
    );
    expect(keep).toBe(true);
    expect(capture).toHaveBeenCalledWith(7);
    await vi.waitFor(() =>
      expect(sendResponse).toHaveBeenCalledWith({ ok: true, dataUrl: 'data:image/png;base64,AAA' }),
    );
  });

  it('refuses a sender from another extension', () => {
    const { capture, sendResponse, keep } = run(
      { type: 'capture-visible-tab' },
      { id: 'other', tab: { windowId: 7, active: true } },
    );
    expect(capture).not.toHaveBeenCalled();
    expect(keep).toBe(false);
    expect(sendResponse).toHaveBeenCalledWith({ ok: false, error: 'Capture not allowed' });
  });

  it('refuses a sender whose tab is not active (I1a)', () => {
    for (const active of [false, undefined]) {
      const { capture, sendResponse, keep } = run(
        { type: 'capture-visible-tab' },
        { id: OWN, tab: { windowId: 7, active } },
      );
      expect(capture).not.toHaveBeenCalled();
      expect(keep).toBe(false);
      expect(sendResponse).toHaveBeenCalledWith({ ok: false, error: 'Capture not allowed' });
    }
  });

  it('refuses a sender without a tab', () => {
    const { capture, sendResponse } = run({ type: 'capture-visible-tab' }, { id: OWN });
    expect(capture).not.toHaveBeenCalled();
    expect(sendResponse).toHaveBeenCalledWith({ ok: false, error: 'Capture not allowed' });
  });

  it('ignores other messages', () => {
    const { capture, sendResponse, keep } = run({ type: 'x' }, { id: OWN, tab: { windowId: 1, active: true } });
    expect(keep).toBe(false);
    expect(capture).not.toHaveBeenCalled();
    expect(sendResponse).not.toHaveBeenCalled();
  });

  it('returns a plain error when capture fails', async () => {
    const sendResponse = vi.fn();
    handleCapture(
      { type: 'capture-visible-tab' },
      { id: OWN, tab: { windowId: 1, active: true } },
      sendResponse,
      () => Promise.reject(new Error('boom\n at stack')),
      OWN,
    );
    await vi.waitFor(() =>
      expect(sendResponse).toHaveBeenCalledWith({ ok: false, error: 'Capture failed' }),
    );
  });
});
