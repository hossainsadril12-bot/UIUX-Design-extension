import { describe, expect, it } from 'vitest';
import { allowsNegative, clampSpacing, createEditStore, nudge, parseLength, SPACING_PROPS } from './style-edit';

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

describe('nudge', () => {
  it('steps 1px, or 10px with shift', () => {
    expect(nudge(12, 1, false)).toBe(13);
    expect(nudge(12, -1, false)).toBe(11);
    expect(nudge(12, 1, true)).toBe(22);
    expect(nudge(12, -1, true)).toBe(2);
  });
});

it('lists the ten spacing properties', () => {
  expect(SPACING_PROPS).toHaveLength(10);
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
