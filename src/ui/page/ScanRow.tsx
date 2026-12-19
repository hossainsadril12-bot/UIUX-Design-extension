import { useEffect, useRef, useState, type ReactNode } from 'react';
import { copyText } from '../../lib/clipboard';
import { isTrusted } from '../../lib/trust';
import { MAX_OUTLINES } from '../HighlightOverlay';

export interface ScanRowProps {
  elements: readonly Element[];
  copyValue: string;
  onHighlight: (elements: readonly Element[] | null) => void;
  /** Present for colour rows: shift-click toggles compare. */
  onShiftClick?: () => void;
  selected?: boolean;
  title?: string;
  className?: string;
  children: ReactNode;
}

export function ScanRow({ elements, copyValue, onHighlight, onShiftClick, selected, title, className, children }: ScanRowProps) {
  const [copied, setCopied] = useState(false);
  const [hovered, setHovered] = useState(false);
  const hoveredRef = useRef(false);
  const setHover = (value: boolean) => {
    hoveredRef.current = value;
    setHovered(value);
  };
  const first = useRef(true);
  useEffect(() => {
    if (first.current) {
      first.current = false;
      return;
    }
    if (hoveredRef.current) onHighlight(elements);
    // Re-send only when the element list changes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [elements]);
  useEffect(
    () => () => {
      if (hoveredRef.current) onHighlight(null);
    },
    // Cleanup on unmount only.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [],
  );
  useEffect(() => {
    if (!copied) return;
    const timer = setTimeout(() => setCopied(false), 1200);
    return () => clearTimeout(timer);
  }, [copied]);
  const extra = elements.length - MAX_OUTLINES;
  return (
    <button
      type="button"
      title={title}
      onMouseEnter={(e) => {
        if (!isTrusted(e.nativeEvent)) return;
        setHover(true);
        onHighlight(elements);
      }}
      onMouseLeave={(e) => {
        if (!isTrusted(e.nativeEvent)) return;
        setHover(false);
        onHighlight(null);
      }}
      onClick={(e) => {
        if (!isTrusted(e.nativeEvent)) return;
        if (e.shiftKey && onShiftClick) {
          onShiftClick();
          return;
        }
        void copyText(copyValue).then((ok) => ok && setCopied(true));
      }}
      className={`flex min-w-0 items-center gap-1.5 text-left text-[11px] text-neutral-800 hover:bg-neutral-100 dark:text-neutral-200 dark:hover:bg-neutral-800 ${
        selected ? 'ring-1 ring-sky-400' : ''
      } ${className ?? ''}`}
    >
      {copied ? <span className="text-sky-600 dark:text-sky-400">Copied</span> : children}
      {hovered && extra > 0 && <span className="text-[10px] text-neutral-500 dark:text-neutral-400">{`+${extra} more`}</span>}
    </button>
  );
}
