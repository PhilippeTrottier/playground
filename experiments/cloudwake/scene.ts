import * as THREE from 'three';
import { gateCenter } from './core.ts';
import type { Game } from './core.ts';

interface Options {
  read(): { game: Game; interpolation: number };
  advance(dt: number): void;
  fail(message: string): void;
}
export interface FlightScene { dispose(): void }

export function createFlightScene(host: HTMLDivElement, options: Options): FlightScene {
  const scene = new THREE.Scene();
  scene.background = new THREE.Color('#99dfe5');
  scene.fog = new THREE.Fog('#bce9e5', 58, 170);
  const camera = new THREE.PerspectiveCamera(58, 1, .1, 260);
  const resources = new Set<THREE.BufferGeometry | THREE.Material | THREE.Texture>();
  let renderer: THREE.WebGLRenderer | undefined;
  let observer: ResizeObserver | undefined;
  let frame = 0;
  let previous = 0;
  let disposed = false;
  let lost = false;
  let time = 0;
  let currentSeed = NaN;
  let frameCount = 0;
  let feedbackTime = 4;
  const burstOrigin = new THREE.Vector3();
  let lastEvent = 0;
  let sampleTime = 0;
  let sampleCount = 0;
  let needsRender = true;
  let lastRenderKey = '';
  const media = window.matchMedia('(prefers-reduced-motion: reduce)');
  let reduced = media.matches;
  const world = new THREE.Group();
  scene.add(world);
  const course = new THREE.Group();
  world.add(course);
  let hoops: { group: THREE.Group; ring: THREE.Mesh; spark: THREE.Mesh; halo: THREE.Mesh }[] = [];
  const ownedCourse = new Set<THREE.BufferGeometry>();
  const instances = new Set<THREE.InstancedMesh>();
  function own<T extends THREE.BufferGeometry | THREE.Material | THREE.Texture>(resource: T): T { resources.add(resource); return resource; }
  function material(color: string, emissive = '#000000') {
    return own(new THREE.MeshStandardMaterial({ color, emissive, emissiveIntensity: .3, roughness: .65, metalness: .05 }));
  }
  const cream = material('#fff4d1');
  const coral = material('#f86568');
  const turquoise = material('#067e94');
  const gold = material('#ffb92f', '#df8d00');
  const purple = material('#9a67ca');
  const grass = material('#4ba992');
  const rock = material('#bf7e89');
  const cloudMat = material('#fff8e8');
  const tealLight = material('#60d9c9');
  const palette = [coral, gold, turquoise, purple];
  const box = own(new THREE.BoxGeometry(1, 1, 1));
  const sphere = own(new THREE.SphereGeometry(1, 10, 8));
  const gem = own(new THREE.OctahedronGeometry(.48));
  const stone = own(new THREE.IcosahedronGeometry(1, 0));
  function mesh(geometry: THREE.BufferGeometry, mat: THREE.Material, x: number, y: number, z: number, parent = world) {
    const object = new THREE.Mesh(geometry, mat);
    object.position.set(x, y, z); parent.add(object); return object;
  }
  scene.add(new THREE.HemisphereLight('#fff8df', '#418caa', 2.8));
  const sun = new THREE.DirectionalLight('#ffe7bc', 3.1);
  sun.position.set(-20, 40, 10); scene.add(sun);
  const fill = new THREE.DirectionalLight('#c8c4ff', 1.2);
  fill.position.set(15, 10, -20); scene.add(fill);
  const sea = mesh(own(new THREE.PlaneGeometry(700, 900)), material('#63bac7'), 0, -7, -150);
  sea.rotation.x = -Math.PI / 2;
  const horizonSun = mesh(sphere, own(new THREE.MeshBasicMaterial({ color: '#fff0a6', fog: false, toneMapped: false })), -47, 39, -150);
  horizonSun.scale.setScalar(9);

  // Soft cloud layers make the flight limits visible without filling the route
  // with opaque geometry. Their inner surfaces meet the hull at y=1 and y=13.
  const bankCanvas = document.createElement('canvas');
  bankCanvas.width = bankCanvas.height = 256;
  const bankPaint = bankCanvas.getContext('2d');
  if (bankPaint) {
    for (let i = 0; i < 18; i++) {
      const x = (Math.sin(i * 91) * .5 + .5) * 256;
      const y = (Math.sin(i * 37 + 5) * .5 + .5) * 256;
      const size = 28 + (i % 4) * 9;
      for (const dx of [-256, 0, 256]) for (const dy of [-256, 0, 256]) {
        const gradient = bankPaint.createRadialGradient(x + dx, y + dy, 0, x + dx, y + dy, size);
        gradient.addColorStop(0, '#fff8e8b0'); gradient.addColorStop(1, '#fff8e800');
        bankPaint.fillStyle = gradient; bankPaint.fillRect(x + dx - size, y + dy - size, size * 2, size * 2);
      }
    }
    const texture = own(new THREE.CanvasTexture(bankCanvas));
    texture.wrapS = texture.wrapT = THREE.RepeatWrapping; texture.repeat.set(10, 42);
    texture.colorSpace = THREE.SRGBColorSpace;
    const layerGeometry = own(new THREE.PlaneGeometry(180, 800));
    for (const [height, color] of [[.5, '#fff8e8'], [13.5, '#d9e7ed']] as const) {
      const layer = mesh(layerGeometry, own(new THREE.MeshBasicMaterial({ color, map: texture, transparent: true, opacity: .8, depthWrite: false, side: THREE.DoubleSide })), 0, height, -300);
      layer.rotation.x = -Math.PI / 2;
    }
  }

  const glider = new THREE.Group();
  world.add(glider);
  const body = mesh(own(new THREE.CapsuleGeometry(.23, 1.3, 5, 10)), cream, 0, 0, 0, glider);
  body.rotation.x = Math.PI / 2;
  const nose = mesh(sphere, coral, 0, 0, -.8, glider);
  nose.scale.set(.24, .24, .35);
  const canopy = mesh(sphere, turquoise, 0, .2, -.12, glider);
  canopy.scale.set(.2, .18, .4);
  const wingShape = new THREE.Shape();
  wingShape.moveTo(-2.1, .46); wingShape.lineTo(-1.8, -.08);
  wingShape.lineTo(-.3, -.38); wingShape.lineTo(.3, -.38);
  wingShape.lineTo(1.8, -.08); wingShape.lineTo(2.1, .46);
  wingShape.lineTo(.3, .23); wingShape.lineTo(-.3, .23); wingShape.closePath();
  const wingGeometry = own(new THREE.ExtrudeGeometry(wingShape, { depth: .08, bevelEnabled: true, bevelSize: .03, bevelThickness: .025, bevelSegments: 1, steps: 1 }));
  const wings = mesh(wingGeometry, gold, 0, .04, 0, glider);
  wings.rotation.x = Math.PI / 2;
  for (const sign of [-1, 1]) {
    const tip = mesh(box, coral, sign * 1.89, .07, .32, glider);
    tip.scale.set(.23, .09, .38);
    const strut = mesh(box, turquoise, sign * .88, -.12, .1, glider);
    strut.scale.set(.055, .5, .06); strut.rotation.z = sign * .6;
  }
  const tail = mesh(box, coral, 0, .1, .83, glider); tail.scale.set(1.1, .07, .36);
  const fin = mesh(box, turquoise, 0, .26, .82, glider); fin.scale.set(.07, .5, .35);
  const propeller = new THREE.Group(); propeller.position.z = -1.09; glider.add(propeller);
  const blade = mesh(box, turquoise, 0, 0, 0, propeller); blade.scale.set(.08, .9, .06);
  const hub = mesh(sphere, gold, 0, 0, -.06, propeller); hub.scale.setScalar(.12);
  const trailMat = own(new THREE.MeshBasicMaterial({ color: '#fff9db', transparent: true, opacity: .65 }));
  const trailGeometry = own(new THREE.SphereGeometry(.055, 5, 4));
  const trailCount = 24;
  const trails = new THREE.InstancedMesh(trailGeometry, trailMat, trailCount);
  trails.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  trails.frustumCulled = false; world.add(trails);
  const bursts = Array.from({ length: 20 }, (_, i) => mesh(gem, palette[i % 4]!, 0, 0, 0));
  const wakeMat = own(new THREE.MeshBasicMaterial({ color: '#b2eae7', transparent: true, opacity: .7 }));
  const waveGeometry = own(new THREE.BoxGeometry(1, .015, .08));
  const waves = new THREE.InstancedMesh(waveGeometry, wakeMat, 40);
  waves.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  waves.frustumCulled = false; world.add(waves);
  const transform = new THREE.Object3D();
  type Placement = { x: number; y: number; z: number; sx: number; sy: number; sz: number; rotation?: number };
  function instance(geometry: THREE.BufferGeometry, mat: THREE.Material, placements: Placement[]) {
    const objects = new THREE.InstancedMesh(geometry, mat, placements.length);
    for (const [i, placement] of placements.entries()) {
      transform.position.set(placement.x, placement.y, placement.z);
      transform.scale.set(placement.sx, placement.sy, placement.sz);
      transform.rotation.set(0, placement.rotation ?? 0, 0);
      transform.updateMatrix(); objects.setMatrixAt(i, transform.matrix);
    }
    instances.add(objects); course.add(objects);
  }

  function rebuild(game: Game) {
    course.clear();
    for (const geometry of ownedCourse) geometry.dispose();
    for (const objects of instances) objects.dispose();
    instances.clear();
    ownedCourse.clear(); hoops = [];
    const seed = game.seed;
    const rocks: Placement[] = [];
    const lawns: Placement[] = [];
    const trees: Placement[] = [];
    const brightTrees: Placement[] = [];
    const clouds: Placement[] = [];
    for (const [index, gate] of game.gates.entries()) {
      const group = new THREE.Group();
      group.position.set(0, gate.center, -gate.distance); course.add(group);
      const points = Array.from({ length: 65 }, (_, i) => {
        const angle = i / 64 * Math.PI * 2;
        return new THREE.Vector3(Math.cos(angle) * 3.6, Math.sin(angle) * (gate.half + .16), 0);
      });
      const curve = new THREE.CatmullRomCurve3(points, true);
      const geometry = new THREE.TubeGeometry(curve, 48, .16, 6, true);
      ownedCourse.add(geometry);
      const ring = mesh(geometry, palette[index % 4]!, 0, 0, 0, group);
      const trim = new THREE.TubeGeometry(curve, 48, .028, 4, true);
      ownedCourse.add(trim);
      const halo = mesh(trim, cream, 0, 0, .17, group);
      halo.scale.set(.986, .978, 1);
      const spark = mesh(gem, gold, 0, gate.spark, 0, group);
      for (const sign of [-1, 1]) {
        const flag = mesh(box, palette[index % 4]!, sign * 3.95, 0, 0, group);
        flag.scale.set(.55, .18, .08); flag.rotation.z = sign * -.2;
      }
      hoops.push({ group, ring, spark, halo });
      for (const side of [-1, 1]) {
        const x = side * (7 + (Math.sin(seed + index * 19) + 1) * 3);
        const z = -gate.distance + side * 7;
        rocks.push({ x, y: -3.3 + Math.sin(index), z, sx: 3.2, sy: 3.4, sz: 3, rotation: index });
        lawns.push({ x, y: -.7 + Math.sin(index), z, sx: 3.3, sy: .3, sz: 3.1 });
        for (let j = 0; j < 3; j++) {
          (j % 2 ? brightTrees : trees).push({ x: x + Math.sin(j * 4) * 1.4, y: .25 + Math.sin(index) + j * .2, z: z + Math.cos(j * 4), sx: .65, sy: 1.1 + j * .3, sz: .65 });
        }
      }
    }
    // Cloud banks sit beside the flight corridor, leaving the next hoop readable.
    for (let i = 0; i < 64; i++) {
      const x = (i % 2 ? 1 : -1) * (8 + (Math.sin(i * 23 + seed) + 1) * 12);
      const y = 2 + (Math.sin(i * 11) + 1) * 5;
      const z = 12 - i * 8;
      for (let j = 0; j < 3; j++) {
        clouds.push({ x: x + j * 1.7, y: y + Math.sin(j * 2) * .5, z, sx: 2.3, sy: .75 + j * .13, sz: 1.35 });
      }
    }
    instance(stone, rock, rocks); instance(topGeometry, grass, lawns);
    instance(treeGeometry, grass, trees); instance(treeGeometry, tealLight, brightTrees);
    instance(sphere, cloudMat, clouds);
    currentSeed = game.seed; lastEvent = 0; feedbackTime = 4;
  }
  const topGeometry = own(new THREE.CylinderGeometry(1, .9, 1, 7));
  const treeGeometry = own(new THREE.ConeGeometry(1, 2, 6));
  function resize() {
    if (!renderer || !host.clientWidth || !host.clientHeight) return;
    needsRender = true;
    camera.aspect = host.clientWidth / host.clientHeight;
    camera.updateProjectionMatrix(); renderer.setSize(host.clientWidth, host.clientHeight, false);
  }
  function visibility() { previous = 0; }
  function reduce(event: MediaQueryListEvent) { reduced = event.matches; needsRender = true; }
  function contextLost(event: Event) {
    event.preventDefault(); lost = true; cancelAnimationFrame(frame);
    options.fail('The graphics context was interrupted. Reload to rebuild your sky.');
  }
  function animate(now: number) {
    if (disposed || lost) return;
    frame = requestAnimationFrame(animate);
    if (document.hidden) { previous = 0; return; }
    const dt = previous ? Math.min((now - previous) / 1000, .05) : 0;
    previous = now;
    options.advance(dt);
    const { game, interpolation } = options.read();
    if (game.seed !== currentSeed || game.phase === 'ready' && lastEvent > 0) rebuild(game);
    const playing = game.phase === 'flying' && !game.paused;
    const animated = !game.paused && (game.phase === 'ready' || playing || feedbackTime < 2);
    if (animated) { time += dt; feedbackTime += dt; }
    const renderKey = [game.seed, game.phase, game.paused, game.eventSerial, game.distance, game.altitude].join(':');
    const visibleMotion = !game.paused && (playing || !reduced && animated);
    if (!visibleMotion && !needsRender && lastRenderKey === renderKey) return;
    lastRenderKey = renderKey; needsRender = false;
    if (game.eventSerial !== lastEvent) {
      lastEvent = game.eventSerial; feedbackTime = 0;
      burstOrigin.set(0, game.altitude, -game.distance);
    }
    const alpha = playing ? interpolation : 1;
    const distance = THREE.MathUtils.lerp(game.previousDistance, game.distance, alpha);
    const altitude = THREE.MathUtils.lerp(game.previousAltitude, game.altitude, alpha);
    const idle = game.phase === 'ready' && !reduced ? Math.sin(time * 1.8) * .12 : 0;
    glider.position.set(0, altitude + idle, -distance);
    host.dataset['renderDistance'] = distance.toFixed(4);
    host.dataset['renderAltitude'] = altitude.toFixed(4);
    glider.rotation.x = reduced ? 0 : game.velocity * .035;
    glider.rotation.z = reduced ? 0 : Math.sin(time * 1.7) * .025;
    glider.visible = true;
    nose.material = game.cooldown > 0 ? gold : coral;
    if (animated && !reduced) propeller.rotation.z += dt * (game.held ? 52 : 32);
    // Track more of the vertical travel near the limits so the wings stay
    // clear of the route above and the distance readout below.
    const follow = (altitude - 7) * .25;
    camera.position.set(0, 6.7 + altitude * .3 + follow, -distance + 11);
    camera.lookAt(0, 6.1 + altitude * .18 + follow, -distance - 26);
    sea.position.z = -distance - 150;
    horizonSun.position.z = -distance - 150;
    for (const [i, hoop] of hoops.entries()) {
      const gate = game.gates[i]!;
      hoop.group.position.y = gateCenter(gate, game.time);
      hoop.group.visible = gate.distance > distance - 18 && gate.distance < distance + 105;
      hoop.ring.material = gate.result === 'clear' ? tealLight : gate.result === 'hit' ? coral : palette[i % 4]!;
      hoop.spark.visible = !gate.collected && gate.result === 'waiting';
      hoop.spark.rotation.set(0, reduced ? .5 : time * 1.3, Math.PI / 4);
      hoop.spark.scale.setScalar(reduced ? 1 : 1 + Math.sin(time * 3 + i) * .1);
      hoop.halo.visible = gate.result !== 'hit';
    }
    trails.visible = playing && !reduced;
    transform.rotation.set(0, 0, 0);
    for (let i = 0; i < trailCount; i++) {
      const age = (time * 9 + Math.floor(i / 2)) % 12 / 12;
      transform.position.set(i % 2 ? 1.93 : -1.93, altitude - age * .15, -distance + 1 + age * 8);
      transform.scale.setScalar(1 - age * .8);
      transform.updateMatrix(); trails.setMatrixAt(i, transform.matrix);
    }
    trails.instanceMatrix.needsUpdate = true;
    for (const [i, burst] of bursts.entries()) {
      const celebrate = game.event === 'spark' || game.event === 'won' || game.event === 'hit' || game.event === 'lost';
      const impact = game.event === 'hit' || game.event === 'lost';
      burst.material = impact ? i % 2 ? coral : cream : game.event === 'spark' ? gold : palette[i % 4]!;
      burst.visible = !reduced && celebrate && feedbackTime < 1.1;
      const t = feedbackTime; const angle = i * 2.4;
      burst.position.set(burstOrigin.x + Math.cos(angle) * t * 4, burstOrigin.y + Math.sin(i * 8) * t * 2 + 1 - t * t * 2, burstOrigin.z - 2 + Math.sin(angle) * t * 4);
      burst.scale.setScalar(.15 * Math.max(0, 1 - t));
      burst.rotation.set(t, t * 2, angle);
    }
    for (let i = 0; i < 40; i++) {
      transform.position.set(Math.sin(i * 7) * 45, -6.9, -distance + 20 - ((distance + i * 6) % 240));
      transform.scale.set(2 + i % 5, 1, 1);
      transform.updateMatrix(); waves.setMatrixAt(i, transform.matrix);
    }
    waves.instanceMatrix.needsUpdate = true;
    renderer?.render(scene, camera);
    host.dataset['renderFrame'] = String(++frameCount);
    if (playing && dt && sampleCount < 120) {
      sampleTime += dt; sampleCount++;
      if (sampleCount === 120 && sampleTime / sampleCount > .026) {
        const ratio = renderer && renderer.getPixelRatio() > 1 ? 1 : .8;
        renderer?.setPixelRatio(ratio); resize(); host.dataset['quality'] = `adaptive-${ratio}x`;
      }
    }
  }
  function dispose() {
    if (disposed) return;
    disposed = true; cancelAnimationFrame(frame); observer?.disconnect();
    document.removeEventListener('visibilitychange', visibility);
    media.removeEventListener('change', reduce);
    renderer?.domElement.removeEventListener('webglcontextlost', contextLost);
    for (const resource of resources) resource.dispose();
    for (const geometry of ownedCourse) geometry.dispose();
    for (const objects of instances) objects.dispose();
    trails.dispose(); waves.dispose();
    renderer?.dispose(); renderer?.domElement.remove(); scene.clear();
  }
  try {
    renderer = new THREE.WebGLRenderer({ antialias: true });
    renderer.setPixelRatio(Math.min(devicePixelRatio || 1, 1.5));
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.05;
    renderer.domElement.setAttribute('aria-hidden', 'true');
    host.append(renderer.domElement);
    renderer.domElement.addEventListener('webglcontextlost', contextLost);
    observer = new ResizeObserver(resize); observer.observe(host);
    document.addEventListener('visibilitychange', visibility);
    media.addEventListener('change', reduce);
    resize(); frame = requestAnimationFrame(animate);
  } catch (error) { dispose(); throw error; }
  return { dispose };
}
