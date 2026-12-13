import { describe, expect, it } from 'vitest';
import {
  allowsNegative,
  buildCss,
  clampSpacing,
  createEditStore,
  nudge,
  parseLength,
  radiusShorthand,
  SPACING_PROPS,
} from './style-edit';

describe('parseLength', () => {
  it('reads bare numbers and px as px', () => {
    expect(parseLength('12', 16)).toBe(12);
    expect(parseLength(' 12.5px ', 16)).toBe(12.5);
    expect(parseLength('12PX', 16)).toBe(12);
    expect(parseLength('.5', 16)).toBe(0.5);
  });
  it('converts rem with the page root font size', () => {
    expect(parseLength('1.5rem', 16)).toBe(24);
    expect(parseLength('2rem', 10)).toBe(20);
  });
  it('accepts negative numbers (clamping is separate)', () => {
    expect(parseLength('-8', 16)).toBe(-8);
  });
  it('rejects anything else', () => {
    for (const bad of ['', 'abc', '12em', '12 px px', '1e3', 'calc(1px)', '12;color:red', '--1']) {
      expect(parseLength(bad, 16)).toBeNull();
    }
  });
});

describe('clampSpacing and allowsNegative', () => {
  it('never lets a corner radius go below 0', () => {
    expect(allowsNegative('border-top-left-radius')).toBe(false);
    expect(clampSpacing('border-bottom-right-radius', -5)).toBe(0);
    expect(SPACING_PROPS).toContain('border-bottom-left-radius');
  });

  it('allows negative values for margin only', () => {
    expect(allowsNegative('margin-left')).toBe(true);
    expect(allowsNegative('padding-left')).toBe(false);
    expect(allowsNegative('row-gap')).toBe(false);
    expect(clampSpacing('margin-top', -8)).toBe(-8);
    expect(clampSpacing('padding-top', -8)).toBe(0);
    expect(clampSpacing('column-gap', -1)).toBe(0);
  });
  it('rounds to 2 decimals', () => {
    expect(clampSpacing('padding-top', 1.23456)).toBe(1.23);
  });
});

describe('non-finite guards', () => {
  it('parseLength rejects values that overflow to Infinity', () => {
    expect(parseLength('9'.repeat(308) + 'rem', 16)).toBeNull();
    expect(parseLength('9'.repeat(400), 16)).toBeNull();
  });
  it('clampSpacing caps to a finite range', () => {
    expect(clampSpacing('padding-top', 1e307)).toBe(100000);
    expect(clampSpacing('margin-top', -1e307)).toBe(-100000);
    expect(clampSpacing('padding-top', -1e307)).toBe(0);
  });
});

describe('nudge', () => {
  it('steps 1px, or 10px with shift', () => {
    expect(nudge(12, 1, false)).toBe(13);
    expect(nudge(12, -1, false)).toBe(11);
    expect(nudge(12, 1, true)).toBe(22);
    expect(nudge(12, -1, true)).toBe(2);
  });
});

it('lists the ten spacing properties, the four corner radii, width and height', () => {
  expect(SPACING_PROPS).toHaveLength(16);
  expect(SPACING_PROPS).toContain('width');
  expect(clampSpacing('height', -3)).toBe(0);
});

describe('createEditStore', () => {
  const make = (style = '') => {
    const el = document.createElement('div');
    el.setAttribute('style', style);
    document.body.appendChild(el);
    return el;
  };

  it('applies an !important inline override and reports the change', () => {
    const store = createEditStore();
    const el = make();
    store.apply(el, 'padding-left', '32px');
    expect(el.style.getPropertyValue('padding-left')).toBe('32px');
    expect(el.style.getPropertyPriority('padding-left')).toBe('important');
    expect(store.changes(el)).toEqual({ 'padding-left': '32px' });
    expect(store.isEdited(el)).toBe(true);
    expect(store.isEdited(el, 'padding-left')).toBe(true);
    expect(store.isEdited(el, 'padding-top')).toBe(false);
    expect(store.editedCount()).toBe(1);
  });

  it('reset removes a property that had no inline value', () => {
    const store = createEditStore();
    const el = make();
    store.apply(el, 'padding-left', '32px');
    store.reset(el);
    expect(el.style.getPropertyValue('padding-left')).toBe('');
    expect(store.isEdited(el)).toBe(false);
    expect(store.editedCount()).toBe(0);
  });

  it('reset restores the original inline value and its priority, even after several applies', () => {
    const store = createEditStore();
    const el = make('margin-top: 4px !important; padding-top: 2px');
    store.apply(el, 'margin-top', '10px');
    store.apply(el, 'margin-top', '20px');
    store.apply(el, 'padding-top', '8px');
    expect(store.changes(el)).toEqual({ 'margin-top': '20px', 'padding-top': '8px' });
    store.reset(el);
    expect(el.style.getPropertyValue('margin-top')).toBe('4px');
    expect(el.style.getPropertyPriority('margin-top')).toBe('important');
    expect(el.style.getPropertyValue('padding-top')).toBe('2px');
    expect(el.style.getPropertyPriority('padding-top')).toBe('');
  });

  it('resetAll restores every element', () => {
    const store = createEditStore();
    const a = make();
    const b = make('row-gap: 3px');
    store.apply(a, 'padding-top', '1px');
    store.apply(b, 'row-gap', '9px');
    store.resetAll();
    expect(a.style.getPropertyValue('padding-top')).toBe('');
    expect(b.style.getPropertyValue('row-gap')).toBe('3px');
    expect(store.editedCount()).toBe(0);
  });

  it('notifies subscribers and bumps the version on each change; unsubscribe stops it', () => {
    const store = createEditStore();
    const el = make();
    let calls = 0;
    const off = store.subscribe(() => calls++);
    const v0 = store.version();
    store.apply(el, 'padding-top', '1px');
    expect(store.version()).toBe(v0 + 1);
    store.reset(el);
    expect(calls).toBe(2);
    store.reset(el); // nothing to reset: no notification
    store.resetAll(); // nothing to reset: no notification
    expect(calls).toBe(2);
    off();
    store.apply(el, 'padding-top', '2px');
    expect(calls).toBe(2);
  });

  it('changes() of an unedited element is empty', () => {
    expect(createEditStore().changes(make())).toEqual({});
  });
});

describe('buildCss', () => {
  const computed: Record<string, string> = {
    'padding-top': '12px',
    'padding-right': '24px',
    'padding-bottom': '12px',
    'padding-left': '24px',
    'margin-top': '16px',
    'margin-right': '0px',
    'margin-bottom': '16px',
    'margin-left': '0px',
    'row-gap': '8px',
    'column-gap': '8px',
  };
  const current = (p: string) => computed[p] ?? '';

  it('is empty without changes', () => {
    expect(buildCss({}, current)).toBe('');
  });

  it('radiusShorthand keeps the short form when each corner is circular, and fills empty corners with 0px', () => {
    expect(radiusShorthand(['8px 8px', '8px', '8px', '8px'])).toBe('8px');
    expect(radiusShorthand(['', '4px', '', '4px'])).toBe('0px 4px');
  });

  it('writes elliptical corners as "horizontal / vertical" radius lists', () => {
    const radii = (p: string) => (p === 'border-top-right-radius' ? '8px 4px' : p.endsWith('-radius') ? '8px' : current(p));
    expect(buildCss({ 'border-top-left-radius': '8px' }, radii)).toBe('border-radius: 8px / 8px 4px 8px 8px;');
  });

  it('collapses corner radius edits into one border-radius line', () => {
    const radii = (p: string) => (p.endsWith('-radius') ? '4px' : current(p));
    expect(buildCss({ 'border-top-left-radius': '12px' }, radii)).toBe('border-radius: 12px 4px 4px;');
    expect(
      buildCss(
        {
          'border-top-left-radius': '8px',
          'border-top-right-radius': '8px',
          'border-bottom-right-radius': '8px',
          'border-bottom-left-radius': '8px',
        },
        radii,
      ),
    ).toBe('border-radius: 8px;');
  });

  it('collapses padding with current values for unchanged sides (spec example)', () => {
    expect(
      buildCss({ 'padding-left': '32px', 'padding-right': '32px', 'row-gap': '16px', 'column-gap': '16px' }, current),
    ).toBe('padding: 12px 32px;\ngap: 16px;');
  });

  it('uses the shortest shorthand', () => {
    expect(buildCss({ 'padding-top': '24px', 'padding-bottom': '24px' }, current)).toBe('padding: 24px;');
    expect(buildCss({ 'margin-top': '4px' }, current)).toBe('margin: 4px 0px 16px;');
    expect(buildCss({ 'margin-left': '8px' }, current)).toBe('margin: 16px 0px 16px 8px;');
  });

  it('writes two gap values when row and column differ', () => {
    expect(buildCss({ 'column-gap': '20px' }, current)).toBe('gap: 8px 20px;');
  });

  it('keeps other properties as they are (Phase 4 reuse)', () => {
    expect(buildCss({ color: 'red' }, current)).toBe('color: red;');
  });
});

describe('edit groups', () => {
  const make = (style = '') => {
    const el = document.createElement('p');
    el.setAttribute('style', style);
    document.body.appendChild(el);
    return el;
  };

  it('applies one action to many elements as one group', () => {
    const store = createEditStore();
    const [a, b, c] = [make(), make(), make()];
    store.applyTo([a, b, c], 'font-size', '18px');
    expect(b.style.getPropertyValue('font-size')).toBe('18px');
    expect(b.style.getPropertyPriority('font-size')).toBe('important');
    expect(store.list()).toEqual([{ id: 1, property: 'font-size', value: '18px', count: 3, element: a }]);
    expect(store.editedCount()).toBe(3);
  });

  it('reuses the group for the same members and makes a new one for a subset', () => {
    const store = createEditStore();
    const [a, b, c] = [make(), make(), make()];
    store.applyTo([a, b, c], 'font-size', '18px');
    store.applyTo([c, b, a], 'font-size', '20px');
    expect(store.list().map((s) => [s.id, s.value, s.count])).toEqual([[1, '20px', 3]]);
    store.applyTo([a], 'font-size', '30px');
    expect(store.list().map((s) => [s.id, s.value, s.count])).toEqual([
      [1, '20px', 2],
      [2, '30px', 1],
    ]);
    expect(a.style.getPropertyValue('font-size')).toBe('30px');
  });

  it('keeps the first original when an element moves between groups', () => {
    const store = createEditStore();
    const [a, b] = [make('font-size: 9px'), make()];
    store.applyTo([a, b], 'font-size', '18px');
    store.applyTo([a], 'font-size', '30px');
    store.resetEdit(2);
    expect(a.style.getPropertyValue('font-size')).toBe('9px');
    expect(b.style.getPropertyValue('font-size')).toBe('18px');
  });

  it('reset on one member resets the whole group for that property', () => {
    const store = createEditStore();
    const [a, b] = [make(), make()];
    store.applyTo([a, b], 'font-size', '18px');
    store.apply(b, 'color', '#ff0000');
    store.reset(a);
    expect(b.style.getPropertyValue('font-size')).toBe('');
    expect(b.style.getPropertyValue('color')).toBe('#ff0000');
    expect(store.list().map((s) => s.property)).toEqual(['color']);
  });

  it('resetProps resets only the named properties', () => {
    const store = createEditStore();
    const a = make();
    store.apply(a, 'font-size', '18px');
    store.apply(a, 'padding-top', '4px');
    store.resetProps(a, ['font-size', 'font-weight']);
    expect(store.changes(a)).toEqual({ 'padding-top': '4px' });
  });

  it('resetEdit ignores unknown ids and emits only on change', () => {
    const store = createEditStore();
    const a = make();
    store.apply(a, 'font-size', '18px');
    const v = store.version();
    store.resetEdit(99);
    expect(store.version()).toBe(v);
    store.resetEdit(1);
    expect(store.version()).toBe(v + 1);
    expect(store.list()).toEqual([]);
  });

  it('ignores duplicates and elements without inline style', () => {
    const store = createEditStore();
    const a = make();
    const bare = { nodeType: 1 } as unknown as Element;
    store.applyTo([a, a, bare], 'font-size', '18px');
    expect(store.list()[0]?.count).toBe(1);
    store.applyTo([bare], 'font-size', '18px');
    expect(store.list()).toHaveLength(1);
  });
});

describe('suspend (Before / After)', () => {
  const make = (style = '') => {
    const el = document.createElement('p');
    el.setAttribute('style', style);
    document.body.appendChild(el);
    return el;
  };

  it('shows originals while suspended and restores edits after', () => {
    const store = createEditStore();
    const a = make('font-size: 9px !important');
    store.apply(a, 'font-size', '18px');
    store.setSuspended(true);
    expect(store.isSuspended()).toBe(true);
    expect(a.style.getPropertyValue('font-size')).toBe('9px');
    expect(a.style.getPropertyPriority('font-size')).toBe('important');
    expect(store.changes(a)).toEqual({ 'font-size': '18px' });
    store.setSuspended(false);
    expect(a.style.getPropertyValue('font-size')).toBe('18px');
  });

  it('ignores applyTo while suspended and emits once per switch', () => {
    const store = createEditStore();
    const a = make();
    const v = store.version();
    store.setSuspended(true);
    store.setSuspended(true);
    expect(store.version()).toBe(v + 1);
    store.apply(a, 'font-size', '18px');
    expect(store.list()).toEqual([]);
    expect(a.style.getPropertyValue('font-size')).toBe('');
  });

  it('reset while suspended keeps the original in the DOM and drops the edit', () => {
    const store = createEditStore();
    const a = make('color: blue');
    store.apply(a, 'color', '#ff0000');
    store.setSuspended(true);
    store.resetAll();
    store.setSuspended(false);
    expect(a.style.getPropertyValue('color')).toBe('blue');
    expect(store.editedCount()).toBe(0);
  });
});

describe('preview (begin / cancel)', () => {
  const setup = () => {
    document.body.innerHTML = '<p id="a"></p><p id="b"></p><p id="c"></p>';
    const [a, b, c] = ['a', 'b', 'c'].map((id) => document.getElementById(id)!) as [HTMLElement, HTMLElement, HTMLElement];
    return { store: createEditStore(), a, b, c };
  };

  it('restores an element edit after a same-style hover (scenario A)', () => {
    const { store, a, b, c } = setup();
    store.apply(a, 'font-family', '"Inter", sans-serif');
    store.beginPreview('font-family');
    store.applyTo([a, b, c], 'font-family', '"Lora", serif');
    store.applyTo([a, b, c], 'font-family', '"Roboto", sans-serif');
    store.cancelPreview();
    expect(store.changes(a)).toEqual({ 'font-family': '"Inter", sans-serif' });
    expect(a.style.getPropertyValue('font-family')).toBe('Inter, sans-serif');
    expect(store.isEdited(b)).toBe(false);
    expect(b.style.getPropertyValue('font-family')).toBe('');
    expect(store.list()).toEqual([expect.objectContaining({ property: 'font-family', count: 1 })]);
  });

  it('keeps a group whole after a this-element hover (scenario B)', () => {
    const { store, a, b, c } = setup();
    store.applyTo([a, b], 'font-family', '"Inter", sans-serif');
    store.apply(c, 'font-family', '"Mono", monospace');
    store.beginPreview('font-family');
    store.applyTo([a], 'font-family', '"Lora", serif');
    store.applyTo([a, b, c], 'font-family', '"Lora", serif');
    store.cancelPreview();
    const list = store.list();
    expect(list).toHaveLength(2);
    expect(list[0]).toEqual(expect.objectContaining({ value: '"Inter", sans-serif', count: 2 }));
    expect(list[1]).toEqual(expect.objectContaining({ value: '"Mono", monospace', count: 1 }));
    expect(b.style.getPropertyValue('font-family')).toBe('Inter, sans-serif');
    expect(c.style.getPropertyValue('font-family')).toBe('Mono, monospace');
    // Reset on one element still resets the whole group.
    store.resetProps(a, ['font-family']);
    expect(store.isEdited(b)).toBe(false);
  });

  it('cancel without begin is a no-op', () => {
    const { store, a } = setup();
    store.apply(a, 'font-family', '"Lora", serif');
    store.cancelPreview();
    expect(store.changes(a)).toEqual({ 'font-family': '"Lora", serif' });
  });

  it('Reset all during a hover preview stays reset after cancel (M-A)', () => {
    const { store, a, b } = setup();
    store.apply(a, 'font-family', '"Inter", sans-serif');
    store.applyTo([a, b], 'color', 'red');
    store.beginPreview('font-family');
    store.apply(a, 'font-family', '"Lora", serif');
    store.resetAll();
    store.cancelPreview();
    expect(store.isEdited(a)).toBe(false);
    expect(store.list()).toEqual([]);
    expect(a.style.getPropertyValue('font-family')).toBe('');
  });

  it('a drawer Reset during a same-style hover preview stays reset after cancel (M-A)', () => {
    const { store, a, b, c } = setup();
    store.applyTo([a, b], 'font-family', '"Inter", sans-serif');
    store.apply(c, 'font-family', '"Mono", monospace');
    store.beginPreview('font-family');
    store.applyTo([a, b], 'font-family', '"Lora", serif');
    store.resetProps(a, ['font-family']);
    store.cancelPreview();
    expect(store.isEdited(a)).toBe(false);
    expect(store.isEdited(b)).toBe(false);
    expect(b.style.getPropertyValue('font-family')).toBe('');
    expect(store.list()).toEqual([expect.objectContaining({ value: '"Mono", monospace', count: 1 })]);
    expect(c.style.getPropertyValue('font-family')).toBe('Mono, monospace');
  });

  it('carries a source tag to the edit list', () => {
    const { store, a, b } = setup();
    store.apply(a, 'font-family', '"Roboto", sans-serif', 'google');
    store.apply(b, 'font-family', '"Roboto", sans-serif');
    expect(store.list().map((s) => s.tag)).toEqual(['google', undefined]);
    store.apply(a, 'font-family', '"Roboto", sans-serif');
    expect(store.list().map((s) => s.tag)).toEqual([undefined, undefined]);
  });
});
