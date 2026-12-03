import { useEffect, useState } from 'react';
import { themeItem, type Theme } from '../lib/theme';
import { Panel } from './Panel';

export interface AppProps {
  host: HTMLElement;
  onClose: () => void;
}

export function App({ onClose }: AppProps) {
  const [theme, setTheme] = useState<Theme>('dark');
  const [inspecting, setInspecting] = useState(true);

  useEffect(() => {
    void themeItem.getValue().then(setTheme);
  }, []);

  const toggleTheme = () => {
    const next: Theme = theme === 'dark' ? 'light' : 'dark';
    setTheme(next);
    void themeItem.setValue(next);
  };

  return (
    <div className={theme === 'dark' ? 'dark' : undefined}>
      <div className="pointer-events-none fixed inset-0 z-[2147483647]">
        <Panel
          theme={theme}
          onToggleTheme={toggleTheme}
          inspecting={inspecting}
          onToggleInspect={() => setInspecting((v) => !v)}
          onClose={onClose}
        >
          <p className="px-3 py-3 text-neutral-500">Hover an element. Click to lock it.</p>
        </Panel>
      </div>
    </div>
  );
}
