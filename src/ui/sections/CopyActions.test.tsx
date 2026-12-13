import { act, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const prefs = vi.hoisted(() => ({ target: 'html-css' as unknown, format: 'html-css' as unknown, saved: [] as string[], fail: false }));
const stored = <T,>(value: () => T) => (prefs.fail ? Promise.reject(new Error('Extension context invalidated.')) : Promise.resolve(value()));
vi.mock('../../lib/theme', () => ({
  promptTargetItem: { getValue: () => stored(() => prefs.target), setValue: (v: string) => stored(() => void prefs.saved.push(v)) },
  codeFormatItem: { getValue: () => stored(() => prefs.format), setValue: (v: string) => stored(() => void prefs.saved.push(v)) },
}));
vi.mock('../../lib/trust', () => ({ isTrusted: vi.fn(() => true) }));
vi.mock('../../lib/clipboard', () => ({ copyText: vi.fn(async () => true) }));
vi.mock('../../lib/download', () => ({ downloadText: vi.fn() }));
vi.mock('../../lib/prompt/render', async (importOriginal) => {
  const original = await importOriginal<typeof import('../../lib/prompt/render')>();
  return { ...original, renderPrompt: vi.fn(original.renderPrompt) };
});

import { sampleCapture } from '../../lib/capture/test-fixtures';
import { copyText } from '../../lib/clipboard';
import { renderJsx } from '../../lib/codegen/jsx';
import { renderHtmlDocument } from '../../lib/codegen/html';
import { downloadText } from '../../lib/download';
import { renderPrompt } from '../../lib/prompt/render';
import { isTrusted } from '../../lib/trust';
import { CopyActions } from './CopyActions';

const card = sampleCapture();
const button = (name: string) => screen.getByRole('button', { name });

beforeEach(() => {
  vi.mocked(isTrusted).mockReturnValue(true);
  vi.mocked(copyText).mockClear();
  vi.mocked(copyText).mockResolvedValue(true);
  vi.mocked(downloadText).mockClear();
  prefs.target = 'html-css';
  prefs.format = 'html-css';
  prefs.saved = [];
  prefs.fail = false;
});

afterEach(() => {
  vi.useRealTimers();
});

describe('CopyActions', () => {
  it('does not render the prompt while the Code tab is shown', () => {
    const { rerender } = render(<CopyActions capture={card} />);
    expect(vi.mocked(renderPrompt)).toHaveBeenCalled();
    fireEvent.click(screen.getByRole('tab', { name: 'Code' }));
    vi.mocked(renderPrompt).mockClear();
    rerender(<CopyActions capture={sampleCapture()} />);
    expect(vi.mocked(renderPrompt)).not.toHaveBeenCalled();
    expect(screen.queryByText(/^Prompt size/)).toBeNull();
  });

  it('disables every action until there is a capture', () => {
    render(<CopyActions capture={null} />);
    expect((button('Copy prompt') as HTMLButtonElement).disabled).toBe(true);
    expect((button('Download .md') as HTMLButtonElement).disabled).toBe(true);
    expect(screen.queryByText(/^Prompt size/)).toBeNull();
  });

  it('copies the prompt for the saved target and confirms with its size', async () => {
    prefs.target = 'react-tailwind';
    render(<CopyActions capture={card} />);
    const select = screen.getByRole('combobox', { name: 'Prompt target' }) as HTMLSelectElement;
    await act(async () => {});
    expect(select.value).toBe('react-tailwind');
    const prompt = renderPrompt(card, 'react-tailwind');
    expect(screen.getByText(`Prompt size: ${prompt.length.toLocaleString('en-US')} characters`)).toBeTruthy();
    await act(async () => {
      fireEvent.click(button('Copy prompt'));
    });
    expect(copyText).toHaveBeenCalledWith(prompt);
    expect(screen.getByRole('status').textContent).toBe(`Copied prompt · ${prompt.length.toLocaleString('en-US')} characters`);
  });

  it('ignores a stored target that is not valid', async () => {
    prefs.target = 'vue';
    render(<CopyActions capture={card} />);
    await act(async () => {});
    expect((screen.getByRole('combobox', { name: 'Prompt target' }) as HTMLSelectElement).value).toBe('html-css');
  });

  it('saves a new target and keeps working when storage fails', async () => {
    render(<CopyActions capture={card} />);
    fireEvent.change(screen.getByRole('combobox', { name: 'Prompt target' }), { target: { value: 'react-css-modules' } });
    await act(async () => {});
    expect(prefs.saved).toEqual(['react-css-modules']);
    prefs.fail = true;
    fireEvent.change(screen.getByRole('combobox', { name: 'Prompt target' }), { target: { value: 'html-css' } });
    await act(async () => {});
    expect((screen.getByRole('combobox', { name: 'Prompt target' }) as HTMLSelectElement).value).toBe('html-css');
  });

  it('downloads the .md file from the Prompt tab', async () => {
    render(<CopyActions capture={card} />);
    await act(async () => {
      fireEvent.click(button('Download .md'));
    });
    const call = vi.mocked(downloadText).mock.calls[0];
    expect(call?.slice(0, 3)).toEqual(['div-component-prompt.md', renderPrompt(card, 'html-css'), 'text/markdown']);
    expect(screen.getByRole('status').textContent).toMatch(/^Downloaded div-component-prompt\.md · /);
  });

  it('Code tab: HTML + CSS actions, then React + CSS modules (saved)', async () => {
    render(<CopyActions capture={card} />);
    fireEvent.click(screen.getByRole('tab', { name: 'Code' }));
    expect(screen.getByRole('tab', { name: 'Code' }).getAttribute('aria-selected')).toBe('true');
    const panel = screen.getByRole('tabpanel');
    expect(within(panel).getAllByRole('button').map((b) => b.textContent)).toEqual(['Copy HTML', 'Copy CSS', 'Download .html']);
    await act(async () => {
      fireEvent.click(button('Download .html'));
    });
    expect(vi.mocked(downloadText).mock.calls[0]?.slice(0, 3)).toEqual(['div-component.html', renderHtmlDocument(card), 'text/html']);
    fireEvent.change(screen.getByRole('combobox', { name: 'Code format' }), { target: { value: 'react-css-modules' } });
    await act(async () => {});
    expect(prefs.saved).toEqual(['react-css-modules']);
    expect(within(screen.getByRole('tabpanel')).getAllByRole('button').map((b) => b.textContent)).toEqual([
      'Copy JSX',
      'Copy CSS module',
      'Download .jsx',
      'Download .module.css',
    ]);
    await act(async () => {
      fireEvent.click(button('Copy JSX'));
    });
    expect(copyText).toHaveBeenCalledWith(renderJsx(card));
  });

  it('hides the confirmation after 2.5 seconds', async () => {
    vi.useFakeTimers();
    render(<CopyActions capture={card} />);
    await act(async () => {
      fireEvent.click(button('Copy prompt'));
    });
    expect(screen.getByRole('status').textContent).toMatch(/^Copied prompt/);
    await act(() => vi.advanceTimersByTimeAsync(2500));
    expect(screen.getByRole('status').textContent).toBe('');
  });

  it('says when the copy failed', async () => {
    vi.mocked(copyText).mockResolvedValue(false);
    render(<CopyActions capture={card} />);
    await act(async () => {
      fireEvent.click(button('Copy prompt'));
    });
    expect(screen.getByRole('status').textContent).toBe('Copy failed');
  });

  it('untrusted clicks and changes do nothing', async () => {
    vi.mocked(isTrusted).mockReturnValue(false);
    render(<CopyActions capture={card} />);
    await act(async () => {
      fireEvent.click(button('Copy prompt'));
      fireEvent.click(button('Download .md'));
      fireEvent.click(screen.getByRole('tab', { name: 'Code' }));
      fireEvent.change(screen.getByRole('combobox', { name: 'Prompt target' }), { target: { value: 'react-tailwind' } });
    });
    expect(copyText).not.toHaveBeenCalled();
    expect(downloadText).not.toHaveBeenCalled();
    expect(screen.getByRole('tab', { name: 'Prompt' }).getAttribute('aria-selected')).toBe('true');
    expect(prefs.saved).toEqual([]);
    expect((screen.getByRole('combobox', { name: 'Prompt target' }) as HTMLSelectElement).value).toBe('html-css');
  });

  it('an untrusted change on Code format does nothing', async () => {
    render(<CopyActions capture={card} />);
    fireEvent.click(screen.getByRole('tab', { name: 'Code' }));
    await act(async () => {});
    vi.mocked(isTrusted).mockReturnValue(false);
    const select = screen.getByRole('combobox', { name: 'Code format' }) as HTMLSelectElement;
    fireEvent.change(select, { target: { value: 'react-css-modules' } });
    await act(async () => {});
    expect(select.value).toBe('html-css');
    expect(prefs.saved).toEqual([]);
  });

  it('says when the download failed', async () => {
    vi.mocked(downloadText).mockImplementationOnce(() => {
      throw new Error('createObjectURL failed');
    });
    render(<CopyActions capture={card} />);
    await act(async () => {
      fireEvent.click(button('Download .md'));
    });
    expect(screen.getByRole('status').textContent).toBe('Download failed');
  });

  it('restarts the 2.5 second timer when the same message is shown again', async () => {
    vi.useFakeTimers();
    render(<CopyActions capture={card} />);
    await act(async () => {
      fireEvent.click(button('Copy prompt'));
    });
    await act(() => vi.advanceTimersByTimeAsync(2000));
    await act(async () => {
      fireEvent.click(button('Copy prompt'));
    });
    await act(() => vi.advanceTimersByTimeAsync(2000));
    expect(screen.getByRole('status').textContent).toMatch(/^Copied prompt/);
    await act(() => vi.advanceTimersByTimeAsync(500));
    expect(screen.getByRole('status').textContent).toBe('');
  });

  it('uses the defaults when reading the saved choices fails', async () => {
    prefs.fail = true;
    prefs.target = 'react-tailwind';
    render(<CopyActions capture={card} />);
    await act(async () => {});
    expect((screen.getByRole('combobox', { name: 'Prompt target' }) as HTMLSelectElement).value).toBe('html-css');
    fireEvent.click(screen.getByRole('tab', { name: 'Code' }));
    expect((screen.getByRole('combobox', { name: 'Code format' }) as HTMLSelectElement).value).toBe('html-css');
  });
});
