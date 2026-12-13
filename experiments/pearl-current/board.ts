export const side = 5;
export const squares = Array.from({ length: side ** 2 }, (_, i) => i);
export const x = (i: number) => i % side;
export const y = (i: number) => Math.floor(i / side);
export const adjacent = (a: number, b: number) =>
  Math.max(Math.abs(x(a) - x(b)), Math.abs(y(a) - y(b))) === 1;
export const neighbors = squares.map(i => squares.filter(j => adjacent(i, j)));
export const spell = (letters: string, path: number[]) => path.map(i => letters.charAt(i)).join('');

export class Stream {
  constructor(public seed: number) {}
  roll(n: number) {
    this.seed = (Math.imul(1664525, this.seed) + 1013904223) >>> 0;
    return Math.floor(this.seed / 4294967296 * n);
  }
  mix<T>(items: readonly T[]) {
    const list = [...items];
    for (let i = list.length - 1; i > 0; i--) {
      const j = this.roll(i + 1);
      [list[i], list[j]] = [list[j]!, list[i]!];
    }
    return list;
  }
}

// A small, hand-picked vocabulary for board quality, independent of the acceptance list.
const easy = `
ace act add age aid aim air ant ape arc arm art ash ask awe axe bad bag ban bar bat bay bed bee beg bet bin bit bog box boy bud bug bun bus buy cab can cap car cat cob cod cop cot cow cry cub cup cut dad day den dew die dig dim dip dog dot dry ear eat egg end era eye fan fat fed fee fig fin fit fix fly fog fox fun fur gap gas get gum gun gut guy ham hat hay hen hip hit ice ill ink inn jam jar jet job joy key kid kit lab lap law lay leg let lid lie lip log lot low mad man map mat men mix mom mud nap net nod now nut oak off oil out owl own pad pan pat pay pea pen pet pie pig pin pit pop pot put rat raw ray red rid rip rob rod row rub rug run saw say sea see set sit sky son sun tag tan tap tea tie tip toe top toy try use van war way wet win won yes zoo acid aged area army back ball band bank bare bark base bath bear beat beer bell best bird bite blue boat body bond bone book bowl burn busy cake call care card case cash cast cave city cold come cook cool cost dark data date dawn days dead deal dear deep deer desk door down draw drop east edge even face fact fair fall fast fear feel feet fill find fine fire fish food foot form free full game girl give glad goal good gold grow hair half hand have head hear help high hold home hope hour idea join keep kind know land last lead leaf left life like line list live long look lost love make mean meat mind mine move name near need next note once open over page part past path play pool read real rest ride ring rise road rock roll room safe salt sand save seat send ship side site size snow song star stay step stop take talk team tell time tree turn want warm water week well will wind word work year
`.trim().split(/\s+/);

const treasures = `
jewel jelly juice enjoy major judge jeans joint joker jumbo ninja
quail quake queen quest quilt quiet squid quick equal queue
extra boxer relax exam exit taxi exact pixel mix foxes axes
zebra prize pizza crazy maze dozen zero gaze zinc zoom freeze
`.trim().split(/\s+/);
const common = new Set([...easy, ...treasures]);
const prefixes = new Set([...common].flatMap(w => Array.from(w, (_, i) => w.slice(0, i + 1))));

export function familiar(letters: string) {
  const found = new Set<string>();
  function walk(i: number, mask: number, prefix: string) {
    if (mask & (1 << i)) return;
    const word = prefix + letters.charAt(i);
    if (!prefixes.has(word)) return;
    if (common.has(word)) found.add(word);
    for (const j of neighbors[i]!) walk(j, mask | (1 << i), word);
  }
  for (const i of squares) walk(i, 0, '');
  return [...found];
}

// Give every board a playable high-value letter, then favor grids
// with plenty of familiar words. No tiles are generated during play.
export function deal(seed: number) {
  const rng = new Stream(seed);
  let best = '', high = -1;
  for (let n = 0; n < 12 || !best; n++) {
    const word = treasures[rng.roll(treasures.length)]!;
    const board: string[] = [];
    let i = rng.roll(squares.length);
    for (const a of word) {
      board[i] = a;
      const next = neighbors[i]!.filter(j => !board[j]);
      if (!next.length) break;
      i = next[rng.roll(next.length)]!;
    }
    const empty = rng.mix(squares.filter(j => !board[j]));
    if (empty.length + word.length !== squares.length) continue;
    let vowels = 10 - word.replace(/[^aeiou]/g, '').length;
    for (const j of empty) {
      const bag = vowels-- > 0 ? 'aaeeeeiiioou' : 'bbccdddfgghklllmmnnnnpprrrrssssstttttvwy';
      let c: string;
      do { c = bag.charAt(rng.roll(bag.length)); } while (board.filter(b => c === b).length >= 3);
      board[j] = c;
    }
    const letters = board.join('');
    const quality = familiar(letters).length;
    if (quality > high) { high = quality; best = letters; }
  }
  return best;
}

// Typing resolves the whole prefix afresh, so twin starting letters and
// forks never force a player to guess which copy the keyboard selected.
export function traceWord(letters: string, word: string) {
  const path: number[] = [];
  function extend(options: number[]): boolean {
    if (path.length === word.length) return true;
    for (const i of options) {
      if (letters[i] !== word[path.length] || path.includes(i)) continue;
      path.push(i);
      if (extend(neighbors[i]!)) return true;
      path.pop();
    }
    return false;
  }
  return extend(squares) ? path : undefined;
}
