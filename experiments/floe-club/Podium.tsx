import type { Score } from './core.ts';
import { Mascot } from './Ice.tsx';
import { endTitle, outcome } from './results.ts';
import styles from './styles.module.css';

function Cup() {
  return <svg className={styles['cup']} viewBox="0 0 120 120" aria-hidden="true">
    <g stroke="#102847" strokeWidth="4" strokeLinejoin="round">
      <path fill="none" strokeWidth="12" d="M34 25H12Q10 58 42 58M86 25H108Q110 58 78 58"/>
      <path fill="none" stroke="#ffa92e" strokeWidth="6" d="M34 25H12Q10 58 42 58M86 25H108Q110 58 78 58"/>
      <path fill="#ed8f1a" d="M52 64H68V78Q68 88 83 91V99H37V91Q52 88 52 78Z"/>
      <path fill="#ffca32" d="M27 17H93Q92 74 60 74T27 17Z"/>
      <rect x="22" y="9" width="76" height="12" rx="5" fill="#ffec80"/>
      <path fill="#3193bd" d="M32 94H88L94 111H26Z"/>
      <path fill="#fffbe6" stroke="#cd750f" strokeWidth="2" d="M60 26 65 39 79 40 68 50 72 64 60 56 48 64 52 50 41 40 55 39Z"/>
    </g>
    <path fill="none" stroke="#fffcd9" strokeWidth="5" strokeLinecap="round" d="M36 29L38 40M32 14H50M41 100H79"/>
    <path fill="white" d="M90 0L94 13 106 16 94 20 90 33 86 20 73 16 86 13Z"/>
  </svg>;
}

export function Podium({ score, cup }: { score: Score; cup: boolean }) {
  const result = outcome(score);
  return <div className={cup ? styles['ceremony'] : styles['banner']} data-outcome={result}>
    {cup && <Cup/>}
    <div className={styles['duel']}>
      <Mascot side={0} happy={result !== 'loss'}/>
      <div>
        {!cup && <strong>{endTitle[result]}</strong>}
        <div className={styles['points']}><b>{score[0]}</b> – <b>{score[1]}</b></div>
      </div>
      <Mascot side={1} happy={result !== 'win'}/>
    </div>
  </div>;
}
