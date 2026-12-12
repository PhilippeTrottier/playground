import { DESIGNS, type Kind, type Seal } from './catalog.ts';

export function Icon({ name }: { name: 'tree' | 'coin' | 'pause' | 'mute' | 'sound' | 'expand' | 'exit' | 'help' | 'book' | 'cursor' | 'undo' | 'bell' | 'shoe' | 'star' }) {
  const paths = {
    tree: <><path d="M12 2 5 10h3l-5 6h5l-4 4h16l-4-4h5l-5-6h3z" fill="currentColor" stroke="none"/><path d="M12 19v3"/></>,
    coin: <><circle cx="12" cy="12" r="9.5" fill="currentColor" stroke="none"/><path d="m12 5 5 7-5 7-5-7Z" fill="#ad5520" stroke="none"/></>,
    pause: <path d="M8 5v14M16 5v14" strokeWidth="4"/>,
    mute: <><path d="M4 9h3l5-4v14l-5-4H4zM16 10l5 5m0-5-5 5"/></>,
    sound: <><path d="M3 9h4l5-4v14l-5-4H3zM16 9q3 3 0 6m3-9q6 6 0 12"/></>,
    expand: <path d="M3 9V4h6m6 0h6v5M3 15v5h6m6 0h6v-5"/>,
    exit: <path d="M9 3v6H3m12-6v6h6M9 21v-6H3m12 6v-6h6"/>,
    help: <><circle cx="12" cy="12" r="9.5"/><path d="M9 9a3 3 0 1 1 4 2.9c-1 .5-1 1.3-1 1.8M12 17h.1"/></>,
    book: <path d="M3 5q4-2 9 1 5-3 9-1v14q-5-2-9 1-4-3-9-1zM12 6v14"/>,
    cursor: <path d="m5 3 15 9-7 1 4 6-3 2-4-7-4 5z"/>,
    undo: <path d="M8 4 3 9l5 5M4 9h11a5 5 0 1 1 0 10H9"/>,
    bell: <path d="M3 17q3-2 3-8a6 6 0 0 1 12 0q0 6 3 8zM10 20q2 3 4 0M12 2V1"/>,
    shoe: <path d="M5 4h7v5c1 3 7 2 8 6v1H4zM2 20h18l2-2M7 16v4m9-4v4"/>,
    star: <path d="m12 2 3 7 7 1-5 5 1 7-6-4-6 4 1-7-5-5 7-1z"/>,
  };
  return <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="2"
    strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{paths[name]}</svg>;
}

export function Badge({ kind }: { kind: Kind }) {
  const color = DESIGNS[kind].color;
  const parts = {
    cane: <><path d="M17 39V14a8 8 0 1 1 16 0" stroke="#ffedd8" strokeWidth="7" fill="none"/>
      <path d="M17 39V14a8 8 0 1 1 16 0" stroke={color} strokeDasharray="5 5" strokeWidth="7" fill="none"/></>,
    fir: <><path d="M21 30h6v12h-6z" fill="#c67737"/><path d="M24 2 8 24h6L4 37h40L34 24h6Z"/>
      <path d="M24 2 13 17l11-3 11 3zm0 16L10 30l14-3 14 3z" fill="#eaffff"/></>,
    prism: <><path d="m24 2 14 20-14 23-14-23Z"/><path d="m24 2 2 22-16-2z" fill="#d8f7ff"/>
      <path d="m26 24-2 21-14-23z" fill="#7474e8"/></>,
    stove: <><path d="M8 14h32v28H8zM28 4h8v10h-8z"/><path d="M15 42V29a9 9 0 0 1 18 0v13" fill="#7d2636"/>
      <path d="m18 40 5-14 7 14" fill="#ffde7a"/><rect x="5" y="11" width="38" height="6" rx="2" fill="#fff"/></>,
    candle: <><path d="M8 37h32l-6 6H14zm16-18q-12-6 0-18 12 12 0 18"/>
      <rect x="16" y="19" width="16" height="18" rx="3" fill="#fff4ae"/><path d="m16 25 16 5" stroke="#cf103e" strokeWidth="4"/></>,
    chime: <><path d="M5 14 24 3l19 11-1 6-18-9-18 9z"/><circle cx="24" cy="37" r="6"/>
      <path d="M9 36q6-5 6-13a9 9 0 0 1 18 0q0 8 6 13z" fill="#ffcd54"/></>,
    star: <><circle cx="24" cy="24" r="18" stroke="#ffe793" strokeWidth="2" fill="none"/>
      <path d="m24 1 6 16 17 2-12 10 3 16-14-8-14 8 3-16L1 19l17-2z"/></>,
    carousel: <><path d="M4 17 24 4l20 13v4H4Zm3 19h34v6H7Z"/><path d="M11 21v15m13-15v15m13-15v15M24 0v4" stroke="#ffd882" strokeWidth="4"/></>,
    clock: <><path d="M8 15 24 4l16 11v23H8Z"/><circle cx="24" cy="23" r="10" fill="#fffac5"/>
      <path d="m24 16 1 7 5 2" stroke="#35305e" strokeWidth="3" fill="none"/><circle cx="24" cy="40" r="4" fill="#ffcb57"/></>,
  };
  return <svg viewBox="0 0 48 48" width="38" height="38" fill={color} aria-hidden="true">{parts[kind]}</svg>;
}

export function Ornament({ seal }: { seal: Seal }) {
  const marks = { frost: '❄', ember: '♦', bend: '↱', fox: '✦' };
  return <svg viewBox="0 0 48 52" width="42" height="48" aria-hidden="true">
    <path d="M20 9V6a4 4 0 1 1 8 0v3" stroke="#f9cc73" fill="none" strokeWidth="2"/>
    <rect x="17" y="8" width="14" height="8" fill="#ffb748" rx="2"/>
    <circle cx="24" cy="31" r="18" fill="currentColor"/>
    <text x="24" y="39" fill="#17244d" fontWeight="bold" fontSize="24" textAnchor="middle">{marks[seal]}</text>
    <ellipse cx="14" cy="22" fill="#ffffff9f" rx="3" ry="4"/>
  </svg>;
}
