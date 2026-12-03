import { useEffect, useState } from 'react';
import { getChildTarget, getParentTarget } from '../lib/element-tree';
import { isEditableTarget, mapKey } from '../lib/keyboard';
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
  const picker = usePixelPicker();
  const { hovered, selected, setSelected } = useInspector(host, inspecting && picker.mode === 'idle');

  useEffect(() => {
    void themeItem.getValue().then(setTheme);
  }, []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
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
        if (picker.mode === 'awaiting-click') picker.cancel();
        else if (inspecting) setInspecting(false);
        else onClose();
      } else if (picker.mode !== 'idle') {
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
  }, [inspecting, selected, onClose, setSelected, picker]);

  const toggleTheme = () => {
    const next: Theme = theme === 'dark' ? 'light' : 'dark';
    setTheme(next);
    void themeItem.setValue(next);
  };

  return (
    <div
      className={theme === 'dark' ? 'dark' : undefined}
      style={{ visibility: picker.mode === 'capturing' ? 'hidden' : undefined }}
    >
      <div className="pointer-events-none fixed inset-0 z-[2147483647]">
        <Overlay hovered={hovered} selected={selected} />
        {picker.mode === 'awaiting-click' && (
          <div
            aria-label="Click to sample a pixel"
            className="pointer-events-auto absolute inset-0 cursor-crosshair"
            onClick={(e) => void picker.sampleAt(e.clientX, e.clientY)}
          />
        )}
        <Panel
          theme={theme}
          onToggleTheme={toggleTheme}
          inspecting={inspecting}
          onToggleInspect={() => setInspecting((v) => !v)}
          onClose={onClose}
        >
          <PickerSection picked={picker.picked} mode={picker.mode} onPick={() => void picker.start()} />
          <Details hovered={hovered} selected={selected} onSelect={setSelected} />
        </Panel>
      </div>
    </div>
  );
}
