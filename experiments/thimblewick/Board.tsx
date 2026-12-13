import { useMemo, useRef, useState } from 'react';
import type { KeyboardEvent, PointerEvent } from 'react';
import { Cat } from './Art.tsx';
import { coordinate, describe } from './core.ts';
import type { inspect, Quilt } from './core.ts';
import styles from './styles.module.css';

export type Tool = 'o' | 'x';
export interface Notice {
  text: string;
  focus?: number[];
  targets?: number[];
  bad?: boolean;
}

interface Props {
  board: Quilt;
  state: string;
  trial: string | undefined;
  analysis: ReturnType<typeof inspect>;
  notice: Notice;
  tool: Tool;
  index: number;
  act: (i: number, tool: Tool | '.') => void;
  sweep: (indices: number[], mark: 'x' | '.') => void;
  cancel: () => void;
}

const fabric = ['#ed9287', '#7ccac4', '#f6cb69', '#b4a2d5', '#afd584', '#edabcd', '#89b7e2', '#f5b37a'];
const coats = ['#ed8845', '#f9ebd0', '#869fa9', '#c08a77', '#f1b448'];

function colours(board: Quilt, index: number) {
  // Avoid giving touching patches the same cloth in the pocket chapters.
  const palette = new Map<string, number>();
  for (const label of new Set(board.print)) {
    const neighbours = new Set(board.cells.filter(i => board.print[i] === label)
      .flatMap(i => board.around[i]!.map(j => palette.get(board.print[j]!))));
    let colour = (palette.size + index * 3) % fabric.length;
    for (let k = 0; k < fabric.length && neighbours.has(colour); k++) colour = (colour + 1) % fabric.length;
    palette.set(label, colour);
  }
  return Array.from(board.print, label => palette.get(label)!);
}

function Token({ clue, filled }: { clue: string; filled: boolean }) {
  if (clue === '#') return <span className={styles['button']}>⠿</span>;
  const diamond = clue >= 'A';
  return <span className={diamond ? styles['diamond'] : styles['bell']} data-full={filled}>
    <b>{diamond ? clue.charCodeAt(0) - 65 : clue}</b>
  </span>;
}

export function Board({ board, state, trial, analysis, notice, tool, index, act, sweep, cancel }: Props) {
  const { size, print, clues } = board;
  const palette = useMemo(() => colours(board, index), [board, index]);
  const drag = useRef<{ id: number; last: number; seen: Set<number>; mark: 'x' | '.' } | null>(null);
  const [cursor, setCursor] = useState(0);

  function start(e: PointerEvent<HTMLButtonElement>, i: number) {
    if (analysis.won || !e.isPrimary || (e.button !== 0 && e.button !== 2)) return;
    const mode = e.button === 2 ? 'x' : tool;
    e.currentTarget.focus({ preventScroll: true });
    if (mode === 'x' && (state[i] === 'x' || (state[i] === '.' && !analysis.block.has(i)))) {
      e.currentTarget.setPointerCapture(e.pointerId);
      drag.current = { id: e.pointerId, last: i, seen: new Set([i]), mark: state[i] === 'x' ? '.' : 'x' };
    }
    act(i, mode);
  }

  function move(e: PointerEvent<HTMLDivElement>) {
    const stroke = drag.current;
    if (!stroke || stroke.id !== e.pointerId || analysis.won) return;
    const hit = document.elementFromPoint(e.clientX, e.clientY)?.closest<HTMLButtonElement>('[data-stitch]');
    if (!hit || !e.currentTarget.contains(hit)) return;
    const i = Number(hit.dataset['stitch']);
    // A fast swipe can jump several squares between pointer events.
    const fromX = stroke.last % size;
    const fromY = Math.floor(stroke.last / size);
    const dx = i % size - fromX;
    const dy = Math.floor(i / size) - fromY;
    const length = Math.max(Math.abs(dx), Math.abs(dy));
    const path: number[] = [];
    for (let n = 1; n <= length; n++) {
      const j = Math.round(fromY + dy * n / length) * size + Math.round(fromX + dx * n / length);
      if (stroke.seen.has(j)) continue;
      stroke.seen.add(j);
      if (stroke.mark === '.' ? state[j] === 'x' : state[j] === '.' && !analysis.block.has(j)) path.push(j);
    }
    stroke.last = i;
    if (path.length) sweep(path, stroke.mark);
  }

  function key(e: KeyboardEvent<HTMLButtonElement>, i: number) {
    const delta = { ArrowRight: 1, ArrowLeft: -1, ArrowUp: -size, ArrowDown: size }[e.key];
    if (delta) {
      e.preventDefault();
      const j = i + delta;
      if (j >= 0 && j < print.length && (Math.abs(delta) > 1 || Math.floor(i / size) === Math.floor(j / size))) {
        e.currentTarget.parentElement?.querySelector<HTMLButtonElement>(`[data-stitch="${j}"]`)?.focus();
      }
    } else if (['x', 'c', 'backspace', 'delete'].includes(e.key.toLowerCase()) && !e.ctrlKey && !e.metaKey) {
      e.preventDefault();
      if (e.repeat || analysis.won) return;
      const k = e.key.toLowerCase();
      act(i, k === 'x' ? 'x' : k === 'c' ? 'o' : '.');
    }
  }

  return <div className={styles['frame']} data-won={analysis.won} data-trial={!!trial}>
    <div className={styles['grid']} role="group" aria-label="Quilt" style={{ gridTemplateColumns: `repeat(${size}, 1fr)` }}
      onContextMenu={e => e.preventDefault()} onPointerMove={move}
      onLostPointerCapture={() => { drag.current = null; }} onPointerCancel={() => {
        if (drag.current) cancel();
        drag.current = null;
      }}>
      {board.cells.map(i => {
        const p = print[i]!;
        const colour = palette[i]!;
        const clue = clues[i]!;
        const letter = /[abc]/.test(clue);
        const cat = state[i] === 'o';
        const cross = state[i] === 'x';
        const blocked = analysis.block.has(i);
        const tagged = letter && (cat || cross || blocked);
        const group = board.groups.find(g => g.anchor === i);
        const filled = !!group && group.cells.filter(j => state[j] === 'o').length === group.need;
        const context = notice.focus?.includes(i);
        const target = notice.targets?.includes(i);
        const conflict = analysis.conflict.has(i) || (target && notice.bad);
        const status = cat ? 'Cat' : cross ? 'Cross' : blocked && state[i] !== '#' ? 'Ruled out' : filled ? 'Satisfied' : '';
        const changed = !!trial && trial[i] !== state[i];
        const label = [coordinate(size, i), 'Patch ' + (parseInt(p, 36) + 1), describe(board, i), status, changed && 'Trial change'].filter(Boolean).join('. ');
        return <button key={i} type="button" data-stitch={i} data-fabric={colour} data-tagged={tagged} aria-label={label}
          data-changed={changed}
          aria-disabled={analysis.won} tabIndex={cursor === i ? 0 : -1}
          onFocus={() => setCursor(i)} onKeyDown={e => key(e, i)}
          onPointerDown={e => start(e, i)} onClick={e => { if (!e.detail && !analysis.won) act(i, tool); }}
          data-highlight={conflict ? 'error' : target ? 'target' : context ? 'group' : undefined}
          style={{
            backgroundColor: fabric[colour],
            borderTopWidth: i < size || print[i - size] !== p ? 2 : 0,
            borderRightWidth: (i + 1) % size === 0 || print[i + 1] !== p ? 2 : 0,
            borderBottomWidth: print[i + size] !== p ? 2 : 0,
            borderLeftWidth: i % size === 0 || print[i - 1] !== p ? 2 : 0,
            fontSize: `${53 / size}cqw`,
          }}>
          {state[i] === '#' ? <Token clue={clue} filled={filled}/> :
            cat ? <Cat coat={coats[(index + i) % coats.length]!} sleeping={analysis.won}/> :
              cross ? <span className={styles['cross']}/> :
                blocked ? <span className={styles['dot']}/> : null}
          {letter && <span data-small={tagged} className={styles['letter']}>{clue.toUpperCase()}</span>}
        </button>;
      })}
    </div>
  </div>;
}
