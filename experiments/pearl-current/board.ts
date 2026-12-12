export const side = 5;
export const squares = Array.from({ length: side ** 2 }, (_, i) => i);
export const x = (i: number) => i % side;
export const y = (i: number) => Math.floor(i / side);
export const adjacent = (a: number, b: number) =>
  Math.max(Math.abs(x(a) - x(b)), Math.abs(y(a) - y(b))) === 1;
export const neighbors = squares.map(i => squares.filter(j => adjacent(i, j)));
export const face = (letter: string) => letter === 'q' ? 'qu' : letter;
export const spell = (letters: string, path: number[]) => path.map(i => face(letters.charAt(i))).join('');
export const rare = 'jqxz';
export const arrows = ['↓', '←', '↑', '→'] as const;
export const flows = ['down', 'left', 'up', 'right'] as const;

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
ace act add age ago aid aim air all and ant any ape arc are arm art ash ask ate awe axe bad bag ban bar bat bay bed bee beg bet big bin bit bog box boy bud bug bun bus but buy cab can cap car cat cob cod cop cot cow cry cub cup cut dad day den dew did die dig dim dip dog dot dry dug ear eat egg end era eye fan far fat fed fee few fig fin fit fix fly fog for fox fun fur gap gas get gum gun gut guy had ham has hat hay hen her hid him hip his hit hot how ice ill ink inn its jam jar jet job joy key kid kit lab lap law lay leg let lid lie lip lit log lot low mad man map mat may men met mix mom mud nap net new nod nor not now nut oak odd off oil old one our out owl own pad pan pat pay pea pen pet pie pig pin pit pop pot put ran rat raw ray red rid rip rob rod row rub rug run sad sat saw say sea see set she sit sky son sun tag tan tap tea ten the tie tip toe too top toy try two use van war was way wet who win won yes yet you zoo
able acid aged also area army away back ball band bank bare bark base bath bear beat been beer bell best bird bite blue boat body bond bone book born both bowl burn busy cake call came care card case cash cast cave city cold come cook cool cost dark data date dawn days dead deal dear deep deer desk done door down draw drop each east easy edge else even ever face fact fair fall fast fear feel feet fill find fine fire fish five food foot form four free from full game gave girl give glad goal good goes gold gone grow hair half hand hard have head hear held help here high hold home hope hour idea into join just keep kind know land last late lead leaf left less life like line list live long look lost love made make many mean meat mind mine more most move much must name near need next nice nine note once open over page part past path play pool poor read real rest ride ring rise road rock roll room safe said salt same sand save seat seen send ship side site size snow some song soon star stay step stop sure take talk team tell than that them then they this time took tree turn used very want warm water week well went were what when will wind word work year your
`.trim().split(/\s+/);
const common = new Set(easy);
const prefixes = new Set(easy.flatMap(w => Array.from(w, (_, i) => w.slice(0, i + 1))));

export function findEasy(letters: string, used: string[], limit = Infinity) {
  const found = new Set<string>();
  function walk(i: number, mask: number, prefix: string) {
    if (mask & (1 << i) || found.size >= limit) return;
    const word = prefix + face(letters.charAt(i));
    if (!prefixes.has(word)) return;
    if (common.has(word) && !used.includes(word)) found.add(word);
    for (const j of neighbors[i]!) walk(j, mask | (1 << i), word);
  }
  for (const i of squares) walk(i, 0, '');
  return found;
}

// Source indices for stable tiles. A negative source enters from upstream.
export function cascade(path: number[], flow: number) {
  const sources = Array<number>(25).fill(-1);
  for (let lane = 0; lane < 5; lane++) {
    const line = [0, 1, 2, 3, 4].map(k => [
      lane + 5 * k, lane * 5 + 4 - k, lane + 5 * (4 - k), lane * 5 + k,
    ][flow]!);
    const keep = line.filter(i => !path.includes(i));
    keep.forEach((i, k) => { sources[line[5 - keep.length + k]!] = i; });
  }
  return sources;
}

const vowels = 'aaaaaaaeeeeeeeeeiiiiiooooouuu';
const consonants = 'bbcccdddffggghhhjkllllmmmnnnnnnppqrrrrrrssssssttttttvwwxyyz';
export function refill(rng: Stream, before: string, sources: number[], used: string[]) {
  let best = '', highest = -1;
  for (let attempt = 0; attempt < 24; attempt++) {
    const letters = sources.map(i => i < 0 ? '' : before.charAt(i));
    let count = letters.filter(a => a && vowels.includes(a)).length;
    for (const i of rng.mix(squares.filter(i => !letters[i]))) {
      const bag = count < 10 || (count < 12 && rng.roll(3) === 0) ? vowels : consonants;
      let letter = bag.charAt(rng.roll(bag.length));
      for (let tries = 0; tries < 5 && letters.filter(a => a === letter).length >= 3; tries++) {
        letter = bag.charAt(rng.roll(bag.length));
      }
      letters[i] = letter;
      if (bag === vowels) count++;
    }
    const board = letters.join('');
    const quality = findEasy(board, used, 9).size;
    if (quality >= 9) return board;
    if (quality > highest) { best = board; highest = quality; }
  }
  return best;
}
