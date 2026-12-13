import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

vi.mock('../lib/clipboard', () => ({ copyText: vi.fn(async () => true) }));
vi.mock('../lib/trust', () => ({ isTrusted: vi.fn(() => true) }));

import { copyText } from '../lib/clipboard';
import { isTrusted } from '../lib/trust';
import { CopyValue } from './CopyValue';

describe('CopyValue', () => {
  it('copies the value and shows confirmation', async () => {
    render(<CopyValue value="#ff0000" />);
    fireEvent.click(screen.getByRole('button', { name: '#ff0000' }));
    expect(copyText).toHaveBeenCalledWith('#ff0000');
    expect(await screen.findByText('Copied')).toBeTruthy();
  });

  it('ignores an untrusted click', () => {
    vi.mocked(copyText).mockClear();
    vi.mocked(isTrusted).mockReturnValueOnce(false);
    render(<CopyValue value="#00ff00" />);
    fireEvent.click(screen.getByRole('button', { name: '#00ff00' }));
    expect(copyText).not.toHaveBeenCalled();
  });

  it('shows a custom label but copies the value', () => {
    render(<CopyValue value="16px" label="16" />);
    fireEvent.click(screen.getByRole('button', { name: '16' }));
    expect(copyText).toHaveBeenCalledWith('16px');
  });
});
