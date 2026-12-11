import { useEffect, useRef, useState } from 'react';
import type { CSSProperties, FormEvent } from 'react';
import {
  addSwatch, assignRole, colorFor, contrast, createWorkshop, editSwatch, exportCSS,
  moveSwatch, normalizeHex, passesAAA, removeSwatch, repairPair, roleLabels, roles,
} from './core.ts';
import type { Role, Swatch, ThemeName, Workshop } from './core.ts';
import styles from './styles.module.css';

type History = { current: Workshop; past: Workshop[] };
type Commit = (next: Workshop, message: string) => void;

function HexEditor({ swatch, onApply }: { swatch: Swatch; onApply: (hex: string) => void }) {
  const [draft, setDraft] = useState(swatch.hex);
  const [error, setError] = useState(false);
  function apply(event: FormEvent) {
    event.preventDefault();
    const hex = normalizeHex(draft);
    setError(!hex);
    if (hex) onApply(hex);
  }
  return (
    <form className={styles['hexEditor']} onSubmit={apply}>
      <label htmlFor="palette-hex">Hex color</label>
      <div>
        <input
          id="palette-hex"
          value={draft}
          onChange={(event) => { setDraft(event.target.value); setError(false); }}
          spellCheck={false}
          maxLength={10}
          aria-invalid={error}
          aria-describedby={error ? 'hex-error' : undefined}
        />
        <button type="submit">Apply</button>
      </div>
      {error && <span id="hex-error" className={styles['hexError']} role="alert">Use 3 or 6 hex digits, e.g. #5830AA.</span>}
    </form>
  );
}

function Ratio({ workshop, name, button, onRepair }: {
  workshop: Workshop;
  name: ThemeName;
  button: boolean;
  onRepair: () => void;
}) {
  const foreground = colorFor(workshop, name, button ? 'accentText' : 'foreground');
  const background = colorFor(workshop, name, button ? 'accent' : 'background');
  const value = contrast(foreground, background);
  const passes = passesAAA(foreground, background);
  return (
    <div className={`${styles['ratio']} ${passes ? '' : styles['failing']}`}>
      <span className={styles['ratioLabel']}>{button ? 'Button text' : 'Body text'}</span>
      <strong>{value.toFixed(2)}<small>:1</small></strong>
      <span className={styles['verdict']}>{passes ? '✓ AAA' : 'Below AAA'}</span>
      {!passes && <button onClick={onRepair} aria-label={`Repair ${name} ${button ? 'button' : 'body'} contrast`}>Repair ↗</button>}
    </div>
  );
}

function ThemeCard({ workshop, name, active, commit }: {
  workshop: Workshop;
  name: ThemeName;
  active: boolean;
  commit: Commit;
}) {
  const theme = workshop.themes[name];
  const previewStyle = {
    '--preview-bg': colorFor(workshop, name, 'background'),
    '--preview-text': colorFor(workshop, name, 'foreground'),
    '--preview-button': colorFor(workshop, name, 'accent'),
    '--preview-button-text': colorFor(workshop, name, 'accentText'),
  } as CSSProperties;
  const nameLabel = name === 'light' ? 'Light' : 'Dark';
  return (
    <section className={`${styles['themeCard']} ${active ? styles['activeCard'] : ''}`} aria-label={`${nameLabel} theme`}>
      <div className={styles['cardHeading']}>
        <h2>{name === 'light' ? '☀' : '☾'} {nameLabel} theme</h2>
        <span>LIVE PREVIEW</span>
      </div>
      <div className={styles['preview']} style={previewStyle}>
        <div className={styles['specimenTop']}><span>FIELD NOTES</span><span>№ 028</span></div>
        <div className={styles['specimenMain']}>
          <div>
            <h3>Make room<br />for good ideas.</h3>
            <p>A little curiosity goes a long way.<br />Let the next one find you.</p>
          </div>
          <span className={styles['flower']} aria-hidden="true">✳</span>
        </div>
        <span className={styles['previewButton']}>
          Explore the collection <span aria-hidden="true">↗</span>
        </span>
      </div>
      <div className={styles['roleGrid']}>
        {roles.map((role: Role) => (
          <label key={role} className={styles['role']}>
            <span>{roleLabels[role]}</span>
            <div>
              <i style={{ backgroundColor: colorFor(workshop, name, role) }} aria-hidden="true" />
              <select
                aria-label={`${nameLabel} ${roleLabels[role].toLowerCase()}`}
                value={theme[role]}
                onChange={(event) => commit(assignRole(workshop, name, role, event.target.value), `${nameLabel} ${roleLabels[role].toLowerCase()} updated.`)}
              >
                {workshop.swatches.map((swatch, index) => (
                  <option key={swatch.id} value={swatch.id}>{index + 1}. {swatch.hex}</option>
                ))}
              </select>
            </div>
          </label>
        ))}
      </div>
      <div className={styles['ratios']}>
        {[false, true].map((button) => (
          <Ratio
            key={String(button)} workshop={workshop} name={name} button={button}
            onRepair={() => commit(repairPair(workshop, name, button), `${nameLabel} ${button ? 'button' : 'body'} pair repaired to 7:1. Other roles keep their colors.`)}
          />
        ))}
      </div>
    </section>
  );
}

export function App() {
  const [history, setHistory] = useState<History>(() => ({ current: createWorkshop(), past: [] }));
  const [selectedId, setSelectedId] = useState('c3');
  const [activeTheme, setActiveTheme] = useState<ThemeName>('light');
  const [status, setStatus] = useState('Choose a swatch to edit. Each theme role follows its palette color.');
  const [showCSS, setShowCSS] = useState(false);
  const codeRef = useRef<HTMLTextAreaElement>(null);
  const paletteRef = useRef<HTMLDivElement>(null);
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
  }, [selectedId, workshop.swatches]);
  useEffect(() => {
    if (showCSS) codeRef.current?.focus();
  }, [showCSS]);
  useEffect(() => {
    const timers = downloadTimers.current;
    return () => {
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
  const allPairs = (['light', 'dark'] as const).flatMap((name) => [
    passesAAA(colorFor(workshop, name, 'foreground'), colorFor(workshop, name, 'background')),
    passesAAA(colorFor(workshop, name, 'accentText'), colorFor(workshop, name, 'accent')),
  ]);
  const passed = allPairs.filter(Boolean).length;
  const css = exportCSS(workshop);

  function commit(next: Workshop, message: string) {
    if (next === workshop) return;
    setHistory({ current: next, past: [...history.past.slice(-39), workshop] });
    setStatus(message);
  }

  function undo() {
    const previous = history.past.at(-1);
    if (previous) {
      setHistory({ current: previous, past: history.past.slice(0, -1) });
      setStatus('Previous palette and theme assignments restored.');
    }
  }

  async function copyCSS() {
    try {
      await navigator.clipboard.writeText(css);
      setStatus('CSS copied. Includes your palette and both color schemes.');
    } catch {
      setShowCSS(true);
      setStatus('Clipboard unavailable. Select and copy the CSS below, or download the file.');
    }
  }

  function downloadCSS() {
    const url = URL.createObjectURL(new Blob([css], { type: 'text/css;charset=utf-8' }));
    const link = document.createElement('a');
    link.href = url;
    link.download = 'palette-workshop.css';
    document.body.append(link);
    link.click();
    link.remove();
    downloadTimers.current.set(url, setTimeout(() => {
      URL.revokeObjectURL(url);
      downloadTimers.current.delete(url);
    }, 1000));
    setStatus('CSS downloaded. Apply the custom properties to your own components.');
  }

  return (
    <div className={styles['root']}>
      <div className={`${styles['workbench']} ${showCSS ? styles['showCSS'] : ''}`}>
        <div className={styles['intro']}>
          <p><span className={styles['dot']} /> One palette. Two points of view.</p>
          <span className={styles['overall']}>{passed}/4 text pairs at AAA</span>
        </div>
        <section className={styles['palettePanel']} aria-label="Palette editor">
          <div className={styles['paletteHeading']}>
            <h2>Your colors <span>{workshop.swatches.length}</span></h2>
            <button onClick={() => {
              const next = addSwatch(workshop);
              commit(next, 'New color added. Edit its hex value or open the color picker.');
              setSelectedId(next.swatches.at(-1)?.id ?? selected.id);
            }}>＋ Add color</button>
          </div>
          <div ref={paletteRef} className={styles['swatches']} aria-label="Palette colors">
            {workshop.swatches.map((swatch, index) => (
              <button
                key={swatch.id}
                className={`${styles['swatch']} ${selected.id === swatch.id ? styles['selected'] : ''}`}
                aria-pressed={selected.id === swatch.id}
                aria-label={`Edit color ${index + 1}, ${swatch.hex}`}
                onClick={() => setSelectedId(swatch.id)}
              >
                <span style={{ backgroundColor: swatch.hex }}><b style={{ color: contrast(swatch.hex, '#FFFFFF') >= 4.5 ? '#FFFFFF' : '#000000' }}>{String(index + 1).padStart(2, '0')}</b></span>
                <code>{swatch.hex}</code>
              </button>
            ))}
          </div>
          <div className={styles['editRow']}>
            <label className={styles['pickerLabel']} title="Open color picker">
              <span className={styles['visuallyHidden']}>Pick color {selectedIndex + 1}</span>
              <input
                type="color"
                value={selected.hex}
                onChange={(event) => commit(editSwatch(workshop, selected.id, event.target.value), `Color ${selectedIndex + 1} updated everywhere it is used.`)}
              />
            </label>
            <HexEditor key={`${selected.id}-${selected.hex}`} swatch={selected} onApply={(hex) => commit(editSwatch(workshop, selected.id, hex), `Color ${selectedIndex + 1} updated everywhere it is used.`)} />
            <div className={styles['reorder']}>
              <span>Order</span>
              <div>
                <button disabled={selectedIndex === 0} aria-label="Move selected color left" onClick={() => commit(moveSwatch(workshop, selected.id, -1), 'Color moved left. Theme roles are preserved.')}>←</button>
                <button disabled={selectedIndex === workshop.swatches.length - 1} aria-label="Move selected color right" onClick={() => commit(moveSwatch(workshop, selected.id, 1), 'Color moved right. Theme roles are preserved.')}>→</button>
              </div>
            </div>
            <button
              className={styles['remove']}
              disabled={workshop.swatches.length <= 2}
              onClick={() => {
                const next = removeSwatch(workshop, selected.id);
                commit(next, 'Color removed. Its roles use the adjacent color. Undo is available.');
                setSelectedId(next.swatches[Math.min(selectedIndex, next.swatches.length - 1)]?.id ?? 'c1');
              }}
              aria-label="Remove selected color"
            >Remove</button>
          </div>
        </section>

        <div className={styles['themeBar']}>
          <div className={styles['tabs']} aria-label="Preview theme">
            {(['light', 'dark'] as const).map((name) => (
              <button key={name} aria-pressed={activeTheme === name} onClick={() => setActiveTheme(name)}>
                {name === 'light' ? '☀ Light' : '☾ Dark'}
              </button>
            ))}
          </div>
          <p>Assign roles below · target <strong>7:1</strong></p>
        </div>
        <div className={styles['themes']}>
          {(['light', 'dark'] as const).map((name) => (
            <ThemeCard key={name} workshop={workshop} name={name} active={activeTheme === name} commit={commit} />
          ))}
        </div>
        {showCSS && <section id="palette-code-panel" className={styles['codePanel']} aria-label="Exported CSS">
          <div><label htmlFor="palette-css">Your theme stylesheet</label><span>Select all to copy manually</span></div>
          <textarea ref={codeRef} id="palette-css" value={css} readOnly spellCheck={false} onFocus={(event) => event.target.select()} />
        </section>}
        <div className={styles['exportBar']}>
          <div className={styles['secondaryActions']}>
            <button onClick={undo} disabled={history.past.length === 0}>↶ Undo</button>
            <button onClick={() => commit(createWorkshop(), 'Starter palette restored. Undo is available.')}>Reset</button>
          </div>
          <div className={styles['exportActions']}>
            <button
              onClick={() => setShowCSS(!showCSS)}
              aria-expanded={showCSS}
              aria-controls="palette-code-panel"
            >{showCSS ? 'Back to themes' : 'View CSS'}</button>
            <button className={styles['download']} onClick={downloadCSS} aria-label="Download CSS">↓ <span>Download</span></button>
            <button className={styles['copy']} onClick={() => { void copyCSS(); }}>Copy CSS ↗</button>
          </div>
        </div>
        <p className={styles['status']} role="status">{status}</p>
        <p className={styles['scopeNote']}>Checks opaque sRGB text pairs only. AAA text contrast is one part of accessibility.</p>
      </div>
    </div>
  );
}
