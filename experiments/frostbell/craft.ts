import * as THREE from 'three';

export type Paint = string | number;
export type XYZ = [number, number, number];
export const TAU = Math.PI * 2;
export const GOLD = '#ffc345';
export const LIGHT = '#fff0ac';
export const SNOW = '#f6fffe';
export const INK = '#211a40';
export const RED = '#df224c';
export const BRASS = '#b85f24';
export const MINT = '#18bd9a';
export const NAVY = '#204077';

const up = new THREE.Vector3(0, 1, 0);
const one = new THREE.Vector3(1, 1, 1);
const position = new THREE.Vector3();
const normal = new THREE.Vector3();
const rotation = new THREE.Quaternion();
const euler = new THREE.Euler();
const local = new THREE.Matrix4();
const normals = new THREE.Matrix3();
const tint = new THREE.Color();
const shapes = new Map<string, THREE.BufferGeometry>();

function shape(name: string, create: () => THREE.BufferGeometry) {
  let geometry = shapes.get(name);
  if (!geometry) {
    geometry = create();
    shapes.set(name, geometry);
  }
  return geometry;
}

function starShape() {
  const path = new THREE.Shape();
  for (let i = 0; i < 10; i++) {
    const angle = i * TAU / 10;
    const r = i % 2 ? .46 : 1;
    const x = Math.sin(angle) * r;
    const y = Math.cos(angle) * r;
    if (!i) path.moveTo(x, y);
    else path.lineTo(x, y);
  }
  path.closePath();
  return new THREE.ExtrudeGeometry(path, { depth: 1, bevelEnabled: false }).translate(0, 0, -.5);
}

// Bake each rigid part once, including its vertex colors. A little brass button and its
// wooden housing can then share one draw call, even across a whole row of toys.
export class Craft {
  private vertices: number[] = [];
  private colors: number[] = [];
  private normals: number[] = [];
  private parent = new THREE.Matrix4();

  at(x: number, y: number, z: number, scale: number, yaw: number, add: () => void) {
    const before = this.parent;
    const m = new THREE.Matrix4().makeRotationY(yaw);
    m.scale(one.setScalar(scale)).setPosition(x, y, z);
    this.parent = before.clone().multiply(m);
    add();
    this.parent = before;
  }

  private bake(g: THREE.BufferGeometry, color: Paint, x: number, y: number, z: number,
    sx: number, sy: number, sz: number, angle: XYZ | THREE.Quaternion) {
    const q = angle instanceof THREE.Quaternion ? angle : rotation.setFromEuler(euler.set(...angle));
    local.compose(position.set(x, y, z), q, one.set(sx, sy, sz)).premultiply(this.parent);
    normals.getNormalMatrix(local);
    tint.set(color);
    if (color === LIGHT) tint.multiplyScalar(2.8);
    if (color === SNOW) tint.multiplyScalar(.92);
    const p = g.getAttribute('position');
    const n = g.getAttribute('normal');
    const count = g.index?.count ?? p.count;
    for (let j = 0; j < count; j++) {
      const i = g.index?.getX(j) ?? j;
      position.fromBufferAttribute(p, i).applyMatrix4(local);
      normal.fromBufferAttribute(n, i).applyMatrix3(normals).normalize();
      this.vertices.push(position.x, position.y, position.z);
      this.normals.push(normal.x, normal.y, normal.z);
      this.colors.push(tint.r, tint.g, tint.b);
    }
  }

  box(c: Paint, x: number, y: number, z: number, w: number, h: number, d: number, a: XYZ = [0, 0, 0]) {
    this.bake(shape('box', () => new THREE.BoxGeometry()), c, x, y, z, w, h, d, a);
  }

  orb(c: Paint, x: number, y: number, z: number, w: number, h = w, d = w,
    a: XYZ = [0, 0, 0], steps = 8) {
    this.bake(shape('orb' + steps, () => new THREE.SphereGeometry(1, steps, Math.max(3, steps - 3))),
      c, x, y, z, w, h, d, a);
  }

  gem(c: Paint, x: number, y: number, z: number, w: number, h = w, d = w, a: XYZ = [0, 0, 0]) {
    this.bake(shape('gem', () => new THREE.OctahedronGeometry(1)), c, x, y, z, w, h, d, a);
  }

  drum(c: Paint, x: number, y: number, z: number, bottom: number, top: number, h: number,
    sides = 10, a: XYZ = [0, 0, 0]) {
    const ratio = Math.round(top / bottom * 100) / 100;
    const g = shape('drum' + sides + ':' + ratio, () => new THREE.CylinderGeometry(ratio, 1, 1, sides));
    this.bake(g, c, x, y, z, bottom, h, bottom, a);
  }

  rod(c: Paint, from: XYZ, to: XYZ, r: number, sides = 7) {
    const d = new THREE.Vector3(...to).sub(new THREE.Vector3(...from));
    const h = d.length();
    const q = new THREE.Quaternion().setFromUnitVectors(up, d.normalize());
    const g = shape('rod' + sides, () => new THREE.CylinderGeometry(1, 1, 1, sides));
    this.bake(g, c, (from[0] + to[0]) / 2, (from[1] + to[1]) / 2, (from[2] + to[2]) / 2,
      r, h, r, q);
  }

  hoop(c: Paint, x: number, y: number, z: number, r: number, thick: number,
    a: XYZ = [Math.PI / 2, 0, 0], sides = 16) {
    const ratio = Math.round(thick / r * 100) / 100;
    const g = shape('hoop' + sides + ':' + ratio, () => new THREE.TorusGeometry(1, ratio, 5, sides));
    this.bake(g, c, x, y, z, r, r, r, a);
  }

  star(c: Paint, x: number, y: number, z: number, r: number, a: XYZ = [0, 0, 0]) {
    this.bake(shape('star', starShape), c, x, y, z, r, r, r * .34, a);
  }

  finish() {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.vertices, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.normals, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.colors, 3));
    g.computeBoundingSphere();
    return g;
  }
}

export function model(draw: (c: Craft) => void) {
  const c = new Craft();
  draw(c);
  return c.finish();
}
