import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { dock, patrolPositions, stepSeconds } from './core.ts';
import type { Game } from './core.ts';

interface Options {
  read(): { game: Game; alpha: number };
  advance(dt: number): void;
  fail(message: string): void;
}
export function createScene(host: HTMLDivElement, options: Options): { dispose(): void } {
  const course = options.read().game.course;
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(course.tint);
  scene.fog = new THREE.Fog(course.tint, 48, 95);
  const camera = new THREE.PerspectiveCamera(47, 1, .1, 130);
  const resources = new Set<THREE.BufferGeometry | THREE.Material | THREE.Texture>();
  const instances: THREE.InstancedMesh[] = [];
  let renderer: THREE.WebGLRenderer | undefined;
  let observer: ResizeObserver | undefined;
  let frame = 0; let previous = 0; let disposed = false; let lost = false;
  let needsRender = true;
  let time = 0; let serial = -1; let eventAge = 10; let frameCount = 0;
  let sampleCount = 0; let sampleTime = 0;
  const media = matchMedia('(prefers-reduced-motion: reduce)');
  let reduced = media.matches;
  function own<T extends THREE.BufferGeometry | THREE.Material | THREE.Texture>(resource: T): T { resources.add(resource); return resource; }
  function mat(color: string, metalness = .05) { return own(new THREE.MeshStandardMaterial({ color, roughness: .66, metalness })); }
  const navy = mat('#203c50'); const yellow = mat('#ffb92f'); const cream = mat('#fff2ce');
  const coral = mat('#ed607b'); const teal = mat('#128e94');
  const box = own(new THREE.BoxGeometry(1, 1, 1));
  const ball = own(new THREE.SphereGeometry(1, 12, 8));
  const cylinder = own(new THREE.CylinderGeometry(1, 1, 1, 20));
  function mesh(geometry: THREE.BufferGeometry, material: THREE.Material, x: number, y: number, z: number, parent: THREE.Object3D = scene) {
    const object = new THREE.Mesh(geometry, material); object.position.set(x, y, z); parent.add(object); return object;
  }
  function block(material: THREE.Material, x: number, y: number, z: number, sx: number, sy: number, sz: number, parent: THREE.Object3D = scene) {
    const object = mesh(box, material, x, y, z, parent); object.scale.set(sx, sy, sz); return object;
  }
  function ring(radius: number, tube: number, material: THREE.Material, x: number, y: number, z: number, parent: THREE.Object3D = scene) {
    const object = mesh(own(new THREE.TorusGeometry(radius, tube, 5, 40)), material, x, y, z, parent);
    object.rotation.x = Math.PI / 2; return object;
  }
  const shadowMat = own(new THREE.MeshBasicMaterial({ color: '#163e50', transparent: true, opacity: .12, depthWrite: false }));
  const disc = own(new THREE.CircleGeometry(1, 24));
  function shadow(x: number, z: number, scale: number) {
    const object = mesh(disc, shadowMat, x, .026, z); object.rotation.x = -Math.PI / 2; object.scale.setScalar(scale); return object;
  }
  function label(text: string, x: number, y: number, z: number, scale: number, background = '#173b50') {
    const canvas = document.createElement('canvas'); canvas.width = 128; canvas.height = 64;
    const context = canvas.getContext('2d');
    if (!context) return;
    context.fillStyle = background; context.beginPath(); context.roundRect(4, 4, 120, 56, 14); context.fill();
    context.fillStyle = '#fff3d7'; context.font = 'bold 30px system-ui'; context.textAlign = 'center'; context.textBaseline = 'middle';
    context.fillText(text, 64, 34);
    const texture = own(new THREE.CanvasTexture(canvas)); texture.colorSpace = THREE.SRGBColorSpace;
    const object = new THREE.Sprite(own(new THREE.SpriteMaterial({ map: texture, depthTest: false })));
    object.position.set(x, y, z); object.scale.set(scale * 2, scale, 1); scene.add(object); return object;
  }
  scene.add(new THREE.HemisphereLight('#fff4d8', '#527889', 2.5));
  const sunlight = new THREE.DirectionalLight('#fff0d0', 3.2); sunlight.position.set(-9, 20, 8); scene.add(sunlight);
  const fill = new THREE.DirectionalLight('#b2d8ff', 1.2); fill.position.set(10, 7, -15); scene.add(fill);

  block(navy, 0, -.75, 0, 24.8, 1.5, 22.8);
  block(mat('#d9dec4'), 0, -.08, 0, 24, .22, 22);
  block(yellow, 0, -.45, 11.45, 24.8, .3, .08);
  const water = mesh(own(new THREE.PlaneGeometry(220, 220)), mat('#369fae', .25), 0, -1.8, 0); water.rotation.x = -Math.PI / 2;
  const waveMat = own(new THREE.MeshBasicMaterial({ color: '#c0eee0', transparent: true, opacity: .34 }));
  const waves = new THREE.InstancedMesh(box, waveMat, 45); instances.push(waves); scene.add(waves);
  const transform = new THREE.Object3D();
  const joints = mat('#b9cbb7');
  for (let x = -10; x <= 10; x += 2) block(joints, x, .042, 0, .022, .014, 21.5);
  for (let z = -10; z <= 10; z += 2) block(joints, 0, .044, z, 23.5, .014, .022);
  const rails = new THREE.InstancedMesh(box, navy, 48); instances.push(rails); scene.add(rails);
  for (let i = 0; i < 48; i++) {
    const side = i < 24 ? -1 : 1;
    const at = i % 24;
    transform.position.set(at < 12 ? side * 11.95 : (at - 12) * 2 - 11, .25, at < 12 ? at * 1.85 - 10.2 : side * 10.95);
    transform.scale.set(.15, .5, .15); transform.updateMatrix(); rails.setMatrixAt(i, transform.matrix);
  }
  for (const sign of [-1, 1]) {
    block(cream, sign * 11.95, .48, 0, .09, .09, 22);
    block(cream, 0, .48, sign * 10.95, 24, .09, .09);
  }
  for (const cargo of course.obstacles) {
    const cargoMat = mat(cargo.color);
    shadow(cargo.x + .25, cargo.z + .15, Math.max(cargo.width, cargo.depth) * .72);
    block(cargoMat, cargo.x, cargo.height / 2, cargo.z, cargo.width, cargo.height, cargo.depth);
    for (let i = -.4; i <= .4; i += .2) {
      block(cream, cargo.x + cargo.width * i, cargo.height / 2, cargo.z + cargo.depth / 2 + .012, .034, cargo.height * .84, .025);
      block(cargoMat, cargo.x + cargo.width * i, cargo.height + .025, cargo.z, .055, .055, cargo.depth * .94);
    }
    block(navy, cargo.x - cargo.width * .3, cargo.height * .76, cargo.z + cargo.depth / 2 + .03, .32, .18, .02);
  }
  // Crane, buoys and distant pontoons give the arena a real little harbor around it.
  block(navy, -14.2, -.8, -8.5, 3.2, .7, 5);
  block(yellow, -14.2, 2.5, -9, .45, 6.3, .45);
  block(yellow, -11.8, 5.6, -9, 5.3, .35, .4);
  block(navy, -9.4, 4.2, -9, .04, 2.7, .04);
  const hook = ring(.24, .07, yellow, -9.4, 2.8, -9); hook.rotation.x = 0;
  for (let i = 0; i < 6; i++) {
    block(i % 2 ? cream : coral, 18 + Math.sin(i) * 2, -1.1, -16 + i * 6, 1.2, .65, 2);
    ring(.65, .09, cream, 18 + Math.sin(i) * 2, -.72, -16 + i * 6);
  }
  for (const sign of [-1, 1]) {
    const buoy = mesh(cylinder, yellow, sign * 17, -.8, 14); buoy.scale.set(.7, 1.4, .7);
    block(navy, sign * 17, .2, 14, .1, 1.1, .1);
    mesh(ball, coral, sign * 17, .8, 14).scale.setScalar(.22);
  }
  const dockMat = mat('#438e73');
  const dockPlate = mesh(cylinder, dockMat, dock.x, .07, dock.z); dockPlate.scale.set(1.8, .12, 1.8);
  const dockRing = ring(1.5, .055, cream, dock.x, .16, dock.z);
  const dockBeacon = label('DOCK', dock.x - 2.2, .7, dock.z, .7, '#236e5b');
  for (const sign of [-1, 1]) block(cream, sign * .5, .15, dock.z, .16, .03, 1.1);
  block(cream, 0, .15, dock.z, 1.15, .03, .16);

  const cores = Array.from({ length: course.cores.length }, (_, i) => {
    const group = new THREE.Group(); scene.add(group);
    const gem = mesh(own(new THREE.OctahedronGeometry(.52)), yellow, 0, 1.1, 0, group);
    ring(.7, .045, teal, 0, .07, 0, group);
    const stalk = mesh(cylinder, cream, 0, .26, 0, group); stalk.scale.set(.24, .5, .24);
    const indicator = label(`${i + 1}`, 0, 2.15, 0, .5);
    return { group, gem, indicator, collectedAt: -1 };
  });
  const drones = Array.from({ length: course.patrols.length }, () => {
    const group = new THREE.Group(); scene.add(group);
    const shield = ring(.95, .05, coral, 0, .12, 0, group);
    const orb = mesh(ball, coral, 0, 2.2, 0, group); orb.scale.set(.55, .38, .55);
    block(navy, 0, 2.23, .44, .52, .12, .15, group);
    const rotors = new THREE.Group(); rotors.position.y = 2.64; group.add(rotors);
    block(navy, 0, 0, 0, 1.5, .04, .12, rotors);
    block(navy, 0, 0, 0, .12, .04, 1.5, rotors);
    const ground = shadow(0, 0, 1.1);
    return { group, rotors, ground, shield };
  });
  const rover = new THREE.Group(); rover.rotation.y = Math.PI; scene.add(rover);
  const chassis = block(yellow, 0, .5, 0, .88, .65, 1.1, rover);
  block(cream, 0, .83, .08, .72, .12, .65, rover);
  block(navy, 0, .66, .54, .66, .24, .1, rover);
  for (const side of [-1, 1]) {
    mesh(ball, cream, side * .19, .66, .61, rover).scale.set(.09, .07, .05);
    for (const z of [-.35, .35]) {
      const wheel = mesh(cylinder, navy, side * .5, .22, z, rover); wheel.rotation.z = Math.PI / 2; wheel.scale.set(.24, .17, .24);
      const hub = mesh(cylinder, cream, side * .6, .22, z, rover); hub.rotation.z = Math.PI / 2; hub.scale.set(.1, .03, .1);
    }
  }
  block(teal, 0, .9, -.27, .5, .3, .4, rover);
  block(navy, -.28, 1.1, -.3, .045, .5, .045, rover);
  mesh(ball, coral, -.28, 1.38, -.3, rover).scale.setScalar(.1);
  const cargoGems = Array.from({ length: course.cores.length }, (_, i) => {
    const gem = mesh(own(new THREE.OctahedronGeometry(.16)), yellow, (i % 3 - 1) * .22, 1.12 + Math.floor(i / 3) * .2, -.26, rover);
    return gem;
  });
  const roverShadow = shadow(dock.x, dock.z, .85);
  const boostRing = ring(.9, .035, teal, 0, .08, 0, rover);
  const particles = Array.from({ length: 16 }, (_, i) => mesh(own(new THREE.OctahedronGeometry(.12)), i % 2 ? yellow : teal, 0, 0, 0));
  const trail = Array.from({ length: 10 }, () => mesh(ball, teal, 0, 0, 0));
  const trailPositions = Array.from({ length: 10 }, () => new THREE.Vector3(dock.x, .4, dock.z));

  function batchStaticBoxes() {
    scene.updateMatrixWorld(true);
    const boxes = scene.children.filter((object): object is THREE.Mesh<THREE.BoxGeometry, THREE.MeshStandardMaterial> => object instanceof THREE.Mesh && !(object instanceof THREE.InstancedMesh) && object.geometry === box && object.material instanceof THREE.MeshStandardMaterial);
    const geometries: THREE.BufferGeometry[] = [];
    try {
      for (const object of boxes) {
        const geometry = box.clone().applyMatrix4(object.matrixWorld);
        geometries.push(geometry);
        const count = geometry.getAttribute('position').count;
        const colors = new Float32Array(count * 3);
        const color = object.material.color;
        for (let i = 0; i < count; i++) { colors[i * 3] = color.r; colors[i * 3 + 1] = color.g; colors[i * 3 + 2] = color.b; }
        geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));
      }
      const merged = mergeGeometries(geometries);
      if (!merged) throw new Error('Harbor geometry could not be prepared.');
      own(merged);
      mesh(merged, own(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .66, metalness: .05 })), 0, 0, 0);
      for (const object of boxes) scene.remove(object);
    } finally { for (const geometry of geometries) geometry.dispose(); }
  }

  function resize() {
    if (!renderer || !host.clientWidth || !host.clientHeight) return;
    camera.aspect = host.clientWidth / host.clientHeight;
    camera.fov = camera.aspect < 1 ? 60 : 47;
    camera.updateProjectionMatrix(); renderer.setSize(host.clientWidth, host.clientHeight, false);
    needsRender = true;
  }
  function changeMotion(event: MediaQueryListEvent) { reduced = event.matches; needsRender = true; }
  function visibility() { previous = 0; }
  function contextLost(event: Event) {
    event.preventDefault(); lost = true; cancelAnimationFrame(frame);
    options.fail('The graphics context was interrupted. Reload to rebuild the harbor.');
  }
  function animate(now: number) {
    if (disposed || lost) return;
    frame = requestAnimationFrame(animate);
    if (document.hidden) { previous = 0; return; }
    const dt = previous ? Math.min((now - previous) / 1000, .05) : 0; previous = now;
    options.advance(dt);
    const { game, alpha } = options.read();
    const playing = game.phase === 'playing';
    const still = game.phase === 'paused' || reduced && game.phase === 'ready' || (game.phase === 'won' || game.phase === 'lost') && eventAge > 1;
    if (still && serial === game.eventSerial && !needsRender) return;
    if (game.phase !== 'paused') { time += dt; eventAge += dt; }
    if (serial !== game.eventSerial) { serial = game.eventSerial; eventAge = 0; }
    const amount = playing ? alpha : 1;
    const x = THREE.MathUtils.lerp(game.previousX, game.x, amount);
    const z = THREE.MathUtils.lerp(game.previousZ, game.z, amount);
    rover.position.set(x, 0, z);
    if (game.phase !== 'paused') {
      const turn = Math.atan2(Math.sin(game.heading - rover.rotation.y), Math.cos(game.heading - rover.rotation.y));
      rover.rotation.y += turn * (reduced ? 1 : 1 - Math.exp(-dt * 18));
    }
    chassis.rotation.z = reduced ? 0 : Math.sin(time * 22) * .012 * Math.min(1, Math.hypot(game.vx, game.vz));
    rover.visible = reduced || game.invulnerable <= 0 || Math.floor(time * 10) % 2 === 0;
    roverShadow.position.set(x, .026, z);
    boostRing.visible = game.boost > 0;
    const aspect = camera.aspect;
    const distance = aspect < 1 ? 33 : aspect < 1.5 ? 25 : aspect > 2.35 ? 19 : 23;
    camera.position.set(x * .27, aspect < 1 ? 33 : distance * .88, (aspect < 1 ? 18 : distance) + z * .22);
    camera.lookAt(x * .27, 0, z * .22 - 1.1);
    for (const [i, core] of cores.entries()) {
      const location = game.cores[i]!;
      core.group.position.set(location.x, 0, location.z);
      core.group.visible = true;
      if (location.collected && core.collectedAt < 0) core.collectedAt = time;
      const transfer = location.collected ? (reduced ? 1 : Math.min(1, (time - core.collectedAt) / .36)) : 0;
      core.gem.visible = !location.collected || transfer < 1;
      core.gem.position.set((x-location.x)*transfer, 1.12 + Math.sin(transfer*Math.PI)*1.3 + (reduced || game.phase === 'paused' || location.collected ? 0 : Math.sin(time*2.5+i)*.13), (z-location.z)*transfer);
      core.gem.scale.setScalar(1-transfer*.65);
      core.gem.rotation.y = reduced ? .4 : time * .9;
      if (core.indicator) { core.indicator.visible = !location.collected; core.indicator.position.set(location.x, 2.3, location.z); }
      cargoGems[i]!.visible = i < game.count;
    }
    const renderTime = playing ? Math.max(0, game.time - stepSeconds + amount * stepSeconds) : game.time;
    const patrols = patrolPositions(renderTime, game.course);
    for (const [i, drone] of drones.entries()) {
      const position = patrols[i]!;
      drone.group.position.set(position.x, 0, position.z);
      drone.ground.position.set(position.x, .026, position.z);
      drone.rotors.rotation.y = reduced ? .4 : time * 17;
      drone.shield.scale.setScalar(reduced ? 1 : 1 + Math.sin(time * 4 + i) * .04);
    }
    dockRing.material = game.count >= game.course.quota ? yellow : cream;
    if (dockBeacon) dockBeacon.visible = game.phase !== 'ready';
    for (const [i, particle] of particles.entries()) {
      const celebrate = game.event === 'core' || game.event === 'won';
      particle.visible = !reduced && celebrate && eventAge < .8;
      const radius = eventAge * 2.5; const angle = i * 2.4;
      particle.position.set(x + Math.cos(angle) * radius, .8 + eventAge * 2 - eventAge ** 2 * 3, z + Math.sin(angle) * radius);
      particle.scale.setScalar(Math.max(0, 1 - eventAge)); particle.rotation.set(angle, eventAge * 3, angle);
    }
    for (let i = trail.length - 1; i >= 0; i--) {
      const position = trailPositions[i]!;
      position.lerp(i ? trailPositions[i - 1]! : new THREE.Vector3(x, .4, z), Math.min(1, dt * 18));
      trail[i]!.position.copy(position); trail[i]!.scale.setScalar((1 - i / 10) * .2);
      trail[i]!.visible = !reduced && game.boost > 0;
    }
    for (let i = 0; i < 45; i++) {
      const sign = i % 2 ? -1 : 1;
      transform.position.set(sign * (14 + (i % 7) * 3), -1.76, -30 + (i * 3.9 + (reduced ? 0 : time * .3)) % 65);
      transform.scale.set(1.4 + i % 3, .018, .08); transform.updateMatrix(); waves.setMatrixAt(i, transform.matrix);
    }
    waves.instanceMatrix.needsUpdate = true;
    renderer?.render(scene, camera);
    needsRender = false;
    host.dataset['renderFrame'] = String(++frameCount);
    host.dataset['rover'] = JSON.stringify({ x, z, heading: rover.rotation.y });
    if (playing && dt > 0 && sampleCount < 100) {
      sampleCount++; sampleTime += dt;
      if (sampleCount === 100 && sampleTime / sampleCount > .027 && renderer) {
        renderer.setPixelRatio(.85); resize(); host.dataset['quality'] = 'adaptive-0.85';
      }
    }
  }
  function dispose() {
    if (disposed) return;
    disposed = true; cancelAnimationFrame(frame); observer?.disconnect();
    media.removeEventListener('change', changeMotion); document.removeEventListener('visibilitychange', visibility);
    renderer?.domElement.removeEventListener('webglcontextlost', contextLost);
    for (const resource of resources) resource.dispose();
    for (const instance of instances) instance.dispose();
    renderer?.dispose(); renderer?.domElement.remove(); scene.clear();
  }
  try {
    batchStaticBoxes();
    renderer = new THREE.WebGLRenderer({ antialias: true });
    renderer.setPixelRatio(Math.min(devicePixelRatio || 1, 1.5));
    renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.1;
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.domElement.setAttribute('aria-hidden', 'true'); host.append(renderer.domElement);
    renderer.domElement.addEventListener('webglcontextlost', contextLost);
    observer = new ResizeObserver(resize); observer.observe(host);
    media.addEventListener('change', changeMotion); document.addEventListener('visibilitychange', visibility);
    resize(); frame = requestAnimationFrame(animate);
  } catch (error) { dispose(); throw error; }
  return { dispose };
}
