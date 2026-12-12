import * as THREE from 'three';
import { model, type Craft } from './craft.ts';
import { haloTexture } from './winter.ts';

const v = new THREE.Vector3();
const q = new THREE.Quaternion();
const e = new THREE.Euler();
const scale = new THREE.Vector3();
const matrix = new THREE.Matrix4();
const color = new THREE.Color();

export type Batch = THREE.InstancedMesh<THREE.BufferGeometry, THREE.Material>;

export class Batches {
  private groups = new Map<string, Batch>();
  private meshes = new Map<string, THREE.BufferGeometry>();
  private solid = new THREE.MeshPhongMaterial({ vertexColors: true, specular: '#473048', shininess: 24 });
  private fade = new THREE.MeshLambertMaterial({
    vertexColors: true, transparent: true, opacity: .19, depthWrite: false,
  });
  private glowMap = haloTexture();
  private glow = new THREE.MeshBasicMaterial({
    map: this.glowMap, transparent: true, opacity: .646, depthWrite: false, blending: THREE.AdditiveBlending,
  });
  private soft = new THREE.MeshBasicMaterial({
    color: '#14215b', opacity: .726, map: this.glowMap, transparent: true, depthWrite: false,
  });
  private flat = new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false, opacity: .81 });
  private plane = new THREE.PlaneGeometry();
  private ring = new THREE.RingGeometry(.944, 1, 56);
  private scene: THREE.Scene;

  constructor(scene: THREE.Scene) {
    this.scene = scene;
  }

  private group(key: string, geometry: THREE.BufferGeometry, capacity: number, material: THREE.Material) {
    let group = this.groups.get(key);
    if (!group) {
      group = new THREE.InstancedMesh(geometry, material, capacity);
      group.count = 0;
      group.frustumCulled = false;
      group.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      this.scene.add(group);
      this.groups.set(key, group);
    }
    return group;
  }

  part(key: string, draw: (c: Craft) => void, capacity: number, fade = false) {
    let geometry = this.meshes.get(key);
    if (!geometry) {
      geometry = model(draw);
      this.meshes.set(key, geometry);
    }
    return this.group(fade ? key + ':veil' : key, geometry, capacity, fade ? this.fade : this.solid);
  }

  put(group: Batch, x: number, y: number, z: number,
    yaw = 0, size = 1, pitch = 0, roll = 0, stretch = 1, paint?: THREE.ColorRepresentation) {
    if (group.count >= group.instanceMatrix.count) return;
    const i = group.count++;
    q.setFromEuler(e.set(pitch, yaw, roll, 'YXZ'));
    matrix.compose(v.set(x, y, z), q, scale.set(size, size * stretch, size));
    group.setMatrixAt(i, matrix);
    if (paint !== undefined) group.setColorAt(i, color.set(paint));
  }

  glowAt(x: number, y: number, z: number, radius: number, paint: string, camera: THREE.Camera) {
    const group = this.group('halo', this.plane, 320, this.glow);
    if (group.count >= 320) return;
    const i = group.count++;
    group.setMatrixAt(i, matrix.compose(v.set(x, y, z), camera.quaternion, scale.setScalar(radius * 2)));
    group.setColorAt(i, color.set(paint));
  }

  shadow(x: number, z: number, radius: number) {
    this.put(this.group('shade', this.plane, 256, this.soft), x + .087, .021, z + .046, 0, radius * 2, -Math.PI / 2);
  }

  circle(x: number, z: number, radius: number, paint: string, height = .054) {
    this.put(this.group('circle', this.ring, 180, this.flat), x, height, z, 0, radius, -Math.PI / 2, 0, 1, paint);
  }

  reset() {
    for (const group of this.groups.values()) group.count = 0;
  }

  flush() {
    for (const group of this.groups.values()) {
      group.visible = group.count > 0;
      if (!group.visible) continue;
      group.instanceMatrix.needsUpdate = true;
      if (group.instanceColor) group.instanceColor.needsUpdate = true;
    }
  }

  dispose() {
    for (const group of this.groups.values()) group.dispose();
    for (const g of this.meshes.values()) g.dispose();
    for (const resource of [this.solid, this.fade, this.glow, this.glowMap, this.soft, this.flat,
      this.plane, this.ring]) resource.dispose();
  }
}
