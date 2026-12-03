import { isCaptureMessage, type CaptureResponse } from './messages';

export interface CaptureSender {
  id?: string;
  tab?: { windowId: number; active?: boolean };
}

/**
 * Handles a capture request from a content script. Returns true when the response
 * is sent asynchronously (keeps the message channel open).
 */
export function handleCapture(
  message: unknown,
  sender: CaptureSender,
  sendResponse: (response: CaptureResponse) => void,
  captureWindow: (windowId: number) => Promise<string>,
  ownId: string,
): boolean {
  if (!isCaptureMessage(message)) return false;
  if (sender.id !== ownId || !sender.tab || sender.tab.active !== true) {
    sendResponse({ ok: false, error: 'Capture not allowed' });
    return false;
  }
  captureWindow(sender.tab.windowId)
    .then((dataUrl) => sendResponse({ ok: true, dataUrl }))
    .catch(() => sendResponse({ ok: false, error: 'Capture failed' }));
  return true;
}
