import { describe, expect, it } from 'vitest';
import { sampleCapture, samplePageCapture } from '../capture/test-fixtures';
import { renderPrompt } from '../prompt/render';
import { renderCss } from './css';
import { renderCssModule } from './css-module';
import { CODE_FORMAT_LABELS, CODE_FORMATS, isCodeFormat } from './formats';
import { renderHtmlBody, renderHtmlDocument } from './html';
import { renderJsx } from './jsx';
import { codeActions, confirmation, promptActions } from './outputs';

const card = sampleCapture();

describe('code formats', () => {
  it('lists two formats and validates stored values', () => {
    expect(CODE_FORMATS.map((f) => CODE_FORMAT_LABELS[f])).toEqual(['HTML + CSS', 'React + CSS modules']);
    expect(isCodeFormat('react-css-modules')).toBe(true);
    expect(isCodeFormat('react-tailwind')).toBe(false);
  });
});

describe('output actions', () => {
  it('prompt: copy and download the prompt for the chosen target', () => {
    const [copy, download] = promptActions('react-tailwind');
    expect([copy?.label, download?.label]).toEqual(['Copy prompt', 'Download .md']);
    expect(copy?.text(card)).toBe(renderPrompt(card, 'react-tailwind'));
    expect(download?.filename(card)).toBe('div-component-prompt.md');
    expect(download?.mime).toBe('text/markdown');
    expect(download?.filename(samplePageCapture())).toBe('page-component-prompt.md');
  });

  it('HTML + CSS: copy HTML, copy CSS, download one .html file', () => {
    const actions = codeActions('html-css');
    expect(actions.map((a) => [a.label, a.kind])).toEqual([
      ['Copy HTML', 'copy'],
      ['Copy CSS', 'copy'],
      ['Download .html', 'download'],
    ]);
    expect(actions[0]?.text(card)).toBe(`${renderHtmlBody(card)}\n`);
    expect(actions[1]?.text(card)).toBe(`${renderCss(card.classes)}\n`);
    expect(actions[2]?.text(card)).toBe(renderHtmlDocument(card));
    expect(actions[2]?.filename(card)).toBe('div-component.html');
  });

  it('React + CSS modules: copy and download each file', () => {
    const actions = codeActions('react-css-modules');
    expect(actions.map((a) => a.label)).toEqual(['Copy JSX', 'Copy CSS module', 'Download .jsx', 'Download .module.css']);
    expect(actions[0]?.text(card)).toBe(renderJsx(card));
    expect(actions[1]?.text(card)).toBe(renderCssModule(card));
    expect(actions[2]?.filename(card)).toBe('Component.jsx');
    expect(actions[3]?.filename(card)).toBe('Component.module.css');
    expect(actions[3]?.mime).toBe('text/css');
  });

  it('confirmation names what was copied or the file, with the character count', () => {
    const [copy, download] = promptActions('html-css');
    expect(confirmation(copy!, card, 'x'.repeat(4321))).toBe('Copied prompt · 4,321 characters');
    expect(confirmation(download!, card, 'x')).toBe('Downloaded div-component-prompt.md · 1 character');
  });
});
