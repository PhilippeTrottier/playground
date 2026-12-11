import * as THREE from 'three';
import { enemies, intent } from './core.ts';
import type { EnemyKind, Game } from './core.ts';
import { actionPose } from './motion.ts';

export interface DungeonScene {
  update(game: Game): void;
  motion(enabled: boolean): void;
  dispose(): void;
}

export function createDungeonScene(host: HTMLDivElement, fail: (message: string) => void): DungeonScene {
  const scene = new THREE.Scene();
  scene.background = new THREE.Color('#223e43');
  scene.fog = new THREE.Fog('#223e43', 17, 35);
  const camera = new THREE.PerspectiveCamera(34, 1, .1, 60);
  camera.position.set(8.1, 8.8, 11.7);
  camera.lookAt(0, .65, -.1);
  const resources = new Set<THREE.BufferGeometry | THREE.Material>();
  let renderer: THREE.WebGLRenderer | undefined;
  let observer: ResizeObserver | undefined;
  let frame = 0;
  let drawCount = 0;
  let previous = 0;
  let time = 0;
  let effect = 10;
  let enabled = !matchMedia('(prefers-reduced-motion: reduce)').matches;
  let dirty = true;
  let disposed = false;
  let lost = false;
  let state: Game | null = null;
  let enemyKind: EnemyKind | null = null;
  let enemy: THREE.Group | null = null;
  let event = '';
  let retaliation = false;
  let entrance = false;
  let sampleFrames = 0;
  let sampleSeconds = 0;
  const hero = new THREE.Group();
  const foe = new THREE.Group();
  const motes: THREE.Mesh[] = [];
  const flames: THREE.Mesh[] = [];
  const lanternLights: THREE.PointLight[] = [];
  function own<T extends THREE.BufferGeometry | THREE.Material>(resource: T): T { resources.add(resource); return resource; }
  function material(color: string, metalness = 0, emissive = '#000000') {
    return own(new THREE.MeshStandardMaterial({ color, roughness: .75, metalness, emissive, emissiveIntensity: .5 }));
  }
  const stone = material('#607575');
  const dark = material('#304c50');
  const cream = material('#f3e3b3');
  const gold = material('#e9b359', .4);
  const ink = material('#173b3d');
  const moss = material('#639d78');
  const pink = material('#dc729b');
  const purple = material('#9577c1');
  const teal = material('#67bfba');
  const sphere = own(new THREE.SphereGeometry(1, 16, 12));
  const cube = own(new THREE.BoxGeometry(1, 1, 1));
  const cylinder = own(new THREE.CylinderGeometry(1, 1, 1, 12));
  const cone = own(new THREE.ConeGeometry(1, 1, 12));
  const gem = own(new THREE.OctahedronGeometry(.18));
  const enemyMaterials = {
    sprout: material(enemies.sprout.color), moth: material(enemies.moth.color),
    sentinel: material(enemies.sentinel.color), warden: material(enemies.warden.color),
  };
  function mesh(geometry: THREE.BufferGeometry, mat: THREE.Material, x: number, y: number, z: number, sx = 1, sy = sx, sz = sx, parent: THREE.Object3D = scene) {
    const object = new THREE.Mesh(geometry, mat);
    object.position.set(x, y, z);
    object.scale.set(sx, sy, sz);
    object.castShadow = true;
    object.receiveShadow = true;
    parent.add(object);
    return object;
  }
  scene.add(new THREE.HemisphereLight('#d5f7de', '#274451', 2.2));
  const sun = new THREE.DirectionalLight('#fff0cf', 3.4);
  sun.position.set(-3, 9, 6);
  sun.castShadow = true;
  sun.shadow.mapSize.set(1024, 1024);
  Object.assign(sun.shadow.camera, { left: -6, right: 6, top: 5, bottom: -5, near: 1, far: 20 });
  sun.shadow.normalBias = .035;
  scene.add(sun);
  const rim = new THREE.DirectionalLight('#8aaee6', 2);
  rim.position.set(1, 5, -5);
  scene.add(rim);
  const ground = mesh(cylinder, dark, 0, -.68, 0, 5.2, .12, 4);
  ground.castShadow = false;
  mesh(cube, dark, 0, -.3, 0, 8.7, .48, 5.8);
  mesh(cube, gold, 0, -.05, 0, 8.35, .06, 5.45);
  const tiles = new THREE.InstancedMesh(cube, stone, 40);
  const matrix = new THREE.Matrix4();
  const tileColor = new THREE.Color();
  for (let z = 0; z < 5; z++) for (let x = 0; x < 8; x++) {
    matrix.compose(new THREE.Vector3(x - 3.5, .035, z - 2), new THREE.Quaternion(), new THREE.Vector3(.97, .14, .97));
    tiles.setMatrixAt(z * 8 + x, matrix);
    tiles.setColorAt(z * 8 + x, tileColor.set((x + z) % 3 ? '#788b80' : '#6a817b'));
  }
  tiles.receiveShadow = true;
  scene.add(tiles);
  for (const x of [-3.8, -2.3, 2.3, 3.8]) {
    mesh(cube, dark, x, .78, -2.5, 1.36, 1.5, .38);
    mesh(cube, stone, x, 1.58, -2.5, 1.42, .14, .5);
    mesh(cube, moss, x, 1.68, -2.45, .9, .07, .35);
  }
  for (const x of [-1.07, 1.07]) {
    mesh(cube, stone, x, .85, -2.5, .43, 1.65, .7);
    mesh(cube, gold, x, 1.53, -2.5, .5, .13, .76);
  }
  mesh(own(new THREE.TorusGeometry(1.07, .22, 8, 24, Math.PI)), stone, 0, 1.5, -2.5);
  const portalMaterial = material('#edb65d', .2, '#cc8d25');
  const portal = mesh(own(new THREE.TorusGeometry(.75, .045, 6, 40)), portalMaterial, 0, 1.22, -2.55, 1, 1.38, 1);
  mesh(cube, dark, 0, 1.05, -2.72, 1.6, 2.1, .1);
  for (const x of [-3.35, 3.35]) {
    mesh(cylinder, gold, x, 1.65, -2.17, .18, .55, .18);
    mesh(cone, gold, x, 2, -2.17, .3, .25, .3);
    const flame = mesh(sphere, material('#ffe5a0', 0, '#ffb32d'), x, 1.7, -2.1, .12, .21, .12);
    flames.push(flame);
    const light = new THREE.PointLight('#ffb56c', 5, 5, 2);
    light.position.set(x, 1.9, -1.9);
    scene.add(light);
    lanternLights.push(light);
  }
  for (const [x, z, scale] of [[-3.6, 1.7, .65], [3.5, 1.7, .8], [-2.9, -1.7, .5], [2.9, -1.8, .45]]) {
    const mushroom = new THREE.Group();
    mushroom.position.set(x!, .12, z);
    mushroom.scale.setScalar(scale!);
    mesh(cylinder, cream, 0, .3, 0, .08, .6, .08, mushroom);
    mesh(sphere, pink, 0, .62, 0, .38, .18, .38, mushroom);
    mesh(sphere, cream, -.1, .76, .06, .06, .025, .05, mushroom);
    scene.add(mushroom);
  }
  for (let i = 0; i < 7; i++) {
    const leaf = mesh(sphere, moss, -3.6 + i * 1.15, .15, 2.43, .35, .08, .18);
    leaf.rotation.y = i;
  }
  hero.position.set(-1.6, .12, .45);
  scene.add(hero);
  mesh(cube, ink, -.17, .19, 0, .22, .36, .32, hero);
  mesh(cube, ink, .17, .19, 0, .22, .36, .32, hero);
  mesh(cylinder, teal, 0, .68, 0, .36, .65, .3, hero);
  mesh(cube, material('#a56e4f'), -.18, .79, -.34, .55, .65, .25, hero);
  mesh(cube, gold, -.18, .8, -.49, .12, .14, .04, hero);
  mesh(sphere, cream, 0, 1.22, 0, .3, .31, .28, hero);
  mesh(cone, teal, -.06, 1.55, -.03, .39, .52, .35, hero).rotation.z = .23;
  mesh(cube, purple, 0, .98, .18, .57, .13, .2, hero);
  mesh(cube, ink, .09, 1.23, .257, .16, .06, .035, hero);
  const sword = new THREE.Group();
  sword.position.set(.38, .78, .3);
  mesh(cube, cream, 0, .34, 0, .11, .7, .07, sword);
  mesh(cube, gold, 0, -.04, 0, .35, .09, .12, sword);
  mesh(cylinder, ink, 0, -.17, 0, .045, .2, .045, sword);
  hero.add(sword);
  const heroShield = mesh(sphere, gold, -.39, .73, .23, .12, .35, .3, hero);
  const jar = mesh(sphere, gold, 0, 1, 0, .14, .18, .14);
  jar.visible = false;
  const impact = new THREE.Group();
  scene.add(impact);
  for (let i = 0; i < 7; i++) mesh(gem, i % 2 ? cream : gold, 0, 0, 0, .3, .3, .3, impact);
  const healing = mesh(own(new THREE.TorusGeometry(.55, .035, 5, 24)), material('#c8f2a0', 0, '#82cc78'), -1.6, .4, .45);
  healing.rotation.x = Math.PI / 2;
  healing.visible = false;
  foe.position.set(1.55, .12, -.1);
  scene.add(foe);
  for (let i = 0; i < 15; i++) {
    const mote = mesh(sphere, material(i % 3 ? '#f4cc79' : '#b8ebbd', 0, '#97b176'), 0, 0, 0, .022);
    mote.castShadow = false;
    motes.push(mote);
  }
  function makeEnemy(kind: EnemyKind) {
    if (enemy) foe.remove(enemy);
    enemy = new THREE.Group();
    const tint = enemyMaterials[kind];
    const body = mesh(sphere, tint, 0, .64, 0, .54, .57, .45, enemy);
    if (kind === 'moth') {
      body.scale.set(.23, .49, .25);
      for (const sign of [-1, 1]) {
        mesh(sphere, purple, sign * .46, .93, -.1, .43, .6, .1, enemy).rotation.z = sign * -.48;
        mesh(sphere, pink, sign * .38, .55, -.05, .28, .32, .12, enemy);
        mesh(sphere, gold, sign * .5, 1.02, .025, .12, .17, .025, enemy);
        mesh(cone, gold, sign * .12, 1.38, 0, .035, .4, .035, enemy).rotation.z = sign * -.6;
      }
    } else if (kind === 'sentinel' || kind === 'warden') {
      body.geometry = cube;
      body.scale.set(kind === 'warden' ? 1.05 : .9, 1.05, .8);
      body.position.y = .82;
      for (const sign of [-1, 1]) {
        mesh(cube, dark, sign * .27, .2, 0, .33, .4, .4, enemy);
        mesh(sphere, tint, sign * .67, .82, .05, .24, .34, .27, enemy);
        mesh(cone, moss, sign * .3, 1.5, -.04, .2, .44, .2, enemy).rotation.z = sign * -.4;
      }
      mesh(sphere, moss, -.12, 1.38, 0, .55, .12, .4, enemy);
      if (kind === 'warden') {
        for (let i = -1; i <= 1; i++) mesh(cone, gold, i * .28, 1.74, 0, .13, .54 + (i ? 0 : .18), .13, enemy);
        mesh(gem, gold, 0, .78, .43, 1, 1, 1, enemy);
        enemy.scale.setScalar(1.15);
      }
    } else {
      for (const sign of [-1, 1]) {
        mesh(cone, moss, sign * .3, 1.28, 0, .19, .65, .13, enemy).rotation.z = sign * -.6;
        mesh(sphere, dark, sign * .24, .19, .08, .2, .16, .24, enemy);
        mesh(sphere, tint, sign * .55, .66, .05, .15, .22, .18, enemy);
      }
      mesh(cone, gold, 0, 1.27, 0, .12, .3, .1, enemy);
    }
    for (const sign of [-1, 1]) {
      mesh(sphere, ink, sign * .16, kind === 'moth' ? .99 : 1, .43, .055, .08, .03, enemy);
      mesh(sphere, cream, sign * .16 + .015, kind === 'moth' ? 1.01 : 1.02, .456, .018, .025, .01, enemy);
    }
    foe.add(enemy);
    enemyKind = kind;
  }
  makeEnemy('sprout');

  function resize() {
    if (!renderer || disposed) return;
    const { width, height } = host.getBoundingClientRect();
    if (!width || !height) return;
    renderer.setSize(width, height, false);
    camera.aspect = width / height;
    // The complete stage stays framed in both wide and compact room windows.
    const viewHeight = Math.max(6.3, 10.8 / camera.aspect);
    const distance = camera.position.distanceTo(new THREE.Vector3(0, .65, -.1));
    camera.fov = THREE.MathUtils.radToDeg(2 * Math.atan(viewHeight / (2 * distance)));
    camera.updateProjectionMatrix();
    dirty = true;
  }
  function contextLost(event: Event) {
    event.preventDefault();
    lost = true;
    fail('The graphics connection was lost. The controls and your run still work. Reload to restore the room.');
  }
  function dispose() {
    if (disposed) return;
    disposed = true;
    cancelAnimationFrame(frame);
    observer?.disconnect();
    document.removeEventListener('visibilitychange', visibility);
    renderer?.domElement.removeEventListener('webglcontextlost', contextLost);
    resources.forEach((resource) => resource.dispose());
    sun.shadow.map?.dispose();
    renderer?.dispose();
    renderer?.domElement.remove();
  }
  function visibility() { previous = 0; dirty = true; }
  function animate(now: number) {
    if (disposed) return;
    frame = requestAnimationFrame(animate);
    const dt = previous ? Math.min((now - previous) / 1000, .05) : 0;
    previous = now;
    if (document.hidden || lost || !renderer || (!enabled && !dirty)) return;
    if (enabled) { time += dt; effect += dt; }
    if (enabled && dt && sampleFrames < 60) {
      sampleFrames++;
      sampleSeconds += dt;
      if (sampleFrames === 60 && sampleSeconds / sampleFrames > .025) {
        renderer.setPixelRatio(Math.min(devicePixelRatio, 1) * .75);
        sun.shadow.mapSize.set(512, 512);
        sun.shadow.map?.dispose();
        sun.shadow.map = null;
        host.dataset['quality'] = 'economy';
        resize();
      }
    }
    const pose = actionPose(enabled ? effect : 1, event, retaliation, state?.enemy?.health === 0);
    const idle = enabled ? Math.sin(time * 2.4) : 0;
    const arriving = entrance && enabled ? Math.max(0, 1 - effect / .45) : 0;
    const heroFall = state?.phase === 'lost' ? enabled ? Math.max(0, Math.min(1, (effect - .43) / .2)) : 1 : 0;
    hero.position.set(-1.6 + pose.strike * 1.8 - pose.reply * (state?.hurt ? .14 : 0), .12 + Math.max(0, idle) * .025 - heroFall * .1, .45);
    hero.rotation.z = -heroFall * .7 - pose.guard * .14 - pose.reply * .06;
    sword.rotation.z = -.25 - pose.strike * 1.65;
    heroShield.scale.y = .35 + pose.guard * .12;
    foe.position.set(1.55 - pose.reply * 1.85 - arriving * 1.55 + pose.impact * .18, .12 - pose.fall * .75 + (enabled && enemyKind === 'moth' ? Math.sin(time * 3) * .09 : 0), -.1 - arriving * 2.25);
    foe.rotation.z = -pose.fall * 1.3 + pose.reply * .12;
    foe.scale.setScalar(1 - pose.fall * .25);
    foe.visible = state?.phase !== 'camp' && pose.fall < 1;
    jar.visible = pose.jar !== null;
    if (pose.jar !== null) { jar.position.set(-1.2 + pose.jar * 2.75, 1.1 + Math.sin(pose.jar * Math.PI) * 1.3, .25 - pose.jar * .35); jar.rotation.z = pose.jar * -7; }
    impact.visible = pose.impact > 0;
    impact.position.set(1.1, .95, 0);
    impact.children.forEach((spark, i) => { const spread = (1 - pose.impact) * .8; spark.position.set(Math.cos(i * 2.4) * spread, Math.sin(i * 2.4) * spread, Math.sin(i * 1.7) * spread); spark.scale.setScalar(pose.impact * .4); });
    healing.visible = pose.heal > 0;
    healing.position.y = .3 + pose.heal * 1.2;
    healing.scale.setScalar(.7 + pose.heal * .6);
    portal.rotation.z = enabled ? Math.sin(time * .6) * .03 : 0;
    portalMaterial.emissiveIntensity = state?.phase === 'loot' || state?.phase === 'won' || state?.phase === 'camp' ? 1.5 : .5;
    flames.forEach((flame, i) => {
      const flicker = enabled ? Math.sin(time * 7 + i) * .08 : 0;
      flame.scale.y = .21 + flicker;
      lanternLights[i]!.intensity = 5 + flicker * 10;
    });
    motes.forEach((mote, i) => {
      mote.position.set(Math.sin(time * .2 + i * 2.4) * 3.5, .6 + (i * .17 + time * .12) % 2, Math.cos(i * 1.7 + time * .2) * 2);
      mote.visible = enabled;
    });
    renderer.render(scene, camera);
    host.dataset['renderFrame'] = String(++drawCount);
    host.dataset['pose'] = hero.position.x.toFixed(3);
    host.dataset['foePose'] = foe.position.x.toFixed(3);
    host.dataset['jarPose'] = jar.visible ? jar.position.x.toFixed(3) : 'none';
    dirty = false;
  }
  try {
    renderer = new THREE.WebGLRenderer({ antialias: true, alpha: false, powerPreference: 'high-performance' });
    renderer.setPixelRatio(Math.min(devicePixelRatio, 1.5));
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.2;
    renderer.domElement.setAttribute('aria-hidden', 'true');
    host.append(renderer.domElement);
    renderer.domElement.addEventListener('webglcontextlost', contextLost);
    observer = new ResizeObserver(resize);
    observer.observe(host);
    document.addEventListener('visibilitychange', visibility);
    resize();
    frame = requestAnimationFrame(animate);
  } catch {
    dispose();
    fail('This room needs WebGL 2 graphics. You can still play the complete dungeon using the controls below.');
  }
  return {
    update(game) {
      if (disposed) return;
      if (game.phase === 'ready' && enemyKind !== 'sprout') makeEnemy('sprout');
      if (game.enemy && enemyKind !== game.enemy.kind) makeEnemy(game.enemy.kind);
      // Rearranging costs no turn and must not replay the last hit or fallen foe.
      if (!state || state.serial !== game.serial && game.event !== 'pack') {
        effect = 0;
        retaliation = state?.phase === 'combat' && game.turns > state.turns && intent(state).damage > 0;
        entrance = game.event === 'enter';
        event = game.event;
        if ((game.event === 'victory' || game.event === 'loss') && state?.phase === 'combat') {
          if (state.pack.filter((item) => item.kind === 'bomb').length > game.pack.filter((item) => item.kind === 'bomb').length) event = 'bomb';
          else if (state.pack.filter((item) => item.kind === 'tonic').length > game.pack.filter((item) => item.kind === 'tonic').length) event = 'heal';
          else event = game.dealt ? 'strike' : 'guard';
        }
      }
      state = game;
      dirty = true;
    },
    motion(value) { enabled = value; dirty = true; previous = 0; },
    dispose,
  };
}
