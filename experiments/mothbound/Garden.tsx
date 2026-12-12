import { useLayoutEffect, useRef, useState, type PointerEvent } from 'react';
import { colors, owner, currents, directions, fly, names, nextFlower, shut, type Board, type Position } from './core.ts';
import { Flower, Moth, Stone, Feature } from './Art.tsx';
import css from './styles.module.css';

export type Flight = { who: number; trail: number[]; before: Position; reverse: boolean };
interface Props {
  board: Board;
  state: Position;
  selected: number;
  flight: Flight | undefined;
  hint: number | undefined;
  onFly: (move: number) => void;
  onSelect: (who: number) => void;
  onArrive: (flight: Flight) => void;
  feedback: (message: string) => void;
}

const point = (p: number, size: number) => [p % size * 100 + 50, Math.floor(p / size) * 100 + 50] as const;
const at = (p: number, size: number) => `translate(${point(p,size).join(' ')})`;

function aim(dx: number, dy: number) {
  return Math.abs(dx) > Math.abs(dy) ? dx > 0 ? 1 : 3 : dy > 0 ? 2 : 0;
}

function Pieces({ board, state }: { board: Board; state: Position }) {
  return Array.from(board.map, (tile, p) => {
    const id = board.flowers.indexOf(p);
    const lit = !!(state.lit & (1 << id));
    const occupied = state.moths.includes(p);
    const active = id >= 0 && (!board.ordered || id === nextFlower(state));
    return <g key={p} transform={at(p, board.size)}>
      <rect x="-49" y="-49" width="98" height="98" rx="8"
        fill={(p + Math.floor(p / board.size) * (1 - board.size % 2)) % 2 ? '#203551' : '#1b2d48'}/>
      <circle r="2.3" fill="#45617a"/>
      {tile === '#' ? <Stone seed={p + board.size}/> : id >= 0 ? <>
        <g opacity={active || lit ? 1 : .62} transform={occupied ? 'scale(1.23)' : undefined}>
          {active && !lit && <circle r="45" fill={colors[owner(tile)]} opacity=".13"/>}
          <g key={Number(lit)} className={lit ? css['bloom'] : undefined}>
            <Flower who={owner(tile)} lit={lit}/>
          </g>
        </g>
        {'xyz'.includes(tile) && <g fill="none" stroke={colors[owner(tile)]} strokeWidth="4">
          <circle r="42"/><circle r="47" strokeDasharray="5 10"/>
        </g>}
        {board.ordered && !lit && <g transform="translate(29 -29)">
          <circle r="17" fill={active ? '#fff7b6' : '#081c32'} stroke="#ffeeb2" strokeWidth="2"/>
          <text fill={active ? '#172037' : '#fffce9'} fontSize="25" fontWeight="bold" y="9" textAnchor="middle">{id + 1}</text>
        </g>}
      </> : <Feature tile={tile} phase={state.phase} broken={!!(state.broken & (1 << board.cracks.indexOf(p)))}/>}
    </g>;
  });
}

function Trace({ board, state, move }: { board: Board; state: Position; move: number }) {
  const trail: number[] = [];
  const next = fly(board, state, move, trail);
  if (typeof next === 'string') return null;
  const who = move >> 2;
  const points = [state.moths[who]!, ...trail];
  return <g stroke={colors[who]} fill="none">
    {points.slice(1).map((cell, i) => {
      const prev = points[i]!;
      if (board.map[prev] === 'O' && board.map[cell] === 'O') return null;
      const [x, y] = point(cell, board.size);
      const [px, py] = point(prev, board.size);
      return <path d={`M${px} ${py}L${x} ${y}`} key={i} strokeWidth="6" strokeLinecap="round" strokeDasharray="1 14"/>;
    })}
    <circle transform={at(points.at(-1)!, board.size)} r="37" strokeWidth="4" strokeDasharray="10 6"/>
  </g>;
}

function describe(board: Board, state: Position) {
  return Array.from(board.map, (tile, p) => {
    const flower = board.flowers.indexOf(p);
    const moth = state.moths.indexOf(p);
    let kind = '';
    if (flower >= 0) kind = `${names[owner(tile)]} ${"xyz".includes(tile) ? "ring" : "flower"} ${board.ordered ? flower+1 : ''}${state.lit & (1 << flower) ? ' lit' : ''}`;
    else if (tile === '#') kind = 'stone';
    else if (tile === 'O') kind = 'well';
    else if (currents.includes(tile)) kind = 'wind ' + directions[currents.indexOf(tile)]!;
    else if (tile === '*' && !(state.broken & (1 << board.cracks.indexOf(p)))) kind = 'shell';
    else if ('+-'.includes(tile)) kind = shut(tile,state.phase) ? 'closed shutter' : 'open shutter';
    if (moth >= 0) kind += ' ' + names[moth]! + ' moth';
    return kind ? `${Math.floor(p/board.size)+1},${p%board.size+1} ${kind}. ` : '';
  }).join('');
}

export function Garden({ board, state, selected, flight, hint, onFly, onSelect, onArrive, feedback }: Props) {
  const canvas = useRef<SVGSVGElement>(null);
  const touch = useRef<{ id: number; who: number; x: number; y: number; cell: number } | null>(null);
  const [preview, setPreview] = useState<number>();
  const size = board.size;
  const surface = flight?.before ?? state;
  const offset = (e: PointerEvent<SVGSVGElement>) => {
    const box = e.currentTarget.getBoundingClientRect();
    const x = (e.clientX - box.left) / box.width * size;
    const y = (e.clientY - box.top) / box.height * size;
    const cell = x < 0 || x >= size || y < 0 || y >= size ? -1 : Math.floor(y) * size + Math.floor(x);
    return { x, y, cell };
  };
  function down(e: PointerEvent<SVGSVGElement>) {
    if (!e.isPrimary || e.button !== 0) return;
    e.currentTarget.focus({ preventScroll: true });
    e.currentTarget.setPointerCapture(e.pointerId);
    const { x, y, cell } = offset(e);
    const who = state.moths.indexOf(cell);
    if (who >= 0) onSelect(who);
    touch.current = { x, y, cell, who: who >= 0 ? who : selected, id: e.pointerId };
    setPreview(undefined);
  }
  function move(e: PointerEvent<SVGSVGElement>) {
    if (!e.isPrimary) return;
    const { x, y, cell } = offset(e);
    const drag = touch.current;
    if (drag) {
      const dx = x-drag.x, dy = y-drag.y;
      setPreview(Math.hypot(dx,dy) > .22 ? drag.who*4 + aim(dx, dy) : undefined);
    } else {
      const from = state.moths[selected]!;
      const dx = cell%size - from%size, dy = Math.floor(cell/size) - Math.floor(from/size);
      setPreview(cell >= 0 && !state.moths.includes(cell) && (!dx || !dy) ? selected*4 + aim(dx,dy) : undefined);
    }
  }
  function up(e: PointerEvent<SVGSVGElement>) {
    const drag = touch.current;
    if (!drag || drag.id !== e.pointerId) return;
    touch.current = null;
    setPreview(undefined);
    const { x, y, cell } = offset(e);
    const dx = x-drag.x, dy = y-drag.y;
    const from = state.moths[drag.who]!;
    if (Math.hypot(dx,dy) > .22) onFly(drag.who*4 + aim(dx, dy));
    else if (state.moths.includes(drag.cell)) return;
    else if (cell >= 0 && cell !== from && (cell%size === from%size || Math.floor(cell/size) === Math.floor(from/size))) {
      onFly(drag.who*4 + aim(cell%size - from%size, Math.floor(cell/size) - Math.floor(from/size)));
    } else feedback('Tap the same row or column, or swipe to fly.');
  }
  function cancel() {
    if (!touch.current) return;
    touch.current = null;
    setPreview(undefined);
    feedback('Flight cancelled.');
  }

  const arrival = useRef(onArrive);
  useLayoutEffect(() => { arrival.current = onArrive; }, [onArrive]);

  useLayoutEffect(() => {
    if (!flight) return;
    const sprite = canvas.current!.querySelector<SVGGElement>(`[data-who="${flight.who}"]`)!;
    const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
    const frames: Keyframe[] = flight.trail.map((cell, i) => {
      const [x,y] = point(cell, size);
      const pool = board.map[cell] === 'O';
      const lift = i && i < flight.trail.length-1;
      return {
        transform: `translate(${x}px, ${y}px) scale(${pool ? .32 : lift ? 1.08 : 1})`,
        opacity: pool ? 0 : 1,
      };
    });
    const animation = sprite.animate(reduced ? [{ opacity: .75 }, { opacity: 1 }] : frames, {
      duration: reduced ? 45 : Math.min(620, 100 + flight.trail.length * 42),
      easing: 'ease-in-out',
    });
    animation.onfinish = () => arrival.current(flight);
    return () => { animation.onfinish = null; animation.cancel(); };
  }, [board, flight, size]);

  const trace = preview ?? hint;
  return <svg className={css['board']} ref={canvas} viewBox={`0 0 ${100*size} ${100*size}`}
    role="application" aria-label={`${size} by ${size}. ${names[selected]} selected. Arrows to fly, number keys to select. Row, column. ${describe(board,state)}`}
    tabIndex={0} onPointerDown={down} onPointerMove={move} onPointerUp={up}
    onPointerCancel={cancel} onLostPointerCapture={cancel} onPointerLeave={() => { if (!touch.current) setPreview(undefined); }}>
    <Pieces board={board} state={surface}/>
    {trace !== undefined && !flight && trace >> 2 === selected && <Trace board={board} state={state} move={trace}/>}
    {state.moths.map((cell, who) => <g key={who} data-who={who} transform={at(cell, size)}>
      {who === selected && <>
        <circle r="43" fill={colors[who]} fillOpacity=".16" stroke={colors[who]} strokeWidth="2.2" strokeDasharray="4 4"/>
        {!flight && directions.map((d,i) =>
          typeof fly(board, state, 4*who+i) === 'string' ? null :
            <path key={d} transform={`rotate(${90*i})`} d="M-12-40 0-50 12-40Z" fill="#fff9d3" stroke="#0a1c38" strokeWidth="2"/>)}
      </>}
      <g className={flight?.who === who ? css['flying'] : undefined}><Moth who={who}/></g>
    </g>)}
  </svg>;
}
