import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { advanceTime, generateWorld } from './core.ts';
import type { Settings, World } from './core.ts';

const palettes = {
  spring: { grass: '#8aba79', leaves: ['#f5a9ba', '#e887a7', '#a0c56c'], sea: '#59bfbb', sand: '#efd3a0' },
  summer: { grass: '#76ac58', leaves: ['#4c915e', '#71b66b', '#b2ce65'], sea: '#36b9bf', sand: '#f2d69c' },
  autumn: { grass: '#b3a35a', leaves: ['#e78944', '#d4574d', '#edb957'], sea: '#68afb5', sand: '#edcc99' },
  winter: { grass: '#e2ece4', leaves: ['#b8d9d2', '#d6e8e2', '#8ab4ac'], sea: '#7aafbf', sand: '#d5dcd2' },
};

export interface IslandScene {
  update(settings: Settings): void;
  play(playing: boolean): void;
  turn(direction: number): void;
  zoom(direction: number): void;
  home(): void;
  postcard(name: string, seed: number): Promise<Blob>;
  dispose(): void;
}

/** All GPU resources and DOM listeners belong to this instance, including failed setup. */
export function createIslandScene(host: HTMLDivElement, onFailure: (message: string) => void): IslandScene {
  const scene = new THREE.Scene();
  const camera = new THREE.OrthographicCamera(-20, 20, 15, -15, .1, 150);
  let renderer: THREE.WebGLRenderer | undefined;
  let controls: OrbitControls | undefined;
  let observer: ResizeObserver | undefined;
  let frame = 0;
  let disposed = false;
  let lost = false;
  let playing = true;
  let time = 0;
  let previous = 0;
  let qualityFrames = 0;
  let qualityDuration = 0;
  let settings: Settings | undefined;
  let island = new THREE.Group();
  let foliage: THREE.InstancedMesh | undefined;
  let world: World | undefined;
  let water: THREE.Mesh<THREE.PlaneGeometry, THREE.MeshPhongMaterial> | undefined;
  let boat = new THREE.Group();
  let clouds = new THREE.Group();
  let birds = new THREE.Group();
  const dummy = new THREE.Object3D();
  const color = new THREE.Color();
  const cube = new THREE.BoxGeometry(1, 1, 1);
  const material = new THREE.MeshLambertMaterial({ flatShading: true });
  const glowMaterial = new THREE.MeshLambertMaterial({ emissive: '#ffb858', emissiveIntensity: .5 });
  const resources = new Set<THREE.BufferGeometry | THREE.Material>([cube, material, glowMaterial]);
  const boxes = new Map<THREE.Object3D, { x: number; y: number; z: number; sx: number; sy: number; sz: number; hex: string; glow: boolean }[]>();
  const sky = new THREE.Color('#e2e7eb');
  const ambient = new THREE.HemisphereLight('#fff6db', '#8b92ad', 2.3);
  const sun = new THREE.DirectionalLight('#fff3d0', 3);
  sun.position.set(-12, 24, 12);
  sun.castShadow = true;
  sun.shadow.mapSize.set(1024, 1024);
  Object.assign(sun.shadow.camera, { left: -22, right: 22, top: 22, bottom: -22, near: 1, far: 65 });
  sun.shadow.normalBias = .08;
  scene.add(ambient, sun);
  scene.background = sky;

  function disposeGroup(group: THREE.Group) {
    group.traverse((object) => {
      if (object instanceof THREE.InstancedMesh) object.dispose();
      if (object instanceof THREE.Mesh || object instanceof THREE.LineSegments) {
        const geometry = object.geometry as THREE.BufferGeometry;
        if (!resources.has(geometry)) geometry.dispose();
        const objectMaterials = object.material as THREE.Material | THREE.Material[];
        const materials = Array.isArray(objectMaterials) ? objectMaterials : [objectMaterials];
        for (const item of materials) if (!resources.has(item)) item.dispose();
      }
    });
    group.clear();
  }

  function box(parent: THREE.Object3D, x: number, y: number, z: number, sx: number, sy: number, sz: number, hex: string, glow = false) {
    const entries = boxes.get(parent) ?? [];
    entries.push({ x, y, z, sx, sy, sz, hex, glow });
    boxes.set(parent, entries);
  }

  function setInstance(mesh: THREE.InstancedMesh, index: number, x: number, y: number, z: number, sx: number, sy: number, sz: number, hex?: string) {
    dummy.position.set(x, y, z);
    dummy.scale.set(sx, sy, sz);
    dummy.rotation.set(0, 0, 0);
    dummy.updateMatrix();
    mesh.setMatrixAt(index, dummy.matrix);
    if (hex) mesh.setColorAt(index, color.set(hex));
  }

  function roof(parent: THREE.Object3D, x: number, y: number, z: number, hex: string) {
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.Float32BufferAttribute([
      -1, 0, -.95, 1, 0, -.95, 0, .9, -.95,
      -1, 0, .95, 0, .9, .95, 1, 0, .95,
      -1, 0, -.95, 0, .9, -.95, 0, .9, .95, -1, 0, .95,
      0, .9, -.95, 1, 0, -.95, 1, 0, .95, 0, .9, .95,
    ], 3));
    geometry.setIndex([0, 1, 2, 3, 4, 5, 6, 7, 8, 6, 8, 9, 10, 11, 12, 10, 12, 13]);
    geometry.computeVertexNormals();
    const mesh = new THREE.Mesh(geometry, new THREE.MeshLambertMaterial({ color: hex, side: THREE.DoubleSide, flatShading: true }));
    mesh.position.set(x, y, z);
    mesh.castShadow = true;
    parent.add(mesh);
  }

  function build(next: Settings) {
    scene.remove(island);
    disposeGroup(island);
    boxes.clear();
    island = new THREE.Group();
    scene.add(island);
    world = generateWorld(next);
    const palette = palettes[next.season];
    const count = world.cells.reduce((total, cell) => total + cell.height, 0);
    const terrain = new THREE.InstancedMesh(cube, material, count);
    let index = 0;
    for (const cell of world.cells) {
      for (let layer = 0; layer < cell.height; layer++) {
        const top = layer === cell.height - 1;
        const hex = top ? (cell.sand ? palette.sand : palette.grass) : layer < 2 ? '#ba8f77' : '#ceac8d';
        setInstance(terrain, index++, cell.x, layer + .65, cell.z, .995, 1, .995, hex);
      }
    }
    terrain.castShadow = true;
    terrain.receiveShadow = true;
    island.add(terrain);

    box(island, 0, -.8, 0, 31, 1.6, 29, '#428e9b');
    box(island, 0, -1.65, 0, 31.25, .16, 29.25, '#315b6c');
    water = new THREE.Mesh(new THREE.PlaneGeometry(31, 29, 32, 32), new THREE.MeshPhongMaterial({ color: palette.sea, shininess: 35, specular: '#537e80', flatShading: true }));
    water.rotation.x = -Math.PI / 2;
    water.position.y = .08;
    water.receiveShadow = true;
    island.add(water);

    foliage = new THREE.InstancedMesh(cube, material, Math.max(1, world.trees.length * 4));
    foliage.count = world.trees.length * 4;
    foliage.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    foliage.castShadow = true;
    foliage.receiveShadow = true;
    island.add(foliage);
    world.trees.forEach((tree, i) => {
      setInstance(foliage!, i * 4, tree.x, tree.y + .8, tree.z, .2, 1.3, .2, '#8b705c');
      for (let part = 1; part <= 3; part++) {
        const leaf = palette.leaves[(tree.variant + part) % 3]!;
        setInstance(foliage!, i * 4 + part, tree.x + (part === 2 ? -.3 : part === 3 ? .3 : 0), tree.y + 1.15 + part * .24, tree.z + (part === 2 ? .15 : -.08), tree.size * (part === 1 ? 1.1 : .85), tree.size * .8, tree.size, leaf);
      }
    });

    const walls = ['#fff1cc', '#efb88e', '#a9d4ca'];
    const roofs = ['#de6d64', '#427b8e', '#d8944e'];
    for (const house of world.houses) {
      const y = house.y + .15;
      box(island, house.x, y + .65, house.z, 1.65, 1.3, 1.6, walls[house.color]!);
      roof(island, house.x, y + 1.3, house.z, roofs[house.color]!);
      box(island, house.x + .48, y + 1.9, house.z - .3, .3, .7, .35, '#74656b');
      box(island, house.x - .32, y + .75, house.z + .812, .44, .48, .035, '#ffe5a0', true);
      box(island, house.x + .45, y + .4, house.z + .815, .38, .8, .04, '#4c6972');
      box(island, house.x - .32, y + .75, house.z + .84, .05, .48, .02, '#6d7270');
    }

    const tower = world.lighthouse;
    const baseY = tower.y + .15;
    box(island, tower.x, baseY + .15, tower.z, 1.8, .3, 1.8, '#f3e4cf');
    for (let stripe = 0; stripe < 5; stripe++) box(island, tower.x, baseY + .65 + stripe * .52, tower.z, 1.1 - stripe * .06, .52, 1.1 - stripe * .06, stripe % 2 ? '#dd746c' : '#ffefd5');
    box(island, tower.x, baseY + 3.02, tower.z, 1.2, .16, 1.2, '#375c6e');
    box(island, tower.x, baseY + 3.4, tower.z, .85, .6, .85, '#ffdc89', true);
    for (const dx of [-.42, .42]) for (const dz of [-.42, .42]) box(island, tower.x + dx, baseY + 3.4, tower.z + dz, .08, .65, .08, '#375c6e');
    const cap = new THREE.Mesh(new THREE.ConeGeometry(1.05, .65, 4), new THREE.MeshLambertMaterial({ color: '#375c6e', flatShading: true }));
    cap.position.set(tower.x, baseY + 4.03, tower.z);
    cap.rotation.y = Math.PI / 4;
    cap.castShadow = true;
    island.add(cap);

    for (let plank = 0; plank < 10; plank++) {
      box(island, -2, .6, 7.5 + plank * .42, 1.15, .15, .34, plank % 2 ? '#c69c78' : '#e2b98c');
      if (plank % 3 === 0) for (const side of [-1, 1]) box(island, -2 + side * .5, .1, 7.5 + plank * .42, .13, 1.3, .13, '#8c7863');
    }

    boat = new THREE.Group();
    box(boat, 0, 0, 0, 1.8, .4, .8, '#d56d61');
    box(boat, -.18, .2, 0, 1.05, .12, .62, '#f8d39a');
    box(boat, 0, 1.05, 0, .08, 2, .08, '#655a62');
    const sailGeometry = new THREE.BufferGeometry();
    sailGeometry.setAttribute('position', new THREE.Float32BufferAttribute([.08, 1.9, 0, .08, .38, 0, 1.1, .38, 0], 3));
    sailGeometry.computeVertexNormals();
    boat.add(new THREE.Mesh(sailGeometry, new THREE.MeshLambertMaterial({ color: '#fff6d8', side: THREE.DoubleSide })));
    island.add(boat);

    clouds = new THREE.Group();
    for (let cloud = 0; cloud < 3; cloud++) {
      const puff = new THREE.Group();
      box(puff, 0, 0, 0, 2.5, .65, 1.1, '#fff7ee');
      box(puff, -.4, .45, .08, 1.2, .65, .95, '#fff7ee');
      puff.position.set(-10 + cloud * 9, 10.5 + cloud % 2, -8 + cloud * 2);
      clouds.add(puff);
    }
    island.add(clouds);
    birds = new THREE.Group();
    for (let i = 0; i < 3; i++) {
      const geometry = new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(-.25, .12, 0), new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3(.25, .12, 0)]);
      const bird = new THREE.LineSegments(geometry, new THREE.LineBasicMaterial({ color: '#fff7e1' }));
      bird.position.set(i * .9, i % 2 * .4, i * .4);
      birds.add(bird);
    }
    island.add(birds);
    // Cottages, landing, boat, and clouds share a handful of instanced draws.
    for (const [parent, entries] of boxes) {
      for (const glow of [false, true]) {
        const batch = entries.filter((entry) => entry.glow === glow);
        if (!batch.length) continue;
        const mesh = new THREE.InstancedMesh(cube, glow ? glowMaterial : material, batch.length);
        batch.forEach((entry, i) => setInstance(mesh, i, entry.x, entry.y, entry.z, entry.sx, entry.sy, entry.sz, entry.hex));
        mesh.castShadow = parent === island;
        mesh.receiveShadow = parent === island;
        parent.add(mesh);
      }
    }
    if (renderer) renderer.shadowMap.needsUpdate = true;
  }

  function animateObjects() {
    if (!world || !foliage || !water) return;
    const positions = water.geometry.getAttribute('position');
    for (let i = 0; i < positions.count; i++) {
      const x = positions.getX(i);
      const y = positions.getY(i);
      positions.setZ(i, Math.sin(x * .8 + time * 1.6) * .035 + Math.cos(y * .9 + time * 1.2) * .025);
    }
    positions.needsUpdate = true;
    water.geometry.computeVertexNormals();
    world.trees.forEach((tree, i) => {
      for (let part = 1; part <= 3; part++) {
        const sway = Math.sin(time * 1.5 + tree.x * .4 + tree.z * .6) * .06 * part;
        setInstance(foliage!, i * 4 + part, tree.x + (part === 2 ? -.3 : part === 3 ? .3 : 0) + sway, tree.y + 1.15 + part * .24, tree.z + (part === 2 ? .15 : -.08), tree.size * (part === 1 ? 1.1 : .85), tree.size * .8, tree.size);
      }
    });
    foliage.instanceMatrix.needsUpdate = true;
    boat.position.set(8.5 + Math.sin(time * .11) * 2, .45 + Math.sin(time * 1.7) * .08, -8 + Math.cos(time * .11));
    boat.rotation.set(Math.sin(time * 1.3) * .035, -.35 + Math.cos(time * .11) * .2, Math.sin(time * 1.5) * .035);
    clouds.children.forEach((cloud, i) => { cloud.position.x = -10 + i * 9 + Math.sin(time * .08 + i) * 1.2; });
    birds.position.set(4 + Math.cos(time * .19) * 3, 7.5 + Math.sin(time * .4) * .3, -2 + Math.sin(time * .19) * 3);
    birds.rotation.y = -time * .19;
  }

  function render() {
    if (!disposed && !lost && renderer) renderer.render(scene, camera);
  }

  function resize() {
    if (!renderer) return;
    const { width, height } = host.getBoundingClientRect();
    if (width <= 0 || height <= 0) return;
    renderer.setSize(width, height, false);
    const aspect = width / height;
    const vertical = Math.max(29, 39 / aspect);
    camera.left = -vertical * aspect / 2;
    camera.right = vertical * aspect / 2;
    camera.top = vertical / 2;
    camera.bottom = -vertical / 2;
    camera.updateProjectionMatrix();
    render();
  }

  function home() {
    camera.position.set(27, 26, 32);
    camera.zoom = 1;
    camera.updateProjectionMatrix();
    controls?.target.set(0, 2.2, 0);
    controls?.update();
    render();
  }

  function turn(direction: number) {
    if (!controls) return;
    const offset = camera.position.clone().sub(controls.target);
    offset.applyAxisAngle(new THREE.Vector3(0, 1, 0), direction * Math.PI / 8);
    camera.position.copy(controls.target).add(offset);
    controls.update();
    render();
  }

  function zoom(direction: number) {
    camera.zoom = THREE.MathUtils.clamp(camera.zoom * (direction > 0 ? 1.18 : 1 / 1.18), .65, 2.2);
    camera.updateProjectionMatrix();
    render();
  }

  function onKey(event: KeyboardEvent) {
    if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') turn(event.key === 'ArrowLeft' ? -1 : 1);
    else if (event.key === '+' || event.key === '=') zoom(1);
    else if (event.key === '-') zoom(-1);
    else if (event.key === 'Home') home();
    else return;
    event.preventDefault();
  }

  function contextLost(event: Event) {
    event.preventDefault();
    lost = true;
    cancelAnimationFrame(frame);
    onFailure('The graphics context was interrupted. Reload this page to return to your island. Your settings remain in the address bar.');
  }

  function dispose() {
    disposed = true;
    cancelAnimationFrame(frame);
    observer?.disconnect();
    controls?.removeEventListener('change', render);
    controls?.dispose();
    host.removeEventListener('keydown', onKey);
    renderer?.domElement.removeEventListener('webglcontextlost', contextLost);
    disposeGroup(island);
    for (const resource of resources) resource.dispose();
    sun.shadow.map?.dispose();
    renderer?.dispose();
    renderer?.domElement.remove();
  }

  try {
    renderer = new THREE.WebGLRenderer({ antialias: true, alpha: false, powerPreference: 'high-performance' });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.1;
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFShadowMap;
    renderer.shadowMap.autoUpdate = false;
    renderer.domElement.setAttribute('aria-hidden', 'true');
    host.append(renderer.domElement);
    controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = false;
    controls.minPolarAngle = .35;
    controls.maxPolarAngle = 1.25;
    controls.minZoom = .65;
    controls.maxZoom = 2.2;
    controls.panSpeed = .7;
    controls.addEventListener('change', render);
    renderer.domElement.addEventListener('webglcontextlost', contextLost);
    host.addEventListener('keydown', onKey);
    home();
    observer = new ResizeObserver(resize);
    observer.observe(host);
    resize();
    const tick = (now: number) => {
      const elapsed = previous ? (now - previous) / 1000 : 0;
      const next = advanceTime(time, elapsed, playing, document.hidden);
      previous = now;
      if (next !== time) {
        time = next;
        animateObjects();
        render();
        if (elapsed > 0 && elapsed < .25) {
          qualityFrames++;
          qualityDuration += elapsed;
          if (qualityFrames >= 45) {
            const average = qualityDuration / qualityFrames;
            if (average > .026 && renderer && renderer.getPixelRatio() > .6) {
              renderer.setPixelRatio(Math.max(.6, renderer.getPixelRatio() * Math.sqrt(.019 / average)));
              resize();
            }
            qualityFrames = 0;
            qualityDuration = 0;
          }
        }
      }
      if (!disposed && !lost) frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
  } catch (error) {
    dispose();
    throw error;
  }

  return {
    update(next) {
      if (disposed || lost) return;
      if (!settings || next.seed !== settings.seed || next.season !== settings.season || next.relief !== settings.relief || next.grove !== settings.grove) build(next);
      settings = next;
      const evening = next.light === 'evening';
      const morning = next.light === 'morning';
      sky.set(evening ? '#d5b6cc' : morning ? '#f2dcca' : '#dce6e9');
      ambient.intensity = evening ? 1 : 1.6;
      sun.color.set(evening ? '#ffbb97' : morning ? '#ffd8a4' : '#fff3d0');
      sun.intensity = evening ? 1.3 : 2;
      sun.position.set(evening ? 14 : -12, evening ? 12 : morning ? 15 : 24, 12);
      renderer.shadowMap.needsUpdate = true;
      animateObjects();
      render();
    },
    play(value) { playing = value; previous = 0; qualityFrames = 0; qualityDuration = 0; },
    turn, zoom, home,
    async postcard(name, seed) {
      if (!renderer || lost || disposed) throw new Error('The 3D scene is unavailable.');
      const originalSize = renderer.getSize(new THREE.Vector2());
      const originalRatio = renderer.getPixelRatio();
      const originalCamera = camera.clone();
      const output = document.createElement('canvas');
      output.width = 1600;
      output.height = 1100;
      const context = output.getContext('2d');
      if (!context) throw new Error('Image export is unavailable.');
      try {
        renderer.setPixelRatio(1);
        renderer.setSize(1520, 930, false);
        const aspect = 1520 / 930;
        const vertical = Math.max(29, 39 / aspect);
        camera.left = -vertical * aspect / 2;
        camera.right = vertical * aspect / 2;
        camera.top = vertical / 2;
        camera.bottom = -vertical / 2;
        camera.updateProjectionMatrix();
        render();
        context.fillStyle = '#fbf5e9';
        context.fillRect(0, 0, 1600, 1100);
        context.drawImage(renderer.domElement, 40, 40);
        context.fillStyle = '#244b53';
        context.font = 'italic 34px Georgia, serif';
        context.fillText(`A little hello from ${name}`, 45, 1037);
        context.textAlign = 'right';
        context.font = '20px system-ui, sans-serif';
        context.fillText(`POCKET ARCHIPELAGO / ${String(seed).padStart(6, '0')}`, 1555, 1037);
        return await new Promise<Blob>((resolve, reject) => output.toBlob((blob) => blob ? resolve(blob) : reject(new Error('Image export failed.')), 'image/png'));
      } finally {
        camera.copy(originalCamera);
        renderer.setPixelRatio(originalRatio);
        renderer.setSize(originalSize.x, originalSize.y, false);
        render();
      }
    },
    dispose,
  };
}
