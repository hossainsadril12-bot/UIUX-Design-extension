import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { getChildTarget, getParentTarget } from '../lib/element-tree';
import { exitStep, isEditableTarget, isPeekKey, keyTarget, mapKey, ownsEscape } from '../lib/keyboard';
import type { EditStore } from '../lib/style-edit';
import { isTrusted } from '../lib/trust';
import { isColorFormat, type ColorFormat } from '../lib/color-format';
import { colorFormatItem, themeItem, type Theme } from '../lib/theme';
import { Details, elementId } from './Details';
import { ColorDrawer, type EditableColorRole } from './drawers/ColorDrawer';
import { useSameStyle, type Scope } from './drawers/Drawer';
import { TypographyDrawer, type TypeProp } from './drawers/TypographyDrawer';
import { HighlightOverlay } from './HighlightOverlay';
import { Overlay } from './Overlay';
import { PageTab } from './page/PageTab';
import { usePageScan } from './page/usePageScan';
import { Panel } from './Panel';
import { PanelFooter } from './PanelFooter';
import { PanelTabs, type PanelTab } from './PanelTabs';
import { CopyUISection } from './sections/CopyUISection';
import { PickerSection } from './sections/PickerSection';
import { useInspector } from './useInspector';
import { usePixelPicker } from './usePixelPicker';

// Saved preferences are a convenience. When the extension is reloaded or updated, the old
// content script stays on open tabs and its storage calls reject ("Extension context
// invalidated"). The panel keeps working; the preference is just not saved.
const ignoreStorageError = () => {};

export type DrawerTarget = { kind: 'typography'; focus: TypeProp } | { kind: 'color'; role: EditableColorRole };

export interface AppProps {
  host: HTMLElement;
  edits: EditStore;
  onClose: () => void;
}

export function App({ host, edits, onClose }: AppProps) {
  const [theme, setTheme] = useState<Theme>('dark');
  const [colorFormat, setColorFormat] = useState<ColorFormat>('hex');
  const [inspecting, setInspecting] = useState(true);
  const { mode, picked, start, pickColor, sampleAt, cancel, cancelPickColor } = usePixelPicker();
  const { hovered, selected, setSelected } = useInspector(host, inspecting && mode === 'idle');
  // Typography scope is shared by the Typography section and the font drawer.
  // The scope is stored with the element it was chosen for, so a new selection reads
  // 'this' in its very first render (no stale 'same' that would scan during render).
  const [typeScopeState, setTypeScopeState] = useState<{ element: Element | null; scope: Scope }>({ element: null, scope: 'this' });
  const typeScope: Scope = typeScopeState.element === selected ? typeScopeState.scope : 'this';
  const setTypeScope = (scope: Scope) => setTypeScopeState({ element: selected, scope });
  const typeSame = useSameStyle(selected, 'text', host);

  // Not saved: the panel always opens on the Element tab. The scan lives here so its results
  // survive tab switches and are dropped with the panel.
  const [tab, setTab] = useState<PanelTab>('element');
  const pageScan = usePageScan(host);
  const [highlight, setHighlight] = useState<readonly Element[] | null>(null);

  const [measuring, setMeasuring] = useState(false);
  const [altHeld, setAltHeld] = useState(false);
  const [peek, setPeek] = useState(false);
  const [beforeToggle, setBeforeToggle] = useState(false);
  // While the pointer is on the panel, or a panel field has focus, the user is editing:
  // hide the inspect overlay so the real result on the page is visible.
  const [pointerOnPanel, setPointerOnPanel] = useState(false);
  const [fieldFocused, setFieldFocused] = useState(false);
  // The drawer remembers the element it was opened for and renders only while that element
  // is still selected, so a selection change never mounts it for the new element.
  const [drawer, setDrawer] = useState<(DrawerTarget & { element: Element }) | null>(null);
  const before = beforeToggle || peek;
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

  // A focused field keeps the overlay hidden while typing, but moving the pointer on the
  // page means inspecting again. Inspect clicks do not blur the field, so watch the pointer.
  useEffect(() => {
    if (!fieldFocused) return;
    const move = (e: MouseEvent) => {
      if (isTrusted(e) && !e.composedPath().includes(host)) setFieldFocused(false);
    };
    window.addEventListener('mousemove', move, true);
    return () => window.removeEventListener('mousemove', move, true);
  }, [fieldFocused, host]);

  useEffect(() => {
    edits.setSuspended(before);
    // Before disables the panel fields, and a disabled field may never fire blur.
    if (before) setFieldFocused(false);
  }, [edits, before]);

  useEffect(() => {
    setDrawer(null);
  }, [selected, inspecting]);

  // Outlines never stay on the page after leaving the Page tab.
  useEffect(() => {
    if (tab !== 'page') setHighlight(null);
  }, [tab]);

  // Forget a scope chosen for another element, so coming back to it starts on 'this' too.
  useEffect(() => {
    setTypeScopeState((s) => (s.element === selected ? s : { element: null, scope: 'this' }));
  }, [selected]);

  useEffect(() => () => edits.setSuspended(false), [edits]);

  const measureTo =
    selected && hovered && hovered !== selected && (measuring || altHeld) ? hovered : null;

  useEffect(() => {
    void themeItem.getValue().then(setTheme, ignoreStorageError);
    void colorFormatItem.getValue().then((f) => {
      if (isColorFormat(f)) setColorFormat(f);
    }, ignoreStorageError);
  }, []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (!isTrusted(e)) return;
      const target = keyTarget(e.composedPath(), e.target, host, rootRef.current?.getRootNode() ?? null);
      // An open popover (font list, edits list) closes itself on Escape.
      if (e.key === 'Escape' && ownsEscape(target)) return;
      const action = mapKey(
        {
          key: e.key,
          altKey: e.altKey,
          ctrlKey: e.ctrlKey,
          metaKey: e.metaKey,
          targetIsEditable: isEditableTarget(target),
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
          drawerOpen: drawer !== null && drawer.element === selected,
          measuring,
          inspecting,
        });
        if (step === 'cancel-pick') cancel();
        else if (step === 'close-drawer') setDrawer(null);
        else if (step === 'exit-measure') setMeasuring(false);
        else if (step === 'exit-inspect') setInspecting(false);
        else if (step === 'close') onClose();
      } else if (mode !== 'idle') {
        return;
      } else if (action === 'peek-before') {
        setPeek(true);
      } else if (action === 'toggle-inspect') {
        if (tab === 'page') {
          setTab('element');
          setInspecting(true);
        } else {
          setInspecting((v) => !v);
        }
      } else if (action === 'toggle-measure') {
        setMeasuring((v) => !v);
      } else if (selected) {
        const next = action === 'select-parent' ? getParentTarget(selected) : getChildTarget(selected);
        if (next) setSelected(next);
      }
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [inspecting, measuring, host, selected, onClose, setSelected, mode, cancel, drawer, tab]);

  const changeColorFormat = (format: ColorFormat) => {
    setColorFormat(format);
    void colorFormatItem.setValue(format).catch(ignoreStorageError);
  };

  const changeTab = (next: PanelTab) => {
    setTab(next);
    if (next === 'page') {
      setInspecting(false);
      setDrawer(null);
    }
  };

  const toggleInspect = () => {
    if (tab === 'page') {
      setTab('element');
      setInspecting(true);
    } else {
      setInspecting((v) => !v);
    }
  };

  const toggleTheme = () => {
    const next: Theme = theme === 'dark' ? 'light' : 'dark';
    setTheme(next);
    void themeItem.setValue(next).catch(ignoreStorageError);
  };

  const drawerNode =
    selected && drawer && drawer.element === selected ? (
      drawer.kind === 'typography' ? (
        <TypographyDrawer
          key={`t:${drawer.focus}:${elementId(selected)}`}
          element={selected}
          host={host}
          edits={edits}
          editVersion={editVersion}
          locked={before}
          focus={drawer.focus}
          scope={typeScope}
          onScope={setTypeScope}
          same={typeSame}
          onClose={() => setDrawer(null)}
        />
      ) : (
        <ColorDrawer
          key={`c:${drawer.role}:${elementId(selected)}`}
          element={selected}
          role={drawer.role}
          host={host}
          edits={edits}
          editVersion={editVersion}
          locked={before}
          pickColor={pickColor}
          onPickAbort={cancelPickColor}
          onClose={() => setDrawer(null)}
        />
      )
    ) : null;

  return (
    <div
      ref={rootRef}
      className={theme === 'dark' ? 'dark' : undefined}
      style={{ visibility: mode === 'capturing' ? 'hidden' : undefined }}
    >
      <div className="pointer-events-none fixed inset-0 z-[2147483647]">
        {/* While editing (drawer open, pointer on the panel or a field focused), hide the inspect overlay. */}
        {tab === 'element' && drawerNode === null && !pointerOnPanel && !fieldFocused && (
          <Overlay hovered={hovered} selected={selected} measureTo={measureTo} editVersion={editVersion} />
        )}
        <HighlightOverlay elements={tab === 'page' ? highlight : null} />
        {mode === 'awaiting-click' && (
          <div
            aria-label="Click to sample a pixel"
            className="pointer-events-auto absolute inset-0 cursor-crosshair"
            onClick={(e) => {
              if (isTrusted(e.nativeEvent)) void sampleAt(e.clientX, e.clientY);
            }}
          />
        )}
        <div
          data-testid="panel-area"
          className="contents"
          onMouseEnter={(e) => isTrusted(e.nativeEvent) && setPointerOnPanel(true)}
          onMouseLeave={(e) => isTrusted(e.nativeEvent) && setPointerOnPanel(false)}
          onFocus={(e) => isTrusted(e.nativeEvent) && setFieldFocused(isEditableTarget(e.target))}
          onBlur={(e) => isTrusted(e.nativeEvent) && setFieldFocused(false)}
        >
          <Panel
            theme={theme}
            onToggleTheme={toggleTheme}
            inspecting={inspecting}
            measuring={measuring}
            before={before}
            onToggleInspect={toggleInspect}
            onToggleBefore={() => setBeforeToggle((v) => !v)}
            onClose={onClose}
            footer={<PanelFooter edits={edits} selected={selected} locked={before} />}
            drawer={drawerNode}
            tabs={<PanelTabs tab={tab} onTab={changeTab} />}
            scrollKey={tab}
          >
            {tab === 'element' ? (
              <>
              <PickerSection picked={picked} mode={mode} onPick={() => void start()} />
              <Details
                hovered={hovered}
                selected={selected}
                onSelect={setSelected}
                edits={edits}
                editVersion={editVersion}
                locked={before}
                onOpenFont={() => selected && setDrawer({ kind: 'typography', focus: 'font-family', element: selected })}
                typeScope={typeScope}
                onTypeScope={setTypeScope}
                typeSame={typeSame}
                onEditColor={(role) => selected && setDrawer({ kind: 'color', role, element: selected })}
                colorFormat={colorFormat}
                onColorFormat={changeColorFormat}
              />
              <CopyUISection selected={selected} host={host} editVersion={editVersion} />
              </>
            ) : (
              <PageTab scan={pageScan} colorFormat={colorFormat} onColorFormat={changeColorFormat} onHighlight={setHighlight} />
            )}
          </Panel>
        </div>
      </div>
    </div>
  );
}
