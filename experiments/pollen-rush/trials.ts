import { course, tracks } from './course.ts';
import { landing, launch, result, standings, start, steer, tick, type Result } from './core.ts';

export type Strategy = 'straight' | 'spam' | 'flight' | 'earth' | 'pollen' | 'read' | 'ace';

// All strategies sample the same visible road five times a second.
export function trackTest(seed: number, strategy: Strategy) {
  return tracks.map((_, stage) => {
    const track = course(seed, stage);
    const race = start();
    const me = race.riders[0]!;
    for (let i = 0; !me.finish; i++) {
      if (i % 12 === 0) {
        const row = track.rows[me.row];
        if (strategy === 'flight' || strategy === 'spam' || strategy === 'pollen') launch(me);
        if (strategy === 'spam') steer(me, me.lane + 1);
        if (row && row.d - me.d < 28 && ['earth', 'pollen', 'read', 'ace'].includes(strategy)) {
          const air = row.items.find(item => item.kind === 'hoop');
          const ground = row.items.find(item => item.kind === 'pollen' || item.kind === 'leaf')!;
          const triesHoops = strategy === 'ace' || strategy === 'read';
          const wantsAir = triesHoops && air && (me.charges || me.air * me.speed > row.d - me.d);
          const target = wantsAir ? air.lane : ground.lane;
          const difficulty = Math.abs(target - me.x) * .2 * me.speed;
          const pad = track.rows[me.row + 1];
          const align = strategy === 'ace' && !me.air && me.charges && pad?.items.some(it => it.kind === 'leaf') &&
            pad.d - me.d >= landing(me) && pad.d - me.d < landing(me) + 10;
          if (align || (triesHoops && (wantsAir || me.charges === 2 || difficulty > row.d - me.d))) launch(me);
          steer(me, strategy === 'ace' ? target : me.lane + Math.sign(target - me.lane));
        }
      }
      tick(track, race);
    }
    return result(track, race);
  });
}
export function trial(runs: Result[]) {
  const ranks = standings(runs);
  const place = ranks.findIndex(r => !r.id);
  const { total: duration, score } = ranks[place]!;
  return { duration, score, place };
}
