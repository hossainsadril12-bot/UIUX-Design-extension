import { afterEach, describe, expect, it } from 'vitest';
import { collectStyleRules } from '../css-rules';
import { createDeclaredSize } from './declared-size';

afterEach(() => {
  document.head.innerHTML = '';
  document.body.innerHTML = '';
});

describe('createDeclaredSize', () => {
  it('reports width and height set by readable rules or inline styles, not auto', () => {
    document.head.innerHTML = '<style>.box { width: 40px; } .tall { height: 50%; } .auto { width: auto; }</style>';
    document.body.innerHTML =
      '<div id="a" class="box"></div><div id="b" class="tall auto" style="height: 10px"></div><div id="c"></div>';
    const declared = createDeclaredSize(collectStyleRules(document));
    expect(declared(document.getElementById('a')!)).toEqual({ width: true, height: false });
    expect(declared(document.getElementById('b')!)).toEqual({ width: false, height: true });
    expect(declared(document.getElementById('c')!)).toEqual({ width: false, height: false });
  });
});
