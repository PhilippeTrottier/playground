import { brush, distance, step } from './core.ts';
import type { Flight, Impact } from './core.ts';
import type { Sound } from './sound.ts';

function ripple(group: SVGGElement, event: Impact, reduced: boolean) {
  const ring = document.createElementNS('http://www.w3.org/2000/svg', 'circle');
  ring.setAttribute('cx', String(event.x));
  ring.setAttribute('cy', String(event.y));
  ring.setAttribute('r', '17');
  ring.setAttribute('stroke', event.kind === 'out' ? '#e73b48' : '#fff');
  ring.setAttribute('stroke-width', '4');
  ring.setAttribute('fill', 'none');
  ring.style.transformOrigin = `${event.x}px ${event.y}px`;
  group.append(ring);
  const pulse = ring.animate([{ opacity: 1 }, { opacity: 0, transform: reduced ? 'none' : 'scale(2)' }], 370);
  pulse.onfinish = () => ring.remove();
}

export function animate(
  svg: SVGSVGElement, flight: Flight, sound: Sound, brushing: () => boolean,
  feedback: (text: string) => void, done: () => void,
) {
  const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const cpu = flight.moving.side === 1;
  const pieces = flight.pieces.map(s => ({
    node: svg.querySelector<SVGGElement>(`[data-id="${s.id}"]`)!,
    x: s.x, y: s.y, angle: s.angle,
  }));
  const coast = svg.querySelector<SVGGElement>('[data-coast]')!;
  let projected = cpu ? null : flight.coast();
  let previousSweep = flight.swept;
  const broom = svg.querySelector<SVGGElement>('[data-broom]')!;
  const effects = svg.querySelector<SVGGElement>('[data-effects]')!;
  const trails = svg.querySelectorAll('[data-trail] path');
  const history: string[] = [];
  const meter = svg.parentElement?.querySelector<HTMLProgressElement>('progress');
  let last = performance.now();
  let frame: number;
  let bank = 0;
  let wasSweeping = false;
  let nextGlide = 0;
  function draw(time: number) {
    bank += Math.max(0, Math.min(.12, (time - last) / 1000)) * (cpu ? 2 : 1);
    last = time;
    while (bank >= step && !flight.done) {
      bank -= step;
      flight.pieces.forEach((s, i) => {
        Object.assign(pieces[i]!, { x: s.x, y: s.y, angle: s.angle });
      });
      const sweeping = !cpu && brushing() && flight.swept < brush && flight.guided;
      if (sweeping !== wasSweeping) {
        if (sweeping) feedback('Release when the marker lines up');
        else if (!flight.guided) feedback('Contact • Sweep ends');
        else if (flight.swept >= brush) feedback('Brush spent • Coasting');
        else feedback('Coasting • Hold to sweep again');
        wasSweeping = sweeping;
      }
      flight.tick(sweeping);
      if (sweeping) sound.cue('brush');
      for (const event of flight.events) {
        sound.cue(event.kind, event.strength);
        ripple(effects, event, reduced);
        feedback(({ out: 'Out of play', rock: 'Bank off the ice', hit: 'Stone contact', snow:
          cpu ? 'Snow slows Otter' : sweeping ? 'Brushing through snow' : 'Snow slows you • Sweep!' })[event.kind]);
      }
      if (!reduced && !flight.moving.out) {
        history.push(`${flight.moving.x},${flight.moving.y}`);
        if (history.length > 33) history.shift();
      }
    }
    const t = flight.done ? 1 : bank / step;
    flight.pieces.forEach((s, i) => {
      const { node, x, y, angle } = pieces[i]!;
      node.setAttribute('visibility', s.out ? 'hidden' : 'visible');
      node.setAttribute('transform', `translate(${x + t * (s.x - x)} ${y + t * (s.y - y)})`);
      if (!reduced) node.querySelector('[data-handle]')!.setAttribute('transform', `rotate(${angle + t * (s.angle - angle)})`);
    });
    if (history.length > 1) {
      trails.forEach((node, i) => {
        node.setAttribute('d', 'M' + history.join('L'));
        node.setAttribute('transform', `translate(${i ? -5 : 5} 0)`);
      });
    }
    if (time >= nextGlide) {
      const speed = Math.max(...flight.pieces.map(p => p.out ? 0 : Math.hypot(p.vx, p.vy)));
      sound.glide(speed);
      nextGlide = time + 70;
    }
    if (!cpu && flight.guided && previousSweep !== flight.swept) {
      projected = flight.coast();
      previousSweep = flight.swept;
    }
    if (flight.guided && projected && distance(projected, flight.moving) > 24) {
      coast.setAttribute('transform', `translate(${projected.x} ${projected.y})`);
      coast.setAttribute('visibility', 'visible');
    } else coast.setAttribute('visibility', 'hidden');
    if (meter) meter.value = Math.max(0, brush - flight.swept);
    broom.setAttribute('visibility', wasSweeping ? 'visible' : 'hidden');
    if (wasSweeping) {
      const x = flight.moving.x + (reduced ? 0 : 13 * Math.sin(time / 53));
      broom.setAttribute('transform', `translate(${x} ${flight.moving.y - 23})`);
    }
    if (flight.done) done();
    else frame = requestAnimationFrame(draw);
  }
  frame = requestAnimationFrame(draw);
  return () => {
    cancelAnimationFrame(frame);
    sound.glide(0);
    effects.replaceChildren();
  };
}
