import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { advanceTime, generateWorld } from './core.ts';
import type { Settings, World } from './core.ts';

const palettes = {
  spring: { grass: '#95bc63', leaves: ['#ef8fbb', '#ffc0cc', '#81b76b'], sea: '#31b7bb', sand: '#f2d69b', flowers: ['#ffcf50', '#f57d9e'] },
  summer: { grass: '#89b25b', leaves: ['#39936c', '#66b779', '#b2c955'], sea: '#21b5c4', sand: '#f3d69b', flowers: ['#fff1ba', '#ff945d'] },
  autumn: { grass: '#c4ad62', leaves: ['#e67443', '#e6a636', '#c94d63'], sea: '#43aeb5', sand: '#ecd29e', flowers: ['#fcbd59', '#d25b59'] },
  winter: { grass: '#e8f1dc', leaves: ['#7caaa4', '#bdd6cb', '#a1c5c0'], sea: '#70b6cc', sand: '#e5e3cd', flowers: ['#d4e4dd', '#d4e4dd'] },
};
export interface IslandScene {
  update(settings: Settings): void; play(playing: boolean): void;
  turn(direction: number): void; zoom(direction: number): void; home(): void;
  postcard(name: string, seed: number): Promise<Blob>; dispose(): void;
}

/** One owner for GPU resources, animation, camera and event cleanup. */
export function createIslandScene(host: HTMLDivElement, onFailure: (message: string) => void, onRipple?: () => void): IslandScene {
  const scene = new THREE.Scene();
  const camera = new THREE.OrthographicCamera(-20, 20, 15, -15, .1, 150);
  let renderer: THREE.WebGLRenderer | undefined;
  let controls: OrbitControls | undefined;
  let observer: ResizeObserver | undefined;
  let frame = 0; let disposed = false; let lost = false; let playing = true;
  let time = 0; let previous = 0; let qualityFrames = 0; let qualityDuration = 0;
  let settings: Settings | undefined;
  let cameraMove: { from: THREE.Vector3; to: THREE.Vector3; fromZoom: number; toZoom: number; elapsed: number } | undefined;
  let island = new THREE.Group();
  let crowns: THREE.InstancedMesh | undefined;
  let world: World | undefined;
  let water: THREE.Mesh<THREE.PlaneGeometry, THREE.MeshPhongMaterial> | undefined;
  let sparkles: THREE.InstancedMesh | undefined;
  let boat = new THREE.Group(); let birds = new THREE.Group();
  const ripples: { group: THREE.Group; age: number; radius: number }[] = [];
  const raycaster = new THREE.Raycaster(); let pointerStart: { x: number; y: number } | undefined;
  let beacon = new THREE.Group();
  const dummy = new THREE.Object3D(); const color = new THREE.Color();
  const cube = new THREE.BoxGeometry(1, 1, 1);
  const crown = new THREE.DodecahedronGeometry(1, 0);
  const material = new THREE.MeshLambertMaterial({ flatShading: true });
  const glowMaterial = new THREE.MeshLambertMaterial({ emissive: '#ffb858', emissiveIntensity: .65 });
  const resources = new Set<THREE.BufferGeometry | THREE.Material>([cube, crown, material, glowMaterial]);
  type Box = { x: number; y: number; z: number; sx: number; sy: number; sz: number; hex: string; glow: boolean };
  const boxes = new Map<THREE.Object3D, Box[]>();
  const sky = new THREE.Color('#b8dadd');
  const ambient = new THREE.HemisphereLight('#fff2d6', '#5f8092', 2);
  const sun = new THREE.DirectionalLight('#fff1ce', 2.7);
  sun.position.set(-12, 24, 16); sun.castShadow = true;
  sun.shadow.mapSize.set(1024, 1024);
  Object.assign(sun.shadow.camera, { left: -23, right: 23, top: 24, bottom: -24, near: 1, far: 75 });
  sun.shadow.normalBias = .07; sun.shadow.bias = -.00015;
  scene.add(ambient, sun); scene.background = sky;

  function disposeGroup(group: THREE.Group) {
    group.traverse((object) => {
      if (object instanceof THREE.InstancedMesh) object.dispose();
      if (object instanceof THREE.Mesh || object instanceof THREE.LineSegments) {
        const geometry = object.geometry as THREE.BufferGeometry;
        if (!resources.has(geometry)) geometry.dispose();
        const materials = Array.isArray(object.material) ? object.material : [object.material];
        for (const item of materials as THREE.Material[]) if (!resources.has(item)) item.dispose();
      }
    });
    group.clear();
  }
  function box(parent: THREE.Object3D, x: number, y: number, z: number, sx: number, sy: number, sz: number, hex: string, glow = false) {
    const entries = boxes.get(parent) ?? [];
    entries.push({ x, y, z, sx, sy, sz, hex, glow }); boxes.set(parent, entries);
  }
  function instance(mesh: THREE.InstancedMesh, index: number, x: number, y: number, z: number, sx: number, sy: number, sz: number, hex?: string, angle = 0) {
    dummy.position.set(x, y, z); dummy.scale.set(sx, sy, sz); dummy.rotation.set(0, angle, 0); dummy.updateMatrix();
    mesh.setMatrixAt(index, dummy.matrix); if (hex) mesh.setColorAt(index, color.set(hex));
  }
  function roof(parent: THREE.Group, hex: string) {
    const shape = new THREE.Shape(); shape.moveTo(-1.05, 0); shape.lineTo(1.05, 0); shape.lineTo(0, .82); shape.closePath();
    const geometry = new THREE.ExtrudeGeometry(shape, { depth: 1.92, bevelEnabled: false });
    const mesh = new THREE.Mesh(geometry, new THREE.MeshLambertMaterial({ color: hex, flatShading: true }));
    mesh.position.set(0, 1.52, -.96); mesh.castShadow = true; mesh.receiveShadow = true; parent.add(mesh);
  }
  function build(next: Settings) {
    scene.remove(island); disposeGroup(island); boxes.clear();
    ripples.length = 0; island = new THREE.Group(); scene.add(island); world = generateWorld(next);
    const palette = palettes[next.season];
    const terrain = new THREE.InstancedMesh(cube, material, world.cells.length * 3);
    const ground = new Map(world.cells.map((cell) => [`${cell.x},${cell.z}`, cell]));
    world.cells.forEach((cell, i) => {
      const lower = Math.min(cell.height, 1.3);
      instance(terrain, i * 3, cell.x, .1 + lower / 2, cell.z, .998, lower, .998, cell.sand ? '#ddbe8f' : '#bba186');
      const upper = Math.max(.05, cell.height - lower);
      instance(terrain, i * 3 + 1, cell.x, .1 + lower + upper / 2, cell.z, .998, upper, .998, cell.sand ? palette.sand : ((cell.x + cell.z) % 3 ? '#d6bd92' : '#cbb18e'));
      instance(terrain, i * 3 + 2, cell.x, cell.height + .15, cell.z, 1, .1, 1, cell.sand ? palette.sand : palette.grass);
    });
    terrain.castShadow = true; terrain.receiveShadow = true; island.add(terrain);
    box(island, 0, -.65, 0, 33, 1.3, 31, '#398eab');
    box(island, 0, -1.37, 0, 33.16, .15, 31.16, '#30647f');
    box(island, 0, -.08, 0, 33.05, .12, 31.05, '#53c2cb');
    water = new THREE.Mesh(new THREE.PlaneGeometry(33, 31, 28, 28), new THREE.MeshPhongMaterial({ color: palette.sea, shininess: 75, specular: '#2d6c73', flatShading: true }));
    water.rotation.x = -Math.PI / 2; water.position.y = .09; water.receiveShadow = true; island.add(water);
    for (const cell of world.cells) for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      if (!ground.has(`${cell.x + dx!},${cell.z + dz!}`)) {
        box(island, cell.x + dx! * .6, .15, cell.z + dz! * .6, dx ? .22 : .98, .035, dz ? .22 : .98, '#a4e6ce');
        if ((cell.x + cell.z) % 3 === 0) box(island, cell.x + dx! * .77, .16, cell.z + dz! * .77, dx ? .09 : .6, .018, dz ? .09 : .6, '#d4f2db');
      }
    }
    for (const path of world.paths) {
      const covered = [...world.houses, world.lighthouse].some((site) => Math.abs(path.x - site.x) < 1 && Math.abs(path.z - site.z) < 1);
      if (!covered) box(island, path.x, path.height + .215, path.z, .64, .03, .64, '#e8d8aa');
    }
    for (const path of world.paths) for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const neighbor = ground.get(`${path.x + dx!},${path.z + dz!}`);
      if (!neighbor || neighbor.height <= path.height || !world.paths.includes(neighbor)) continue;
      const rise = neighbor.height - path.height;
      for (let step = 0; step < 5; step++) {
        const height = rise * (step + 1) / 5;
        box(island, path.x + dx! * (.05 + step * .125), path.height + .2 + height / 2, path.z + dz! * (.05 + step * .125), dx ? .14 : .64, height, dz ? .14 : .64, '#d7c69c');
      }
    }
    crowns = new THREE.InstancedMesh(crown, material, world.trees.length);
    crowns.instanceMatrix.setUsage(THREE.DynamicDrawUsage); crowns.castShadow = true; crowns.receiveShadow = true; island.add(crowns);
    world.trees.forEach((tree, i) => {
      box(island, tree.x, tree.y + 1.25, tree.z, .16, 2.1, .16, '#856c55');
      instance(crowns!, i, tree.x, tree.y + 2.18 + .15 * tree.size, tree.z, .87 * tree.size, (tree.variant === 2 ? 1.18 : .95) * tree.size, .87 * tree.size, palette.leaves[tree.variant], tree.variant * .6);
    });
    for (const [i, flower] of world.flowers.entries()) {
      const x = flower.x + Math.sin(i * 43) * .27; const z = flower.z + Math.cos(i * 7) * .27;
      box(island, x, flower.height + .33, z, .05, .25, .05, '#739057');
      box(island, x, flower.height + .47, z, .19, .1, .19, palette.flowers[i % 2]!);
    }
    const walls = ['#fff0d1', '#f7bb8f', '#b4dfcd']; const roofs = ['#dc665d', '#447b9b', '#d58f37'];
    for (const house of world.houses) {
      const group = new THREE.Group(); group.position.set(house.x, house.y + .2, house.z); group.rotation.y = house.rotation; island.add(group);
      box(group, 0, .1, 0, 2.05, .2, 2, '#c6b38b');
      box(group, 0, .82, 0, 1.7, 1.44, 1.62, walls[house.color]!); roof(group, roofs[house.color]!);
      box(group, .56, 2.02, -.36, .27, .86, .32, '#786b68');
      box(group, .56, 2.47, -.36, .36, .12, .4, '#e8d4b2');
      box(group, -.37, .88, .83, .47, .54, .06, '#54767b');
      box(group, -.37, .88, .87, .32, .4, .03, '#ffdfa0', true);
      box(group, -.37, .88, .895, .035, .42, .02, '#fff0d1');
      box(group, -.37, .61, .94, .63, .1, .3, roofs[house.color]!);
      for (const dx of [-.55, -.32, -.1]) box(group, dx, .73, .99, .12, .15, .13, palette.leaves[(house.color + 1) % 3]!);
      box(group, .4, .6, .84, .4, 1, .07, '#58736b');
      box(group, .49, .59, .89, .045, .045, .03, '#f1c972');
      box(group, .4, .08, 1.05, .65, .16, .38, '#ede0bd');
      // Side window, timber trim and a tiny bench remain legible when orbiting.
      for (const side of [-1, 1]) {
        box(group, side * .864, .94, -.13, .035, .44, .42, '#5b7e81');
        box(group, side * .886, .94, -.13, .02, .32, .3, '#ffdfa0', true);
      }
      box(group, -.3, .34, -1.15, 1, .12, .32, '#a77f59');
      for (const dx of [-.64, .04]) box(group, dx, .18, -1.15, .1, .3, .24, '#876d52');
    }
    const tower = world.lighthouse; const baseY = tower.y + .2;
    box(island, tower.x, baseY + .14, tower.z, 1.85, .28, 1.85, '#eadebe');
    for (let stripe = 0; stripe < 5; stripe++) box(island, tower.x, baseY + .53 + stripe * .5, tower.z, 1.04 - stripe * .055, .5, 1.04 - stripe * .055, stripe % 2 ? '#df7365' : '#fff3d2');
    box(island, tower.x, baseY + 2.84, tower.z, 1.3, .15, 1.3, '#375b72');
    box(island, tower.x, baseY + 3.18, tower.z, .8, .55, .8, '#ffcf73', true);
    for (const dx of [-.43, .43]) for (const dz of [-.43, .43]) box(island, tower.x + dx, baseY + 3.18, tower.z + dz, .065, .6, .065, '#375b72');
    const cap = new THREE.Mesh(new THREE.ConeGeometry(.89, .6, 4), new THREE.MeshLambertMaterial({ color: '#375b72', flatShading: true }));
    cap.position.set(tower.x, baseY + 3.75, tower.z); cap.rotation.y = Math.PI / 4; cap.castShadow = true; island.add(cap);
    beacon = new THREE.Group(); beacon.position.set(tower.x, baseY + 3.18, tower.z);
    const beam = new THREE.Mesh(new THREE.ConeGeometry(1.1, 6, 16, 1, true), new THREE.MeshBasicMaterial({ color: '#ffdd96', transparent: true, opacity: .055, depthWrite: false, side: THREE.DoubleSide }));
    beam.rotation.z = -Math.PI / 2; beam.position.x = 3; beacon.add(beam); island.add(beacon);
    const landing = new THREE.Group(); landing.position.set(world.dock.x, 0, world.dock.z); landing.rotation.y = world.dock.rotation; island.add(landing);
    // A sloping approach joins the shoreline and lower pier without cutting through land.
    for (let step = 0; step < 4; step++) box(landing, 0, world.dock.y + .1 - step * (world.dock.y - .55) / 4, .25 + step * .25, 1.06, .15, .24, '#cba376');
    for (let plank = 0; plank < 9; plank++) {
      box(landing, 0, .63, 1.25 + plank * .34, 1.12, .13, .28, plank % 2 ? '#c69d72' : '#dfbd8b');
      if (plank % 4 === 0) for (const side of [-1, 1]) box(landing, side * .49, .37, 1.25 + plank * .34, .12, 1.05, .12, '#897357');
    }
    box(landing, .47, 1.21, 3.96, .09, .65, .09, '#8d7558');
    box(landing, .47, 1.6, 3.96, .28, .2, .28, '#ffe0a0', true);
    boat = new THREE.Group();
    const hullShape = new THREE.Shape(); hullShape.moveTo(-1, 0); hullShape.lineTo(-.7, -.28); hullShape.lineTo(.65, -.28); hullShape.lineTo(1, 0); hullShape.closePath();
    const hull = new THREE.Mesh(new THREE.ExtrudeGeometry(hullShape, { depth: .72, bevelEnabled: false }), new THREE.MeshLambertMaterial({ color: '#d36555' }));
    hull.position.z = -.36; hull.castShadow = true; boat.add(hull);
    box(boat, 0, .05, 0, 1.5, .13, .63, '#f6d4a0'); box(boat, -.15, 1.05, 0, .075, 2.05, .075, '#7e6a54');
    const sail = new THREE.BufferGeometry(); sail.setAttribute('position', new THREE.Float32BufferAttribute([-.08, 1.95, 0, -.08, .3, 0, 1.02, .3, 0], 3)); sail.computeVertexNormals();
    boat.add(new THREE.Mesh(sail, new THREE.MeshLambertMaterial({ color: '#fff4d1', side: THREE.DoubleSide })));
    const jib = new THREE.Mesh(sail.clone(), new THREE.MeshLambertMaterial({ color: '#f9dfa4', side: THREE.DoubleSide })); jib.scale.set(-.65, .75, 1); jib.position.set(-.15, .06, .08); jib.rotation.y = -.35; boat.add(jib);
    boat.rotation.y = world.dock.rotation + .3; island.add(boat);
    birds = new THREE.Group();
    for (let i = 0; i < 3; i++) {
      const geometry = new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(-.28, .13, 0), new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3(.28, .13, 0)]);
      const bird = new THREE.LineSegments(geometry, new THREE.LineBasicMaterial({ color: '#fdf4d2' })); bird.position.set(i * .9, i % 2 * .4, i * .5); birds.add(bird);
    }
    island.add(birds);
    sparkles = new THREE.InstancedMesh(cube, new THREE.MeshBasicMaterial({ color: '#a8e8d7' }), 70);
    for (let i = 0; i < 70; i++) {
      const x = Math.sin(i * 127.13 + next.seed) * 15.8; const z = Math.cos(i * 79.73) * 14.7;
      instance(sparkles, i, x, .16, z, ground.has(`${Math.round(x)},${Math.round(z)}`) ? 0 : .2 + (i % 4) * .1, .015, .035);
    }
    island.add(sparkles);
    // Rotate static cottage/pier details into one island batch; moving groups keep their own draws.
    for (const [parent, entries] of [...boxes]) {
      if (parent === island || parent === boat) continue;
      parent.updateWorldMatrix(true, false);
      const swapped = Math.abs(Math.sin(parent.rotation.y)) > .5;
      const batch = boxes.get(island)!;
      for (const entry of entries) {
        const position = new THREE.Vector3(entry.x, entry.y, entry.z).applyMatrix4(parent.matrixWorld);
        batch.push({ ...entry, x: position.x, y: position.y, z: position.z, sx: swapped ? entry.sz : entry.sx, sz: swapped ? entry.sx : entry.sz });
      }
      boxes.delete(parent);
    }
    for (const [parent, entries] of boxes) for (const glow of [false, true]) {
      const batch = entries.filter((entry) => entry.glow === glow); if (!batch.length) continue;
      const mesh = new THREE.InstancedMesh(cube, glow ? glowMaterial : material, batch.length);
      batch.forEach((entry, i) => instance(mesh, i, entry.x, entry.y, entry.z, entry.sx, entry.sy, entry.sz, entry.hex));
      mesh.castShadow = !glow; mesh.receiveShadow = true; parent.add(mesh);
    }
    if (renderer) renderer.shadowMap.needsUpdate = true;
  }
  function animateObjects() {
    if (!world || !crowns || !water) return;
    const positions = water.geometry.getAttribute('position');
    for (let i = 0; i < positions.count; i++) positions.setZ(i, Math.sin(positions.getX(i) * .7 + time * 1.25) * .018 + Math.cos(positions.getY(i) * .8 + time) * .014);
    positions.needsUpdate = true; water.geometry.computeVertexNormals();
    world.trees.forEach((tree, i) => {
      const sway = Math.sin(time * 1.1 + tree.x * .4 + tree.z * .6) * .025;
      instance(crowns!, i, tree.x + sway, tree.y + 2.18 + .15 * tree.size, tree.z, .87 * tree.size, (tree.variant === 2 ? 1.18 : .95) * tree.size, .87 * tree.size, undefined, tree.variant * .6 + sway);
    });
    crowns.instanceMatrix.needsUpdate = true;
    const dx = Math.sin(world.dock.rotation); const dz = Math.cos(world.dock.rotation);
    // Mooring stays on the verified clear-water side of the landing.
    boat.position.set(world.dock.x + dx * 2.9 + dz * 1.3, .28 + Math.sin(time * 1.7) * .055, world.dock.z + dz * 2.9 - dx * 1.3);
    boat.rotation.set(Math.sin(time * 1.3) * .035, world.dock.rotation + .3 + Math.sin(time * .18) * .06, Math.sin(time * 1.5) * .025);
    birds.position.set(2 + Math.cos(time * .17) * 4, 8.1 + Math.sin(time * .6) * .2, -3 + Math.sin(time * .17) * 3); birds.rotation.y = -time * .17;
    birds.children.forEach((bird, i) => { bird.scale.y = .65 + Math.sin(time * 3 + i) * .35; });
    beacon.rotation.y = time * .25; beacon.visible = settings?.light === 'evening';
    if (sparkles) sparkles.position.y = Math.sin(time * .9) * .012;
  }
  function render() { if (!disposed && !lost && renderer) renderer.render(scene, camera); }
  function projection(width: number, height: number) {
    const aspect = width / height; const vertical = Math.max(30, 41 / aspect);
    camera.left = -vertical * aspect / 2; camera.right = vertical * aspect / 2; camera.top = vertical / 2; camera.bottom = -vertical / 2; camera.updateProjectionMatrix();
  }
  function resize() {
    if (!renderer) return; const { width, height } = host.getBoundingClientRect(); if (width <= 0 || height <= 0) return;
    renderer.setSize(width, height, false); projection(width, height); render();
  }
  function moveCamera(position: THREE.Vector3, zoomValue: number) {
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches || !settings) {
      cameraMove = undefined; camera.position.copy(position); camera.zoom = zoomValue; camera.updateProjectionMatrix(); controls?.update(); render();
    } else cameraMove = { from: camera.position.clone(), to: position, fromZoom: camera.zoom, toZoom: zoomValue, elapsed: 0 };
  }
  function clearCameraMomentum() {
    if (!controls) return;
    const damping = controls.enableDamping;
    controls.enableDamping = false;
    controls.update();
    controls.enableDamping = damping;
  }
  function home() {
    cameraMove = undefined; clearCameraMomentum();
    controls?.target.set(0, 2.4, 0); moveCamera(new THREE.Vector3(28, 28, 35), host.clientWidth / host.clientHeight < .8 ? 1.55 : 1);
  }
  function turn(direction: number) {
    if (!controls) return; clearCameraMomentum(); const offset = (cameraMove?.to ?? camera.position).clone().sub(controls.target); offset.applyAxisAngle(new THREE.Vector3(0, 1, 0), direction * Math.PI / 8);
    moveCamera(controls.target.clone().add(offset), cameraMove?.toZoom ?? camera.zoom);
  }
  function zoom(direction: number) { clearCameraMomentum(); moveCamera((cameraMove?.to ?? camera.position).clone(), THREE.MathUtils.clamp((cameraMove?.toZoom ?? camera.zoom) * (direction > 0 ? 1.16 : 1 / 1.16), .65, 2.2)); }
  function cancelCameraMove(event: PointerEvent) { cameraMove = undefined; pointerStart = { x: event.clientX, y: event.clientY }; }
  function touchWater(event: PointerEvent) {
    if (!pointerStart || !water || !world || event.button !== 0 || Math.hypot(event.clientX - pointerStart.x, event.clientY - pointerStart.y) > 5) return;
    pointerStart = undefined;
    const bounds = host.getBoundingClientRect();
    raycaster.setFromCamera(new THREE.Vector2((event.clientX - bounds.left) / bounds.width * 2 - 1, -(event.clientY - bounds.top) / bounds.height * 2 + 1), camera);
    const hit = raycaster.intersectObjects(island.children, true)[0]; if (hit?.object !== water) return;
    const clearance = Math.min(...world.cells.map((cell) => Math.hypot(cell.x - hit.point.x, cell.z - hit.point.z))) - .75;
    const edge = Math.min(16.3 - Math.abs(hit.point.x), 15.3 - Math.abs(hit.point.z)); const radius = Math.min(2, clearance, edge);
    if (radius < .25) return;
    if (ripples.length >= 3) { const old = ripples.shift()!; island.remove(old.group); disposeGroup(old.group); }
    const group = new THREE.Group(); group.position.set(hit.point.x, .17, hit.point.z);
    for (let i = 0; i < 3; i++) {
      const ring = new THREE.Mesh(new THREE.RingGeometry(.95, 1, 48), new THREE.MeshBasicMaterial({ color: '#e0f6d5', transparent: true, opacity: .8, depthWrite: false, side: THREE.DoubleSide }));
      ring.rotation.x = -Math.PI / 2; ring.raycast = () => undefined; group.add(ring);
    }
    ripples.push({ group, age: 0, radius }); island.add(group); onRipple?.();
  }
  function animateRipples(elapsed: number) {
    for (const ripple of [...ripples]) {
      ripple.age += Math.min(.05, Math.max(0, elapsed));
      ripple.group.children.forEach((object, i) => {
        const ring = object as THREE.Mesh<THREE.RingGeometry, THREE.MeshBasicMaterial>;
        const progress = Math.max(0, (ripple.age - i * .17) / 1.35);
        const radius = window.matchMedia('(prefers-reduced-motion: reduce)').matches ? ripple.radius * .45 : Math.max(.04, progress * ripple.radius);
        ring.scale.setScalar(radius); ring.material.opacity = progress > 0 && progress < 1 ? (1 - progress) * .7 : 0;
      });
      if (ripple.age > 1.8) { island.remove(ripple.group); disposeGroup(ripple.group); ripples.splice(ripples.indexOf(ripple), 1); }
    }
  }
  function onKey(event: KeyboardEvent) {
    if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') turn(event.key === 'ArrowLeft' ? -1 : 1);
    else if (event.key === '+' || event.key === '=') zoom(1); else if (event.key === '-') zoom(-1); else if (event.key === 'Home') home(); else return;
    event.preventDefault();
  }
  function contextLost(event: Event) { event.preventDefault(); lost = true; cancelAnimationFrame(frame); onFailure('The graphics context was interrupted. Reload to restore your island from the address bar.'); }
  function dispose() {
    disposed = true; cancelAnimationFrame(frame); observer?.disconnect(); controls?.removeEventListener('change', render); controls?.dispose();
    host.removeEventListener('keydown', onKey); host.removeEventListener('pointerdown', cancelCameraMove); host.removeEventListener('pointerup', touchWater); renderer?.domElement.removeEventListener('webglcontextlost', contextLost);
    disposeGroup(island); for (const resource of resources) resource.dispose(); sun.shadow.map?.dispose(); renderer?.dispose(); renderer?.domElement.remove();
  }
  try {
    renderer = new THREE.WebGLRenderer({ antialias: true, alpha: false, powerPreference: 'high-performance' });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5)); renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.08;
    renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFShadowMap; renderer.shadowMap.autoUpdate = false;
    renderer.domElement.setAttribute('aria-hidden', 'true'); host.append(renderer.domElement);
    controls = new OrbitControls(camera, renderer.domElement); controls.enableDamping = true; controls.dampingFactor = .12;
    controls.minPolarAngle = .4; controls.maxPolarAngle = 1.22; controls.minZoom = .65; controls.maxZoom = 2.2; controls.panSpeed = .65;
    controls.addEventListener('change', render); renderer.domElement.addEventListener('webglcontextlost', contextLost); host.addEventListener('keydown', onKey); host.addEventListener('pointerdown', cancelCameraMove); host.addEventListener('pointerup', touchWater);
    home(); observer = new ResizeObserver(resize); observer.observe(host); resize();
    const tick = (now: number) => {
      const elapsed = previous ? (now - previous) / 1000 : 0; const next = advanceTime(time, elapsed, playing, document.hidden); previous = now;
      if (!document.hidden) {
        if (ripples.length) { animateRipples(elapsed); render(); }
        if (cameraMove) {
          cameraMove.elapsed += Math.min(.05, Math.max(0, elapsed)); const progress = Math.min(1, cameraMove.elapsed / .3); const eased = 1 - (1 - progress) ** 3;
          camera.position.lerpVectors(cameraMove.from, cameraMove.to, eased); camera.zoom = THREE.MathUtils.lerp(cameraMove.fromZoom, cameraMove.toZoom, eased); camera.updateProjectionMatrix();
          if (progress === 1) cameraMove = undefined;
          controls?.update(); render();
        } else controls?.update();
      }
      if (next !== time) {
        time = next; animateObjects(); render();
        if (elapsed > 0 && elapsed < .25) {
          qualityFrames++; qualityDuration += elapsed;
          if (qualityFrames >= 60) {
            const average = qualityDuration / qualityFrames;
            if (average > .029 && renderer && renderer.getPixelRatio() > .7) { renderer.setPixelRatio(Math.max(.7, renderer.getPixelRatio() * Math.sqrt(.024 / average))); resize(); }
            qualityFrames = 0; qualityDuration = 0;
          }
        }
      }
      if (!disposed && !lost) frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
  } catch (error) { dispose(); throw error; }
  return {
    update(next) {
      if (disposed || lost) return;
      if (!settings || next.seed !== settings.seed || next.season !== settings.season || next.relief !== settings.relief || next.grove !== settings.grove) build(next);
      settings = next; const evening = next.light === 'evening'; const morning = next.light === 'morning';
      sky.set(evening ? '#aeb8d2' : morning ? '#efcfad' : '#b9dadc'); ambient.intensity = evening ? 1.35 : 1.9;
      ambient.color.set(evening ? '#d5c6e6' : '#fff2d6'); sun.color.set(evening ? '#ffb585' : morning ? '#ffd6a0' : '#fff0ca');
      sun.intensity = evening ? 1.7 : 2.4; sun.position.set(evening ? 15 : -16, evening ? 14 : morning ? 16 : 28, 15);
      renderer.shadowMap.needsUpdate = true; animateObjects(); render();
    },
    play(value) { playing = value; previous = 0; qualityFrames = 0; qualityDuration = 0; }, turn, zoom, home,
    async postcard(name, seed) {
      if (!renderer || lost || disposed) throw new Error('The 3D scene is unavailable.');
      const originalSize = renderer.getSize(new THREE.Vector2()); const originalRatio = renderer.getPixelRatio(); const originalCamera = camera.clone();
      const output = document.createElement('canvas'); output.width = 1600; output.height = 1100; const context = output.getContext('2d');
      if (!context) throw new Error('Image export is unavailable.');
      try {
        renderer.setPixelRatio(1); renderer.setSize(1520, 930, false); projection(1520, 930); render();
        context.fillStyle = '#fbf5e9'; context.fillRect(0, 0, 1600, 1100); context.drawImage(renderer.domElement, 40, 40);
        context.fillStyle = '#244b53'; context.font = 'italic 34px Georgia, serif'; context.fillText(name, 45, 1037);
        context.textAlign = 'right'; context.font = '20px system-ui, sans-serif'; context.fillText(`POCKET ARCHIPELAGO / ${String(seed).padStart(6, '0')}`, 1555, 1037);
        return await new Promise<Blob>((resolve, reject) => output.toBlob((blob) => blob ? resolve(blob) : reject(new Error('Image export failed.')), 'image/png'));
      } finally { camera.copy(originalCamera); renderer.setPixelRatio(originalRatio); renderer.setSize(originalSize.x, originalSize.y, false); render(); }
    }, dispose,
  };
}
