import { describe, expect, it } from 'vitest';
import { sampleCapture, samplePageCapture } from '../capture/test-fixtures';
import { fileNames } from './files';

describe('fileNames', () => {
  it('uses the root tag for an element and "page" for the whole page', () => {
    expect(fileNames(sampleCapture())).toEqual({
      prompt: 'div-component-prompt.md',
      html: 'div-component.html',
      jsx: 'Component.jsx',
      cssModule: 'Component.module.css',
    });
    expect(fileNames(samplePageCapture()).prompt).toBe('page-component-prompt.md');
    expect(fileNames(samplePageCapture()).html).toBe('page-component.html');
  });

  it('keeps only safe characters of the tag', () => {
    expect(fileNames({ ...sampleCapture(), rootTag: 'My:Card' }).html).toBe('mycard-component.html');
    expect(fileNames({ ...sampleCapture(), rootTag: '***' }).html).toBe('element-component.html');
  });
});
