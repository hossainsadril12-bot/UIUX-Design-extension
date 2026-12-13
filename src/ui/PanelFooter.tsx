import { useSyncExternalStore } from 'react';
import { copyText } from '../lib/clipboard';
import { isTrusted } from '../lib/trust';
import { buildCss, type EditStore } from '../lib/style-edit';
import { EditsList } from './EditsList';

const footerButton =
  'h-9 flex-1 rounded-md border border-neutral-300 bg-white font-medium disabled:opacity-40 dark:border-neutral-700 dark:bg-neutral-950';

export function PanelFooter({ edits, selected, locked }: { edits: EditStore; selected: Element | null; locked: boolean }) {
  useSyncExternalStore(edits.subscribe, edits.version);
  const changes = selected ? edits.changes(selected) : {};
  const css = selected
    ? buildCss(changes, (p) => (selected.ownerDocument.defaultView ?? window).getComputedStyle(selected).getPropertyValue(p))
    : '';

  return (
    <div className="flex gap-2 border-t border-neutral-200 px-3 py-2.5 dark:border-neutral-800">
      <EditsList edits={edits} locked={locked} />
      <button type="button" className={footerButton} disabled={locked || edits.list().length === 0} onClick={() => edits.resetAll()}>
        Reset all
      </button>
      <button
        type="button"
        disabled={!css}
        onClick={(e) => {
          if (isTrusted(e.nativeEvent)) void copyText(css);
        }}
        className="h-9 flex-[1.2] rounded-md bg-neutral-900 font-medium text-white disabled:opacity-40 dark:bg-neutral-100 dark:text-neutral-900"
      >
        Copy CSS
      </button>
    </div>
  );
}
