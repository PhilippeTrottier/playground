import { useEffect, useRef, useState } from 'react';
import type { ChangeEvent } from 'react';
import {
  addSwatch, buildPalette, colorFor, createWorkshop, editSwatch, exportCSS, exportProject,
  harmonies, importProject, MAX_PROJECT_BYTES, moveSwatch, passesAAA, removeSwatch,
} from './core.ts';
import type { HarmonyName, ThemeName, Workshop } from './core.ts';
import { PaletteBuilder } from './PaletteBuilder.tsx';
import { PaletteEditor } from './PaletteEditor.tsx';
import { ThemePreview } from './ThemePreview.tsx';
import styles from './styles.module.css';

type History = { current: Workshop; past: Workshop[]; future: Workshop[] };

export function App() {
  const [history, setHistory] = useState<History>(() => ({ current: createWorkshop(), past: [], future: [] }));
  const [selectedId, setSelectedId] = useState('c3');
  const [activeTheme, setActiveTheme] = useState<ThemeName>('light');
  const [stage, setStage] = useState<'build' | 'refine'>('build');
  const [seedDraft, setSeedDraft] = useState('#5830AA');
  const [harmony, setHarmony] = useState<HarmonyName>('complementary');
  const [status, setStatus] = useState('Choose a seed and a harmony, then build. Or refine the starter colors.');
  const [showCSS, setShowCSS] = useState(false);
  const codeRef = useRef<HTMLTextAreaElement>(null);
  const paletteRef = useRef<HTMLDivElement>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const fileMenuRef = useRef<HTMLDetailsElement>(null);
  const focusTargetRef = useRef<'palette' | 'seed' | null>(null);
  const revisionRef = useRef(0);
  const readRequestRef = useRef(0);
  const downloadTimers = useRef(new Map<string, ReturnType<typeof setTimeout>>());
  const workshop = history.current;

  useEffect(() => {
    const container = paletteRef.current;
    const button = container?.querySelector<HTMLElement>('[aria-pressed="true"]');
    if (container && button) {
      container.scrollTo({
        left: button.offsetLeft - (container.clientWidth - button.offsetWidth) / 2,
        top: button.offsetTop - (container.clientHeight - button.offsetHeight) / 2,
      });
    }
    if (focusTargetRef.current === 'palette' && stage === 'refine' && button) {
      button.focus({ preventScroll: true });
      focusTargetRef.current = null;
    }
    if (focusTargetRef.current === 'seed' && stage === 'build') {
      document.getElementById('seed-hex')?.focus({ preventScroll: true });
      focusTargetRef.current = null;
    }
  }, [selectedId, workshop.swatches, stage]);

  useEffect(() => {
    if (showCSS) codeRef.current?.focus();
  }, [showCSS]);

  useEffect(() => {
    const timers = downloadTimers.current;
    return () => {
      readRequestRef.current += 1;
      for (const [url, timer] of timers) {
        clearTimeout(timer);
        URL.revokeObjectURL(url);
      }
      timers.clear();
    };
  }, []);

  const selected = workshop.swatches.find((swatch) => swatch.id === selectedId) ?? workshop.swatches[0];
  if (!selected) return null;
  const selectedIndex = workshop.swatches.indexOf(selected);
  const passed = (['light', 'dark'] as const).flatMap((name) => [
    passesAAA(colorFor(workshop, name, 'foreground'), colorFor(workshop, name, 'background')),
    passesAAA(colorFor(workshop, name, 'accentText'), colorFor(workshop, name, 'accent')),
  ]).filter(Boolean).length;
  const css = exportCSS(workshop);

  function commit(next: Workshop, message: string) {
    if (next === workshop) return;
    revisionRef.current += 1;
    setHistory({ current: next, past: [...history.past.slice(-39), workshop], future: [] });
    setStatus(message);
  }

  function navigateHistory(direction: 'undo' | 'redo') {
    const next = direction === 'undo' ? history.past.at(-1) : history.future[0];
    if (!next) return;
    revisionRef.current += 1;
    setHistory(direction === 'undo'
      ? { current: next, past: history.past.slice(0, -1), future: [workshop, ...history.future] }
      : { current: next, past: [...history.past.slice(-39), workshop], future: history.future.slice(1) });
    setStatus(direction === 'undo' ? 'Previous palette and roles restored.' : 'Palette and roles redone.');
  }

  function build(hex: string, mode: HarmonyName) {
    const next = buildPalette(hex, mode);
    commit(next, `${harmonies.find((item) => item.name === mode)?.label ?? 'New'} palette built from ${hex}. Select any color to refine it.`);
    setSelectedId(next.swatches.find((swatch) => swatch.hex === hex)?.id ?? 'c1');
    focusTargetRef.current = 'palette';
    setStage('refine');
    setShowCSS(false);
  }

  async function copyCSS() {
    const revision = revisionRef.current;
    try {
      await navigator.clipboard.writeText(css);
      if (revision === revisionRef.current) setStatus('CSS copied. Includes your palette and both color schemes.');
    } catch {
      if (revision === revisionRef.current) {
        setShowCSS(true);
        setStatus('Clipboard unavailable. Copy the selected CSS below, or download the file.');
      }
    }
  }

  function download(text: string, filename: string, type: string, message: string) {
    const url = URL.createObjectURL(new Blob([text], { type }));
    const link = document.createElement('a');
    link.href = url;
    link.download = filename;
    document.body.append(link);
    link.click();
    link.remove();
    downloadTimers.current.set(url, setTimeout(() => {
      URL.revokeObjectURL(url);
      downloadTimers.current.delete(url);
    }, 1000));
    fileMenuRef.current?.removeAttribute('open');
    setStatus(message);
  }

  async function openProject(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = '';
    fileMenuRef.current?.removeAttribute('open');
    if (!file) return;
    const request = ++readRequestRef.current;
    const revision = revisionRef.current;
    try {
      if (file.size > MAX_PROJECT_BYTES) throw new Error('Use a palette file smaller than 100 KB.');
      const text = await file.text();
      if (request !== readRequestRef.current) return;
      if (revision !== revisionRef.current) {
        setStatus('Your palette changed while the file opened. Open it again to replace the current palette.');
        return;
      }
      const next = importProject(text);
      commit(next, 'Palette file opened. All colors and theme assignments are editable. Undo restores your previous work.');
      setSelectedId(next.swatches[0]?.id ?? 'c1');
      focusTargetRef.current = 'palette';
      setStage('refine');
      setShowCSS(false);
    } catch (error) {
      if (request === readRequestRef.current) setStatus(error instanceof Error ? error.message : 'The palette file could not be opened.');
    }
  }

  return (
    <div className={styles['root']}>
      <div className={`${styles['workbench']} ${stage === 'build' ? styles['building'] : styles['refining']} ${showCSS ? styles['showCSS'] : ''}`}>
        <div className={styles['workflowBar']}>
          <div className={styles['workflowTabs']} aria-label="Palette workflow">
            <button aria-pressed={stage === 'build'} onClick={() => setStage('build')}>1. Build</button>
            <button aria-pressed={stage === 'refine'} onClick={() => setStage('refine')}>2. Refine</button>
          </div>
          <p className={styles['desktopGuide']}>Build a palette, then edit colors and assign theme roles.</p>
          <span className={styles['overall']}>{passed}/4 pairs at AAA</span>
        </div>
        <PaletteBuilder draft={seedDraft} mode={harmony} selectedHex={selected.hex} onDraft={setSeedDraft} onMode={setHarmony} onBuild={build} />
        <PaletteEditor
          workshop={workshop} selected={selected} paletteRef={paletteRef} onSelect={setSelectedId}
          onEdit={(hex) => commit(editSwatch(workshop, selected.id, hex), `Color ${selectedIndex + 1} updated everywhere it is used.`)}
          onAdd={() => {
            const next = addSwatch(workshop);
            commit(next, 'New color added. Edit its hex value or open the color picker.');
            setSelectedId(next.swatches.at(-1)?.id ?? selected.id);
          }}
          onMove={(direction) => commit(moveSwatch(workshop, selected.id, direction), 'Color moved. Theme role assignments are preserved.')}
          onRemove={() => {
            const next = removeSwatch(workshop, selected.id);
            commit(next, 'Color removed. Its roles use the adjacent color. Undo restores it.');
            setSelectedId(next.swatches[Math.min(selectedIndex, next.swatches.length - 1)]?.id ?? 'c1');
          }}
          onSeed={() => { setSeedDraft(selected.hex); focusTargetRef.current = 'seed'; setStage('build'); setStatus(`Seed set to ${selected.hex}. Build when you are ready to replace the palette.`); }}
        />
        <div className={styles['themeArea']}>
          {!showCSS && <>
            <div className={styles['themeBar']}>
              <div className={styles['themeTabs']} aria-label="Preview theme">
                {(['light', 'dark'] as const).map((name) => <button key={name} aria-pressed={activeTheme === name} onClick={() => setActiveTheme(name)}>{name === 'light' ? '☀ Light' : '☾ Dark'}</button>)}
              </div>
              <span>Text target <strong>7:1</strong></span>
            </div>
            <div className={styles['themes']}>
              {(['light', 'dark'] as const).map((name) => <ThemePreview key={name} workshop={workshop} name={name} active={activeTheme === name} onCommit={commit} />)}
            </div>
          </>}
          {showCSS && <section id="palette-code-panel" className={styles['codePanel']} aria-label="Exported CSS">
            <div><label htmlFor="palette-css">Your theme stylesheet</label><span>Select all to copy manually</span></div>
            <textarea ref={codeRef} id="palette-css" value={css} readOnly spellCheck={false} onFocus={(event) => event.target.select()} />
          </section>}
        </div>
        <div className={styles['exportBar']}>
          <div className={styles['secondaryActions']}>
            <button onClick={() => navigateHistory('undo')} disabled={history.past.length === 0} aria-label="Undo">↶<span> Undo</span></button>
            <button onClick={() => navigateHistory('redo')} disabled={history.future.length === 0} aria-label="Redo">↷<span> Redo</span></button>
            <details className={styles['fileMenu']} ref={fileMenuRef} onKeyDown={(event) => { if (event.key === 'Escape') event.currentTarget.open = false; }}>
              <summary>File</summary>
              <div>
                <button onClick={() => download(exportProject(workshop), 'palette-workshop.json', 'application/json;charset=utf-8', 'Palette file saved. Open it here later to keep editing your colors and themes.')}>Save palette file</button>
                <button onClick={() => fileRef.current?.click()}>Open palette file</button>
                <button onClick={() => { commit(createWorkshop(), 'Starter palette restored. Undo restores your work.'); setSelectedId('c3'); fileMenuRef.current?.removeAttribute('open'); }}>Reset to starter</button>
                <p>Save a file to keep editing later. Reloading clears this page.</p>
              </div>
            </details>
            <input className={styles['visuallyHidden']} ref={fileRef} type="file" accept=".json,application/json" aria-label="Open palette project" onChange={(event) => { void openProject(event); }} tabIndex={-1} />
          </div>
          <div className={styles['exportActions']}>
            <button onClick={() => setShowCSS(!showCSS)} aria-expanded={showCSS} aria-controls="palette-code-panel">{showCSS ? 'Themes' : 'View CSS'}</button>
            <button className={styles['download']} onClick={() => download(css, 'palette-workshop.css', 'text/css;charset=utf-8', 'CSS downloaded with your palette and light/dark theme roles.')} aria-label="Download CSS">↓<span> Download</span></button>
            <button className={styles['copy']} onClick={() => { void copyCSS(); }}>Copy CSS</button>
          </div>
        </div>
        <p className={styles['status']} role="status">{status}</p>
        <p className={styles['scopeNote']}>On-device only. Checks opaque sRGB text pairs; contrast alone does not establish accessibility.</p>
      </div>
    </div>
  );
}
