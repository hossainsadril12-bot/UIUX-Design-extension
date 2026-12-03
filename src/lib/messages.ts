export type ToContentMessage = { type: 'toggle-panel' };
export type ToBackgroundMessage = { type: 'capture-visible-tab' };
export type CaptureResponse = { ok: true; dataUrl: string } | { ok: false; error: string };

function hasType(value: unknown, type: string): boolean {
  return (
    typeof value === 'object' &&
    value !== null &&
    (value as { type?: unknown }).type === type
  );
}

export function isToggleMessage(value: unknown): value is ToContentMessage {
  return hasType(value, 'toggle-panel');
}

export function isCaptureMessage(value: unknown): value is ToBackgroundMessage {
  return hasType(value, 'capture-visible-tab');
}
