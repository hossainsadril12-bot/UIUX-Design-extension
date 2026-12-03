import { describe, expect, it } from 'vitest';
import { isEditableTarget, mapKey, type KeyInput } from './keyboard';

const key = (k: string, extra: Partial<KeyInput> = {}): KeyInput => ({
  key: k,
  altKey: false,
  ctrlKey: false,
  metaKey: false,
  targetIsEditable: false,
  ...extra,
});
const state = { inspecting: true, hasSelection: true };

describe('mapKey', () => {
  it('maps I to toggle-inspect in either case', () => {
    expect(mapKey(key('i'), state)).toBe('toggle-inspect');
    expect(mapKey(key('I'), state)).toBe('toggle-inspect');
  });
  it('maps Escape to exit', () => {
    expect(mapKey(key('Escape'), state)).toBe('exit');
  });
  it('maps arrows only with a selection', () => {
    expect(mapKey(key('ArrowUp'), state)).toBe('select-parent');
    expect(mapKey(key('ArrowDown'), state)).toBe('select-child');
    expect(mapKey(key('ArrowUp'), { inspecting: true, hasSelection: false })).toBeNull();
  });
  it('ignores arrows when inspect is off', () => {
    expect(mapKey(key('ArrowUp'), { inspecting: false, hasSelection: true })).toBeNull();
    expect(mapKey(key('ArrowDown'), { inspecting: false, hasSelection: true })).toBeNull();
  });
  it('ignores modified keys, editable targets and unbound keys', () => {
    expect(mapKey(key('i', { ctrlKey: true }), state)).toBeNull();
    expect(mapKey(key('i', { metaKey: true }), state)).toBeNull();
    expect(mapKey(key('i', { altKey: true }), state)).toBeNull();
    expect(mapKey(key('i', { targetIsEditable: true }), state)).toBeNull();
    expect(mapKey(key('Escape', { targetIsEditable: true }), state)).toBeNull();
    expect(mapKey(key('m'), state)).toBeNull();
  });
});

describe('isEditableTarget', () => {
  it('detects form fields and contenteditable', () => {
    expect(isEditableTarget(document.createElement('input'))).toBe(true);
    expect(isEditableTarget(document.createElement('textarea'))).toBe(true);
    expect(isEditableTarget(document.createElement('select'))).toBe(true);
    const div = document.createElement('div');
    div.setAttribute('contenteditable', 'true');
    expect(isEditableTarget(div)).toBe(true);
  });
  it('rejects other targets', () => {
    expect(isEditableTarget(document.createElement('button'))).toBe(false);
    expect(isEditableTarget(null)).toBe(false);
    expect(isEditableTarget(window)).toBe(false);
  });
});
