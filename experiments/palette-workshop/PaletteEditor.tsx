import { useState } from 'react';
import type { FormEvent, RefObject } from 'react';
import { contrast, normalizeHex } from './core.ts';
import type { Swatch, Workshop } from './core.ts';
import styles from './styles.module.css';

function HexEditor({ swatch, onApply }: { swatch: Swatch; onApply: (hex: string) => void }) {
  const [edit, setEdit] = useState({ source: swatch.hex, draft: swatch.hex });
  const [error, setError] = useState(false);
  const draft = edit.source === swatch.hex ? edit.draft : swatch.hex;
  const hasError = error && edit.source === swatch.hex;

  function apply(event: FormEvent) {
    event.preventDefault();
    const hex = normalizeHex(draft);
    setError(!hex);
    if (hex) {
      setEdit({ source: hex, draft: hex });
      onApply(hex);
    }
  }

  return (
    <form className={styles['hexEditor']} onSubmit={apply}>
      <label htmlFor="palette-hex">Selected hex</label>
      <div>
        <input
          id="palette-hex" value={draft} spellCheck={false} maxLength={10}
          onChange={(event) => { setEdit({ source: swatch.hex, draft: event.target.value }); setError(false); }}
          aria-invalid={hasError} aria-describedby={hasError ? 'hex-error' : undefined}
        />
        <button type="submit">Apply</button>
      </div>
      {hasError && <span id="hex-error" className={styles['hexError']} role="alert">Use 3 or 6 hex digits, e.g. #5830AA.</span>}
    </form>
  );
}

export function PaletteEditor({ workshop, selected, paletteRef, onSelect, onEdit, onAdd, onMove, onRemove, onSeed }: {
  workshop: Workshop;
  selected: Swatch;
  paletteRef: RefObject<HTMLDivElement | null>;
  onSelect: (id: string) => void;
  onEdit: (hex: string) => void;
  onAdd: () => void;
  onMove: (direction: -1 | 1) => void;
  onRemove: () => void;
  onSeed: () => void;
}) {
  const index = workshop.swatches.indexOf(selected);
  return (
    <section className={styles['palettePanel']} aria-label="Palette editor">
      <div className={styles['paletteHeading']}>
        <h2>Your colors <span>{workshop.swatches.length}</span></h2>
        <button onClick={onAdd}>＋ Add color</button>
      </div>
      <div ref={paletteRef} className={styles['swatches']} aria-label="Palette colors">
        {workshop.swatches.map((swatch, swatchIndex) => (
          <button
            key={swatch.id}
            className={`${styles['swatch']} ${selected.id === swatch.id ? styles['selected'] : ''}`}
            aria-pressed={selected.id === swatch.id}
            aria-label={`Edit color ${swatchIndex + 1}, ${swatch.hex}${swatch.label ? `, ${swatch.label}` : ''}`}
            title={swatch.label ?? `Color ${swatchIndex + 1}`}
            onClick={() => onSelect(swatch.id)}
          >
            <span style={{ backgroundColor: swatch.hex }}><b style={{ color: contrast(swatch.hex, '#FFFFFF') >= 4.5 ? '#FFFFFF' : '#000000' }}>{String(swatchIndex + 1).padStart(2, '0')}</b></span>
            <code>{swatch.hex}</code>
          </button>
        ))}
      </div>
      <div className={styles['editRow']}>
        <label className={styles['pickerLabel']} title="Open color picker">
          <span className={styles['visuallyHidden']}>Pick color {index + 1}</span>
          <input type="color" value={selected.hex} onChange={(event) => onEdit(event.target.value)} />
        </label>
        <HexEditor key={selected.id} swatch={selected} onApply={onEdit} />
        <div className={styles['reorder']}>
          <span>Order</span>
          <div>
            <button disabled={index === 0} aria-label="Move selected color left" onClick={() => onMove(-1)}>←</button>
            <button disabled={index === workshop.swatches.length - 1} aria-label="Move selected color right" onClick={() => onMove(1)}>→</button>
          </div>
        </div>
        <div className={styles['colorActions']}>
          <button onClick={onSeed}>Use as seed</button>
          <button className={styles['remove']} disabled={workshop.swatches.length <= 2} onClick={onRemove} aria-label="Remove selected color">Remove</button>
        </div>
      </div>
    </section>
  );
}
