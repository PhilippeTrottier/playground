import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { crossingSeconds, joints, materials, members, sites } from './core.ts';
import type { Game, Joint } from './core.ts';

type Options = { read: () => { game: Game; selected: number }; step: (dt: number) => void; select: (index: number) => void; fail: (message: string) => void };
export type BridgeScene = { dispose: () => void; view: (side: boolean) => void };
export function createScene(host: HTMLDivElement, options: Options): BridgeScene {
  const scene = new THREE.Scene();
  scene.background = new THREE.Color('#e8f2da');
  scene.fog = new THREE.Fog('#e8f2da', 26, 65);
  const camera = new THREE.PerspectiveCamera(37, 1, .1, 100);
  const owned = new Set<THREE.BufferGeometry | THREE.Material>();
  let renderer: THREE.WebGLRenderer | null = null;
  let controls: OrbitControls | null = null;
  let observer: ResizeObserver | null = null;
  let disposed = false; let animation = 0; let previous = 0; let time = 0; let outcomeTime = 0; let mode = '';
  let siteIndex = -1; let signature = ''; let renderCount = 0; let sideView = false;
  let pixelRatio = Math.min(devicePixelRatio, 1.5); let sampleFrames = 0; let sampleTime = 0;
  const media = matchMedia('(prefers-reduced-motion: reduce)');
  let reduced = media.matches;
  function own<T extends THREE.BufferGeometry | THREE.Material>(value: T): T { owned.add(value); return value; }
  function material(color: string, roughness = .8) { return own(new THREE.MeshStandardMaterial({ color, roughness })); }
  const roadMat = material('#4d4263'); const stoneMat = material('#cf794f'); const topMat = material('#d9ab65');
  const greenMat = material('#577e55'); const trunkMat = material('#775044'); const darkMat = material('#31334c');
  const creamMat = material('#fff0c7'); const truckMat = material('#ed6954'); const glassMat = material('#89d8d9', .2);
  const selectedMat = own(new THREE.MeshStandardMaterial({ color: '#ff6c69', emissive: '#ff6c69', emissiveIntensity: .4 }));
  const woodMat = material(materials.timber.color); const steelMat = material(materials.steel.color, .35);
  const ghostMat = own(new THREE.MeshBasicMaterial({ color: '#698b77', transparent: true, opacity: .32, depthWrite: false }));
  const cylinder = own(new THREE.CylinderGeometry(1, 1, 1, 6)); const box = own(new THREE.BoxGeometry(1, 1, 1));
  const sphere = own(new THREE.IcosahedronGeometry(1, 1));
  const treeGeometry = own(new THREE.ConeGeometry(.6, 1.6, 5));
  const up = new THREE.Vector3(0, 1, 0); const start = new THREE.Vector3(); const end = new THREE.Vector3(); const direction = new THREE.Vector3();
  const world = new THREE.Group(); const structure = new THREE.Group(); const landscape = new THREE.Group();
  world.add(landscape, structure); scene.add(world);
  const sky = new THREE.HemisphereLight('#fff6ce', '#5d8381', 2.8); scene.add(sky);
  const sun = new THREE.DirectionalLight('#ffe8ac', 3.4); sun.position.set(-8, 15, 9); scene.add(sun);
  const fill = new THREE.DirectionalLight('#a6d8f2', 1.2); fill.position.set(6, 4, -9); scene.add(fill);
  function solid(parent: THREE.Object3D, geometry: THREE.BufferGeometry, mat: THREE.Material, x: number, y: number, z: number, sx = 1, sy = 1, sz = 1) {
    const mesh = new THREE.Mesh(geometry, mat); mesh.position.set(x, y, z); mesh.scale.set(sx, sy, sz); parent.add(mesh); return mesh;
  }
  const river = solid(scene, box, material('#2da8b8', .32), 0, -3.2, 0, 120, .12, 120);
  river.rotation.y = .1;
  const ripples = Array.from({ length: 15 }, (_, i) => solid(scene, box, material(i % 2 ? '#85d9cb' : '#59bdbb'), (i * 2.7) % 18 - 9, -3.12, (i * 3.7) % 24 - 12, .025, .018, .8 + i % 3));
  const truck = new THREE.Group(); scene.add(truck);
  solid(truck, box, darkMat, 0, .27, 0, 1.25, .18, .9);
  solid(truck, box, truckMat, .33, .62, 0, .52, .63, .82);
  solid(truck, box, glassMat, .35, .76, 0, .55, .22, .84);
  solid(truck, box, creamMat, -.34, .6, 0, .72, .5, .85);
  solid(truck, box, topMat, -.33, .89, 0, .64, .13, .75);
  solid(truck, box, creamMat, .64, .4, 0, .07, .12, .9);
  const wheels: THREE.Mesh[] = [];
  const wheelGeometry = own(new THREE.CylinderGeometry(.22, .22, .12, 12));
  for (const x of [-.4, .4]) for (const z of [-.49, .49]) {
    const wheel = solid(truck, wheelGeometry, darkMat, x, .24, z); wheel.rotation.x = Math.PI / 2; wheels.push(wheel);
    const hub = solid(truck, own(new THREE.CylinderGeometry(.09, .09, .13, 8)), creamMat, x, .24, z); hub.rotation.x = Math.PI / 2;
  }
  let barMeshes: { front: THREE.Mesh; back: THREE.Mesh; color: THREE.MeshStandardMaterial }[] = [];
  let deckMeshes: THREE.Mesh[] = []; let jointsMeshes: THREE.Mesh[] = [];
  let crossMeshes: THREE.Mesh[] = []; let pickable: THREE.Mesh[] = [];
  const temporaryMaterials: THREE.Material[] = [];
  const batches: THREE.InstancedMesh[] = [];
  function batchLandscape() {
    const groups = new Map<string, THREE.Mesh[]>();
    for (const object of landscape.children) {
      if (!(object instanceof THREE.Mesh)) continue;
      const mesh = object as THREE.Mesh;
      if (Array.isArray(mesh.material)) continue;
      const key = `${mesh.geometry.uuid}/${mesh.material.uuid}`;
      const group = groups.get(key) ?? []; group.push(mesh); groups.set(key, group);
    }
    landscape.clear();
    for (const group of groups.values()) {
      const first = group[0]!; const batch = new THREE.InstancedMesh(first.geometry, first.material, group.length);
      group.forEach((mesh, i) => { mesh.updateMatrix(); batch.setMatrixAt(i, mesh.matrix); });
      batch.instanceMatrix.needsUpdate = true; landscape.add(batch); batches.push(batch);
    }
  }
  function beam(mesh: THREE.Mesh, a: Joint, b: Joint, z: number, radius: number) {
    start.set(a.x, a.y, z); end.set(b.x, b.y, z); direction.subVectors(end, start);
    mesh.position.copy(start).add(end).multiplyScalar(.5); mesh.scale.set(radius, direction.length(), radius);
    mesh.quaternion.setFromUnitVectors(up, direction.normalize());
  }
  function rebuild(game: Game) {
    const site = sites[game.site]!; const length = site.panels * 2;
    structure.clear(); landscape.clear(); temporaryMaterials.splice(0).forEach((mat) => mat.dispose());
    batches.splice(0).forEach((batch) => batch.dispose());
    barMeshes = []; deckMeshes = []; jointsMeshes = []; crossMeshes = []; pickable = [];
    world.position.x = -length / 2;
    for (const x of [-2.5, length + 2.5]) {
      solid(landscape, box, stoneMat, x, -2, 0, 5, 3.4, 8);
      solid(landscape, box, topMat, x, -.23, 0, 5.05, .22, 8.05);
      solid(landscape, box, roadMat, x, -.03, 0, 5, .16, 1.7);
      for (let i = 0; i < 5; i++) {
        const treeX = x + (i % 3 - 1) * 1.2; const treeZ = (i < 3 ? -1 : 1) * (2 + i % 2);
        solid(landscape, cylinder, trunkMat, treeX, .2, treeZ, .08, .8, .08);
        solid(landscape, treeGeometry, greenMat, treeX, 1.05, treeZ);
      }
      for (let i = 0; i < 4; i++) solid(landscape, sphere, i % 2 ? topMat : stoneMat, x + Math.sin(i * 4) * 2, -2.6, (i - 1.5) * 2, 1.1, .8, .8);
    }
    batchLandscape();
    for (let i = 0; i < site.panels; i++) deckMeshes.push(solid(structure, box, roadMat, 0, 0, 0, 2, .15, 1.65));
    const nodes = joints(site);
    for (let i = 0; i < nodes.length; i++) for (const z of [-.86, .86]) jointsMeshes.push(solid(structure, sphere, i <= site.panels ? creamMat : darkMat, nodes[i]!.x, nodes[i]!.y, z, .12, .12, .12));
    for (let i = 0; i <= site.panels; i++) crossMeshes.push(solid(structure, box, creamMat, i * 2, -.08, 0, .15, .15, 1.94));
    for (let i = 0; i < members(site).length; i++) {
      const color = new THREE.MeshStandardMaterial({ roughness: .55 }); temporaryMaterials.push(color);
      const front = solid(structure, cylinder, ghostMat, 0, 0, .86); const back = solid(structure, cylinder, ghostMat, 0, 0, -.86);
      front.userData['member'] = i; back.userData['member'] = i; pickable.push(front, back); barMeshes.push({ front, back, color });
    }
    siteIndex = game.site; signature = '';
    view(sideView);
  }
  function resize() {
    if (!renderer || !host.clientWidth || !host.clientHeight) return;
    camera.aspect = host.clientWidth / host.clientHeight; camera.updateProjectionMatrix();
    renderer.setSize(host.clientWidth, host.clientHeight, false);
  }
  function view(side: boolean) {
    sideView = side;
    const length = sites[options.read().game.site]!.panels * 2;
    const distance = Math.max(length * 1.35, 11) * (host.clientWidth / Math.max(1, host.clientHeight) < 1.35 ? 1.15 : 1);
    camera.position.set(side ? 0 : distance * .37, side ? 2.6 : distance * .48, distance);
    controls?.target.set(0, -.1, 0); controls?.update(); resize();
  }
  let downX = 0; let downY = 0;
  const pointer = new THREE.Vector2(); const ray = new THREE.Raycaster();
  function down(event: PointerEvent) { downX = event.clientX; downY = event.clientY; }
  function click(event: PointerEvent) {
    if (Math.hypot(event.clientX - downX, event.clientY - downY) > 7) return;
    const rect = host.getBoundingClientRect(); pointer.set((event.clientX - rect.left) / rect.width * 2 - 1, -(event.clientY - rect.top) / rect.height * 2 + 1);
    ray.setFromCamera(pointer, camera);
    const index: unknown = ray.intersectObjects(pickable)[0]?.object.userData['member'];
    if (typeof index === 'number') options.select(index);
  }
  function reduce(event: MediaQueryListEvent) { reduced = event.matches; if (controls) controls.enableDamping = !reduced; }
  function visibility() { previous = 0; }
  function contextLost(event: Event) { event.preventDefault(); cancelAnimationFrame(animation); options.fail('Graphics were interrupted. Reload to rebuild your bridge.'); }
  function animate(now: number) {
    if (disposed) return;
    animation = requestAnimationFrame(animate);
    if (document.hidden) { previous = 0; return; }
    const frameSeconds = previous ? (now - previous) / 1000 : 0;
    const dt = Math.min(.05, frameSeconds); previous = now;
    options.step(dt);
    const { game, selected } = options.read(); const site = sites[game.site]!;
    if (siteIndex !== game.site) rebuild(game);
    if (mode !== game.mode) { outcomeTime = 0; mode = game.mode; }
    if (!game.paused) { time += dt; outcomeTime += dt; }
    const nodes = joints(site); const bars = members(site);
    const fraction = game.elapsed / crossingSeconds * 80; const index = Math.min(80, Math.floor(fraction)); const alpha = fraction - index;
    const a = game.trial?.frames[index]; const b = game.trial?.frames[Math.min(80, index + 1)];
    const displaced = nodes.map((node, i) => ({ x: node.x + (a ? a.displacement[i]!.x * (1 - alpha) + b!.displacement[i]!.x * alpha : 0) * 3, y: node.y + (a ? a.displacement[i]!.y * (1 - alpha) + b!.displacement[i]!.y * alpha : 0) * 3 }));
    const collapse = game.mode === 'lost' && !reduced ? Math.min(1, outcomeTime / .8) : 0;
    for (let i = 1; i < site.panels; i++) displaced[i]!.y -= collapse ** 2 * Math.sin(i / site.panels * Math.PI) * 1.3;
    for (const [i, mesh] of deckMeshes.entries()) {
      const left = displaced[i]!; const right = displaced[i + 1]!;
      mesh.position.set((left.x + right.x) / 2, (left.y + right.y) / 2, 0); mesh.rotation.z = Math.atan2(right.y - left.y, right.x - left.x);
    }
    for (let i = 0; i < jointsMeshes.length; i++) {
      const nodeIndex = Math.floor(i / 2);
      const node = displaced[nodeIndex]!;
      const connected = nodeIndex <= site.panels || bars.some((bar, index) => game.design[index] && (bar.a === nodeIndex || bar.b === nodeIndex));
      const mesh = jointsMeshes[i]!;
      mesh.position.set(node.x, node.y, i % 2 ? .86 : -.86);
      mesh.visible = connected || game.mode === 'build';
      mesh.material = nodeIndex <= site.panels ? creamMat : connected ? darkMat : ghostMat;
    }
    for (const [i, mesh] of crossMeshes.entries()) mesh.position.set(displaced[i]!.x, displaced[i]!.y - .08, 0);
    const nextSignature = `${game.design.join(',')}/${selected}/${game.mode}`;
    for (const [i, pair] of barMeshes.entries()) {
      const member = bars[i]!; const fitted = game.design[i]; const active = game.mode !== 'build';
      const stress = a?.stress[i] ?? 0;
      if (active && fitted) {
        pair.color.color.set(stress > 1 ? '#f15057' : stress > .7 ? '#ffb536' : '#3bc9b9');
        pair.front.material = pair.color; pair.back.material = pair.color;
      } else if (signature !== nextSignature) {
        pair.front.material = i === selected ? selectedMat : fitted === 'timber' ? woodMat : fitted === 'steel' ? steelMat : ghostMat;
        pair.back.material = fitted === 'timber' ? woodMat : fitted === 'steel' ? steelMat : ghostMat;
      }
      pair.front.visible = !!fitted || game.mode === 'build'; pair.back.visible = !!fitted;
      beam(pair.front, displaced[member.a]!, displaced[member.b]!, .88, fitted ? .065 : i === selected ? .065 : .035);
      beam(pair.back, displaced[member.a]!, displaced[member.b]!, -.88, .065);
    }
    signature = nextSignature;
    const truckX = game.mode === 'build' ? -.95 : game.elapsed / crossingSeconds * site.panels * 2;
    const position = Math.max(0, Math.min(site.panels - .0001, truckX / 2)); const left = Math.floor(position); const t = position - left;
    const roadY = truckX < 0 ? 0 : displaced[left]!.y * (1 - t) + displaced[left + 1]!.y * t;
    truck.position.set(truckX - site.panels, roadY + .03, 0);
    truck.rotation.z = truckX < 0 ? 0 : Math.atan2(displaced[left + 1]!.y - displaced[left]!.y, 2);
    if (game.mode === 'won' && !reduced) { truck.position.x += Math.min(1.25, outcomeTime * 1.5); truck.position.y = .03; truck.rotation.z = 0; }
    if (!game.paused && game.mode === 'running') for (const wheel of wheels) wheel.rotation.y += dt * 9;
    for (const [i, ripple] of ripples.entries()) if (!reduced && !game.paused) ripple.position.z = ((time * .7 + i * 3.7) % 24) - 12;
    controls?.update(); renderer?.render(scene, camera); host.dataset['renderFrame'] = String(++renderCount);
    if (game.mode === 'running' && !game.paused && frameSeconds > 0 && frameSeconds < .2) {
      sampleFrames++; sampleTime += frameSeconds;
      if (sampleFrames >= 90) {
        if (sampleTime / sampleFrames > .026 && pixelRatio > .8) {
          pixelRatio = Math.max(.8, pixelRatio * .8); renderer?.setPixelRatio(pixelRatio); resize();
        }
        sampleFrames = 0; sampleTime = 0;
      }
    }
  }
  function dispose() {
    if (disposed) return;
    disposed = true; cancelAnimationFrame(animation); observer?.disconnect(); controls?.dispose();
    host.removeEventListener('pointerdown', down); host.removeEventListener('pointerup', click);
    document.removeEventListener('visibilitychange', visibility); media.removeEventListener('change', reduce);
    renderer?.domElement.removeEventListener('webglcontextlost', contextLost);
    temporaryMaterials.forEach((mat) => mat.dispose()); owned.forEach((resource) => resource.dispose());
    batches.forEach((batch) => batch.dispose());
    renderer?.dispose(); renderer?.domElement.remove(); scene.clear();
  }
  try {
    renderer = new THREE.WebGLRenderer({ antialias: true }); renderer.setPixelRatio(pixelRatio);
    renderer.outputColorSpace = THREE.SRGBColorSpace; renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.15;
    renderer.domElement.setAttribute('aria-hidden', 'true'); host.append(renderer.domElement);
    renderer.domElement.addEventListener('webglcontextlost', contextLost);
    controls = new OrbitControls(camera, renderer.domElement); controls.enablePan = false; controls.enableDamping = !reduced;
    controls.minDistance = 8; controls.maxDistance = 28; controls.maxPolarAngle = Math.PI / 2 - .05; controls.minPolarAngle = .35;
    observer = new ResizeObserver(resize); observer.observe(host);
    host.addEventListener('pointerdown', down); host.addEventListener('pointerup', click);
    document.addEventListener('visibilitychange', visibility); media.addEventListener('change', reduce);
    animation = requestAnimationFrame(animate);
  } catch (error) { dispose(); throw error; }
  return { dispose, view };
}
