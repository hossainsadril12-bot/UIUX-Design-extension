import { useState, type MouseEvent, type ReactNode } from 'react';
import { ELEMENT_LIMIT } from '../../lib/capture/walk';
import { formatNumber } from '../../lib/prompt/blocks';
import { isTrusted } from '../../lib/trust';
import { Section } from '../Section';
import { useCapture, type CaptureScope, type CaptureState } from '../useCapture';
import { CopyActions } from './CopyActions';

export interface CopyUISectionProps {
  selected: Element | null;
  host: HTMLElement;
  editVersion: number;
  /** Delay before an element capture, in ms. Tests pass 0. */
  delayMs?: number;
  /** Starts open. The panel leaves it closed, so nothing is captured until the user opens it. */
  defaultOpen?: boolean;
}

const counted = (n: number, one: string, many: string) => `${formatNumber(n)} ${n === 1 ? one : many}`;

function statusLine(state: CaptureState): ReactNode {
  const muted = 'text-[11px] text-neutral-500 dark:text-neutral-400';
  switch (state.status) {
    case 'idle':
      return <p className={muted}>Select an element (↑ / ↓ moves to the parent or child), or capture the whole page.</p>;
    case 'working':
      return <p className={muted}>Capturing…</p>;
    case 'waiting':
      return <p className={muted}>Move the pointer off the element to capture.</p>;
    case 'error':
      return <p className="text-[11px] text-red-600 dark:text-red-400">Could not capture this page.</p>;
    case 'too-large':
      return (
        <p role="alert" className="text-[11px] text-amber-700 dark:text-amber-400">
          {`Over ${formatNumber(ELEMENT_LIMIT)} elements. Select a smaller part (↓ moves to a child).`}
        </p>
      );
    case 'done': {
      const { capture } = state;
      const elements = counted(capture.count, 'element', 'elements');
      const text = capture.scope === 'page' ? `${elements} · ${counted(capture.parts.length, 'section', 'sections')}` : elements;
      return <p className="text-[11px] text-neutral-700 dark:text-neutral-300">{text}</p>;
    }
  }
}

function ScopeButton({ pressed, onClick, children }: { pressed: boolean; onClick: (e: MouseEvent) => void; children: ReactNode }) {
  return (
    <button
      type="button"
      aria-pressed={pressed}
      onClick={onClick}
      className={`flex-1 rounded px-2 py-1 text-[11px] font-medium ${
        pressed
          ? 'bg-white text-neutral-900 shadow-sm dark:bg-neutral-700 dark:text-neutral-100'
          : 'text-neutral-500 hover:text-neutral-800 dark:text-neutral-400 dark:hover:text-neutral-200'
      }`}
    >
      {children}
    </button>
  );
}

export function CopyUISection({ selected, host, editVersion, delayMs, defaultOpen = false }: CopyUISectionProps) {
  const [open, setOpen] = useState(defaultOpen);
  const [scope, setScope] = useState<CaptureScope>('element');
  const [pageRequest, setPageRequest] = useState(0);
  // Closed: no selection and no page request reach the hook, so nothing is captured.
  const state = useCapture(scope, open ? selected : null, host, editVersion, open ? pageRequest : 0, delayMs);

  const toggle = (e: MouseEvent) => {
    if (!isTrusted(e.nativeEvent)) return;
    // Closing forgets a page request, so reopening captures nothing until "Whole page" is clicked again.
    if (open) setPageRequest(0);
    setOpen(!open);
  };
  const toggleButton = (
    <button
      type="button"
      aria-expanded={open}
      onClick={toggle}
      className="rounded px-1.5 py-0.5 text-[11px] font-medium text-sky-600 hover:bg-neutral-100 dark:text-sky-400 dark:hover:bg-neutral-800"
    >
      {open ? 'Hide' : 'Show'}
    </button>
  );

  const chooseElement = (e: MouseEvent) => {
    if (isTrusted(e.nativeEvent)) setScope('element');
  };
  // Each click on Whole page captures the page again (it may have changed).
  const choosePage = (e: MouseEvent) => {
    if (!isTrusted(e.nativeEvent)) return;
    setScope('page');
    setPageRequest((n) => n + 1);
  };

  return (
    <Section title="Copy UI" action={toggleButton}>
      {open && (
        <>
          <div role="group" aria-label="Capture scope" className="mb-2 flex gap-1 rounded-md bg-neutral-100 p-0.5 dark:bg-neutral-800">
            <ScopeButton pressed={scope === 'element'} onClick={chooseElement}>
              Selected element
            </ScopeButton>
            <ScopeButton pressed={scope === 'page'} onClick={choosePage}>
              Whole page
            </ScopeButton>
          </div>
          {statusLine(state)}
          <CopyActions capture={state.status === 'done' ? state.capture : null} />
        </>
      )}
    </Section>
  );
}
