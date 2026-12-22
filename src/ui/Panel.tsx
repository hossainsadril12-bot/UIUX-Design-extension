import type { ReactNode } from 'react';
import { drawerLeft } from '../lib/drawer-side';
import type { Theme } from '../lib/theme';
import { useDraggable } from './useDraggable';

const PANEL_WIDTH = 320;
const DRAWER_WIDTH = 320;
const DRAWER_GAP = 8;

export interface PanelProps {
  theme: Theme;
  onToggleTheme: () => void;
  inspecting: boolean;
  measuring: boolean;
  before: boolean;
  onToggleInspect: () => void;
  onToggleBefore: () => void;
  onClose: () => void;
  footer: ReactNode;
  drawer: ReactNode;
  /** Stays under the header while the content scrolls. */
  tabs: ReactNode;
  /** A new value gives a fresh scroll area, so the content starts at the top. */
  scrollKey: string;
  children: ReactNode;
}

const iconButton =
  'rounded-md px-2 py-1 text-neutral-600 hover:bg-neutral-100 hover:text-neutral-900 dark:text-neutral-400 dark:hover:bg-neutral-800 dark:hover:text-neutral-100';

export function Panel({
  theme,
  onToggleTheme,
  inspecting,
  measuring,
  before,
  onToggleInspect,
  onToggleBefore,
  onClose,
  footer,
  drawer,
  tabs,
  scrollKey,
  children,
}: PanelProps) {
  const { ref, position, handleProps } = useDraggable({
    x: Math.max(8, window.innerWidth - PANEL_WIDTH - 16),
    y: 16,
  });

  const drawerX = drawerLeft(position.x, PANEL_WIDTH, DRAWER_WIDTH, DRAWER_GAP, window.innerWidth);

  return (
    <>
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
          <div
            role="group"
            aria-label="Compare"
            className="flex overflow-hidden rounded-md border border-neutral-200 dark:border-neutral-700"
          >
            <button
              type="button"
              aria-pressed={before}
              title="Before (hold B)"
              onClick={() => !before && onToggleBefore()}
              className={
                before
                  ? 'bg-neutral-900 px-2 py-1 text-white dark:bg-neutral-100 dark:text-neutral-900'
                  : 'px-2 py-1 text-neutral-600 dark:text-neutral-300'
              }
            >
              Before
            </button>
            <button
              type="button"
              aria-pressed={!before}
              onClick={() => before && onToggleBefore()}
              className={
                !before
                  ? 'bg-neutral-900 px-2 py-1 text-white dark:bg-neutral-100 dark:text-neutral-900'
                  : 'px-2 py-1 text-neutral-600 dark:text-neutral-300'
              }
            >
              After
            </button>
          </div>
          <span className="flex-1" />
          <button
            type="button"
            title="Toggle theme"
            onClick={onToggleTheme}
            className={iconButton}
          >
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
        {tabs}
        <div key={scrollKey} data-testid="panel-scroll" className="flex-1 overflow-y-auto">{children}</div>
        {footer}
      </div>
      {drawer && (
        <div
          style={{
            left: drawerX,
            top: position.y,
            width: DRAWER_WIDTH,
          }}
          className="pointer-events-auto fixed max-h-[calc(100vh-32px)] overflow-y-auto"
        >
          {drawer}
        </div>
      )}
    </>
  );
}
