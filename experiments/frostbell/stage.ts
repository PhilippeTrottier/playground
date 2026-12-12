import * as THREE from 'three';
import { landing } from './battle.ts';
import { Batches } from './batch.ts';
import { center, GATES, LANES, MID, random, SIZE, type Board, type Paths } from './board.ts';
import { arriving, extinguished, opening, Rig, wrap, type View } from './camera.ts';
import { DESIGNS, FINAL, radius } from './catalog.ts';
import { GOLD, LIGHT, MINT, model, RED } from './craft.ts';
import { Effects, type Cue } from './effects.ts';
import { Performers } from './performers.ts';
import { base, fir, mechanism, present } from './toys.ts';
import { arch, drawing, fence, ice, outskirts, paintPaths } from './winter.ts';

function sky() {
  const { texture, ctx } = drawing(1024);
  const gradient = ctx.createLinearGradient(0, 0, 0, 1024);
  gradient.addColorStop(0, '#0b1644');
  gradient.addColorStop(.21, '#254989');
  gradient.addColorStop(.3, '#f78e97');
  gradient.addColorStop(.55, '#9bd4ff');
  gradient.addColorStop(1, '#486e9c');
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, 1024, 1024);
  const rng = random(417);
  for (let i = 0; i < 436; i++) {
    const r = rng() < .84 ? 1 : 2;
    ctx.fillStyle = rng() < .6 ? '#fffbdf' : '#87d7e5';
    ctx.fillRect(rng() * 1024, rng() * 211, r, r);
  }
  for (let i = 0; i < 1024; i += 2) {
    const y = 55 + 51 * Math.sin(i / 155) + 26 * Math.sin(i / 46);
    const veil = ctx.createLinearGradient(i, y, i, y + 99);
    veil.addColorStop(0, '#31ffea00');
    veil.addColorStop(.83, '#43ffd869');
    veil.addColorStop(1, '#5988cd00');
    ctx.fillStyle = veil;
    ctx.fillRect(i, y, 2, 99);
  }
  return texture;
}

function flakes() {
  const rand = random(24484);
  const xyz = new Float32Array(1380 * 3);
  for (let i = 0; i < xyz.length; i += 3) {
    xyz[i] = rand() * 38 - 8;
    xyz[i + 1] = rand() * 16;
    xyz[i + 2] = rand() * 38 - 8;
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(xyz, 3));
  return new THREE.Points(geometry, new THREE.PointsMaterial({
    color: '#f6fcff', size: .061, opacity: .81, transparent: true, depthWrite: false,
  }));
}

export class Stage {
  readonly rig = new Rig();
  readonly effects = new Effects();
  private renderer: THREE.WebGLRenderer;
  private world = new THREE.Scene();
  private batches = new Batches(this.world);
  private performers = new Performers();
  private surface = drawing(1280);
  private tracks = drawing(1280);
  private backdrop = sky();
  private plain = new THREE.PlaneGeometry(SIZE, SIZE);
  private ground = new THREE.MeshBasicMaterial({ map: this.tracks.texture });
  private snow = flakes();
  private village = new THREE.Mesh(new THREE.BufferGeometry(), new THREE.MeshLambertMaterial({ vertexColors: true }));
  private lantern = new THREE.PointLight('#ff9e48', 7.5, 7, 1.49);
  private rim = new THREE.DirectionalLight('#719fff', 2.03);
  private twilight = new THREE.Color('#203574');
  private fog = new THREE.Fog('#496195', 10, 48);
  private board: Board | null = null;
  private paths: Paths | null = null;
  private routeKey = '';
  private time = 0;
  private headings: number[] = [];
  private ratio = 1;
  private budget = 0;
  private frames = 0;

  constructor(canvas: HTMLCanvasElement) {
    this.renderer = new THREE.WebGLRenderer({ canvas, alpha: false, antialias: true, powerPreference: 'high-performance' });
    try {
      this.world.background = this.backdrop;
      this.world.fog = this.fog;
      this.world.add(this.snow, this.village);
      this.world.add(new THREE.HemisphereLight('#a8d4ff', '#c78bb9', 1.28));
      const key = new THREE.DirectionalLight('#fff0da', 2.47);
      key.position.set(-8, 8, 5);
      this.rim.position.set(4, 3, -7);
      this.lantern.position.set(MID, 2, MID + 1.2);
      this.world.add(key, this.rim, this.lantern);
      // One opaque rink covers the snow beneath it. Bake the lines in only when a route changes.
      const plane = new THREE.Mesh(this.plain, this.ground);
      plane.position.set(MID, 0, MID);
      plane.rotation.x = -Math.PI / 2;
      plane.renderOrder = -1;
      this.world.add(plane);
    } catch (e) {
      this.dispose();
      throw e;
    }
  }

  resize(width: number, height: number) {
    this.rig.resize(width, height);
    this.ratio = Math.min(window.devicePixelRatio || 1, 1.7, Math.sqrt(2_600_000 / (width * height)));
    this.renderer.setPixelRatio(this.ratio);
    this.renderer.setSize(width, height, false);
  }

  private tune(dt: number) {
    // Keep HUD text at native scale. Only reduce the 3D drawing buffer on a slow GPU.
    if (!dt || document.hidden) return;
    this.budget += dt;
    this.frames++;
    if (this.frames < 16) return;
    const mean = this.budget / this.frames;
    if (mean > .029 && this.ratio > .655) {
      this.ratio = Math.max(.65, this.ratio * .79);
      this.renderer.setPixelRatio(this.ratio);
    }
    this.frames = 0;
    this.budget = 0;
  }

  reset() {
    this.effects.clear();
    this.performers.clear();
    this.headings = [];
    this.rig.shake = 0;
  }

  effect(cue: Cue, reduced: boolean) {
    this.effects.emit(cue, this.rig, reduced);
  }

  private landscape(v: View, dt: number) {
    const { game } = v;
    const { board, schedule } = game;
    if (this.board !== board) {
      this.board = board;
      this.village.geometry.dispose();
      this.village.geometry = model(c => {
        outskirts(c, game.book.seed);
        fence(c, board);
      });
      ice(this.surface.ctx, board);
    }
    const plan = !game.fight && !opening(v);
    const night = plan ? 0 : (game.book.wave - 1) / (FINAL - 1);
    const paths = v.preview?.paths ?? game.paths;
    const cursor = v.cursor && v.tool ? { p: v.cursor, valid: !v.preview?.reason } : null;
    const reach = v.preview?.reach ?? null;
    const key = [game.book.wave, plan, cursor?.p.x, cursor?.p.z, cursor?.valid, reach?.x, reach?.z, reach?.radius].join('.');
    if (this.paths !== paths || key !== this.routeKey) {
      this.paths = paths;
      this.routeKey = key;
      paintPaths(this.tracks.ctx, this.surface.ctx.canvas, paths, schedule.gates, cursor, plan, night, v.preview);
      this.tracks.texture.needsUpdate = true;
    }
    this.fog.color.set('#496195').lerp(this.twilight, night);
    this.rim.intensity = 2.03 + night;
    this.lantern.intensity = extinguished(v) ? 0 : 5.6 + night * 2.8;
    this.fog.near = plan ? 96 : 9;
    this.fog.far = plan ? 152 : 43;
    this.snow.visible = !plan && !v.reduced;
    if (this.snow.visible) {
      const attribute = this.snow.geometry.getAttribute('position');
      for (let i = 0; i < attribute.count; i++) {
        const y = attribute.getY(i) - dt * (.452 + (i % 11) * .074);
        attribute.setY(i, y < 0 ? y + 16 : y);
      }
      attribute.needsUpdate = true;
      this.snow.position.x = .756 * Math.sin(this.time * .746);
    }
  }

  private buildings(v: View, dt: number) {
    const { game } = v;
    const { board, fight } = game;
    const b = this.batches;
    for (const g of GATES) {
      if (arriving(v) && game.schedule.gates[0] === g) continue;
      const p = board.gates[g]!;
      if (!this.rig.sees(p, 3.3)) continue;
      const dx = (p.x - MID) / MID;
      const dz = (p.z - MID) / MID;
      const x = p.x + (Math.abs(dx) === 1 ? dx * .791 : 0);
      const z = p.z + (Math.abs(dz) === 1 ? dz * .791 : 0);
      b.put(b.part('gate' + g, c => arch(c, g), 1, this.rig.blocks(v, x, z, 1.6)), x, 0, z, -g * Math.PI / 2);
      if (game.schedule.gates.includes(g)) b.glowAt(x, 2.364, z, 1.325, LANES[g], this.rig.eye);
    }
    const dark = extinguished(v);
    const fade = !dark && this.rig.blocks(v, MID, MID, 1.34);
    b.put(b.part('tree', c => fir(c, true), 1, fade), MID, .07, MID, .21, 1, 0, 0, 1, dark ? '#515d82' : '#ffffff');
    b.shadow(MID, MID, 1.93);
    b.circle(MID, MID, .793, dark ? RED : LIGHT);
    if (!dark && !fade) b.glowAt(MID, 3.41, MID, 1.082, '#ffbe41', this.rig.eye);
    const boxes = [[RED, GOLD], ['#265795', MINT], ['#146854', '#ff9a4f'], ['#7d45b3', '#ffbfcf']] as const;
    board.rocks.forEach((r, i) => {
      const p = center(r);
      if ((opening(v) && p.z > MID + .5) || !this.rig.sees(p)) return;
      const id = i % boxes.length;
      const pair = boxes[id]!;
      const ghost = this.rig.blocks(v, p.x, p.z, 1.431);
      b.shadow(p.x, p.z, 1.95);
      b.put(b.part('parcel' + id, c => present(c, pair[0], pair[1], 1.875), 16, ghost), p.x, 0, p.z);
    });
    game.book.towers.forEach((tower, i) => {
      if (i === v.selected && v.preview?.action === 'sell') return;
      const p = center(tower);
      if (!this.rig.sees(p)) return;
      const { kind, level } = tower;
      const t = fight?.towers[i];
      const ghost = this.rig.blocks(v, p.x, p.z, 1.56);
      const kick = !v.reduced && t && fight ? Math.max(0, 1 - (fight.time - t.fired) / .27) : 0;
      const build = this.effects.ripples.find(r => r.cue.type === 'build' && r.cue.x === p.x && r.cue.z === p.z);
      const grow = build && !v.reduced ? Math.min(1, .18 + build.age * 2.95) : 1;
      b.shadow(p.x, p.z, 1.52);
      b.put(b.part('base:' + kind, c => base(c, kind), 102, ghost), p.x, 0, p.z, 0, 1, 0, 0, grow);
      const heading = this.headings[i] ?? 0;
      const aim = t && t.fired >= 0 ? t.angle : 0;
      const spin = kind === 'star' || kind === 'carousel' || kind === 'prism';
      const angle = v.reduced || !t ? 0 : spin ? this.time * .927 + i : heading + wrap(aim - heading) * (1 - Math.exp(-dt * 11));
      this.headings[i] = angle;
      b.put(b.part(kind, c => mechanism(c, kind), 102, ghost), p.x, .393 * grow, p.z, angle, 1,
        -kick * .136, 0, grow * (1 + .089 * (level - 1)) * (1 - .128 * kick));
      if (t && !ghost && (kind === 'candle' || kind === 'stove')) {
        const glow = (1.18 + Math.sin(this.time * 5 + i) * .13) * .485;
        b.glowAt(p.x, 1.64 + .117 * (level - 1), p.z, glow, '#ff9121', this.rig.eye);
      }
      if (kick) b.glowAt(p.x, 1.549, p.z, .807 * kick, DESIGNS[kind].color, this.rig.eye);
      for (let j = 0; j < level; j++) {
        b.put(b.part('rank', c => c.gem(GOLD, 0, 0, 0, .096, .161, .096), 312),
          p.x + .246 * (j - (level - 1) / 2), .461, p.z + .77);
      }
      if (!fight && i === v.selected) {
        b.circle(p.x, p.z, v.preview?.reach?.radius ?? radius(kind, level, game.book.picks), '#ffeba1');
        b.circle(p.x, p.z, 1.36, '#fffadc');
      }
    });
    if (v.cursor && v.tool && !fight) {
      const p = center(v.cursor);
      const kind = v.tool;
      b.put(b.part('base:' + kind, c => base(c, kind), 102, true), p.x, .028, p.z);
      b.put(b.part(kind, c => mechanism(c, kind), 102, true), p.x, .42, p.z);
      b.circle(p.x, p.z, radius(kind, 1, game.book.picks), v.preview?.reason ? RED : LIGHT);
    }
    if (fight && !fight.done) {
      const h = fight.hero;
      if (h.bell >= fight.chargeMax) b.circle(h.x, h.z, fight.bellReach, '#f5d368');
      const { x, z } = v.controls;
      const stride = Math.hypot(x, z);
      const marker = h.air?.end ?? (stride && !h.vaultCd && !h.stun ?
        landing(h, x / stride, z / stride, fight.paths.blocked) : null);
      if (marker) {
        b.circle(marker.x, marker.z, .42, '#005c65');
        b.circle(marker.x, marker.z, .396, '#8fffd3');
        b.circle(marker.x, marker.z, .304, '#08455a');
      }
    }
  }

  frame(v: View, dt: number) {
    const { game, reduced } = v;
    this.time += dt;
    this.tune(dt);
    this.rig.update(v, dt, this.time);
    this.batches.reset();
    this.landscape(v, dt);
    this.buildings(v, dt);
    if (opening(v) || (game.fight && !arriving(v))) this.performers.skater(this.batches, this.rig, v, this.time, dt);
    this.performers.parade(this.batches, this.rig, v, this.time, dt);
    this.effects.draw(this.batches, this.rig, game.fight, v.alpha, dt, reduced);
    this.batches.flush();
    this.renderer.render(this.world, this.rig.eye);
  }

  dispose() {
    this.batches.dispose();
    for (const resource of [this.snow.geometry, this.snow.material, this.surface.texture, this.tracks.texture,
      this.backdrop, this.plain, this.ground, this.village.geometry, this.village.material]) resource.dispose();
    this.renderer.dispose();
  }
}
