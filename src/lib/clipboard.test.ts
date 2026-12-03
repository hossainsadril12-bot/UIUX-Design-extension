import { afterEach, describe, expect, it, vi } from 'vitest';
import { copyText } from './clipboard';

const setClipboard = (writeText: (text: string) => Promise<void>) => {
  Object.defineProperty(navigator, 'clipboard', { value: { writeText }, configurable: true });
};

afterEach(() => {
  vi.restoreAllMocks();
});

describe('copyText', () => {
  it('uses the async clipboard API', async () => {
    const writeText = vi.fn(async () => undefined);
    setClipboard(writeText);
    await expect(copyText('#ff0000')).resolves.toBe(true);
    expect(writeText).toHaveBeenCalledWith('#ff0000');
  });

  it('falls back to execCommand and cleans up', async () => {
    setClipboard(async () => {
      throw new Error('denied');
    });
    const exec = vi.fn(() => true);
    document.execCommand = exec;
    await expect(copyText('16px')).resolves.toBe(true);
    expect(exec).toHaveBeenCalledWith('copy');
    expect(document.querySelector('textarea')).toBeNull();
  });

  it('returns false when both methods fail', async () => {
    setClipboard(async () => {
      throw new Error('denied');
    });
    document.execCommand = vi.fn(() => false);
    await expect(copyText('x')).resolves.toBe(false);
  });
});
