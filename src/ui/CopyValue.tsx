import { useEffect, useState } from 'react';
import { copyText } from '../lib/clipboard';
import { isTrusted } from '../lib/trust';

export interface CopyValueProps {
  value: string;
  label?: string;
}

export function CopyValue({ value, label }: CopyValueProps) {
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!copied) return;
    const timer = setTimeout(() => setCopied(false), 1200);
    return () => clearTimeout(timer);
  }, [copied]);

  return (
    <button
      type="button"
      title={`Copy ${value}`}
      onClick={async (e) => {
        if (isTrusted(e.nativeEvent) && (await copyText(value))) setCopied(true);
      }}
      className="rounded px-1 text-left font-mono hover:bg-neutral-100 dark:hover:bg-neutral-800"
    >
      {copied ? 'Copied' : (label ?? value)}
    </button>
  );
}
