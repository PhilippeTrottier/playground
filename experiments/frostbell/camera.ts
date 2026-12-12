import * as THREE from 'three';
import { MID, clamp, type Point } from './board.ts';
import type { Campaign } from './campaign.ts';
import type { Projection } from './planning.ts';
import type { Controls } from './battle.ts';
import { ARRIVAL, santaGate } from './waves.ts';
import { FINAL } from './catalog.ts';
import type { Kind } from './catalog.ts';

export interface View {
  game: Campaign;
  cursor: Point | null;
  tool: Kind | null;
  preview: Projection | null;
  selected: number;
  yaw: number;
  zoom: number;
  reduced: boolean;
  controls: Controls;
  alpha: number;
  paused: boolean;
  skip: boolean;
}
export const mix = (a: number, b: number, t: number) => a + (b - a) * t;
export const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));
export const opening = (v: View) => v.game.phase === 'draft' && v.game.book.wave === 1;
export const arriving = (v: View) => v.game.fight && v.game.book.wave === FINAL &&
  v.game.fight.time < ARRIVAL - .49 && !v.skip && !v.reduced;
export const extinguished = (v: View) => v.game.fight?.life === 0;
export const portrait = { x: MID - 1.03, z: MID + 1.35 };

interface Pose {
  x: number;
  y: number;
  z: number;
  fov: number;
  yaw: number;
  pitch: number;
  offsetX: number;
  offsetY: number;
  span: number;
}

const screen = new THREE.Vector3();
const ray = new THREE.Raycaster();
const ndc = new THREE.Vector2();
const floor = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);

export class Rig {
  readonly eye = new THREE.PerspectiveCamera(55, 1, .1, 144);
  width = 1;
  height = 1;
  shake = 0;
  private pose: Pose | null = null;
  private frustum = new THREE.Frustum();
  private vp = new THREE.Matrix4();
  private bounds = new THREE.Sphere();
  private mode = '';
  private change = 0;
  private origin: Pose | null = null;

  get moving() { return this.change > 0; }

  private target(v: View, time: number): Pose {
    const { game, yaw, zoom, alpha, reduced } = v;
    if (opening(v)) {
      return { x: MID - .36, y: 1.585, z: MID + .71, pitch: .143, yaw: -.19 + (reduced ? 0 : Math.sin(time * .193) * .072),
        offsetX: Math.min(234, this.width * .2), offsetY: -16, fov: 41, span: 5.08 };
    }
    if (!game.fight) {
      const boardWidth = Math.max(415, this.width - (this.width <= 1120 ? 466 : 546));
      const span = 26.38 * Math.max(this.height / (this.height - 53), this.width / boardWidth / this.eye.aspect);
      return { x: MID, y: 0, z: MID, pitch: 1.294, yaw: 0, offsetX: 22, offsetY: -19, fov: 18, span };
    }
    if (extinguished(v) && !reduced) {
      return { x: MID, y: 1.71, z: MID, pitch: .526, yaw, offsetX: 0, offsetY: 0, fov: 52, span: 7.49 };
    }
    if (arriving(v)) {
      const g = santaGate(game.book.seed);
      const gate = game.board.gates[g]!;
      const t = 1 - game.fight.time / ARRIVAL;
      const yaw = -Math.PI / 2 * g;
      return { x: gate.x - 6 * Math.sin(yaw) * t, z: gate.z - 6 * Math.cos(yaw) * t,
        y: 1.36 + 4.1 * t, pitch: .162 + .13 * t, yaw: yaw + .256 - .41 * t,
        offsetX: 0, offsetY: -33, span: 4.6 + t * 1.4, fov: 47 };
    }
    const h = game.fight.hero;
    const lead = 1.56 + zoom * .26;
    return {
      x: mix(h.px, h.x, alpha) - Math.sin(yaw) * lead,
      y: .592 + (reduced ? 0 : mix(h.py, h.y, alpha) * .184),
      z: mix(h.pz, h.z, alpha) - Math.cos(yaw) * lead,
      pitch: .587 + zoom * .101, yaw, offsetX: 0, offsetY: 0, fov: 58, span: 8.06 + zoom * 1.24,
    };
  }

  update(v: View, dt: number, time: number) {
    const mode = opening(v) ? 'portrait' : arriving(v) ? 'sleigh' : extinguished(v) ? 'dark' : v.game.fight ? 'chase' : 'map';
    const goal = this.target(v, time);
    if (this.mode !== mode) {
      this.mode = mode;
      this.change = this.pose && !v.reduced ? 1 : 0;
      this.origin = this.pose;
    }
    this.change = Math.max(0, this.change - dt * 1.69);
    const a = this.origin;
    const t = 1 - this.change ** 2 * (3 - 2 * this.change);
    const p = this.pose = !a || t >= 1 ? goal : {
      x: mix(a.x, goal.x, t), y: mix(a.y, goal.y, t), z: mix(a.z, goal.z, t),
      offsetX: mix(a.offsetX, goal.offsetX, t), offsetY: mix(a.offsetY, goal.offsetY, t),
      pitch: mix(a.pitch, goal.pitch, t), yaw: a.yaw + wrap(goal.yaw - a.yaw) * t,
      fov: mix(a.fov, goal.fov, t), span: mix(a.span, goal.span, t),
    };
    const eye = this.eye;
    eye.fov = p.fov;
    const length = p.span / (2 * Math.tan(p.fov * Math.PI / 360));
    const horizontal = Math.cos(p.pitch) * length;
    this.shake *= Math.exp(-16 * dt);
    const jolt = v.reduced ? 0 : this.shake;
    eye.near = mode === 'chase' && !this.change ? length * .275 : .17;
    eye.position.set(p.x + horizontal * Math.sin(p.yaw) + jolt * Math.sin(time * 104),
      p.y + Math.sin(p.pitch) * length + jolt * Math.cos(time * 83),
      p.z + horizontal * Math.cos(p.yaw));
    eye.rotation.set(-p.pitch, p.yaw, 0, 'YXZ');
    eye.setViewOffset(this.width, this.height, p.offsetX, p.offsetY, this.width, this.height);
    eye.updateMatrixWorld();
    this.vp.multiplyMatrices(eye.projectionMatrix, eye.matrixWorldInverse);
    this.frustum.setFromProjectionMatrix(this.vp);
  }

  resize(width: number, height: number) {
    this.width = width;
    this.height = height;
    this.eye.aspect = width / height;
  }

  sees(p: Point, radius = 2.5) {
    this.bounds.center.set(p.x, 1.25, p.z);
    this.bounds.radius = radius;
    return this.frustum.intersectsSphere(this.bounds);
  }

  project(x: number, y: number, z: number) {
    screen.set(x, y, z).project(this.eye);
    return { x: (.5 + screen.x * .5) * this.width, y: (.5 - screen.y * .5) * this.height,
      visible: screen.z > -1 && screen.z < 1 && Math.abs(screen.x) < 1 && Math.abs(screen.y) < 1 };
  }

  anchor(x: number, y: number, single = false): Point | null {
    ndc.set(x * 2 / this.width - 1, 1 - y * 2 / this.height);
    ray.setFromCamera(ndc, this.eye);
    if (!ray.ray.intersectPlane(floor, screen)) return null;
    const lim = MID + .5;
    if (Math.abs(screen.x - MID) > lim || Math.abs(screen.z - MID) > lim) return null;
    if (single) return { x: clamp(Math.round(screen.x), 0, 2 * MID), z: clamp(Math.round(screen.z), 0, 2 * MID) };
    return { x: clamp(Math.floor(screen.x), 0, 2 * MID - 1), z: clamp(Math.floor(screen.z), 0, 2 * MID - 1) };
  }

  // Fade props along the sightline to the skater. The ring at their feet stays visible.
  blocks(v: View, x: number, z: number, radius: number) {
    const h = extinguished(v) && !v.reduced ? { x: MID, z: MID } : v.game.fight?.hero;
    if (!h) return false;
    const dx = x - h.x;
    const dz = z - h.z;
    const side = dx * Math.cos(v.yaw) - dz * Math.sin(v.yaw);
    const depth = dx * Math.sin(v.yaw) + dz * Math.cos(v.yaw);
    return Math.abs(side) < radius && depth > -.14 && depth < radius * 3.61;
  }
}
