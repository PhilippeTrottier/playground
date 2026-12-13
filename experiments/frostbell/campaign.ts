import { cell, contains, makeBoard, trace, TREE, type Point, type Board, type Paths } from './board.ts';
import { CAPITAL, FINAL, LIFE, interest, isPlan, offers, price, wage,
  type Find, type Kind } from './catalog.ts';
import { forecast, type Wave } from './waves.ts';
import { Battle } from './battle.ts';

export interface Tower extends Point {
  kind: Kind;
  level: number;
  casts?: number;
}
export interface Receipt {
  leaks: number;
  kills: number;
  seconds: number;
  income: number;
  dividend: number;
  towerPercent?: number;
}
export interface Ledger {
  seed: number;
  wave: number;
  gold: number;
  life: number;
  towers: Tower[];
  picks: Find[];
  receipts: Receipt[];
}
export type Phase = 'draft' | 'plan' | 'fight' | 'lost' | 'won';

export function cost(tower: Tower) {
  let total = 0;
  for (let level = 1; level <= tower.level; level++) total += price(tower.kind, level);
  return total;
}

export const refund = (tower: Tower) => Math.floor(cost(tower) * .8);
export type Preview = { paths: Paths | null; reason: string };

export class Campaign {
  book: Ledger;
  board: Board;
  paths: Paths;
  schedule: Wave;
  phase: Phase = 'draft';
  choices: Find[] = [];
  history: Ledger[] = [];
  fight: Battle | null = null;

  constructor(seed: number, restore?: Ledger) {
    this.book = restore ?? { seed, wave: 1, gold: CAPITAL, life: LIFE, towers: [], picks: [], receipts: [] };
    this.board = makeBoard(seed);
    this.paths = trace(this.board, this.book.towers)!;
    this.schedule = forecast(seed, this.book.wave);
    this.setChoices();
  }

  private setChoices() {
    const { seed, wave, picks } = this.book;
    const prior = this.book.receipts.reduce((n, _, i) => n + Number(offers(seed, i + 1, []).length > 0), 0);
    this.choices = picks.length > prior ? [] : offers(seed, wave, picks);
    this.phase = this.choices.length ? 'draft' : 'plan';
  }

  choose(key: Find) {
    if (this.phase !== 'draft' || !this.choices.includes(key)) return false;
    const b = this.book;
    b.picks.push(key);
    if (key === 'pocket') {
      b.gold += 60;
      b.life = Math.min(LIFE, b.life + 6);
    }
    this.phase = 'plan';
    this.choices = [];
    return true;
  }

  preview(kind: Kind, p: Point): Preview {
    const { picks, towers, gold } = this.book;
    const no = (reason: string) => ({ paths: null, reason });
    if (this.phase !== 'plan' || (kind !== 'cane' && !picks.includes(kind))) return no('Choose an unlocked plan.');
    if (contains(p, TREE)) return no('Keep the tree clear.');
    if (this.board.gates.some(g => contains(p, g))) return no('Leave the gate open.');
    const i = cell(p);
    if (this.paths.blocked[i] || this.paths.blocked[i + 1] ||
      this.paths.blocked[cell({ x: p.x, z: p.z + 1 })] || this.paths.blocked[cell({ x: p.x + 1, z: p.z + 1 })]) {
      return no('Find an empty 2 × 2 space.');
    }
    const paths = trace(this.board, [...towers, p]);
    if (!paths) return no('All four gates need a path to the tree.');
    return { paths, reason: gold < price(kind, 1) ? 'Not enough coins.' : '' };
  }

  private change(towers: Tower[], delta: number) {
    this.history.push(this.book);
    this.book = { ...this.book, towers, gold: this.book.gold + delta };
  }

  place(kind: Kind, p: Point) {
    const { paths, reason } = this.preview(kind, p);
    if (!paths || reason) return false;
    this.change([...this.book.towers, { kind, level: 1, x: p.x, z: p.z }], -price(kind, 1));
    this.paths = paths;
    return true;
  }

  upgrade(at: number) {
    const { towers, gold } = this.book;
    const t = towers[at];
    if (this.phase !== 'plan' || !t || t.level >= 3) return false;
    const amount = price(t.kind, t.level + 1);
    if (amount > gold) return false;
    this.change(towers.map((v, i) => i === at ? { ...v, level: v.level + 1 } : v), -amount);
    return true;
  }

  sale(at: number) {
    const t = this.book.towers[at];
    if (this.phase !== 'plan' || !t) return null;
    const towers = this.book.towers.filter((_, i) => i !== at);
    return { towers, credit: refund(t), paths: trace(this.board, towers)! };
  }

  sell(at: number) {
    const sale = this.sale(at);
    if (!sale) return false;
    this.change(sale.towers, sale.credit);
    this.paths = sale.paths;
    return true;
  }

  undo() {
    if (this.phase !== 'plan') return false;
    const prior = this.history.pop();
    if (!prior) return false;
    this.book = prior;
    this.paths = trace(this.board, prior.towers)!;
    return true;
  }

  launch() {
    if (this.phase !== 'plan') return false;
    this.phase = 'fight';
    this.history = [];
    this.fight = new Battle(this.book, this.paths, this.schedule);
    return true;
  }

  settle() {
    const f = this.fight;
    if (this.phase !== 'fight' || !f || !f.done) return false;
    const b = this.book;
    const last = b.wave === FINAL;
    const over = f.life === 0 || last;
    const income = over ? 0 : wage(b.wave);
    const dividend = over ? 0 : interest(b.gold, b.picks);
    b.receipts.push({ seconds: f.time, kills: f.kills, leaks: b.life - f.life, income, dividend, towerPercent: f.towerPercent });
    b.life = f.life;
    b.towers = b.towers.map((t, i) => ({ ...t, casts: f.towers[i]!.count }));
    b.gold += income + dividend;
    if (over) {
      this.phase = f.life === 0 ? 'lost' : 'won';
    } else {
      b.wave++;
      this.schedule = forecast(b.seed, b.wave);
      this.setChoices();
      this.fight = null;
    }
    return true;
  }
}

export function checkpoint(game: Campaign) {
  return JSON.stringify({ version: 1, book: game.book });
}

const integer = (n: number, low: number, high: number) => Number.isInteger(n) && n >= low && n <= high;

// Treat even on-device checkpoints as untrusted. Rebuild routes, the draft and the forecast.
export function restore(raw: string): Campaign | null {
  if (!raw || raw.length > 32000) return null;
  try {
    const { version, book: b } = JSON.parse(raw) as { version: number; book: Ledger };
    if (version !== 1 || !integer(b.seed, 0, 0xffffffff) || !integer(b.wave, 1, FINAL) ||
      !integer(b.gold, 0, 1500) || !integer(b.life, 1, LIFE) || !Array.isArray(b.towers) ||
      b.towers.length > 100 || !Array.isArray(b.picks) || !Array.isArray(b.receipts) ||
      b.receipts.length !== b.wave - 1) return null;
    const picks: Find[] = [];
    for (let n = 1; n <= b.wave; n++) {
      const hand = offers(b.seed, n, picks);
      const key = b.picks[picks.length];
      if (hand.length && (n < b.wave || key !== undefined)) {
        if (!key || !hand.includes(key)) return null;
        picks.push(key);
      }
    }
    if (picks.length !== b.picks.length) return null;
    if (b.towers.some(t => !integer(t.level, 1, 3) ||
      (t.casts !== undefined && !integer(t.casts, 0, 16000)) ||
      (t.kind !== 'cane' && (!picks.includes(t.kind) || !isPlan(t.kind))))) return null;
    if (!trace(makeBoard(b.seed), b.towers)) return null;
    for (const [i, r] of b.receipts.entries()) {
      if (!Number.isFinite(r.seconds) || r.seconds <= 0 || r.seconds > 3600 ||
        !integer(r.kills, 0, 100) || !integer(r.leaks, 0, LIFE) ||
        (r.towerPercent !== undefined && !integer(r.towerPercent, 0, 100)) ||
        !integer(r.dividend, 0, 20) || r.income !== wage(i + 1)) return null;
    }
    return new Campaign(b.seed, b);
  } catch {
    return null;
  }
}
