import { useEffect, useMemo, useRef, useState, type ChangeEvent, type MouseEvent } from 'react';
import type { Capture } from '../../lib/capture/types';
import { copyText } from '../../lib/clipboard';
import { CODE_FORMAT_LABELS, CODE_FORMATS, isCodeFormat, type CodeFormat } from '../../lib/codegen/formats';
import { codeActions, confirmation, promptActions, type OutputAction } from '../../lib/codegen/outputs';
import { downloadText } from '../../lib/download';
import { formatNumber } from '../../lib/prompt/blocks';
import { renderPrompt } from '../../lib/prompt/render';
import { isPromptTarget, PROMPT_TARGET_LABELS, PROMPT_TARGETS, type PromptTarget } from '../../lib/prompt/targets';
import { codeFormatItem, promptTargetItem } from '../../lib/theme';
import { isTrusted } from '../../lib/trust';

// Storage errors (old content script after an extension reload) only mean the choice is not saved.
const ignoreStorageError = () => {};
const STATUS_MS = 2500;
type Tab = 'prompt' | 'code';

const selectClass =
  'w-full rounded border border-neutral-200 bg-white px-1.5 py-1 text-[11px] text-neutral-800 dark:border-neutral-700 dark:bg-neutral-900 dark:text-neutral-200';
const actionClass =
  'rounded border border-neutral-200 px-2 py-1 text-[11px] font-medium text-neutral-800 hover:bg-neutral-100 disabled:cursor-not-allowed disabled:opacity-40 dark:border-neutral-700 dark:text-neutral-200 dark:hover:bg-neutral-800';

export function CopyActions({ capture }: { capture: Capture | null }) {
  const [tab, setTab] = useState<Tab>('prompt');
  const [target, setTarget] = useState<PromptTarget>('html-css');
  const [format, setFormat] = useState<CodeFormat>('html-css');
  const [status, setStatus] = useState({ text: '', id: 0 });
  const say = (text: string) => setStatus((s) => ({ text, id: s.id + 1 }));
  const linkHost = useRef<HTMLDivElement>(null);

  useEffect(() => {
    void promptTargetItem.getValue().then((v) => {
      if (isPromptTarget(v)) setTarget(v);
    }, ignoreStorageError);
    void codeFormatItem.getValue().then((v) => {
      if (isCodeFormat(v)) setFormat(v);
    }, ignoreStorageError);
  }, []);

  useEffect(() => {
    if (status.text === '') return;
    const timer = setTimeout(() => setStatus((s) => ({ text: '', id: s.id })), STATUS_MS);
    return () => clearTimeout(timer);
  }, [status]);

  const promptSize = useMemo(
    () => (capture && tab === 'prompt' ? renderPrompt(capture, target).length : null),
    [capture, target, tab],
  );
  const actions = tab === 'prompt' ? promptActions(target) : codeActions(format);

  const chooseTab = (e: MouseEvent, next: Tab) => {
    if (isTrusted(e.nativeEvent)) setTab(next);
  };
  const chooseTarget = (e: ChangeEvent<HTMLSelectElement>) => {
    const v = e.target.value;
    if (!isTrusted(e.nativeEvent) || !isPromptTarget(v)) return;
    setTarget(v);
    void promptTargetItem.setValue(v).catch(ignoreStorageError);
  };
  const chooseFormat = (e: ChangeEvent<HTMLSelectElement>) => {
    const v = e.target.value;
    if (!isTrusted(e.nativeEvent) || !isCodeFormat(v)) return;
    setFormat(v);
    void codeFormatItem.setValue(v).catch(ignoreStorageError);
  };
  const run = async (e: MouseEvent, action: OutputAction) => {
    if (!isTrusted(e.nativeEvent) || !capture) return;
    let text: string;
    try {
      text = action.text(capture);
    } catch {
      say(action.kind === 'copy' ? 'Copy failed' : 'Download failed');
      return;
    }
    if (action.kind === 'copy') {
      say((await copyText(text)) ? confirmation(action, capture, text) : 'Copy failed');
    } else {
      try {
        downloadText(action.filename(capture), text, action.mime, linkHost.current ?? undefined);
        say(confirmation(action, capture, text));
      } catch {
        say('Download failed');
      }
    }
  };

  const tabClass = (on: boolean) =>
    `flex-1 border-b-2 px-2 py-1 text-[11px] font-medium ${
      on
        ? 'border-blue-600 text-neutral-900 dark:border-blue-400 dark:text-neutral-100'
        : 'border-transparent text-neutral-500 hover:text-neutral-800 dark:text-neutral-400 dark:hover:text-neutral-200'
    }`;

  return (
    <div className="mt-2">
      <div role="tablist" aria-label="Output" className="mb-2 flex border-b border-neutral-200 dark:border-neutral-800">
        <button
          type="button"
          role="tab"
          id="pl-copy-tab-prompt"
          aria-selected={tab === 'prompt'}
          aria-controls="pl-copy-panel"
          className={tabClass(tab === 'prompt')}
          onClick={(e) => chooseTab(e, 'prompt')}
        >
          Prompt
        </button>
        <button
          type="button"
          role="tab"
          id="pl-copy-tab-code"
          aria-selected={tab === 'code'}
          aria-controls="pl-copy-panel"
          className={tabClass(tab === 'code')}
          onClick={(e) => chooseTab(e, 'code')}
        >
          Code
        </button>
      </div>
      <div role="tabpanel" id="pl-copy-panel" aria-labelledby={tab === 'prompt' ? 'pl-copy-tab-prompt' : 'pl-copy-tab-code'}>
        {tab === 'prompt' ? (
          <select aria-label="Prompt target" className={selectClass} value={target} onChange={chooseTarget}>
            {PROMPT_TARGETS.map((t) => (
              <option key={t} value={t}>
                {PROMPT_TARGET_LABELS[t]}
              </option>
            ))}
          </select>
        ) : (
          <select aria-label="Code format" className={selectClass} value={format} onChange={chooseFormat}>
            {CODE_FORMATS.map((f) => (
              <option key={f} value={f}>
                {CODE_FORMAT_LABELS[f]}
              </option>
            ))}
          </select>
        )}
        {tab === 'prompt' && promptSize !== null && (
          <p className="mt-1.5 text-[11px] text-neutral-500 dark:text-neutral-400">{`Prompt size: ${formatNumber(promptSize)} characters`}</p>
        )}
        <div className="mt-2 flex flex-wrap gap-1.5">
          {actions.map((action) => (
            <button key={action.label} type="button" disabled={capture === null} className={actionClass} onClick={(e) => void run(e, action)}>
              {action.label}
            </button>
          ))}
        </div>
      </div>
      <p role="status" aria-live="polite" className="mt-1.5 min-h-[16px] text-[11px] text-neutral-600 dark:text-neutral-300">
        {status.text}
      </p>
      <div ref={linkHost} hidden />
    </div>
  );
}
