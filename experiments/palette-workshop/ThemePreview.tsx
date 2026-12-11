import type { CSSProperties } from 'react';
import { assignRole, colorFor, contrast, passesAAA, repairPair, roleLabels, roles } from './core.ts';
import type { Role, ThemeName, Workshop } from './core.ts';
import styles from './styles.module.css';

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

export function ThemePreview({ workshop, name, active, onCommit }: {
  workshop: Workshop;
  name: ThemeName;
  active: boolean;
  onCommit: (next: Workshop, message: string) => void;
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
        <div className={styles['specimenTop']}><span>FIELD NOTES</span><span>PROJECT 028</span></div>
        <div className={styles['specimenMain']}>
          <h3>Project<br />overview</h3>
          <span className={styles['flower']} aria-hidden="true">✳</span>
        </div>
        <p className={styles['specimenText']}>Review ideas and plan the next steps.</p>
        <span className={styles['previewButton']}>View project <span aria-hidden="true">↗</span></span>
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
                onChange={(event) => onCommit(assignRole(workshop, name, role, event.target.value), `${nameLabel} ${roleLabels[role].toLowerCase()} updated.`)}
              >
                {workshop.swatches.map((swatch, index) => <option key={swatch.id} value={swatch.id}>{index + 1}. {swatch.hex}</option>)}
              </select>
            </div>
          </label>
        ))}
      </div>
      <div className={styles['ratios']}>
        {[false, true].map((button) => (
          <Ratio key={String(button)} workshop={workshop} name={name} button={button}
            onRepair={() => onCommit(repairPair(workshop, name, button), `${nameLabel} ${button ? 'button' : 'body'} pair repaired to 7:1. Other roles keep their colors.`)}
          />
        ))}
      </div>
    </section>
  );
}
