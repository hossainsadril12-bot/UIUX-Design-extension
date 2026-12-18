import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

vi.mock('../lib/trust', () => ({ isTrusted: vi.fn(() => true) }));
import { isTrusted } from '../lib/trust';
import { PanelTabs } from './PanelTabs';

describe('PanelTabs', () => {
  it('marks the selected tab and switches on trusted clicks only', () => {
    const onTab = vi.fn();
    render(<PanelTabs tab="element" onTab={onTab} />);
    expect(screen.getByRole('tab', { name: 'Element' }).getAttribute('aria-selected')).toBe('true');
    fireEvent.click(screen.getByRole('tab', { name: 'Page' }));
    expect(onTab).toHaveBeenCalledWith('page');
    vi.mocked(isTrusted).mockReturnValue(false);
    fireEvent.click(screen.getByRole('tab', { name: 'Page' }));
    expect(onTab).toHaveBeenCalledTimes(1);
  });
});
