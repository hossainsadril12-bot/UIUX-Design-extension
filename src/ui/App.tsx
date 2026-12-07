import { useEffect, useState } from 'react';
import { getChildTarget, getParentTarget } from '../lib/element-tree';
import { isEditableTarget, mapKey } from '../lib/keyboard';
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
  onClose: () => void;
}

export function App({ host, onClose }: AppProps) {
  const [theme, setTheme] = useState<Theme>('dark');
  const [inspecting, setInspecting] = useState(true);
  const { mode, picked, start, sampleAt, cancel } = usePixelPicker();
  const { hovered, selected, setSelected } = useInspector(host, inspecting && mode === 'idle');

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
          targetIsEditable: isEditableTarget(e.composedPath()[0] ?? e.target),
        },
        { inspecting, hasSelection: selected !== null },
      );
      if (!action) return;
      e.preventDefault();
      e.stopImmediatePropagation();
      if (action === 'exit') {
        if (mode === 'awaiting-click') cancel();
        else if (mode !== 'idle') return;
        else if (inspecting) setInspecting(false);
        else onClose();
      } else if (mode !== 'idle') {
        return;
      } else if (action === 'toggle-inspect') {
        setInspecting((v) => !v);
      } else if (selected) {
        const next = action === 'select-parent' ? getParentTarget(selected) : getChildTarget(selected);
        if (next) setSelected(next);
      }
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [inspecting, selected, onClose, setSelected, mode, cancel]);

  const toggleTheme = () => {
    const next: Theme = theme === 'dark' ? 'light' : 'dark';
    setTheme(next);
    void themeItem.setValue(next);
  };

  return (
    <div
      className={theme === 'dark' ? 'dark' : undefined}
      style={{ visibility: mode === 'capturing' ? 'hidden' : undefined }}
    >
      <div className="pointer-events-none fixed inset-0 z-[2147483647]">
        <Overlay hovered={hovered} selected={selected} measureTo={null} />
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
          onToggleInspect={() => setInspecting((v) => !v)}
          onClose={onClose}
        >
          <PickerSection picked={picked} mode={mode} onPick={() => void start()} />
          <Details hovered={hovered} selected={selected} onSelect={setSelected} />
        </Panel>
      </div>
    </div>
  );
}
