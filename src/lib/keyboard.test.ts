import { afterEach, describe, expect, it } from 'vitest';
import { exitStep, isEditableTarget, isPeekKey, keyTarget, mapKey, ownsEscape, type KeyInput } from './keyboard';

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
    expect(mapKey(key('x'), state)).toBeNull();
  });
});

describe('M key', () => {
  it('maps m/M to toggle-measure only while inspecting with a selection', () => {
    expect(mapKey(key('m'), state)).toBe('toggle-measure');
    expect(mapKey(key('M'), state)).toBe('toggle-measure');
    expect(mapKey(key('m'), { inspecting: true, hasSelection: false })).toBeNull();
    expect(mapKey(key('m'), { inspecting: false, hasSelection: true })).toBeNull();
    expect(mapKey(key('m', { targetIsEditable: true }), state)).toBeNull();
    expect(mapKey(key('m', { altKey: true }), state)).toBeNull();
  });
});

describe('exitStep', () => {
  const base = { picking: false, busy: false, measuring: false, inspecting: false, drawerOpen: false };
  it('follows: cancel pick, then measure, then inspect, then close', () => {
    expect(exitStep({ ...base, picking: true, measuring: true, inspecting: true })).toBe('cancel-pick');
    expect(exitStep({ ...base, busy: true, measuring: true })).toBe('ignore');
    expect(exitStep({ ...base, measuring: true, inspecting: true })).toBe('exit-measure');
    expect(exitStep({ ...base, inspecting: true })).toBe('exit-inspect');
    expect(exitStep(base)).toBe('close');
  });
});

describe('peek and drawer keys', () => {
  const input = (key: string, extra: Partial<KeyInput> = {}): KeyInput => ({
    key,
    altKey: false,
    ctrlKey: false,
    metaKey: false,
    targetIsEditable: false,
    ...extra,
  });
  it('maps b and B to peek-before in any state', () => {
    expect(mapKey(input('b'), { inspecting: false, hasSelection: false })).toBe('peek-before');
    expect(mapKey(input('B'), { inspecting: true, hasSelection: true })).toBe('peek-before');
  });
  it('ignores b with modifiers or in editable targets', () => {
    expect(mapKey(input('b', { ctrlKey: true }), { inspecting: true, hasSelection: true })).toBeNull();
    expect(mapKey(input('b', { targetIsEditable: true }), { inspecting: true, hasSelection: true })).toBeNull();
  });
  it('isPeekKey', () => {
    expect(isPeekKey('b')).toBe(true);
    expect(isPeekKey('B')).toBe(true);
    expect(isPeekKey('v')).toBe(false);
  });
  it('Esc closes the drawer after a pick and before measure', () => {
    const base = { picking: false, busy: false, measuring: true, inspecting: true, drawerOpen: true };
    expect(exitStep({ ...base, picking: true })).toBe('cancel-pick');
    expect(exitStep({ ...base, busy: true })).toBe('ignore');
    expect(exitStep(base)).toBe('close-drawer');
    expect(exitStep({ ...base, drawerOpen: false })).toBe('exit-measure');
  });
});

describe('keyTarget', () => {
  // a focused input left in the body breaks happy-dom's shadow activeElement lookup
  afterEach(() => {
    document.body.replaceChildren();
  });

  it('returns the focused element inside our shadow root when the path starts at the host', () => {
    const host = document.createElement('div');
    const root = host.attachShadow({ mode: 'open' });
    const input = document.createElement('input');
    root.appendChild(input);
    document.body.appendChild(host);
    input.focus();
    expect(keyTarget([host, document.body], host, host, root)).toBe(input);
  });

  it('returns path[0] for page targets, or the fallback for an empty path', () => {
    const host = document.createElement('div');
    const page = document.createElement('p');
    expect(keyTarget([page], page, host, null)).toBe(page);
    expect(keyTarget([], page, host, null)).toBe(page);
  });

  it('returns the host when our root has nothing focused', () => {
    const host = document.createElement('div');
    const root = host.attachShadow({ mode: 'open' });
    expect(keyTarget([host], host, host, root)).toBe(host);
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

describe('ownsEscape', () => {
  it('is true inside an element marked data-own-escape, false elsewhere', () => {
    document.body.innerHTML = '<div data-own-escape><button id="in">x</button></div><button id="out">y</button>';
    expect(ownsEscape(document.getElementById('in'))).toBe(true);
    expect(ownsEscape(document.getElementById('out'))).toBe(false);
    expect(ownsEscape(null)).toBe(false);
    expect(ownsEscape(document)).toBe(false);
    document.body.innerHTML = '';
  });
});
