import type { FormEvent } from 'react';
import { harmonies, harmonyColors, normalizeHex, toHSL, contrast } from './core.ts';
import type { HarmonyName } from './core.ts';
import styles from './styles.module.css';

export function PaletteBuilder({ draft, mode, selectedHex, onDraft, onMode, onBuild }: {
  draft: string;
  mode: HarmonyName;
  selectedHex: string;
  onDraft: (value: string) => void;
  onMode: (value: HarmonyName) => void;
  onBuild: (hex: string, mode: HarmonyName) => void;
}) {
  const seed = normalizeHex(draft);
  const colors = seed ? harmonyColors(seed, mode) : [];
  const description = harmonies.find((harmony) => harmony.name === mode)?.description;
  const neutral = seed !== null && toHSL(seed).s < 0.02;
  const points = colors.map((color) => {
    const angle = toHSL(color.hex).h * Math.PI / 180;
    const radius = mode === 'monochromatic' || neutral ? 44 - colors.indexOf(color) * 20 : 44;
    return { x: 60 + radius * Math.sin(angle), y: 60 - radius * Math.cos(angle) };
  });

  function build(event: FormEvent) {
    event.preventDefault();
    if (seed) onBuild(seed, mode);
  }

  return (
    <section className={styles['builder']} aria-labelledby="builder-heading">
      <div className={styles['sectionHeading']}>
        <h2 id="builder-heading">Build from a color</h2>
        <span>01</span>
      </div>
      <form onSubmit={build}>
        <div className={styles['seedHeading']}>
          <label htmlFor="seed-hex">Seed color</label>
          <button type="button" onClick={() => onDraft(selectedHex)}>Use selected</button>
        </div>
        <div className={styles['seedInput']}>
          <input type="color" aria-label="Pick seed color" value={seed ?? '#5830AA'} onChange={(event) => onDraft(event.target.value.toUpperCase())} />
          <input
            id="seed-hex" value={draft} spellCheck={false} maxLength={10}
            onChange={(event) => onDraft(event.target.value)}
            aria-invalid={!seed} aria-describedby={!seed ? 'seed-error' : undefined}
          />
        </div>
        {!seed && <p id="seed-error" className={styles['seedError']}>Use 3 or 6 hex digits, e.g. #5830AA.</p>}
        <label className={styles['harmonyLabel']} htmlFor="harmony">Color harmony</label>
        <select id="harmony" value={mode} onChange={(event) => onMode(event.target.value as HarmonyName)}>
          {harmonies.map((harmony) => <option key={harmony.name} value={harmony.name}>{harmony.label}</option>)}
        </select>
        <p className={styles['harmonyDescription']}>{description}</p>
        <div className={styles['harmonyPreview']} aria-label="Harmony preview">
          <div className={styles['wheel']} aria-hidden="true">
            <svg viewBox="0 0 120 120">
              <circle cx="60" cy="60" r="34" fill="#fffefa" />
              {points.map((point, index) => <line key={index} x1="60" y1="60" x2={point.x} y2={point.y} stroke="#26223d" strokeWidth="1.5" />)}
              {colors.map((color, index) => (
                <g key={color.label}>
                  <circle cx={points[index]?.x} cy={points[index]?.y} r="9" fill={color.hex} stroke="#fffefa" strokeWidth="2" />
                  <text x={points[index]?.x} y={(points[index]?.y ?? 0) + 3} textAnchor="middle" fill={contrast(color.hex, '#FFFFFF') >= 4.5 ? '#FFFFFF' : '#000000'} fontSize="8" fontWeight="700">{index + 1}</text>
                </g>
              ))}
            </svg>
          </div>
          <ol className={styles['relatedColors']}>
            {colors.map((color, index) => (
              <li key={color.label}>
                <i style={{ background: color.hex }} aria-hidden="true" />
                <span><b>{index + 1}. {color.label}</b><code>{color.hex}</code></span>
              </li>
            ))}
            {!seed && <li>Enter a seed to preview colors.</li>}
          </ol>
        </div>
        {neutral && <p className={styles['neutralNote']}>This seed is neutral. Choose a more saturated color to see hue relationships.</p>}
        <p className={styles['builderNote']}>Adds light/dark neutrals and button shades with 7:1 text contrast. Your seed stays exact.</p>
        <button className={styles['buildButton']} type="submit" disabled={!seed}>Build palette <span aria-hidden="true">→</span></button>
        <p className={styles['replaceNote']}>Replaces your palette and roles. Undo restores them.</p>
      </form>
    </section>
  );
}
