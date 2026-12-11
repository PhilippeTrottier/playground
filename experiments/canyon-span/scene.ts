import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { currentFrame, joints, materials, members, siteFor } from './core.ts';
import { bridgePose } from './presentation.ts';
import type { Game, Joint } from './core.ts';

type Options = { read: () => { game: Game; selected: number; anchor: number | null }; step: (dt: number) => void; joint: (index: number) => void; member: (index: number) => void; fail: (message: string) => void };
export type BridgeScene = { dispose: () => void; view: (side: boolean) => void };
export function createScene(host: HTMLDivElement, options: Options): BridgeScene {
  const scene = new THREE.Scene(); scene.background = new THREE.Color('#cce6d8'); scene.fog = new THREE.Fog('#cce6d8', 30, 75);
  const camera = new THREE.PerspectiveCamera(37, 1, .1, 100);
  const owned = new Set<THREE.BufferGeometry | THREE.Material | THREE.Texture>();
  let renderer: THREE.WebGLRenderer | null = null; let controls: OrbitControls | null = null; let observer: ResizeObserver | null = null;
  let disposed = false; let animation = 0; let previous = 0; let time = 0; let outcomeTime = 0; let mode = '';
  let siteIndex = -1; let renderCount = 0; let sideView = true;
  let pixelRatio = Math.min(devicePixelRatio, 1.5); let sampleFrames = 0; let sampleTime = 0;
  const media = matchMedia('(prefers-reduced-motion: reduce)'); let reduced = media.matches;
  function own<T extends THREE.BufferGeometry | THREE.Material | THREE.Texture>(value: T): T { owned.add(value); return value; }
  function material(color: string, roughness = .8) { return own(new THREE.MeshStandardMaterial({ color, roughness })); }
  const roadMat = material('#4d4263'); const stoneMat = material('#cf794f'); const topMat = material('#eab66b');
  const greenMat = material('#48836d'); const trunkMat = material('#775044'); const darkMat = material('#31334c');
  const creamMat = material('#fff0c7'); const truckMat = material('#ed6954'); const glassMat = material('#89d8d9', .2);
  const selectedMat = own(new THREE.MeshStandardMaterial({ color: '#ff6068', emissive: '#ff6068', emissiveIntensity: .4 }));
  const woodMat = material(materials.timber.color); const steelMat = material(materials.steel.color, .35);
  const ghostMat = own(new THREE.MeshBasicMaterial({ color: '#f84b67', transparent: true, opacity: .6, depthWrite: false }));
  const cylinder = own(new THREE.CylinderGeometry(1, 1, 1, 6)); const box = own(new THREE.BoxGeometry(1, 1, 1));
  const sphere = own(new THREE.IcosahedronGeometry(1, 1)); const treeGeometry = own(new THREE.ConeGeometry(.6, 1.6, 5));
  const up = new THREE.Vector3(0, 1, 0); const start = new THREE.Vector3(); const end = new THREE.Vector3(); const direction = new THREE.Vector3();
  const world = new THREE.Group(); const structure = new THREE.Group(); const landscape = new THREE.Group(); world.add(landscape, structure); scene.add(world);
  const previewGeometry = own(new THREE.BufferGeometry()); const previewPoints = new THREE.BufferAttribute(new Float32Array(6), 3); previewGeometry.setAttribute('position', previewPoints);
  const previewLine = new THREE.Line(previewGeometry, own(new THREE.LineDashedMaterial({ color: '#bf3d66', dashSize: .14, gapSize: .1, transparent: true, opacity: .8 }))); world.add(previewLine); let previewKey = '';
  scene.add(new THREE.HemisphereLight('#fff6ce', '#5d8381', 2.8));
  const sun = new THREE.DirectionalLight('#ffe8ac', 3.4); sun.position.set(-8, 15, 9); scene.add(sun);
  const fill = new THREE.DirectionalLight('#a6d8f2', 1.2); fill.position.set(6, 4, -9); scene.add(fill);
  function solid(parent: THREE.Object3D, geometry: THREE.BufferGeometry, mat: THREE.Material, x: number, y: number, z: number, sx = 1, sy = 1, sz = 1) {
    const mesh = new THREE.Mesh(geometry, mat); mesh.position.set(x, y, z); mesh.scale.set(sx, sy, sz); parent.add(mesh); return mesh;
  }
  const river = solid(scene, box, material('#2da8b8', .32), 0, -4.1, 0, 120, .12, 120); river.rotation.y = .1;
  const rippleMat = material('#80dcda');
  const ripples = Array.from({ length: 12 }, (_, i) => solid(scene, box, rippleMat, (i * 2.7) % 18 - 9, -4.02, (i * 3.7) % 24 - 12, .035, .018, 1.2 + i % 3));
  const splashMat = own(new THREE.MeshBasicMaterial({ color: '#efffe9', transparent: true, opacity: 0, side: THREE.DoubleSide, depthWrite: false }));
  const splash = solid(scene, own(new THREE.RingGeometry(.7, .85, 32)), splashMat, 0, -3.98, 0); splash.rotation.x = -Math.PI / 2;
  const sparkMat = material('#ffeaa1'); const sparks = Array.from({ length: 12 }, () => solid(world, sphere, sparkMat, 0, 0, 0, .06, .06, .06));
  const truck = new THREE.Group(); scene.add(truck);
  solid(truck, box, darkMat, 0, .27, 0, 1.25, .18, .9);
  solid(truck, box, truckMat, .33, .62, 0, .52, .63, .82);
  solid(truck, box, glassMat, .35, .76, 0, .55, .22, .84);
  solid(truck, box, creamMat, -.34, .6, 0, .72, .5, .85);
  solid(truck, box, topMat, -.33, .89, 0, .64, .13, .75);
  solid(truck, box, creamMat, .64, .4, 0, .07, .12, .9);
  const wheels: THREE.Mesh[] = []; const wheelGeometry = own(new THREE.CylinderGeometry(.22, .22, .12, 12));
  for (const x of [-.4, .4]) for (const z of [-.49, .49]) { const wheel = solid(truck, wheelGeometry, darkMat, x, .24, z); wheel.rotation.x = Math.PI / 2; wheels.push(wheel); }
  type Bar = { front: THREE.Mesh; back: THREE.Mesh; splitFront: THREE.Mesh; splitBack: THREE.Mesh; color: THREE.MeshStandardMaterial };
  let barMeshes: Bar[] = []; let deckMeshes: THREE.Mesh[] = []; let jointMeshes: THREE.Mesh[] = []; let labels: THREE.Sprite[] = [];
  let crossMeshes: THREE.Mesh[] = []; let pickableBars: THREE.Mesh[] = []; let pickableJoints: THREE.Mesh[] = [];
  const temporary: (THREE.Material | THREE.Texture)[] = []; const batches: THREE.InstancedMesh[] = [];
  function batchLandscape() {
    const groups = new Map<string, THREE.Mesh[]>();
    for (const object of landscape.children) {
      if (!(object instanceof THREE.Mesh)) continue;
      const mesh = object as THREE.Mesh; if (Array.isArray(mesh.material)) continue;
      const key = `${mesh.geometry.uuid}/${mesh.material.uuid}`; const group = groups.get(key) ?? []; group.push(mesh); groups.set(key, group);
    }
    landscape.clear();
    for (const group of groups.values()) { const first = group[0]!; const batch = new THREE.InstancedMesh(first.geometry, first.material, group.length); group.forEach((mesh, i) => { mesh.updateMatrix(); batch.setMatrixAt(i, mesh.matrix); }); batch.instanceMatrix.needsUpdate = true; landscape.add(batch); batches.push(batch); }
  }
  function beam(mesh: THREE.Mesh, a: Joint, b: Joint, z: number, radius: number) {
    start.set(a.x, a.y, z); end.set(b.x, b.y, z); direction.subVectors(end, start); mesh.position.copy(start).add(end).multiplyScalar(.5); mesh.scale.set(radius, direction.length(), radius); mesh.quaternion.setFromUnitVectors(up, direction.normalize());
  }
  function rebuild(game: Game) {
    const site = siteFor(game.site); const length = site.panels * 2;
    structure.clear(); landscape.clear(); temporary.splice(0).forEach((item) => item.dispose()); batches.splice(0).forEach((batch) => batch.dispose());
    barMeshes = []; deckMeshes = []; jointMeshes = []; crossMeshes = []; labels = []; pickableBars = []; pickableJoints = [];
    const palettes = [['#ce7952', '#e9bb71', '#4d8970', '#cce6d8'], ['#b76457', '#f2bc72', '#4b7c70', '#e0dfc4'], ['#a86776', '#dca383', '#526d77', '#e9d8ca'], ['#c98557', '#ebc97c', '#709360', '#cfdfc4']];
    const palette = palettes[site.palette]!; stoneMat.color.set(palette[0]!); topMat.color.set(palette[1]!); greenMat.color.set(palette[2]!); scene.background = new THREE.Color(palette[3]); scene.fog = new THREE.Fog(palette[3]!, 30, 75);
    world.position.x = -length / 2;
    for (const [bank, x] of [-2.5, length + 2.5].entries()) {
      solid(landscape, box, stoneMat, x, -2.2, 0, 5, 4.1, 9);
      solid(landscape, box, topMat, x, -.23, 0, 5.05, .22, 9.05);
      solid(landscape, box, roadMat, x, -.03, 0, 5, .16, 1.7);
      for (let i = 0; i < 5; i++) {
        const treeX = x + (i % 3 - 1) * 1.3; const treeZ = (i < 3 ? -1 : 1) * (2.3 + (i + site.seed) % 2);
        solid(landscape, cylinder, trunkMat, treeX, .2, treeZ, .08, .8, .08); solid(landscape, treeGeometry, greenMat, treeX, 1.05, treeZ, 1, 1 + (i % 2) * .3, 1);
      }
      for (let i = 0; i < 5; i++) solid(landscape, sphere, i % 2 ? topMat : stoneMat, x + Math.sin(i * 4 + bank) * 2, -3.6, (i - 2) * 2, 1.1, .8, .8);
      solid(landscape, cylinder, creamMat, x + (bank ? -1.7 : 1.7), .4, 1.3, .05, .9, .05);
      solid(landscape, box, truckMat, x + (bank ? -1.7 : 1.7), .8, 1.3, .45, .32, .08);
    }
    // Clearance restrictions are reflected in the canyon as well as the available joints.
    for (const column of site.blockedLower) solid(landscape, sphere, stoneMat, column * 2, -3.1, -1, 1, 1.4, 1.8);
    if (!site.lower) { const boat = solid(landscape, box, creamMat, length * .65, -3.85, -1, .8, .25, 1.8); boat.rotation.y = .3; }
    batchLandscape();
    for (let i = 0; i < site.panels; i++) deckMeshes.push(solid(structure, box, roadMat, 0, 0, 0, 2, .15, 1.65));
    const nodes = joints(site);
    for (let i = 0; i < nodes.length; i++) {
      const node = nodes[i]!;
      for (const z of [-.86, .86]) { const mesh = solid(structure, sphere, creamMat, node.x, node.y, z, .14, .14, .14); mesh.userData['joint'] = i; jointMeshes.push(mesh); if (z > 0) pickableJoints.push(mesh); }
      const canvas = document.createElement('canvas'); canvas.width = 64; canvas.height = 64; const ctx = canvas.getContext('2d')!;
      ctx.fillStyle = '#fff7dc'; ctx.beginPath(); ctx.arc(32, 32, 26, 0, Math.PI * 2); ctx.fill(); ctx.strokeStyle = '#35595b'; ctx.lineWidth = 3; ctx.stroke(); ctx.fillStyle = '#263b4b'; ctx.font = 'bold 30px sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(String(i + 1), 32, 33);
      const texture = new THREE.CanvasTexture(canvas); texture.colorSpace = THREE.SRGBColorSpace; const mat = new THREE.SpriteMaterial({ map: texture, depthTest: false, toneMapped: false }); temporary.push(texture, mat);
      const label = new THREE.Sprite(mat); label.scale.set(.42, .42, 1); label.position.set(node.x, node.y + .34, 1.02); structure.add(label); labels.push(label);
    }
    for (let i = 0; i <= site.panels; i++) crossMeshes.push(solid(structure, box, creamMat, i * 2, -.08, 0, .15, .15, 1.94));
    for (let i = 0; i < members(site).length; i++) {
      const color = new THREE.MeshStandardMaterial({ roughness: .55 }); temporary.push(color);
      const front = solid(structure, cylinder, ghostMat, 0, 0, .86); const back = solid(structure, cylinder, ghostMat, 0, 0, -.86);
      const splitFront = solid(structure, cylinder, color, 0, 0, .86); const splitBack = solid(structure, cylinder, color, 0, 0, -.86);
      front.userData['member'] = i; back.userData['member'] = i; pickableBars.push(front, back); barMeshes.push({ front, back, splitFront, splitBack, color });
    }
    siteIndex = game.site; view(sideView);
  }
  function resize() { if (!renderer || !host.clientWidth || !host.clientHeight) return; camera.aspect = host.clientWidth / host.clientHeight; camera.updateProjectionMatrix(); renderer.setSize(host.clientWidth, host.clientHeight, false); }
  function view(side: boolean) {
    sideView = side; const length = siteFor(options.read().game.site).panels * 2;
    const aspect = host.clientWidth / Math.max(1, host.clientHeight); const distance = Math.max(11, length * 1.12, (length + 3) / Math.max(.5, aspect) * 1.6);
    labels.forEach((label) => label.scale.setScalar(distance / Math.max(200, host.clientHeight) * 19));
    camera.position.set(side ? 0 : distance * .28, side ? 2.1 : distance * .38, distance); controls?.target.set(0, -.65, 0); controls?.update(); resize();
  }
  let downX = 0; let downY = 0; const pointer = new THREE.Vector2(); const ray = new THREE.Raycaster();
  function down(event: PointerEvent) { downX = event.clientX; downY = event.clientY; }
  function click(event: PointerEvent) {
    if (Math.hypot(event.clientX - downX, event.clientY - downY) > 7 || options.read().game.mode !== 'build') return;
    const rect = host.getBoundingClientRect(); pointer.set((event.clientX - rect.left) / rect.width * 2 - 1, -(event.clientY - rect.top) / rect.height * 2 + 1); ray.setFromCamera(pointer, camera);
    // Screen-space node radius makes the visible numbered joints practical touch targets.
    let nearest = -1; let distance = 24;
    for (const mesh of pickableJoints) { const p = mesh.getWorldPosition(new THREE.Vector3()).project(camera); const d = Math.hypot((p.x - pointer.x) * rect.width / 2, (p.y - pointer.y) * rect.height / 2); if (d < distance) { distance = d; nearest = mesh.userData['joint'] as number; } }
    if (nearest >= 0) { options.joint(nearest); return; }
    const index: unknown = ray.intersectObjects(pickableBars.filter((mesh) => mesh.visible))[0]?.object.userData['member']; if (typeof index === 'number') options.member(index);
  }
  function reduce(event: MediaQueryListEvent) { reduced = event.matches; if (controls) controls.enableDamping = !reduced; }
  function visibility() { previous = 0; }
  function contextLost(event: Event) { event.preventDefault(); cancelAnimationFrame(animation); options.fail('Graphics were interrupted. Reload to rebuild your bridge.'); }
  function animate(now: number) {
    if (disposed) return; animation = requestAnimationFrame(animate); if (document.hidden) { previous = 0; return; }
    const frameSeconds = previous ? (now - previous) / 1000 : 0; const dt = Math.min(.05, frameSeconds); previous = now; options.step(dt);
    const { game, selected, anchor } = options.read(); const site = siteFor(game.site); if (siteIndex !== game.site) rebuild(game);
    if (mode !== game.mode) { outcomeTime = 0; mode = game.mode; } if (!game.paused) { time += dt; outcomeTime += dt; }
    const base = joints(site); const bars = members(site); const pose = bridgePose(game, reduced); const displaced = pose.nodes; const building = game.mode === 'build';
    for (const [i, mesh] of deckMeshes.entries()) {
      const left = displaced[i]!; const right = displaced[i + 1]!; mesh.position.set((left.x + right.x) / 2, (left.y + right.y) / 2, 0); mesh.rotation.z = Math.atan2(right.y - left.y, right.x - left.x);
      if (pose.fall > .15) { mesh.position.x += Math.sin(i * 6) * pose.fall * .3; mesh.rotation.z += Math.sin(i * 4 + 1) * pose.fall * .45; }
    }
    for (let i = 0; i < jointMeshes.length; i++) {
      const index = Math.floor(i / 2); const node = displaced[index]!; const connected = index <= site.panels || bars.some((bar, j) => game.design[j] && (bar.a === index || bar.b === index)); const mesh = jointMeshes[i]!;
      mesh.position.set(node.x, node.y, i % 2 ? .86 : -.86); mesh.visible = connected || building; mesh.material = anchor === index && building ? selectedMat : creamMat;
    }
    labels.forEach((label, i) => { label.visible = building; label.position.set(base[i]!.x, base[i]!.y + .34, 1.03); });
    crossMeshes.forEach((mesh, i) => mesh.position.set(displaced[i]!.x, displaced[i]!.y - .08, 0));
    const frame = currentFrame(game);
    previewLine.visible = building && anchor === null && selected >= 0 && !game.design[selected];
    const nextPreviewKey = `${game.site}/${selected}`;
    if (previewLine.visible && previewKey !== nextPreviewKey) { const bar = bars[selected]!; const a = base[bar.a]!; const b = base[bar.b]!; previewPoints.setXYZ(0, a.x, a.y, .9); previewPoints.setXYZ(1, b.x, b.y, .9); previewPoints.needsUpdate = true; previewGeometry.computeBoundingSphere(); previewLine.computeLineDistances(); previewKey = nextPreviewKey; }
    for (const [i, pair] of barMeshes.entries()) {
      const bar = bars[i]!; const fitted = game.design[i]; const stress = frame?.stress[i] ?? 0;
      const mat = !building && fitted ? pair.color : i === selected ? selectedMat : fitted === 'timber' ? woodMat : fitted === 'steel' ? steelMat : ghostMat;
      pair.color.color.set(stress > 1 ? '#fa4c59' : stress > .7 ? '#ffad33' : '#38c8bc'); pair.color.emissive.set(stress > .85 ? '#691f17' : '#000000');
      pair.front.material = mat; pair.back.material = mat; pair.front.visible = !!fitted; pair.back.visible = !!fitted;
      pair.splitFront.visible = pair.splitBack.visible = pose.broken === i;
      const a = displaced[bar.a]!; const b = displaced[bar.b]!;
      if (pose.broken === i) {
        const gap = Math.min(.4, .07 + pose.fall * .2); const left = { x: a.x + (b.x - a.x) * (.5 - gap), y: a.y + (b.y - a.y) * (.5 - gap) - pose.fall * .5 };
        const right = { x: a.x + (b.x - a.x) * (.5 + gap), y: a.y + (b.y - a.y) * (.5 + gap) - pose.fall * .25 };
        beam(pair.front, a, left, .88, .075); beam(pair.back, a, left, -.88, .075); beam(pair.splitFront, right, b, .88, .075); beam(pair.splitBack, right, b, -.88, .075);
      } else { beam(pair.front, a, b, .88, fitted ? .065 : .035); beam(pair.back, a, b, -.88, .065); }
    }
    truck.position.set(pose.truck.x - site.panels, pose.truck.y, 0); truck.rotation.z = pose.truckAngle;
    if (game.mode === 'won') { truck.position.x += Math.min(1.5, outcomeTime * 1.5); truck.position.y = .03; truck.rotation.z = 0; }
    if (!game.paused && game.mode === 'running') for (const wheel of wheels) wheel.rotation.y += dt * 9;
    sparks.forEach((spark, i) => { spark.visible = pose.fall > 0 && pose.fall < .65 && !reduced; spark.position.set(pose.fracture.x + Math.sin(i * 7) * pose.fall * 2, pose.fracture.y + Math.cos(i * 4) * pose.fall * 2 - pose.fall ** 2 * 4, .9 + Math.cos(i) * pose.fall); });
    splash.visible = pose.splash > 0 && pose.splash < 1; splash.position.x = pose.truck.x - site.panels; splash.scale.setScalar(1 + pose.splash * 4); splashMat.opacity = (1 - pose.splash) * .8;
    for (const [i, ripple] of ripples.entries()) if (!reduced && !game.paused) ripple.position.z = ((time * .7 + i * 3.7) % 24) - 12;
    controls?.update(); renderer?.render(scene, camera); host.dataset['renderFrame'] = String(++renderCount); host.dataset['collapse'] = game.collapse.toFixed(3); host.dataset['truckY'] = pose.truck.y.toFixed(3); host.dataset['broken'] = String(pose.broken);
    if (game.mode === 'running' && !game.paused && frameSeconds > 0 && frameSeconds < .2) { sampleFrames++; sampleTime += frameSeconds; if (sampleFrames >= 90) { if (sampleTime / sampleFrames > .026 && pixelRatio > .8) { pixelRatio = Math.max(.8, pixelRatio * .8); renderer?.setPixelRatio(pixelRatio); resize(); } sampleFrames = 0; sampleTime = 0; } }
  }
  function dispose() {
    if (disposed) return; disposed = true; cancelAnimationFrame(animation); observer?.disconnect(); controls?.dispose(); host.removeEventListener('pointerdown', down); host.removeEventListener('pointerup', click); document.removeEventListener('visibilitychange', visibility); media.removeEventListener('change', reduce); renderer?.domElement.removeEventListener('webglcontextlost', contextLost); temporary.forEach((item) => item.dispose()); owned.forEach((item) => item.dispose()); batches.forEach((batch) => batch.dispose()); renderer?.dispose(); renderer?.domElement.remove(); scene.clear();
  }
  try {
    renderer = new THREE.WebGLRenderer({ antialias: true }); renderer.setPixelRatio(pixelRatio); renderer.outputColorSpace = THREE.SRGBColorSpace; renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.12; renderer.domElement.setAttribute('aria-hidden', 'true'); host.append(renderer.domElement); renderer.domElement.addEventListener('webglcontextlost', contextLost);
    controls = new OrbitControls(camera, renderer.domElement); controls.enablePan = false; controls.enableDamping = !reduced; controls.minDistance = 8; controls.maxDistance = 40; controls.maxPolarAngle = Math.PI / 2 + .2; controls.minPolarAngle = .35;
    observer = new ResizeObserver(() => { resize(); view(sideView); }); observer.observe(host); host.addEventListener('pointerdown', down); host.addEventListener('pointerup', click); document.addEventListener('visibilitychange', visibility); media.addEventListener('change', reduce); animation = requestAnimationFrame(animate);
  } catch (error) { dispose(); throw error; }
  return { dispose, view };
}
