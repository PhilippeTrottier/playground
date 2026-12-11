import * as THREE from 'three';
import { depth, dockX, tileAt, width } from './core.ts';
import type { Direction, Game, Tile } from './core.ts';
import { sampleSequence } from './presentation.ts';
import type { Sequence, Sound } from './presentation.ts';

interface Options {
  host: HTMLElement;
  getGame: () => Game;
  onMove: (direction: Direction) => void;
  onError: () => void;
}
export interface MineScene {
  dispose: () => void;
  survey: (depth: number | null) => void;
  play: (value: Sequence, onCue: (sound: Sound) => void, complete: () => void) => void;
  cancel: () => void;
}

const colors: Record<Tile, number> = {
  air: 0x152a3c, soil: 0xb76d45, basalt: 0x445976, copper: 0xc27d4f,
  gold: 0xab7950, crystal: 0x586784, vent: 0x713c51, relic: 0x54446c,
};

export function createMineScene({ host, getGame, onMove, onError }: Options): MineScene {
  const geometries = new Set<THREE.BufferGeometry>();
  const materials = new Set<THREE.Material>();
  let renderer: THREE.WebGLRenderer | undefined;
  let observer: ResizeObserver | undefined;
  let disposed = false;
  let requestedDepth: number | null = null;
  let needsRender = true;
  let action: { value: Sequence; time: number; cue: number; impacted: boolean; onCue: (sound: Sound) => void; complete: () => void } | undefined;
  const geometry = <T extends THREE.BufferGeometry>(value: T) => { geometries.add(value); return value; };
  const material = (color: number, emissive = 0x000000) => {
    const value = new THREE.MeshStandardMaterial({ color, roughness: .68, metalness: .12, emissive, emissiveIntensity: .35 });
    materials.add(value);
    return value;
  };
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x0c1c30);
  scene.fog = new THREE.Fog(0x0c1c30, 35, 75);
  const camera = new THREE.OrthographicCamera(-8, 8, 6, -6, .1, 100);
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const cube = geometry(new THREE.BoxGeometry(1, 1, 1));
  const mesh = (shape: THREE.BufferGeometry, surface: THREE.Material, parent: THREE.Object3D = scene) => {
    const result = new THREE.Mesh(shape, surface);
    parent.add(result);
    return result;
  };
  const block = (x: number, y: number, z: number, sx: number, sy: number, sz: number, surface: THREE.Material, parent?: THREE.Object3D) => {
    const result = mesh(cube, surface, parent);
    result.position.set(x, y, z);
    result.scale.set(sx, sy, sz);
    return result;
  };
  let click: ((event: PointerEvent) => void) | undefined;
  let contextLost: ((event: Event) => void) | undefined;
  let visibility: (() => void) | undefined;
  const dispose = () => {
    if (disposed) return;
    disposed = true;
    observer?.disconnect();
    if (renderer) {
      renderer.setAnimationLoop(null);
      if (click) renderer.domElement.removeEventListener('pointerup', click);
      if (contextLost) renderer.domElement.removeEventListener('webglcontextlost', contextLost);
      renderer.dispose();
      renderer.domElement.remove();
    }
    if (visibility) document.removeEventListener('visibilitychange', visibility);
    scene.traverse((object) => { if (object instanceof THREE.InstancedMesh) object.dispose(); });
    geometries.forEach((value) => value.dispose());
    materials.forEach((value) => value.dispose());
    scene.clear();
  };
  try {
    renderer = new THREE.WebGLRenderer({ antialias: true, alpha: false, powerPreference: 'high-performance' });
    renderer.setPixelRatio(Math.min(devicePixelRatio, 1.5));
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1;
    renderer.domElement.setAttribute('aria-hidden', 'true');
    host.append(renderer.domElement);
    scene.add(new THREE.HemisphereLight(0xc6edff, 0x593a5e, 1.6));
    const key = new THREE.DirectionalLight(0xffd09d, 2.1);
    key.position.set(-8, 14, 18);
    scene.add(key);
    const fill = new THREE.DirectionalLight(0x68e7ff, .9);
    fill.position.set(8, -8, 5);
    scene.add(fill);

    const backing = material(0x162a40);
    block(0, -12, -1, 11.6, 25.6, 1.3, backing);
    const stripeColors = [0x9f694c, 0xa65a47, 0x855354, 0x4b536e, 0x4a4169];
    stripeColors.forEach((color, index) => {
      const side = material(color);
      for (const x of [-5.9, 5.9]) block(x, -2.2 - index * 5, -1.05, .45, 4.95, 3.4, side);
    });
    const frameMat = material(0x28536b);
    for (const x of [-6.25, 6.25]) block(x, -12, -.4, .12, 26, .2, frameMat);
    const pinMat = material(0x70939c);
    for (let y = 0; y <= depth; y += 2) {
      for (const x of [-6.25, 6.25]) block(x, -y, -.2, .32, .06, .08, pinMat);
    }
    const rounded = new THREE.Shape();
    const r = .08;
    rounded.moveTo(-.42, -.5);
    rounded.lineTo(.42, -.5);
    rounded.quadraticCurveTo(.5, -.5, .5, -.42);
    rounded.lineTo(.5, .42);
    rounded.quadraticCurveTo(.5, .5, .42, .5);
    rounded.lineTo(-.42, .5);
    rounded.quadraticCurveTo(-.5, .5, -.5, .42);
    rounded.lineTo(-.5, -.42);
    rounded.quadraticCurveTo(-.5, -.5, -.42, -.5);
    const rock = geometry(new THREE.ExtrudeGeometry(rounded, { depth: .8, bevelEnabled: true, bevelSize: r / 2, bevelThickness: .05, bevelSegments: 1, steps: 1, curveSegments: 2 }));
    const matrix = new THREE.Matrix4();
    const terrain = new Map<Tile, THREE.InstancedMesh>();
    for (const tile of Object.keys(colors) as Tile[]) {
      if (tile === 'air') continue;
      const value = new THREE.InstancedMesh(rock, material(colors[tile]), width * depth);
      value.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      value.frustumCulled = false;
      scene.add(value);
      terrain.set(tile, value);
    }
    const ores = new Map<Tile, THREE.InstancedMesh>();
    for (const [tile, color] of [['copper', 0xffa15f], ['gold', 0xffdc67], ['crystal', 0x53f5d8], ['vent', 0xff5e73]] as const) {
      const shape = geometry(tile === 'copper' ? new THREE.TetrahedronGeometry(.22) : new THREE.OctahedronGeometry(tile === 'crystal' ? .19 : .23));
      if (tile === 'crystal') shape.scale(.75, 1.7, .75);
      const value = new THREE.InstancedMesh(shape, material(color, color), width * depth * 3);
      value.frustumCulled = false;
      scene.add(value);
      ores.set(tile, value);
    }
    const relic = new THREE.Group();
    relic.position.set(0, -depth, 1);
    scene.add(relic);
    const sunMat = material(0xffd66b, 0xffa62e);
    mesh(geometry(new THREE.IcosahedronGeometry(.3, 1)), sunMat, relic);
    const halo = mesh(geometry(new THREE.TorusGeometry(.42, .045, 5, 16)), sunMat, relic);
    halo.rotation.x = .3;
    for (let i = 0; i < 8; i++) {
      const ray = block(Math.cos(i * Math.PI / 4) * .51, Math.sin(i * Math.PI / 4) * .51, 0, .12, .12, .08, sunMat, relic);
      ray.rotation.z = i * Math.PI / 4;
    }

    const padMat = material(0x459caa);
    block(0, .67, -.1, 11.7, .28, 3.9, padMat);
    const roofMat = material(0xf8ac57);
    const baseMat = material(0x285a75);
    block(-3.6, 1.2, -.6, 2.3, 1.05, 1.3, baseMat);
    block(-3.6, 1.78, -.6, 2.65, .18, 1.6, roofMat);
    block(-3.4, 1.3, .12, 1.1, .38, .08, material(0x8ef8df, 0x58e3d9));
    block(3.8, 1.2, -.8, 1, 1.15, .95, roofMat);
    block(3.8, 1.95, -.8, .24, .5, .25, baseMat);
    const antenna = block(-4.3, 2.05, -.6, .05, .5, .05, pinMat);
    const beacon = mesh(geometry(new THREE.SphereGeometry(.1, 8, 6)), material(0xff7487, 0xff4466));
    beacon.position.copy(antenna.position).y += .3;
    const cableMat = material(0x83e3d1);
    block(0, .66, .92, 1.25, .08, .5, cableMat);

    const rig = new THREE.Group();
    rig.position.set(0, 0, 1.1);
    scene.add(rig);
    const yellow = material(0xffbb51);
    const metal = material(0xb6d0d8);
    const dark = material(0x18394b);
    const body = mesh(geometry(new THREE.CapsuleGeometry(.29, .25, 3, 8)), yellow, rig);
    body.rotation.z = Math.PI / 2;
    const cabin = mesh(geometry(new THREE.SphereGeometry(.22, 12, 8)), material(0x6ef5dc, 0x1ba9a0), rig);
    cabin.position.set(0, .08, .29);
    cabin.scale.set(1, .8, .5);
    for (const x of [-.4, .4]) {
      block(x, -.04, -.03, .18, .42, .4, dark, rig);
      block(x, -.03, .2, .14, .22, .05, metal, rig);
    }
    const drill = mesh(geometry(new THREE.ConeGeometry(.22, .44, 8)), metal, rig);
    drill.position.y = -.42;
    drill.rotation.z = Math.PI;
    const thruster = mesh(geometry(new THREE.ConeGeometry(.12, .26, 6)), material(0x72e5f2, 0x27c4e6), rig);
    thruster.position.y = .41;
    const rigHalo = mesh(geometry(new THREE.TorusGeometry(.6, .018, 4, 24)), material(0x92ecdc, 0x2bcbae), rig);
    rigHalo.position.z = -.25;
    const dustMat = material(0xffd28c, 0x65361d);
    const transfer = Array.from({ length: 6 }, () => {
      const value = mesh(geometry(new THREE.OctahedronGeometry(.1)), sunMat);
      value.visible = false;
      return value;
    });
    const dust = Array.from({ length: 10 }, () => {
      const value = mesh(geometry(new THREE.TetrahedronGeometry(.06)), dustMat);
      value.visible = false;
      return value;
    });
    let serial = -1;
    let previousGame: Game | undefined;
    let burst = -2;
    const burstPosition = new THREE.Vector3();
    let elapsed = 0;
    let focus = -2.6;
    let last = 0;
    let qualityTime = 0;
    let qualityFrames = 0;
    const target = new THREE.Vector3();
    function updateTerrain(game: Game) {
      for (const [tile, instances] of terrain) {
        let count = 0;
        for (let y = 1; y <= depth; y++) for (let x = 0; x < width; x++) {
          if (tileAt(game, x, y) !== tile) continue;
          matrix.makeTranslation(x - dockX, -y, 0);
          instances.setMatrixAt(count++, matrix);
        }
        instances.count = count;
        instances.instanceMatrix.needsUpdate = true;
      }
      for (const [tile, instances] of ores) {
        let count = 0;
        for (let y = 1; y <= depth; y++) for (let x = 0; x < width; x++) {
          if (tileAt(game, x, y) !== tile) continue;
          for (let n = 0; n < 3; n++) {
            matrix.makeRotationZ(n * .9 + x);
            matrix.setPosition(x - dockX + (n - 1) * .23, -y + (n === 1 ? .14 : -.1), .96);
            instances.setMatrixAt(count++, matrix);
          }
        }
        instances.count = count;
        instances.instanceMatrix.needsUpdate = true;
      }
      relic.visible = tileAt(game, dockX, depth) === 'relic';
    }
    observer = new ResizeObserver(() => {
      if (!renderer || disposed) return;
      const w = Math.max(1, host.clientWidth);
      const h = Math.max(1, host.clientHeight);
      renderer.setSize(w, h, false);
      const aspect = w / h;
      const halfWidth = Math.max(7.4, 5.3 * aspect);
      camera.left = -halfWidth;
      camera.right = halfWidth;
      camera.top = halfWidth / aspect;
      camera.bottom = -halfWidth / aspect;
      camera.updateProjectionMatrix();
      needsRender = true;
    });
    observer.observe(host);
    const raycaster = new THREE.Raycaster();
    const plane = new THREE.Plane(new THREE.Vector3(0, 0, 1), -.9);
    const point = new THREE.Vector3();
    click = (event: PointerEvent) => {
      if (!renderer) return;
      const rect = renderer.domElement.getBoundingClientRect();
      raycaster.setFromCamera(new THREE.Vector2((event.clientX - rect.left) / rect.width * 2 - 1, -(event.clientY - rect.top) / rect.height * 2 + 1), camera);
      if (!raycaster.ray.intersectPlane(plane, point)) return;
      const game = getGame();
      const dx = Math.round(point.x + dockX) - game.x;
      const dy = Math.round(-point.y) - game.y;
      if (Math.abs(dx) + Math.abs(dy) === 1) onMove(dx === -1 ? 'left' : dx === 1 ? 'right' : dy === -1 ? 'up' : 'down');
    };
    renderer.domElement.addEventListener('pointerup', click);
    contextLost = (event) => { event.preventDefault(); renderer?.setAnimationLoop(null); onError(); };
    renderer.domElement.addEventListener('webglcontextlost', contextLost);
    let wasStill = false;
    function frame(now: number) {
      if (!renderer || disposed || document.hidden) return;
      const rawDelta = Math.max(0, (now - (last || now)) / 1000);
      const dt = Math.min(.05, rawDelta);
      last = now;
      const game = getGame();
      const still = reduced.matches || game.paused;
      // Lower the drawing buffer, never animation frequency, when a sustained load misses refresh.
      // Do not count long interruptions or context warm-up as scene performance.
      if (!still && rawDelta > 0 && rawDelta < .15) { qualityTime += rawDelta; qualityFrames++; }
      if (qualityTime >= 2 && qualityFrames > 25) {
        if (qualityTime / qualityFrames > .024 && renderer.getPixelRatio() > .76) {
          renderer.setPixelRatio(Math.max(.75, renderer.getPixelRatio() * .8));
          renderer.setSize(Math.max(1, host.clientWidth), Math.max(1, host.clientHeight), false);
        }
        qualityTime = 0;
        qualityFrames = 0;
      }
      if (!game.paused) elapsed += dt;
      if (serial !== game.serial || previousGame !== game) {
        needsRender = true;
        serial = game.serial;
        previousGame = game;
        updateTerrain(action?.impacted ? action.value.after : game);
      }
      if (still && wasStill && !needsRender && (!action || game.paused)) return;
      wasStill = still;
      let shipX = game.x;
      let shipY = game.y;
      const current = action;
      if (current) {
        if (!game.paused) current.time += dt;
        const sample = sampleSequence(current.value, current.time);
        shipX = sample.x; shipY = sample.y;
        if (sample.moving) rig.rotation.z = Math.atan2(-sample.dy, sample.dx) + Math.PI / 2;
        while (!game.paused && current.cue < current.value.cues.length && current.value.cues[current.cue]!.time <= current.time) {
          current.onCue(current.value.cues[current.cue++]!.sound);
        }
        if (!current.impacted && current.value.impactAt >= 0 && current.time >= current.value.impactAt) {
          current.impacted = true;
          updateTerrain(current.value.after);
          burst = elapsed;
          const impact = current.value.points[1]!;
          burstPosition.set(impact.x - dockX, -impact.y, 1.1);
        }
        if (current.value.after.event === 'cool' && current.time < .06) {
          burst = elapsed; burstPosition.copy(rig.position);
        }
        transfer.forEach((particle, i) => {
          const age = current.value.depositAt < 0 ? -1 : (current.time - current.value.depositAt - i * .035) / .4;
          particle.visible = age >= 0 && age <= 1;
          if (particle.visible) {
            particle.position.set(-3.6 * age, .2 + Math.sin(age * Math.PI) * 1.5 + age, 1.6);
            particle.rotation.z = age * 5;
          }
        });
        host.dataset['motion'] = JSON.stringify({ x: shipX, y: shipY, time: current.time, duration: current.value.duration, transfer: transfer.some((particle) => particle.visible) });
        if (sample.done) { action = undefined; current.complete(); needsRender = true; }
      } else {
        transfer.forEach((particle) => { particle.visible = false; });
        host.dataset['motion'] = JSON.stringify({ x: shipX, y: shipY, time: 0, duration: 0, transfer: false });
      }
      target.set(shipX - dockX, -shipY, 1.3);
      rig.position.copy(target);
      const destination = -Math.max(2.6, Math.min(20, requestedDepth ?? shipY));
      if (!game.paused) focus += (destination - focus) * (still ? 1 : 1 - Math.exp(-dt * 5));
      camera.position.set(8, focus + 5.5, 28);
      camera.lookAt(0, focus, 0);
      const animate = !still && game.phase !== 'lost';
      if (!game.paused) {
        drill.rotation.y = animate ? elapsed * 13 : 0;
        thruster.scale.y = animate && current ? 1.6 + Math.sin(elapsed * 24) * .25 : .65;
        rigHalo.rotation.z = animate ? elapsed * .3 : 0;
        halo.rotation.y = animate ? elapsed * .8 : 0;
        beacon.scale.setScalar(animate ? .9 + Math.sin(elapsed * 3) * .15 : 1);
      }
      rigHalo.material = current?.value.tow ? roofMat : cableMat;
      const age = elapsed - burst;
      dust.forEach((particle, i) => {
        particle.visible = !reduced.matches && age >= 0 && age < .45;
        if (!particle.visible) return;
        const angle = i * Math.PI * 2 / dust.length;
        particle.position.copy(burstPosition).add(new THREE.Vector3(Math.cos(angle) * age * 2, Math.sin(angle) * age * 2 - age * age, .3));
        particle.scale.setScalar(1 - age / .45);
        particle.rotation.z = age * 4 + i;
      });
      renderer.render(scene, camera);
      needsRender = false;
    }
    visibility = () => { last = 0; };
    document.addEventListener('visibilitychange', visibility);
    renderer.setAnimationLoop(frame);
    return {
      dispose,
      survey: (value) => { requestedDepth = value; needsRender = true; },
      play: (value, onCue, complete) => { action = { value, time: 0, cue: 0, impacted: false, onCue, complete }; requestedDepth = null; needsRender = true; },
      cancel: () => { action = undefined; previousGame = undefined; rig.rotation.z = 0; burst = -2; transfer.forEach((particle) => { particle.visible = false; }); needsRender = true; },
    };
  } catch (error) {
    dispose();
    throw error;
  }
}
