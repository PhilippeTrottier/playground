import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { pieces, positions, siteFor, gustSeconds, aligned } from './core.ts';
import type { Game } from './core.ts';
import type { Sound } from './audio.ts';
import { towerPose, impactSeconds } from './motion.ts';

export interface TowerScene { view(action: 'left' | 'right' | 'home'): void; dispose(): void }
interface Options { read(): { game: Game; selected: number }; step(dt: number): void; select(floor: number): void; fail(message: string): void; sound(sound: Sound): void; wind(amount: number): void }
interface Bay { group: THREE.Group; deck: THREE.Mesh; beams: THREE.Mesh[]; braces: THREE.Mesh[]; collar: THREE.Mesh | null; opening: THREE.Mesh }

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
  let oldSeed = -1;
  let impactPlayed = false;
  let floorCount = 4;
  let bayObjects: THREE.Object3D[] = [];
  let openings: THREE.Mesh[] = [];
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
  const beamGeometry = own(new THREE.CylinderGeometry(.048, .048, 1, 6));
  const deckGeometry = own(new THREE.BoxGeometry(1.7, .14, 1.45));
  const collarGeometry = own(new THREE.BoxGeometry(1.49, .52, 1.25));
  const openingGeometry = own(new THREE.BoxGeometry(1.48, .86, 1.2).translate(0, .5, 0));
  const deckMaterial = own(new THREE.MeshStandardMaterial({ color: '#fff3cf', roughness: .8 }));
  const darkMaterial = own(new THREE.MeshStandardMaterial({ color: '#18546b', roughness: .8 }));
  const selectedDeck = own(new THREE.MeshStandardMaterial({ color: '#ff9038', roughness: .7 }));
  const selectedTint = own(new THREE.MeshBasicMaterial({ color: '#ffc544', transparent: true, opacity: .22, depthWrite: false }));
  const hoverTint = own(new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: .32, depthWrite: false }));
  const materials = Object.fromEntries(Object.entries(pieces).map(([key, piece]) => [key, own(new THREE.MeshStandardMaterial({ color: piece.color, roughness: .65, metalness: .05 }))])) as Record<keyof typeof pieces, THREE.MeshStandardMaterial>;
  scene.add(new THREE.HemisphereLight('#fff9dd', '#31879b', 2.5));
  const sun = new THREE.DirectionalLight('#fff3cc', 3.5);
  sun.position.set(-7, 14, 8);
  sun.castShadow = true;
  sun.shadow.mapSize.set(512, 512);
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
    mesh.castShadow = false;
    mesh.receiveShadow = true;
    return mesh;
  }
  const waterMaterial = own(new THREE.MeshStandardMaterial({ color: '#278fa9', roughness: .45, metalness: .15 }));
  const water = solid(own(new THREE.PlaneGeometry(200, 200)), waterMaterial, 0, -1.55, 0);
  water.rotation.x = -Math.PI / 2;
  water.castShadow = false;
  scene.add(water);
  const rockMat = own(new THREE.MeshStandardMaterial({ color: '#d9ab7c', flatShading: true, roughness: 1 }));
  const island = solid(own(new THREE.CylinderGeometry(3.4, 2.5, 1.7, 7)), rockMat, 0, -.92, 0);
  scene.add(island);
  const groundMaterial = own(new THREE.MeshStandardMaterial({ color: '#c6d687', roughness: 1 }));
  const ground = solid(own(new THREE.CylinderGeometry(3.5, 3.4, .15, 7)), groundMaterial, 0, -.08, 0);
  scene.add(ground);
  scene.add(solid(own(new THREE.CylinderGeometry(1.5, 1.7, .2, 8)), own(new THREE.MeshStandardMaterial({ color: '#ff8663', roughness: .8 })), 0, .06, 0));
  scene.add(solid(own(new THREE.BoxGeometry(1.95, .2, 1.75)), deckMaterial, 0, .24, 0));
  const shore = new THREE.Group(); scene.add(shore);
  const pebbleGeo = own(new THREE.IcosahedronGeometry(.43, 0));
  for (const [x, z, size] of [[-2.3, .5, .8], [2.1, 1.2, 1], [-1.7, -1.6, .6], [1.4, -1.9, .8]] as const) {
    const rock = solid(pebbleGeo, rockMat, x, .1, z);
    rock.scale.set(size, size * .8, size);
    shore.add(rock);
  }
  const grassMat = own(new THREE.MeshStandardMaterial({ color: '#639e65', roughness: 1 }));
  const grassGeo = own(new THREE.ConeGeometry(.12, .5, 4));
  const grasses: THREE.Mesh[] = [];
  for (let i = 0; i < 17; i++) {
    const angle = i * 2.4;
    const radius = 2.2 + Math.sin(i * 4) * .6;
    const tuft = solid(grassGeo, grassMat, Math.cos(angle) * radius, .2, Math.sin(angle) * radius);
    tuft.rotation.z = Math.sin(i) * .3;
    shore.add(tuft);
    grasses.push(tuft);
  }
  const landscape = new THREE.Group(); scene.add(landscape);
  const surf = own(new THREE.MeshBasicMaterial({ color: '#d1fff7', transparent: true, opacity: .65, depthWrite: false }));
  const shallows = own(new THREE.CircleGeometry(1, 5, -Math.PI / 2).rotateX(-Math.PI / 2));
  const shoreline = new THREE.Mesh(own(new THREE.CircleGeometry(2.88, 7, -Math.PI / 2).rotateX(-Math.PI / 2)), surf);
  shoreline.position.y = -1.54;
  scene.add(shoreline);
  const landscapeGeo = own(new THREE.CylinderGeometry(1, .72, 1, 5));
  const boxGeo = own(new THREE.BoxGeometry(1, 1, 1));
  const roofGeo = own(new THREE.ConeGeometry(.8, .6, 4));
  const landscapeMaterials = ['#cc916e', '#628b84', '#e0bf82', '#e9e6c7'].map((color) => own(new THREE.MeshStandardMaterial({ color, roughness: 1, flatShading: true })));
  const palettes = [
    ['#b7e6e7', '#278fa9', '#d9ab7c', '#c6d687'],
    ['#f6c5a2', '#397e96', '#ae675b', '#e6a374'],
    ['#bab8df', '#535c98', '#667a9b', '#9ab6a1'],
    ['#f4bac7', '#954f7e', '#b35c76', '#e8ad9a'],
    ['#bbdfed', '#286b95', '#80aec4', '#def0e9'],
  ];
  function composeCoast(game: Game) {
    const palette = palettes[game.site]!;
    scene.background = new THREE.Color(palette[0]);
    if (scene.fog) scene.fog.color.set(palette[0]!);
    waterMaterial.color.set(palette[1]!); rockMat.color.set(palette[2]!); groundMaterial.color.set(palette[3]!);
    island.scale.set(game.site === 3 ? 1.35 : game.site === 1 ? .85 : 1, 1, game.site === 3 ? .8 : 1);
    ground.scale.copy(island.scale);
    shore.scale.copy(island.scale);
    shoreline.scale.copy(island.scale);
    grasses.forEach((grass) => { grass.visible = game.site === 0 || game.site === 3; });
    landscape.clear();
    const variation = (game.seed % 7) * .17;
    for (let i = 0; i < 9; i++) {
      const angle = i * 2.4 + variation;
      const radius = 6 + i % 3 * 2.4;
      const x = Math.cos(angle) * radius;
      const z = -4 - Math.abs(Math.sin(angle)) * radius;
      if (game.site === 2) {
        const dock = solid(boxGeo, darkMaterial, x, -1.45, z); dock.scale.set(2.1, .2, 1.1); landscape.add(dock);
        const house = solid(boxGeo, landscapeMaterials[i % 3]!, x, -.85, z); house.scale.set(.9, 1, .8); landscape.add(house);
        const windowLight = solid(boxGeo, landscapeMaterials[3]!, x, -.8, z);
        windowLight.scale.set(.32, .32, .82);
        landscape.add(windowLight);
        const roof = solid(roofGeo, i % 2 ? materials.collar : materials.truss, x, -.15, z); roof.rotation.y = Math.PI / 4; landscape.add(roof);
      } else {
        const height = game.site === 1 ? 1.2 + i % 4 * .85 : game.site === 3 ? 1.4 + i % 3 * .8 : .3 + i % 3 * .3;
        const rock = solid(landscapeGeo, game.site === 4 ? groundMaterial : rockMat, x, -1.55 + height / 2, z);
        rock.scale.set(game.site === 0 ? 1.5 : .8 + i % 2 * .5, height, game.site === 3 ? 1.7 : .8);
        rock.rotation.y = angle; rock.rotation.z = game.site === 4 ? .25 * Math.sin(i) : 0;
        landscape.add(rock);
        const wash = new THREE.Mesh(shallows, surf);
        wash.position.set(x, -1.54, z);
        wash.scale.set(rock.scale.x * .94, 1, rock.scale.z * .94);
        wash.rotation.y = angle;
        landscape.add(wash);
        if (game.site === 3) { const cap = solid(boxGeo, groundMaterial, x, height - 1.5, z); cap.scale.set(1.7, .14, 2.5); cap.rotation.y = angle; landscape.add(cap); }
      }
    }
    sun.color.set(game.site === 1 || game.site === 3 ? '#ffcead' : '#fff3cc');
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
  // A camera-facing sight stays legible even when the crown overlaps its berth.
  const berth = new THREE.Group();
  const rim = own(new THREE.MeshBasicMaterial({ color: '#10384c', depthTest: false, depthWrite: false, transparent: true }));
  const gold = own(new THREE.MeshBasicMaterial({ color: '#ffe173', depthTest: false, depthWrite: false, transparent: true }));
  berth.add(new THREE.Mesh(own(new THREE.RingGeometry(.36, .5, 48)), rim),
    new THREE.Mesh(own(new THREE.RingGeometry(.395, .465, 48)), gold),
    new THREE.Mesh(own(new THREE.CircleGeometry(.09, 16)), rim),
    new THREE.Mesh(own(new THREE.CircleGeometry(.055, 16)), gold));
  berth.renderOrder = 3;
  berth.children.forEach((mesh, i) => { mesh.renderOrder = i; });
  scene.add(berth);
  const crackMaterial = own(new THREE.MeshBasicMaterial({ color: '#fff2a0', transparent: true }));
  const crack = new THREE.Mesh(own(new THREE.TorusGeometry(.8, .08, 4, 12)), crackMaterial);
  crack.rotation.x = Math.PI / 2; scene.add(crack);
  const dustMaterial = own(new THREE.MeshBasicMaterial({ color: '#ffe6bd', transparent: true, opacity: .6 }));
  const dustGeo = own(new THREE.IcosahedronGeometry(.16, 0));
  const debris = Array.from({ length: 18 }, () => { const mesh = new THREE.Mesh(dustGeo, dustMaterial); scene.add(mesh); return mesh; });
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

  function clearTower() { tower.clear(); bays = []; bayObjects = []; openings = []; }
  function rebuild(game: Game) {
    clearTower();
    floorCount = game.floors.length;
    if (smoothX.length !== floorCount) smoothX = positions(game.floors);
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
      group.traverse((object) => { object.userData['floor'] = i; if (object instanceof THREE.Mesh) { object.castShadow = true; bayObjects.push(object); } });
      // Use the same sheared volume for feedback and picking through open frames.
      const opening = new THREE.Mesh(openingGeometry, selectedTint);
      opening.matrixAutoUpdate = false;
      opening.userData['floor'] = i;
      openings.push(opening);
      group.add(opening);
      tower.add(group);
      bays.push({ group, deck, beams, braces, collar, opening });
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
    const vertical = Math.max(floorCount + 4.2, 9 / aspect);
    camera.left = -vertical * aspect / 2; camera.right = -camera.left;
    camera.top = vertical / 2; camera.bottom = -camera.top;
    camera.updateProjectionMatrix();
    renderer.setSize(host.clientWidth, host.clientHeight, false);
  }
  function view(action: 'left' | 'right' | 'home') {
    if (action === 'home') home();
    else if (controls) camera.position.sub(controls.target).applyAxisAngle(up, action === 'left' ? -.35 : .35).add(controls.target);
    clearHover();
    controls?.update();
  }
  const raycaster = new THREE.Raycaster();
  const pointer = new THREE.Vector2();
  let downX = 0; let downY = 0;
  function pointerDown(event: PointerEvent) { downX = event.clientX; downY = event.clientY; }
  let hovered: number | undefined;
  function pick(event: PointerEvent) {
    if (options.read().game.mode !== 'build') return;
    const bounds = host.getBoundingClientRect();
    pointer.set((event.clientX - bounds.left) / bounds.width * 2 - 1, -(event.clientY - bounds.top) / bounds.height * 2 + 1);
    raycaster.setFromCamera(pointer, camera);
    // Always respect a visible deck, brace or post before filling in the gaps.
    const hit = raycaster.intersectObjects(bayObjects, false)[0] ?? raycaster.intersectObjects(openings, false)[0];
    const index: unknown = hit?.object.userData['floor'];
    return typeof index === 'number' ? index : undefined;
  }
  function clearHover() { hovered = undefined; host.style.cursor = ''; }
  function pointerMove(event: PointerEvent) {
    if (event.buttons || event.pointerType === 'touch') return clearHover();
    hovered = pick(event);
    host.style.cursor = hovered === undefined ? '' : 'pointer';
  }
  function pointerUp(event: PointerEvent) {
    if (Math.hypot(downX - event.clientX, downY - event.clientY) > 7) return;
    const index = pick(event);
    if (index !== undefined) options.select(index);
  }
  function keydown(event: KeyboardEvent) {
    if (event.target !== host) return;
    if (event.key === 'ArrowLeft' || event.key === 'ArrowRight' || event.key === 'Home') {
      event.preventDefault(); view(event.key === 'Home' ? 'home' : event.key === 'ArrowLeft' ? 'left' : 'right');
    }
  }
  function visibility() { previous = 0; if (document.hidden) options.wind(0); }
  function reduce(event: MediaQueryListEvent) { reduced = event.matches; if (controls) controls.enableDamping = !reduced; }
  function contextLost(event: Event) { event.preventDefault(); lost = true; cancelAnimationFrame(frame); options.fail('The graphics context was interrupted. Reload to rebuild the scene.'); }

  function animate(now: number) {
    if (disposed || lost) return;
    frame = requestAnimationFrame(animate);
    if (document.hidden) { previous = 0; return; }
    const dt = previous ? Math.min((now - previous) / 1000, .1) : 0;
    previous = now;
    options.step(dt);
    const { game, selected } = options.read();
    const key = game.floors.map((f) => f.piece).join(',');
    if (signature !== key) { rebuild(game); signature = key; }
    if (oldSite !== game.site || oldSeed !== game.seed) { oldSite = game.site; oldSeed = game.seed; clearHover(); composeCoast(game); home(); }
    if (lastMode !== game.mode) { clearHover(); outcomeTime = 0; lastMode = game.mode; impactPlayed = false; }
    if (!game.paused) { visualTime += dt; outcomeTime += dt; }
    const targetX = positions(game.floors);
    const site = siteFor(game);
    const gustIndex = Math.min(site.gusts.length - 1, Math.floor(game.elapsed / gustSeconds));
    const gust = site.gusts[gustIndex]!;
    const testing = game.mode === 'test';
    const wind = testing || game.mode === 'lost' ? gust : .25;
    const weak = game.report?.weakFloor ?? 0;
    const poses = towerPose(game, outcomeTime, reduced);
    options.wind(testing && !game.paused ? gust * Math.min(1, (game.elapsed % gustSeconds) / .5) : 0);
    if (game.mode === 'lost' && outcomeTime >= (reduced ? .65 : impactSeconds) && !impactPlayed) { options.sound('impact'); impactPlayed = true; }
    for (let i = 0; i < bays.length; i++) {
      smoothX[i]! += (targetX[i]! - smoothX[i]!) * (reduced ? 1 : 1 - Math.exp(-dt * 12));
      const pose = poses[i]!;
      const baseX = game.mode === 'build' ? i === 0 ? 0 : smoothX[i - 1]! : pose.x;
      const dx = game.mode === 'build' ? smoothX[i]! - baseX : pose.bend;
      const bay = bays[i]!;
      bay.group.position.set(baseX, pose.y, 0);
      bay.group.rotation.z = pose.angle;
      bay.deck.position.x = dx;
      const editing = selected === i && game.mode === 'build';
      bay.deck.material = editing ? selectedDeck : deckMaterial;
      bay.opening.visible = editing || hovered === i;
      bay.opening.material = editing ? selectedTint : hoverTint;
      bay.opening.matrix.makeShear(0, 0, dx, 0, 0, 0);
      bay.opening.matrixWorldNeedsUpdate = true;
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
    tower.updateMatrixWorld(true);
    beacon.position.copy(top.group.localToWorld(start.set(top.deck.position.x, 1.08, 0)));
    beacon.rotation.z = top.group.rotation.z;
    berth.position.set(site.reach, floorCount + .72, 0);
    berth.visible = game.mode === 'build' && !aligned(game);
    const broken = game.mode === 'lost';
    const weakPose = poses[weak]!;
    const fractureX = weak === 0 ? 0 : targetX[weak - 1]!;
    crack.visible = broken && outcomeTime < .36;
    crack.position.set(fractureX, .35 + weak, 0);
    crack.scale.setScalar(1 + outcomeTime * 3);
    crackMaterial.opacity = Math.max(0, 1 - outcomeTime / .36);
    dustMaterial.opacity = Math.max(0, .7 - outcomeTime * .25);
    for (const [i, mesh] of debris.entries()) {
      mesh.visible = broken && outcomeTime < 2.6;
      const t = outcomeTime;
      const angle = i * 2.4;
      mesh.position.set(fractureX + Math.cos(angle) * t * 2, Math.max(.05, .4 + weak + Math.sin(i * 4) * t * 2 - t * t * 3), Math.sin(angle) * t * 1.6);
      mesh.rotation.set(t * i, t * 3, t * 2);
      mesh.scale.setScalar(i % 3 === 0 ? .45 : 1);
    }
    const beaconMaterial = lantern.material as THREE.MeshStandardMaterial;
    const lensScale = Math.cbrt(site.payload / .7);
    lantern.scale.set(lensScale, 1, lensScale);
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
    berth.quaternion.copy(camera.quaternion);
    renderer?.render(scene, camera);
    host.dataset['renderFrame'] = String(++renderCount);
    host.dataset['towerTop'] = `${beacon.position.x.toFixed(3)},${beacon.position.y.toFixed(3)}`;
    host.dataset['fracture'] = broken ? `${weak},${outcomeTime.toFixed(3)},${weakPose.angle.toFixed(3)}` : '';
    if (dt > 0 && testing && sampleCount < 30) {
      sampleTime += dt; sampleCount++;
      if (sampleCount === 30 && sampleTime / sampleCount > .028) {
        pixelRatio = Math.min(.9, pixelRatio);
        renderer?.setPixelRatio(pixelRatio);
        sun.shadow.mapSize.set(256, 256); sun.shadow.map?.dispose(); sun.shadow.map = null;
        resize();
      }
    }
  }
  function dispose() {
    if (disposed) return;
    disposed = true; cancelAnimationFrame(frame); observer?.disconnect();
    options.wind(0);
    clearHover();
    controls?.dispose();
    host.removeEventListener('pointermove', pointerMove); host.removeEventListener('pointerleave', clearHover);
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
    // OrbitControls sets an inline cursor on setup. Keep the floor hover cue.
    renderer.domElement.style.cursor = 'inherit';
    controls.enablePan = false; controls.enableDamping = !reduced;
    controls.minPolarAngle = .4; controls.maxPolarAngle = Math.PI / 2 - .06;
    controls.minZoom = .7; controls.maxZoom = 1.6;
    observer = new ResizeObserver(resize); observer.observe(host);
    host.addEventListener('pointermove', pointerMove); host.addEventListener('pointerleave', clearHover);
    host.addEventListener('pointerdown', pointerDown); host.addEventListener('pointerup', pointerUp); host.addEventListener('keydown', keydown);
    document.addEventListener('visibilitychange', visibility); media.addEventListener('change', reduce);
    frame = requestAnimationFrame(animate);
  } catch (error) { dispose(); throw error; }
  return { view, dispose };
}
