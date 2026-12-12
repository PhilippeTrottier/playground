import { useEffect, useRef, useState } from 'react';
import { Cat, Icon } from './Art.tsx';
import { chapterAt, chapters, perChapter, stitch, total } from './journey.ts';
import type { Book } from './save.ts';
import styles from './styles.module.css';

export type Panel = 'guide' | 'album' | 'erase' | 'restart' | 'ending';

interface Props {
  book: Book;
  panel: Panel;
  close: () => void;
  open: (panel: Panel) => void;
  go: (index: number) => void;
  erase: () => void;
  restart: () => void;
}

export function Panels({ book, panel, close, open, go, erase, restart }: Props) {
  const ref = useRef<HTMLDialogElement>(null);
  const [selected, select] = useState(Math.floor(book.index / perChapter));
  useEffect(() => {
    const modal = ref.current!;
    modal.showModal();
    return () => modal.close();
  }, []);
  const chapter = chapterAt(book.index);
  const last = Math.min(book.cleared, total - 1);
  return <dialog className={styles['modal']} aria-labelledby="panel-title" ref={ref} onCancel={close}>
    <header>
      <h2 id="panel-title">{{ guide: 'Field guide', album: 'Your album', restart: 'Clear this quilt?',
        erase: 'Erase your album?', ending: 'A town tucked in' }[panel]}</h2>
      <button type="button" onClick={close} aria-label="Close"><Icon name="cross"/></button>
    </header>
    {panel === 'guide' && <>
      <p><strong>{chapter.title}.</strong> {chapter.story}</p>
      <p>Find the cats under the quilt. Read the count for each row, column and patch. Follow the thick seams to see where each patch ends. Cats never touch, even diagonally.</p>
      <p><strong>Tap</strong> to place a cat or lift it. Dots are automatic exclusions. Choose <strong>Cross</strong> or right-click to mark your own. Drag to mark several, or begin on a cross to erase.</p>
      <p>Arrows move. Enter uses your tool. C places a cat, X crosses, Z undoes and Y redoes. Hint explains one step or spots a mistake.</p>
      <h3>Clues in the cloth</h3>
      <p><strong>Buttons</strong> block a square. <strong>Bells</strong> count neighbours in all eight directions. <strong>Diamonds</strong> count only the four diagonals. Tap one to see where it counts.</p>
      <p>Put exactly one cat on each pair of matching <strong>letters</strong>. Clues work across seams.</p>
      <p>Your album saves on this device. Revisit any finished quilt without losing the latest one.</p>
    </>}
    {panel === 'album' && <>
      <p>{book.cleared} of {total} quilts finished</p>
      <div className={styles['towns']}>
        {chapters.map((area, i) => <button type="button" key={area.title} disabled={i * perChapter > last}
          onClick={() => select(i)} aria-pressed={selected === i}>
          <Cat coat={area.coat} sleeping={book.cleared >= (i + 1) * perChapter}/>
          <span>{area.title}</span>
        </button>)}
      </div>
      <p>{book.cleared >= (selected + 1) * perChapter ? chapters[selected]!.end : chapters[selected]!.story}</p>
      <div className={styles['pages']}>
        {Array.from({ length: perChapter }, (_, k) => {
          const i = k + selected * perChapter;
          return <button type="button" key={k} onClick={() => go(i)} disabled={i > last}
            aria-label={`Quilt ${k + 1}${i < book.cleared ? ', finished' : ''}`}
            aria-current={i === book.index} data-cleared={i < book.cleared}>{k + 1}</button>;
        })}
      </div>
      {book.cleared === total ? <button className={styles['primary']} onClick={() => open('ending')}>See ending</button> :
        <button className={styles['primary']} onClick={() => go(last)}>Resume {chapterAt(last).title} · {stitch(last)}</button>}
      <button className={styles['link']} onClick={() => open('erase')}>Erase album…</button>
    </>}
    {panel === 'ending' && <>
      <div className={styles['blanket']}>
        {chapters.map(area => <div key={area.cat} style={{ backgroundColor: area.sky }}><Cat coat={area.coat} sleeping/></div>)}
      </div>
      <p>{chapters.at(-1)!.end}</p>
      <p>All {total} quilts are complete. The cats are asleep.</p>
      <button className={styles['primary']} onClick={() => open('album')}>Revisit the town</button>
    </>}
    {(panel === 'erase' || panel === 'restart') && <>
      <p>{panel === 'erase' ? 'All quilts and your current marks will be lost on this device. This cannot be undone.' :
        'Remove the cats and crosses on this quilt. You can undo this move.'}</p>
      <button onClick={close}>Cancel</button>{' '}
      <button className={styles['danger']} onClick={panel === 'erase' ? erase : restart}>{panel === 'erase' ? 'Erase all progress' : 'Clear quilt'}</button>
    </>}
  </dialog>;
}
