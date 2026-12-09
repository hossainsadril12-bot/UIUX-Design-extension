import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { getChildTarget, getParentTarget } from '../lib/element-tree';
import { exitStep, isEditableTarget, isPeekKey, keyTarget, mapKey } from '../lib/keyboard';
import type { EditStore } from '../lib/style-edit';
import { isTrusted } from '../lib/trust';
import { themeItem, type Theme } from '../lib/theme';
import { Details } from './Details';
import { Overlay } from './Overlay';
import { Panel } from './Panel';
import { PickerSection } from './sections/PickerSection';
import { useInspector } from './useInspector';
import { usePixelPicker } from './usePixelPicker';

export interface AppProps {
  host: HTMLElement;
  edits: EditStore;
  onClose: () => void;
}

export function App({ host, edits, onClose }: AppProps) {
  const [theme, setTheme] = useState<Theme>('dark');
  const [inspecting, setInspecting] = useState(true);
  const { mode, picked, start, sampleAt, cancel } = usePixelPicker();
  const { hovered, selected, setSelected } = useInspector(host, inspecting && mode === 'idle');

  const [measuring, setMeasuring] = useState(false);
  const [altHeld, setAltHeld] = useState(false);
  const [peek, setPeek] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const editVersion = useSyncExternalStore(edits.subscribe, edits.version);

  useEffect(() => {
    if (!inspecting || !selected) setMeasuring(false);
  }, [inspecting, selected]);

  useEffect(() => {
    const down = (e: KeyboardEvent) => {
      if (e.key === 'Alt' && isTrusted(e)) setAltHeld(true);
    };
    const up = (e: KeyboardEvent) => {
      if (!isTrusted(e)) return;
      if (e.key === 'Alt') setAltHeld(false);
      if (isPeekKey(e.key)) setPeek(false);
    };
    const blur = () => {
      setAltHeld(false);
      setPeek(false);
    };
    window.addEventListener('keydown', down, true);
    window.addEventListener('keyup', up, true);
    window.addEventListener('blur', blur);
    return () => {
      window.removeEventListener('keydown', down, true);
      window.removeEventListener('keyup', up, true);
      window.removeEventListener('blur', blur);
    };
  }, []);

  useEffect(() => {
    edits.setSuspended(peek);
  }, [edits, peek]);

  useEffect(() => () => edits.setSuspended(false), [edits]);

  const measureTo =
    selected && hovered && hovered !== selected && (measuring || altHeld) ? hovered : null;

  useEffect(() => {
    void themeItem.getValue().then(setTheme);
  }, []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (!isTrusted(e)) return;
      const action = mapKey(
        {
          key: e.key,
          altKey: e.altKey,
          ctrlKey: e.ctrlKey,
          metaKey: e.metaKey,
          targetIsEditable: isEditableTarget(
            keyTarget(e.composedPath(), e.target, host, rootRef.current?.getRootNode() ?? null),
          ),
        },
        { inspecting, hasSelection: selected !== null },
      );
      if (!action) return;
      e.preventDefault();
      e.stopImmediatePropagation();
      if (action === 'exit') {
        const step = exitStep({
          picking: mode === 'awaiting-click',
          busy: mode === 'capturing',
          drawerOpen: false,
          measuring,
          inspecting,
        });
        if (step === 'cancel-pick') cancel();
        else if (step === 'exit-measure') setMeasuring(false);
        else if (step === 'exit-inspect') setInspecting(false);
        else if (step === 'close') onClose();
      } else if (mode !== 'idle') {
        return;
      } else if (action === 'peek-before') {
        setPeek(true);
      } else if (action === 'toggle-inspect') {
        setInspecting((v) => !v);
      } else if (action === 'toggle-measure') {
        setMeasuring((v) => !v);
      } else if (selected) {
        const next = action === 'select-parent' ? getParentTarget(selected) : getChildTarget(selected);
        if (next) setSelected(next);
      }
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [inspecting, measuring, host, selected, onClose, setSelected, mode, cancel]);

  const toggleTheme = () => {
    const next: Theme = theme === 'dark' ? 'light' : 'dark';
    setTheme(next);
    void themeItem.setValue(next);
  };

  return (
    <div
      ref={rootRef}
      className={theme === 'dark' ? 'dark' : undefined}
      style={{ visibility: mode === 'capturing' ? 'hidden' : undefined }}
    >
      <div className="pointer-events-none fixed inset-0 z-[2147483647]">
        <Overlay hovered={hovered} selected={selected} measureTo={measureTo} editVersion={editVersion} />
        {mode === 'awaiting-click' && (
          <div
            aria-label="Click to sample a pixel"
            className="pointer-events-auto absolute inset-0 cursor-crosshair"
            onClick={(e) => {
              if (isTrusted(e.nativeEvent)) void sampleAt(e.clientX, e.clientY);
            }}
          />
        )}
        <Panel
          theme={theme}
          onToggleTheme={toggleTheme}
          inspecting={inspecting}
          measuring={measuring}
          onToggleInspect={() => setInspecting((v) => !v)}
          onClose={onClose}
        >
          <PickerSection picked={picked} mode={mode} onPick={() => void start()} />
          <Details
            hovered={hovered}
            selected={selected}
            onSelect={setSelected}
            edits={edits}
            editVersion={editVersion}
          />
        </Panel>
      </div>
    </div>
  );
}
