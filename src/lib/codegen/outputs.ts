import type { Capture } from '../capture/types';
import { formatNumber } from '../prompt/blocks';
import { renderPrompt } from '../prompt/render';
import type { PromptTarget } from '../prompt/targets';
import { renderCss } from './css';
import { renderCssModule } from './css-module';
import { fileNames } from './files';
import type { CodeFormat } from './formats';
import { renderHtmlBody, renderHtmlDocument } from './html';
import { renderJsx } from './jsx';

export interface OutputAction {
  label: string;
  kind: 'copy' | 'download';
  /** What a copy confirmation names, e.g. "prompt". */
  what: string;
  mime: string;
  filename: (capture: Capture) => string;
  text: (capture: Capture) => string;
}

export function promptActions(target: PromptTarget): OutputAction[] {
  const text = (capture: Capture) => renderPrompt(capture, target);
  const filename = (capture: Capture) => fileNames(capture).prompt;
  return [
    { label: 'Copy prompt', kind: 'copy', what: 'prompt', mime: 'text/markdown', filename, text },
    { label: 'Download .md', kind: 'download', what: 'prompt', mime: 'text/markdown', filename, text },
  ];
}

export function codeActions(format: CodeFormat): OutputAction[] {
  if (format === 'html-css') {
    return [
      {
        label: 'Copy HTML',
        kind: 'copy',
        what: 'HTML',
        mime: 'text/html',
        filename: (c) => fileNames(c).html,
        text: (c) => `${renderHtmlBody(c)}\n`,
      },
      {
        label: 'Copy CSS',
        kind: 'copy',
        what: 'CSS',
        mime: 'text/css',
        filename: (c) => fileNames(c).html,
        text: (c) => `${renderCss(c.classes)}\n`,
      },
      {
        label: 'Download .html',
        kind: 'download',
        what: 'HTML',
        mime: 'text/html',
        filename: (c) => fileNames(c).html,
        text: renderHtmlDocument,
      },
    ];
  }
  return [
    { label: 'Copy JSX', kind: 'copy', what: 'JSX', mime: 'text/javascript', filename: (c) => fileNames(c).jsx, text: renderJsx },
    {
      label: 'Copy CSS module',
      kind: 'copy',
      what: 'CSS module',
      mime: 'text/css',
      filename: (c) => fileNames(c).cssModule,
      text: renderCssModule,
    },
    { label: 'Download .jsx', kind: 'download', what: 'JSX', mime: 'text/javascript', filename: (c) => fileNames(c).jsx, text: renderJsx },
    {
      label: 'Download .module.css',
      kind: 'download',
      what: 'CSS module',
      mime: 'text/css',
      filename: (c) => fileNames(c).cssModule,
      text: renderCssModule,
    },
  ];
}

export function confirmation(action: OutputAction, capture: Capture, text: string): string {
  const size = `${formatNumber(text.length)} ${text.length === 1 ? 'character' : 'characters'}`;
  return action.kind === 'copy' ? `Copied ${action.what} · ${size}` : `Downloaded ${action.filename(capture)} · ${size}`;
}
