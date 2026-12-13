import { describe, expect, it } from 'vitest';
import { absoluteUrl, collapseWhitespace } from './identity';

describe('absoluteUrl', () => {
  it('resolves relative URLs and keeps data URLs', () => {
    expect(absoluteUrl('img/a.png', 'https://example.com/page/')).toBe('https://example.com/page/img/a.png');
    expect(absoluteUrl(' /a.png ', 'https://example.com/page/')).toBe('https://example.com/a.png');
    expect(absoluteUrl('data:image/png;base64,AAAA', 'https://example.com/')).toBe('data:image/png;base64,AAAA');
  });

  it('drops script URLs and unparsable values', () => {
    expect(absoluteUrl('javascript:alert(1)', 'https://example.com/')).toBeNull();
    expect(absoluteUrl(' JavaScript:alert(1)', 'https://example.com/')).toBeNull();
    expect(absoluteUrl('vbscript:x', 'https://example.com/')).toBeNull();
    expect(absoluteUrl('http://[bad', 'https://example.com/')).toBeNull();
  });
});

describe('collapseWhitespace', () => {
  it('turns every run of whitespace into one space', () => {
    expect(collapseWhitespace('  Hello\n\t world ')).toBe(' Hello world ');
  });
});
