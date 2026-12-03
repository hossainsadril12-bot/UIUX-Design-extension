import { describe, expect, it } from 'vitest';
import { isCaptureMessage, isToggleMessage } from './messages';

describe('isToggleMessage', () => {
  it('accepts the toggle message', () => {
    expect(isToggleMessage({ type: 'toggle-panel' })).toBe(true);
  });
  it('rejects other values', () => {
    expect(isToggleMessage({ type: 'other' })).toBe(false);
    expect(isToggleMessage(null)).toBe(false);
    expect(isToggleMessage('toggle-panel')).toBe(false);
  });
});

describe('isCaptureMessage', () => {
  it('accepts the capture message', () => {
    expect(isCaptureMessage({ type: 'capture-visible-tab' })).toBe(true);
  });
  it('rejects other values', () => {
    expect(isCaptureMessage({ type: 'toggle-panel' })).toBe(false);
    expect(isCaptureMessage(undefined)).toBe(false);
  });
});
