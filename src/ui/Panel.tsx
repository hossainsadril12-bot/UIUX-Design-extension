import type { ReactNode } from 'react';
import type { Theme } from '../lib/theme';
import { useDraggable } from './useDraggable';

const PANEL_WIDTH = 320;

export interface PanelProps {
  theme: Theme;
  onToggleTheme: () => void;
  inspecting: boolean;
  measuring: boolean;
  onToggleInspect: () => void;
  onClose: () => void;
  children: ReactNode;
}

const iconButton =
  'rounded-md px-2 py-1 text-neutral-600 hover:bg-neutral-100 hover:text-neutral-900 dark:text-neutral-400 dark:hover:bg-neutral-800 dark:hover:text-neutral-100';

export function Panel({
  theme,
  onToggleTheme,
  inspecting,
  measuring,
  onToggleInspect,
  onClose,
  children,
}: PanelProps) {
  const { ref, position, handleProps } = useDraggable({
    x: Math.max(8, window.innerWidth - PANEL_WIDTH - 16),
    y: 16,
  });

  return (
    <div
      ref={ref}
      style={{ left: position.x, top: position.y, width: PANEL_WIDTH }}
      className="pointer-events-auto fixed flex max-h-[calc(100vh-32px)] flex-col overflow-hidden rounded-xl border border-neutral-200 bg-white font-sans text-xs text-neutral-900 shadow-2xl dark:border-neutral-800 dark:bg-neutral-900 dark:text-neutral-100"
    >
      <header
        {...handleProps}
        className="flex cursor-grab select-none items-center gap-1 border-b border-neutral-200 px-3 py-2 active:cursor-grabbing dark:border-neutral-800"
      >
        <span className="mr-1 text-[13px] font-semibold">Pixel Lens</span>
        <button
          type="button"
          aria-pressed={inspecting}
          title="Inspect (I)"
          onClick={onToggleInspect}
          className={
            inspecting
              ? 'rounded-md bg-sky-500 px-2 py-1 font-medium text-white'
              : iconButton
          }
        >
          Inspect
        </button>
        {measuring && (
          <span className="rounded-md bg-sky-500/15 px-2 py-1 text-[11px] font-medium text-sky-700 dark:text-sky-300">
            Measuring · M/Esc to exit
          </span>
        )}
        <span className="flex-1" />
        <button type="button" title="Toggle theme" onClick={onToggleTheme} className={iconButton}>
          {theme === 'dark' ? 'Light' : 'Dark'}
        </button>
        <button
          type="button"
          aria-label="Close Pixel Lens"
          title="Close"
          onClick={onClose}
          className={iconButton}
        >
          ✕
        </button>
      </header>
      <div className="flex-1 overflow-y-auto">{children}</div>
    </div>
  );
}
