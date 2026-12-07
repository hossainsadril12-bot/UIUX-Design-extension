export type KeyAction = 'toggle-inspect' | 'toggle-measure' | 'exit' | 'select-parent' | 'select-child';

export interface KeyInput {
  key: string;
  altKey: boolean;
  ctrlKey: boolean;
  metaKey: boolean;
  targetIsEditable: boolean;
}

export interface KeyState {
  inspecting: boolean;
  hasSelection: boolean;
}

export function mapKey(input: KeyInput, state: KeyState): KeyAction | null {
  if (input.altKey || input.ctrlKey || input.metaKey || input.targetIsEditable) return null;
  switch (input.key) {
    case 'i':
    case 'I':
      return 'toggle-inspect';
    case 'm':
    case 'M':
      return state.inspecting && state.hasSelection ? 'toggle-measure' : null;
    case 'Escape':
      return 'exit';
    case 'ArrowUp':
      return state.inspecting && state.hasSelection ? 'select-parent' : null;
    case 'ArrowDown':
      return state.inspecting && state.hasSelection ? 'select-child' : null;
    default:
      return null;
  }
}

export function isEditableTarget(target: EventTarget | null): boolean {
  if (!target || (target as Node).nodeType !== 1) return false;
  const el = target as HTMLElement;
  const tag = el.tagName.toUpperCase();
  if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return true;
  if (el.isContentEditable) return true;
  const attr = el.getAttribute('contenteditable');
  return attr === '' || attr === 'true' || attr === 'plaintext-only';
}

export interface ExitState {
  picking: boolean;
  busy: boolean;
  measuring: boolean;
  inspecting: boolean;
}

export type ExitStep = 'cancel-pick' | 'ignore' | 'exit-measure' | 'exit-inspect' | 'close';

export function exitStep(s: ExitState): ExitStep {
  if (s.picking) return 'cancel-pick';
  if (s.busy) return 'ignore';
  if (s.measuring) return 'exit-measure';
  if (s.inspecting) return 'exit-inspect';
  return 'close';
}

export function keyTarget(
  path: EventTarget[],
  fallback: EventTarget | null,
  host: Element,
  uiRoot: Node | null,
): EventTarget | null {
  const first = path[0] ?? fallback;
  if (first === host && uiRoot && 'activeElement' in uiRoot) {
    const active = (uiRoot as unknown as DocumentOrShadowRoot).activeElement;
    if (active) return active;
  }
  return first;
}
