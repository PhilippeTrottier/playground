import { rink, totals } from './core.ts';
import type { Match, Score, Tally } from './core.ts';

export function outcome([you, otter]: Score) {
  return you > otter ? 'win' : you < otter ? 'loss' : 'tie';
}

export const endTitle = { win: 'You take the end!', loss: 'Otter takes the end', tie: 'End tied' };
export const cupTitle = { win: 'You win the cup!', loss: 'Otter wins the cup', tie: 'You share the cup!' };

export function endStory({ counting, bonus }: Tally, { stones }: Match) {
  const owner = (id: number) => stones.find(s => s.id === id)?.side ? 'Otter' : 'You';
  const n = counting.length;
  if (!n && bonus === undefined) return 'No points this end.';
  const rings = n ? `${owner(counting[0]!)} scored ${n} in the rings.` : 'No ring points.';
  return bonus === undefined ? rings : `${rings} ${owner(bonus)} took the star.`;
}

export function tourStory({ card, seed }: Match) {
  const before = outcome(totals(card.slice(0, -1)));
  const result = outcome(totals(card));
  if (result !== before) {
    if (result === 'tie') return `${before === 'win' ? 'Otter' : 'You'} drew level on the last end.`;
    return `${result === 'win' ? 'You' : 'Otter'} ${before === 'tie' ? 'broke the tie' : 'came from behind'} on the last end.`;
  }
  if (result === 'tie') return 'Still level after ten ends.';
  const side = result === 'win' ? 0 : 1;
  const best = Math.max(...card.map(score => score[side]));
  const end = card.findIndex(score => score[side] === best);
  return `${side ? 'Otter’s' : 'Your'} best end was ${rink(seed, end).name} with ${best} point${best === 1 ? '' : 's'}.`;
}
