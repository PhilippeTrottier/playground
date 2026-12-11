import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { enemyKinds, pads, positionAt, route, stats, towerKinds } from './core.ts';
import type { Game, TowerKind } from './core.ts';

interface Options {
  read(): { game: Game; selected: number; interpolation: number };
  advance(dt: number): void;
  select(pad: number): void;
  fail(message: string): void;
}
export interface GardenScene { home(): void; dispose(): void }

export function createGardenScene(host: HTMLDivElement, options: Options): GardenScene {
  const scene = new THREE.Scene();
  scene.background = new THREE.Color('#152c49');
  scene.fog = new THREE.Fog('#152c49', 36, 75);
  const camera = new THREE.OrthographicCamera(-12, 12, 8, -8, .1, 100);
  const owned = new Set<THREE.BufferGeometry | THREE.Material | THREE.Texture>();
  let renderer: THREE.WebGLRenderer | undefined;
  let controls: OrbitControls | undefined;
  let resizeObserver: ResizeObserver | undefined;
  let disposed = false; let lost = false; let frame = 0; let previous = 0;
  let elapsed = 0; let signature = ''; let renderCount = 0;
  let sampledSeconds = 0; let sampledFrames = 0; let quality = 0;
  const media = matchMedia('(prefers-reduced-motion: reduce)');
  let reduced = media.matches;
  const enemyObjects = new Map<number, THREE.Group>();
  const instancedObjects: THREE.InstancedMesh[] = [];
  const towerObjects: THREE.Group[] = [];
  const shotObjects = new Map<number, THREE.Mesh>();
  const pickObjects: THREE.Object3D[] = [];
  const towerRoot = new THREE.Group(); scene.add(towerRoot);
  const enemyRoot = new THREE.Group(); scene.add(enemyRoot);
  const effectRoot = new THREE.Group(); scene.add(effectRoot);
  function own<T extends THREE.BufferGeometry | THREE.Material | THREE.Texture>(value: T): T { owned.add(value); return value; }
  function mat(color: string, emissive = false) {
    return own(new THREE.MeshStandardMaterial({ color, roughness: .72, metalness: .06, emissive: emissive ? color : '#000000', emissiveIntensity: emissive ? .65 : 0 }));
  }
  const stone = mat('#e2d6a9'); const dark = mat('#23415a'); const gold = mat('#ffd36c', true);
  const leaf = mat('#55b49b'); const pink = mat('#ef82a7'); const rock = mat('#38717a');
  const towerMaterials = { ember: mat(towerKinds.ember.color, true), tide: mat(towerKinds.tide.color, true), prism: mat(towerKinds.prism.color, true) };
  const cylinder = own(new THREE.CylinderGeometry(1, 1, 1, 12));
  const box = own(new THREE.BoxGeometry(1, 1, 1));
  const sphere = own(new THREE.IcosahedronGeometry(1, 1));
  const cone = own(new THREE.ConeGeometry(1, 1, 6));
  const torus = own(new THREE.TorusGeometry(1, .045, 5, 40));
  const crystalGeometry = own(new THREE.OctahedronGeometry(.45));
  function mesh(geometry: THREE.BufferGeometry, material: THREE.Material, x: number, y: number, z: number, sx = 1, sy = sx, sz = sx) {
    const object = new THREE.Mesh(geometry, material);
    object.position.set(x, y, z); object.scale.set(sx, sy, sz);
    object.castShadow = true; object.receiveShadow = true;
    return object;
  }
  function batchStatic(objects: THREE.Mesh[]) {
    const batches = new Map<string, { geometry: THREE.BufferGeometry; material: THREE.Material; matrices: THREE.Matrix4[] }>();
    for (const object of objects) {
      if (Array.isArray(object.material)) continue;
      object.updateWorldMatrix(true, false);
      const material = object.material;
      const geometry = object.geometry;
      const key = `${geometry.uuid}:${material.uuid}`;
      let batch = batches.get(key);
      if (!batch) { batch = { geometry, material, matrices: [] }; batches.set(key, batch); }
      batch.matrices.push(object.matrixWorld.clone());
      object.parent?.remove(object);
    }
    for (const batch of batches.values()) {
      const instances = new THREE.InstancedMesh(batch.geometry, batch.material, batch.matrices.length);
      for (const [index, matrix] of batch.matrices.entries()) instances.setMatrixAt(index, matrix);
      instances.castShadow = true; instances.receiveShadow = true;
      instancedObjects.push(instances); scene.add(instances);
    }
  }
  scene.add(new THREE.HemisphereLight('#dceaff', '#24574d', 1.8));
  const moon = new THREE.DirectionalLight('#c6dbff', 2.4);
  moon.position.set(-8, 18, 8); moon.castShadow = true;
  moon.shadow.mapSize.set(1024, 1024);
  Object.assign(moon.shadow.camera, { left: -12, right: 12, top: 10, bottom: -10, near: .1, far: 45 });
  moon.shadow.normalBias = .045; scene.add(moon);
  const warm = new THREE.DirectionalLight('#ffb681', 1.3); warm.position.set(10, 5, -8); scene.add(warm);
  // A sculpted floating garden, with a warm route cutting through cool foliage.
  scene.add(mesh(box, mat('#244c60'), 0, -1.1, 0, 17.5, 1.7, 12.2));
  scene.add(mesh(box, mat('#39796d'), 0, -.21, 0, 17.7, .3, 12.4));
  scene.add(mesh(box, mat('#62a68b'), 0, -.04, 0, 17.4, .12, 12.1));
  const pathMeshes: THREE.Mesh[] = [];
  const seamMaterial = mat('#c6bb95');
  for (const [i, p] of route.entries()) {
    const turn = mesh(cylinder, stone, p.x, .045, p.z, .55, .1, .55);
    scene.add(turn); pathMeshes.push(turn);
    if (i === route.length - 1) continue;
    const q = route[i + 1]!;
    const segment = mesh(box, stone, (p.x + q.x) / 2, .045, (p.z + q.z) / 2, Math.abs(q.x - p.x) + 1, .1, Math.abs(q.z - p.z) + 1);
    scene.add(segment); pathMeshes.push(segment);
    const distance = Math.hypot(q.x - p.x, q.z - p.z);
    for (let j = 1; j < distance; j++) {
      const x = p.x + (q.x - p.x) * j / distance; const z = p.z + (q.z - p.z) * j / distance;
      const seam = mesh(box, seamMaterial, x, .101, z, q.x === p.x ? .8 : .025, .006, q.x === p.x ? .025 : .8);
      scene.add(seam); pathMeshes.push(seam);
    }
  }
  batchStatic(pathMeshes);
  const padMaterial = mat('#c2cfb9');
  const padRings: THREE.Mesh[] = [];
  function label(text: string) {
    const canvas = document.createElement('canvas'); canvas.width = 128; canvas.height = 128;
    const context = canvas.getContext('2d');
    if (!context) throw new Error('Labels could not be created.');
    context.fillStyle = '#193b4e'; context.font = 'bold 84px system-ui'; context.textAlign = 'center'; context.textBaseline = 'middle'; context.fillText(text, 64, 68);
    const texture = own(new THREE.CanvasTexture(canvas)); texture.colorSpace = THREE.SRGBColorSpace;
    return own(new THREE.MeshBasicMaterial({ map: texture, transparent: true, depthWrite: false }));
  }
  for (const [index, p] of pads.entries()) {
    const base = mesh(cylinder, padMaterial, p.x, .12, p.z, .68, .22, .68);
    base.userData['pad'] = index; pickObjects.push(base); scene.add(base);
    const letter = mesh(own(new THREE.PlaneGeometry(.68, .68)), label(p.name), p.x, .24, p.z);
    letter.rotation.x = -Math.PI / 2; scene.add(letter);
    const ring = mesh(torus, gold, p.x, .25, p.z, .74, .74, .74); ring.rotation.x = Math.PI / 2; scene.add(ring); padRings.push(ring);
  }
  const rangeMaterial = own(new THREE.MeshBasicMaterial({ color: '#ffe9a7', transparent: true, opacity: .1, depthWrite: false }));
  const range = mesh(own(new THREE.CircleGeometry(1, 64)), rangeMaterial, 0, .15, 0); range.rotation.x = -Math.PI / 2; range.castShadow = false; scene.add(range);
  const rangeEdge = mesh(torus, own(new THREE.MeshBasicMaterial({ color: '#ffe9a7', transparent: true, opacity: .7 })), 0, .16, 0); rangeEdge.rotation.x = Math.PI / 2; scene.add(rangeEdge);
  // Entry arch and the destination beacon provide a clear direction of travel.
  for (const z of [-3.8, -2.2]) scene.add(mesh(box, dark, -7, .85, z, .3, 1.6, .3));
  scene.add(mesh(box, pink, -7, 1.75, -3, .4, .25, 2.1));
  scene.add(mesh(cylinder, dark, 7.2, .3, 3, .7, .5, .7));
  scene.add(mesh(cylinder, stone, 7.2, 1.1, 3, .42, 1.4, .42));
  const beacon = mesh(sphere, gold, 7.2, 2.2, 3, .5, .68, .5); scene.add(beacon);
  scene.add(mesh(cone, dark, 7.2, 2.85, 3, .75, .5, .75));
  const halo = mesh(torus, gold, 7.2, 2.2, 3, .85, .85, .85); halo.rotation.x = Math.PI / 2; scene.add(halo);
  const beaconLight = new THREE.PointLight('#ffc76c', 7, 7, 2); beaconLight.position.set(7.2, 2.5, 3); scene.add(beaconLight);
  const decor: THREE.Group[] = [];
  for (let i = 0; i < 42; i++) {
    const x = Math.sin(i * 17.31) * 8; const z = Math.cos(i * 8.21) * 5.5;
    if (route.some((p, j) => {
      const q = route[Math.min(j + 1, route.length - 1)]!;
      return x >= Math.min(p.x, q.x) - .9 && x <= Math.max(p.x, q.x) + .9 && z >= Math.min(p.z, q.z) - .9 && z <= Math.max(p.z, q.z) + .9;
    }) || pads.some((p) => Math.hypot(p.x - x, p.z - z) < 1.1)) continue;
    const group = new THREE.Group(); group.position.set(x, 0, z);
    if (i % 3 === 0) {
      group.add(mesh(cylinder, stone, 0, .22, 0, .07, .45, .07));
      group.add(mesh(sphere, pink, 0, .48, 0, .33, .17, .33));
    } else {
      for (let j = 0; j < 3; j++) {
        const frond = mesh(cone, i % 3 === 1 ? leaf : rock, (j - 1) * .18, .3 + j * .08, 0, .25, .7, .22);
        frond.rotation.z = (j - 1) * .4; group.add(frond);
      }
    }
    scene.add(group); decor.push(group);
  }
  // Repeated garden props are static instances: four draw calls rather than
  // one draw call per leaf, stem, and mushroom. Combat objects stay separate.
  const gardenMeshes: THREE.Mesh[] = [];
  for (const group of decor) {
    group.traverse((object) => {
      if (object instanceof THREE.Mesh) gardenMeshes.push(object as THREE.Mesh);
    });
  }
  batchStatic(gardenMeshes);
  for (const group of decor) scene.remove(group);
  const starPositions = new Float32Array(22 * 3);
  for (let i = 0; i < 22; i++) {
    starPositions[i * 3] = Math.sin(i * 8.9) * 10;
    starPositions[i * 3 + 1] = 1 + i % 5;
    starPositions[i * 3 + 2] = Math.cos(i * 5.7) * 7;
  }
  const starGeometry = own(new THREE.BufferGeometry());
  starGeometry.setAttribute('position', new THREE.BufferAttribute(starPositions, 3));
  const stars = new THREE.Points(starGeometry, own(new THREE.PointsMaterial({ color: '#ffe5a3', size: 2.5, sizeAttenuation: false })));
  scene.add(stars);
  function buildTower(kind: TowerKind, level: number) {
    const group = new THREE.Group(); const color = towerMaterials[kind];
    group.add(mesh(cylinder, dark, 0, .2, 0, .53, .3, .53));
    group.add(mesh(cylinder, stone, 0, .55, 0, .22, .6, .22));
    if (kind === 'ember') {
      group.add(mesh(sphere, color, 0, 1.1, 0, .32, .45, .32));
      group.add(mesh(cone, dark, 0, 1.65, 0, .55, .35, .55));
      for (const x of [-.38, .38]) group.add(mesh(box, dark, x, 1.12, 0, .07, .65, .07));
    } else if (kind === 'tide') {
      group.add(mesh(sphere, color, 0, 1.05, 0, .37));
      const ring = mesh(torus, color, 0, 1.05, 0, .6, .6, .6); ring.rotation.x = .6; group.add(ring);
      const ring2 = mesh(torus, stone, 0, 1.05, 0, .52, .52, .52); ring2.rotation.y = 1; group.add(ring2);
    } else {
      const crystal = mesh(crystalGeometry, color, 0, 1.2, 0, 1, 1.5, 1); group.add(crystal);
      for (let i = 0; i < 3; i++) group.add(mesh(cone, dark, Math.cos(i * 2.094) * .45, .7, Math.sin(i * 2.094) * .45, .12, .9, .12));
    }
    if (level === 2) {
      const ring = mesh(torus, gold, 0, .36, 0, .55, .55, .55); ring.rotation.x = Math.PI / 2; group.add(ring);
      group.scale.setScalar(1.18);
    }
    return group;
  }
  const enemyMaterials = { wisp: mat(enemyKinds.wisp.color, true), dart: mat(enemyKinds.dart.color, true), shell: mat(enemyKinds.shell.color, true) };
  const eyeMaterial = mat('#183249');
  const hpMaterial = own(new THREE.MeshBasicMaterial({ color: '#8ff4cb' }));
  const hpBack = own(new THREE.MeshBasicMaterial({ color: '#183249' }));
  function enemyObject(kind: keyof typeof enemyKinds) {
    const group = new THREE.Group(); const body = new THREE.Group(); group.add(body);
    body.add(mesh(sphere, enemyMaterials[kind], 0, 0, 0, kind === 'shell' ? .42 : .25, .32, .28));
    for (const x of [-.1, .1]) body.add(mesh(sphere, eyeMaterial, x, .07, .25, .044));
    if (kind === 'shell') body.add(mesh(sphere, rock, 0, .17, -.1, .46, .28, .38));
    else for (const x of [-1, 1]) {
      const wing = mesh(sphere, enemyMaterials[kind], x * .28, .12, 0, .28, .06, .18); wing.rotation.z = x * .3; body.add(wing);
    }
    const bar = new THREE.Group(); bar.add(mesh(box, hpBack, 0, .58, 0, .68, .07, .02));
    const fill = mesh(box, hpMaterial, 0, .58, .015, .64, .045, .02); bar.add(fill); group.add(bar);
    return group;
  }
  const shotLineGeometry = own(new THREE.CylinderGeometry(.035, .035, 1, 5));
  const up = new THREE.Vector3(0, 1, 0); const direction = new THREE.Vector3();
  function resize() {
    if (!renderer || !host.clientWidth || !host.clientHeight) return;
    const aspect = host.clientWidth / host.clientHeight;
    const height = Math.max(15, 22 / aspect);
    camera.left = -height * aspect / 2; camera.right = -camera.left; camera.top = height / 2; camera.bottom = -camera.top;
    camera.updateProjectionMatrix(); renderer.setSize(host.clientWidth, host.clientHeight, false);
  }
  function home() { camera.position.set(11, 19, 18); controls?.target.set(0, 0, 0); camera.zoom = 1; controls?.update(); resize(); }
  let downX = 0; let downY = 0;
  const raycaster = new THREE.Raycaster(); const pointer = new THREE.Vector2();
  function pointerDown(event: PointerEvent) { downX = event.clientX; downY = event.clientY; }
  function pick(event: PointerEvent): number | undefined {
    const rect = host.getBoundingClientRect(); pointer.set((event.clientX - rect.left) / rect.width * 2 - 1, -(event.clientY - rect.top) / rect.height * 2 + 1);
    raycaster.setFromCamera(pointer, camera);
    const value: unknown = raycaster.intersectObjects(pickObjects, false)[0]?.object.userData['pad'];
    return typeof value === 'number' ? value : undefined;
  }
  function pointerUp(event: PointerEvent) { if (Math.hypot(event.clientX - downX, event.clientY - downY) < 7) { const index = pick(event); if (index !== undefined) options.select(index); } }
  function pointerMove(event: PointerEvent) { host.style.cursor = pick(event) !== undefined ? 'pointer' : 'grab'; }
  function visibility() { previous = 0; }
  function reduce(event: MediaQueryListEvent) { reduced = event.matches; if (controls) controls.enableDamping = !reduced; }
  function contextLost(event: Event) { event.preventDefault(); lost = true; cancelAnimationFrame(frame); options.fail('Graphics were interrupted. Reload to restore the garden.'); }
  function animate(now: number) {
    if (disposed || lost) return;
    frame = requestAnimationFrame(animate);
    if (document.hidden) { previous = 0; return; }
    const dt = previous ? Math.min(.06, (now - previous) / 1000) : 0; previous = now;
    options.advance(dt);
    const { game, selected, interpolation } = options.read();
    if (!game.paused && !reduced) elapsed += dt;
    const key = game.towers.map((t) => `${t.pad}${t.kind}${t.level}`).join('|');
    if (signature !== key) {
      signature = key; towerRoot.clear(); towerObjects.length = 0;
      for (const tower of game.towers) {
        const object = buildTower(tower.kind, tower.level); const p = pads[tower.pad]!;
        object.position.set(p.x, .22, p.z); towerRoot.add(object); towerObjects.push(object);
      }
    }
    const tower = game.towers.find((t) => t.pad === selected); const radius = tower ? stats(tower).range : 2.8;
    const pad = pads[selected]!; range.position.set(pad.x, .15, pad.z); rangeEdge.position.set(pad.x, .16, pad.z);
    range.scale.setScalar(radius); rangeEdge.scale.setScalar(radius); range.visible = game.phase === 'build'; rangeEdge.visible = range.visible;
    for (const [i, ring] of padRings.entries()) { ring.visible = i === selected; ring.scale.setScalar(.74 + (reduced ? 0 : Math.sin(elapsed * 3) * .025)); }
    for (const [id, object] of enemyObjects) if (!game.enemies.some((enemy) => enemy.id === id)) { enemyRoot.remove(object); enemyObjects.delete(id); }
    for (const enemy of game.enemies) {
      let object = enemyObjects.get(enemy.id);
      if (!object) { object = enemyObject(enemy.kind); enemyObjects.set(enemy.id, object); enemyRoot.add(object); }
      const distance = enemy.previousDistance + (enemy.distance - enemy.previousDistance) * interpolation;
      const p = positionAt(distance); const next = positionAt(distance + .08);
      object.position.set(p.x, .52 + (reduced ? 0 : Math.sin(elapsed * 6 + enemy.id) * .065), p.z);
      object.children[0]!.rotation.y = Math.atan2(next.x - p.x, next.z - p.z);
      const bar = object.children[1]!; bar.quaternion.copy(camera.quaternion);
      const hp = bar.children[1]!; const ratio = Math.max(0, enemy.hp / enemyKinds[enemy.kind].hp);
      hp.scale.x = .64 * ratio; hp.position.x = -.32 * (1 - ratio);
      bar.visible = ratio < 1;
    }
    for (const [id, object] of shotObjects) {
      if (!game.shots.some((shot) => shot.id === id && shot.age + interpolation / 30 <= .3)) {
        effectRoot.remove(object); shotObjects.delete(id);
      }
    }
    for (const shot of game.shots) {
      const p = pads[shot.pad]!; const age = shot.age + interpolation / 30;
      if (age > .3) continue;
      const alpha = Math.max(0, 1 - age / .3);
      let effect = shotObjects.get(shot.id);
      if (!effect) {
        effect = mesh(shot.kind === 'prism' ? torus : shotLineGeometry, towerMaterials[shot.kind], 0, 0, 0);
        effect.castShadow = false; effect.receiveShadow = false;
        shotObjects.set(shot.id, effect); effectRoot.add(effect);
      }
      if (shot.kind === 'prism') {
        effect.position.set(shot.target.x, .3, shot.target.z); effect.scale.setScalar(.2 + age * 4);
        effect.rotation.x = Math.PI / 2;
      } else {
        effect.position.set((p.x + shot.target.x) / 2, .95, (p.z + shot.target.z) / 2); effect.scale.set(alpha, 1, alpha);
        direction.set(shot.target.x - p.x, -.8, shot.target.z - p.z); effect.scale.y = direction.length();
        effect.quaternion.setFromUnitVectors(up, direction.normalize());
      }
    }
    beacon.rotation.y = elapsed * .6; halo.rotation.z = elapsed * .3;
    halo.scale.setScalar(game.phase === 'won' ? 1.1 + Math.sin(elapsed * 3) * .12 : .85);
    beaconLight.intensity = game.phase === 'lost' ? 0 : game.phase === 'won' ? 12 : 7;
    for (let i = 0; i < 22; i++) starPositions[i * 3 + 1] = 1 + i % 5 + (reduced ? 0 : Math.sin(elapsed + i) * .2);
    starGeometry.attributes['position']!.needsUpdate = true;
    controls?.update(); renderer?.render(scene, camera); host.dataset['renderFrame'] = String(++renderCount);
    if (dt > 0 && !game.paused && quality < 2) {
      sampledSeconds += dt; sampledFrames++;
      if (sampledFrames === 60) {
        if (sampledSeconds / sampledFrames > .027) {
          quality++;
          if (quality === 1) {
            renderer?.setPixelRatio(Math.min(devicePixelRatio || 1, .85));
            moon.shadow.mapSize.set(512, 512); moon.shadow.map?.dispose(); moon.shadow.map = null;
          } else if (renderer) {
            renderer.shadowMap.enabled = false; moon.castShadow = false;
          }
          host.dataset['quality'] = quality === 1 ? 'balanced' : 'light';
          resize();
        }
        sampledFrames = 0; sampledSeconds = 0;
      }
    }
  }
  function dispose() {
    if (disposed) return;
    disposed = true; cancelAnimationFrame(frame); resizeObserver?.disconnect(); controls?.dispose();
    host.removeEventListener('pointerdown', pointerDown); host.removeEventListener('pointerup', pointerUp); host.removeEventListener('pointermove', pointerMove);
    document.removeEventListener('visibilitychange', visibility); media.removeEventListener('change', reduce);
    renderer?.domElement.removeEventListener('webglcontextlost', contextLost);
    for (const resource of owned) resource.dispose();
    for (const instances of instancedObjects) instances.dispose();
    moon.dispose(); beaconLight.dispose(); renderer?.dispose(); renderer?.domElement.remove(); scene.clear();
  }
  try {
    renderer = new THREE.WebGLRenderer({ antialias: true });
    renderer.setPixelRatio(Math.min(devicePixelRatio || 1, 1.5)); renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.outputColorSpace = THREE.SRGBColorSpace; renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.1;
    renderer.domElement.setAttribute('aria-hidden', 'true'); host.append(renderer.domElement);
    renderer.domElement.addEventListener('webglcontextlost', contextLost);
    controls = new OrbitControls(camera, renderer.domElement); controls.enablePan = false; controls.enableDamping = !reduced;
    controls.minPolarAngle = .45; controls.maxPolarAngle = 1.2; controls.minZoom = .85; controls.maxZoom = 1.5; controls.enableZoom = false;
    home(); resizeObserver = new ResizeObserver(resize); resizeObserver.observe(host);
    host.addEventListener('pointerdown', pointerDown); host.addEventListener('pointerup', pointerUp); host.addEventListener('pointermove', pointerMove);
    document.addEventListener('visibilitychange', visibility); media.addEventListener('change', reduce);
    frame = requestAnimationFrame(animate);
  } catch (error) { dispose(); throw error; }
  return { home, dispose };
}
