import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { pieces, positions, sites, gustSeconds } from './core.ts';
import type { Game } from './core.ts';

export interface TowerScene { view(action: 'left' | 'right' | 'home'): void; dispose(): void }
interface Options { read(): { game: Game; selected: number }; step(dt: number): void; select(floor: number): void; fail(message: string): void }
interface Bay { group: THREE.Group; deck: THREE.Mesh; beams: THREE.Mesh[]; braces: THREE.Mesh[]; collar: THREE.Mesh | null; select: THREE.LineSegments }

export function createTowerScene(host: HTMLDivElement, options: Options): TowerScene {
  const scene = new THREE.Scene();
  scene.background = new THREE.Color('#b7e6e7');
  scene.fog = new THREE.Fog('#b7e6e7', 24, 55);
  const camera = new THREE.OrthographicCamera(-7, 7, 7, -7, .1, 100);
  const owned = new Set<THREE.BufferGeometry | THREE.Material>();
  let renderer: THREE.WebGLRenderer | undefined;
  let controls: OrbitControls | undefined;
  let observer: ResizeObserver | undefined;
  let frame = 0;
  let disposed = false;
  let lost = false;
  let previous = 0;
  let visualTime = 0;
  let outcomeTime = 0;
  let lastMode = 'build';
  let signature = '';
  let oldSite = -1;
  let floorCount = 4;
  let bayObjects: THREE.Object3D[] = [];
  let bays: Bay[] = [];
  let smoothX: number[] = [];
  let renderCount = 0;
  let sampleTime = 0;
  let sampleCount = 0;
  let pixelRatio = Math.min(window.devicePixelRatio || 1, 1.5);
  const media = window.matchMedia('(prefers-reduced-motion: reduce)');
  let reduced = media.matches;
  const tower = new THREE.Group();
  scene.add(tower);
  const up = new THREE.Vector3(0, 1, 0);
  const start = new THREE.Vector3();
  const end = new THREE.Vector3();
  const direction = new THREE.Vector3();
  const beamGeometry = own(new THREE.CylinderGeometry(.035, .035, 1, 6));
  const deckGeometry = own(new THREE.BoxGeometry(1.7, .14, 1.45));
  const collarGeometry = own(new THREE.BoxGeometry(1.49, .52, 1.25));
  const selectionGeometry = own(new THREE.EdgesGeometry(new THREE.BoxGeometry(1.86, .22, 1.61)));
  const deckMaterial = own(new THREE.MeshStandardMaterial({ color: '#fff3cf', roughness: .8 }));
  const darkMaterial = own(new THREE.MeshStandardMaterial({ color: '#18546b', roughness: .8 }));
  const selectionMaterial = own(new THREE.LineBasicMaterial({ color: '#09374d', linewidth: 2 }));
  const materials = Object.fromEntries(Object.entries(pieces).map(([key, piece]) => [key, own(new THREE.MeshStandardMaterial({ color: piece.color, roughness: .65, metalness: .05 }))])) as Record<keyof typeof pieces, THREE.MeshStandardMaterial>;
  scene.add(new THREE.HemisphereLight('#fff9dd', '#31879b', 2.5));
  const sun = new THREE.DirectionalLight('#fff3cc', 3.5);
  sun.position.set(-7, 14, 8);
  sun.castShadow = true;
  sun.shadow.mapSize.set(1024, 1024);
  Object.assign(sun.shadow.camera, { left: -7, right: 7, top: 11, bottom: -5, near: .1, far: 35 });
  sun.shadow.normalBias = .04;
  sun.shadow.bias = -.0003;
  scene.add(sun);
  const fill = new THREE.DirectionalLight('#a4c9ff', 1.2);
  fill.position.set(8, 5, -8);
  scene.add(fill);

  function own<T extends THREE.BufferGeometry | THREE.Material>(resource: T): T { owned.add(resource); return resource; }
  function solid(geometry: THREE.BufferGeometry, material: THREE.Material, x: number, y: number, z: number): THREE.Mesh {
    const mesh = new THREE.Mesh(geometry, material);
    mesh.position.set(x, y, z);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    return mesh;
  }
  const water = solid(own(new THREE.PlaneGeometry(200, 200)), own(new THREE.MeshStandardMaterial({ color: '#278fa9', roughness: .45, metalness: .15 })), 0, -1.55, 0);
  water.rotation.x = -Math.PI / 2;
  water.castShadow = false;
  scene.add(water);
  const rockMat = own(new THREE.MeshStandardMaterial({ color: '#d9ab7c', flatShading: true, roughness: 1 }));
  scene.add(solid(own(new THREE.CylinderGeometry(3.4, 2.5, 1.2, 7)), rockMat, 0, -.67, 0));
  scene.add(solid(own(new THREE.CylinderGeometry(3.5, 3.4, .15, 7)), own(new THREE.MeshStandardMaterial({ color: '#c6d687', roughness: 1 })), 0, -.08, 0));
  scene.add(solid(own(new THREE.CylinderGeometry(1.5, 1.7, .2, 8)), own(new THREE.MeshStandardMaterial({ color: '#ff8663', roughness: .8 })), 0, .06, 0));
  scene.add(solid(own(new THREE.BoxGeometry(1.95, .2, 1.75)), deckMaterial, 0, .24, 0));
  const pebbleGeo = own(new THREE.IcosahedronGeometry(.43, 0));
  for (const [x, z, size] of [[-2.3, .5, .8], [2.1, 1.2, 1], [-1.7, -1.6, .6], [1.4, -1.9, .8]] as const) {
    const rock = solid(pebbleGeo, rockMat, x, .1, z);
    rock.scale.set(size, size * .8, size);
    scene.add(rock);
  }
  const grassMat = own(new THREE.MeshStandardMaterial({ color: '#639e65', roughness: 1 }));
  const grassGeo = own(new THREE.ConeGeometry(.12, .5, 4));
  for (let i = 0; i < 17; i++) {
    const angle = i * 2.4;
    const radius = 2.2 + Math.sin(i * 4) * .6;
    const tuft = solid(grassGeo, grassMat, Math.cos(angle) * radius, .2, Math.sin(angle) * radius);
    tuft.rotation.z = Math.sin(i) * .3;
    scene.add(tuft);
  }
  // Thin turquoise arcs give the sea a composed, gently moving surface.
  const rings: THREE.Mesh[] = [];
  const foamMaterial = own(new THREE.MeshBasicMaterial({ color: '#b5f3e9', transparent: true, opacity: .5 }));
  for (let i = 0; i < 5; i++) {
    const ring = new THREE.Mesh(own(new THREE.TorusGeometry(4 + i * 1.8, .022, 3, 72, Math.PI * 1.7)), foamMaterial);
    ring.rotation.x = Math.PI / 2;
    ring.rotation.z = i * 1.7;
    ring.position.y = -1.52;
    scene.add(ring);
    rings.push(ring);
  }
  const beacon = new THREE.Group();
  const lantern = solid(own(new THREE.CylinderGeometry(.32, .32, .48, 8)), own(new THREE.MeshStandardMaterial({ color: '#ffdf76', emissive: '#ffd45b', emissiveIntensity: .1, roughness: .4 })), 0, .35, 0);
  beacon.add(lantern);
  beacon.add(solid(own(new THREE.ConeGeometry(.48, .3, 8)), darkMaterial, 0, .73, 0));
  beacon.add(solid(own(new THREE.CylinderGeometry(.4, .4, .1, 8)), darkMaterial, 0, .08, 0));
  const halo = new THREE.Mesh(own(new THREE.TorusGeometry(.65, .035, 6, 48)), own(new THREE.MeshBasicMaterial({ color: '#fff0a4', transparent: true, opacity: .9 })));
  halo.rotation.x = Math.PI / 2;
  beacon.add(halo);
  scene.add(beacon);
  const windMaterial = own(new THREE.MeshBasicMaterial({ color: '#f4ffff', transparent: true, opacity: .65 }));
  const windGeometry = own(new THREE.CylinderGeometry(.012, .012, .5, 4));
  const streaks = Array.from({ length: 28 }, (_, i) => {
    const mesh = new THREE.Mesh(windGeometry, windMaterial);
    mesh.rotation.z = Math.PI / 2;
    mesh.position.set(i % 7 - 3, i * .33, (i % 4 - 1.5) * 1.8);
    scene.add(mesh);
    return mesh;
  });
  const sparks = Array.from({ length: 24 }, (_, i) => {
    const mesh = new THREE.Mesh(own(new THREE.OctahedronGeometry(.065)), materials[(Object.keys(pieces) as (keyof typeof pieces)[])[i % 3]!]);
    scene.add(mesh);
    return mesh;
  });

  function clearTower() { tower.clear(); bays = []; bayObjects = []; }
  function rebuild(game: Game) {
    clearTower();
    floorCount = game.floors.length;
    smoothX = positions(game.floors);
    for (const [i, floor] of game.floors.entries()) {
      const group = new THREE.Group();
      const deck = solid(deckGeometry, deckMaterial, 0, 1, 0);
      group.add(deck);
      const beams = Array.from({ length: 4 }, () => solid(beamGeometry, materials[floor.piece], 0, 0, 0));
      group.add(...beams);
      const braces = floor.piece === 'truss' ? Array.from({ length: 4 }, () => solid(beamGeometry, materials.truss, 0, 0, 0)) : [];
      if (braces.length) group.add(...braces);
      const collar = floor.piece === 'collar' ? solid(collarGeometry, materials.collar, 0, .45, 0) : null;
      if (collar) group.add(collar);
      const select = new THREE.LineSegments(selectionGeometry, selectionMaterial);
      select.position.y = 1;
      group.add(select);
      group.traverse((object) => { object.userData['floor'] = i; if (object instanceof THREE.Mesh) bayObjects.push(object); });
      tower.add(group);
      bays.push({ group, deck, beams, braces, collar, select });
    }
  }
  function beam(mesh: THREE.Mesh, x1: number, y1: number, z1: number, x2: number, y2: number, z2: number) {
    start.set(x1, y1, z1); end.set(x2, y2, z2);
    direction.subVectors(end, start);
    mesh.position.copy(start).add(end).multiplyScalar(.5);
    mesh.scale.y = direction.length();
    mesh.quaternion.setFromUnitVectors(up, direction.normalize());
  }
  function home() {
    camera.position.set(10, 7.4 + floorCount * .28, 15);
    controls?.target.set(0, floorCount * .45 + .35, 0);
    camera.zoom = 1;
    controls?.update();
    resize();
  }
  function resize() {
    if (!renderer || !host.clientWidth || !host.clientHeight) return;
    const aspect = host.clientWidth / host.clientHeight;
    const vertical = Math.max(floorCount + 3.8, 10 / aspect);
    camera.left = -vertical * aspect / 2; camera.right = -camera.left;
    camera.top = vertical / 2; camera.bottom = -camera.top;
    camera.updateProjectionMatrix();
    renderer.setSize(host.clientWidth, host.clientHeight, false);
  }
  function view(action: 'left' | 'right' | 'home') {
    if (action === 'home') home();
    else if (controls) camera.position.sub(controls.target).applyAxisAngle(up, action === 'left' ? -.35 : .35).add(controls.target);
    controls?.update();
  }
  const raycaster = new THREE.Raycaster();
  const pointer = new THREE.Vector2();
  let downX = 0; let downY = 0;
  function pointerDown(event: PointerEvent) { downX = event.clientX; downY = event.clientY; }
  function pointerUp(event: PointerEvent) {
    if (Math.hypot(downX - event.clientX, downY - event.clientY) > 7) return;
    const bounds = host.getBoundingClientRect();
    pointer.set((event.clientX - bounds.left) / bounds.width * 2 - 1, -(event.clientY - bounds.top) / bounds.height * 2 + 1);
    raycaster.setFromCamera(pointer, camera);
    const hit = raycaster.intersectObjects(bayObjects, false)[0];
    const index: unknown = hit?.object.userData['floor'];
    if (typeof index === 'number') options.select(index);
  }
  function keydown(event: KeyboardEvent) {
    if (event.target !== host) return;
    if (event.key === 'ArrowLeft' || event.key === 'ArrowRight' || event.key === 'Home') {
      event.preventDefault(); view(event.key === 'Home' ? 'home' : event.key === 'ArrowLeft' ? 'left' : 'right');
    }
  }
  function visibility() { previous = 0; }
  function reduce(event: MediaQueryListEvent) { reduced = event.matches; if (controls) controls.enableDamping = !reduced; }
  function contextLost(event: Event) { event.preventDefault(); lost = true; cancelAnimationFrame(frame); options.fail('The graphics context was interrupted. Reload to rebuild the scene.'); }

  function animate(now: number) {
    if (disposed || lost) return;
    frame = requestAnimationFrame(animate);
    if (document.hidden) { previous = 0; return; }
    const dt = previous ? Math.min((now - previous) / 1000, .05) : 0;
    previous = now;
    options.step(dt);
    const { game, selected } = options.read();
    const key = game.floors.map((f) => f.piece).join(',');
    if (signature !== key) { rebuild(game); signature = key; }
    if (oldSite !== game.site) { oldSite = game.site; home(); }
    if (lastMode !== game.mode) { outcomeTime = 0; lastMode = game.mode; }
    if (!game.paused) { visualTime += dt; outcomeTime += dt; }
    const targetX = positions(game.floors);
    const gustIndex = Math.min(sites[game.site]!.gusts.length - 1, Math.floor(game.elapsed / gustSeconds));
    const gust = sites[game.site]!.gusts[gustIndex]!;
    const testing = game.mode === 'test';
    const wind = testing || game.mode === 'lost' ? gust : .25;
    const collapse = game.mode === 'lost' && !reduced ? Math.min(1, outcomeTime / 1.1) : 0;
    const weak = game.report?.weakFloor ?? 0;
    for (let i = 0; i < bays.length; i++) {
      smoothX[i]! += (targetX[i]! - smoothX[i]!) * (reduced ? 1 : 1 - Math.exp(-dt * 12));
      const sway = testing && !reduced ? (Math.sin(visualTime * 3.8) * .025 + .035) * wind : 0;
      const baseX = (i === 0 ? 0 : smoothX[i - 1]!) + sway * i * i / floorCount;
      const topX = smoothX[i]! + sway * (i + 1) * (i + 1) / floorCount;
      const dx = topX - baseX;
      const bay = bays[i]!;
      bay.group.position.set(baseX, .34 + i, 0);
      bay.group.rotation.z = 0;
      if (i >= weak && collapse) {
        bay.group.position.x += collapse * wind * (i - weak + .8) * .8;
        bay.group.position.y -= collapse * collapse * (i - weak + .8) * .7;
        bay.group.rotation.z = -collapse * Math.sign(wind) * (.35 + (i - weak) * .12);
      }
      bay.deck.position.x = dx;
      bay.select.position.x = dx;
      bay.select.visible = selected === i;
      for (let p = 0; p < 4; p++) {
        const px = p % 2 === 0 ? -.69 : .69;
        const pz = p < 2 ? -.55 : .55;
        beam(bay.beams[p]!, px, 0, pz, px + dx, .94, pz);
      }
      for (let b = 0; b < bay.braces.length; b++) {
        const z = b < 2 ? -.56 : .56;
        const sign = b % 2 === 0 ? 1 : -1;
        beam(bay.braces[b]!, -.69 * sign, .04, z, .69 * sign + dx, .94, z);
      }
      if (bay.collar) { bay.collar.position.x = dx * .5; bay.collar.rotation.z = -Math.atan2(dx, .94); }
    }
    const top = bays[bays.length - 1]!;
    beacon.position.set(top.group.position.x + top.deck.position.x, top.group.position.y + 1.08, 0);
    beacon.rotation.z = top.group.rotation.z;
    const beaconMaterial = lantern.material as THREE.MeshStandardMaterial;
    beaconMaterial.emissiveIntensity = game.mode === 'won' ? 1.6 : .1;
    halo.visible = game.mode === 'won';
    halo.scale.setScalar(reduced ? 1 : 1 + Math.sin(visualTime * 2) * .1);
    for (const [i, mesh] of sparks.entries()) {
      mesh.visible = game.mode === 'won' && !reduced && outcomeTime < 2.2;
      const t = outcomeTime;
      const angle = i * 2.4;
      mesh.position.set(beacon.position.x + Math.cos(angle) * t * 1.6, beacon.position.y + Math.sin(i * 7) * t + t * 2 - t * t, Math.sin(angle) * t * 1.6);
      mesh.rotation.set(t, t * 2, t);
    }
    for (const [i, streak] of streaks.entries()) {
      streak.visible = !reduced && game.mode !== 'lost';
      if (!game.paused) streak.position.x = ((visualTime * (testing ? Math.abs(wind) * 3 + 2 : .5) + i * 1.7) % 16 - 8) * Math.sign(wind);
      streak.scale.y = testing ? 1.8 : .6;
    }
    for (const [i, ring] of rings.entries()) ring.scale.setScalar(reduced ? 1 : 1 + Math.sin(visualTime * .6 + i) * .018);
    controls?.update();
    renderer?.render(scene, camera);
    host.dataset['renderFrame'] = String(++renderCount);
    if (dt > 0 && testing && sampleCount < 100) {
      sampleTime += dt; sampleCount++;
      if (sampleCount === 100 && sampleTime / sampleCount > .028) {
        pixelRatio = Math.min(1, pixelRatio);
        renderer?.setPixelRatio(pixelRatio);
        sun.shadow.mapSize.set(512, 512); sun.shadow.map?.dispose(); sun.shadow.map = null;
        resize();
      }
    }
  }
  function dispose() {
    if (disposed) return;
    disposed = true; cancelAnimationFrame(frame); observer?.disconnect();
    controls?.dispose();
    host.removeEventListener('pointerdown', pointerDown); host.removeEventListener('pointerup', pointerUp); host.removeEventListener('keydown', keydown);
    document.removeEventListener('visibilitychange', visibility); media.removeEventListener('change', reduce);
    renderer?.domElement.removeEventListener('webglcontextlost', contextLost);
    for (const resource of owned) resource.dispose();
    sun.dispose(); renderer?.dispose(); renderer?.domElement.remove(); scene.clear();
  }
  try {
    renderer = new THREE.WebGLRenderer({ antialias: true });
    renderer.setPixelRatio(pixelRatio);
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.1;
    renderer.domElement.setAttribute('aria-hidden', 'true');
    host.append(renderer.domElement);
    renderer.domElement.addEventListener('webglcontextlost', contextLost);
    controls = new OrbitControls(camera, renderer.domElement);
    controls.enablePan = false; controls.enableDamping = !reduced;
    controls.minPolarAngle = .4; controls.maxPolarAngle = Math.PI / 2 - .06;
    controls.minZoom = .7; controls.maxZoom = 1.6;
    observer = new ResizeObserver(resize); observer.observe(host);
    host.addEventListener('pointerdown', pointerDown); host.addEventListener('pointerup', pointerUp); host.addEventListener('keydown', keydown);
    document.addEventListener('visibilitychange', visibility); media.addEventListener('change', reduce);
    frame = requestAnimationFrame(animate);
  } catch (error) { dispose(); throw error; }
  return { view, dispose };
}
