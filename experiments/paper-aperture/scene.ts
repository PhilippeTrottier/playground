import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { buildSculpture, foldProfile, palettes, presets } from './core.ts';
import type { Settings } from './core.ts';
import { createPaperAudio } from './sound.ts';

type CameraAction = 'left' | 'right' | 'up' | 'down' | 'top' | 'in' | 'out' | 'home';

export interface PaperScene {
  update(settings: Settings, reduced: boolean): void;
  motion(turntable: boolean, breathe: boolean): void;
  sound(enabled: boolean): Promise<void>;
  shaping(enabled: boolean): void;
  camera(action: CameraAction): void;
  print(): Promise<Blob>;
  dispose(): void;
}

export function createPaperScene(host: HTMLDivElement, fail: (message: string) => void, shape: (fold: number, turn: number) => void): PaperScene {
  const scene = new THREE.Scene();
  const camera = new THREE.OrthographicCamera(-6, 6, 5, -5, .1, 100);
  const sculpture = new THREE.Group();
  const owned = new Set<THREE.BufferGeometry | THREE.Material>();
  let renderer: THREE.WebGLRenderer | undefined;
  let controls: OrbitControls | undefined;
  let observer: ResizeObserver | undefined;
  let frame = 0;
  let disposed = false;
  let lost = false;
  let hidden = document.hidden;
  let previous = 0;
  let clock = 0;
  let settings: Settings = { ...presets.crown };
  let currentFold = settings.fold;
  let currentTurn = settings.turn;
  const currentProfile = [...foldProfile(settings.form)];
  let reduced = true;
  let turning = false;
  let breathing = false;
  let shaping = false;
  let drag: { id: number; x: number; y: number; fold: number; turn: number } | undefined;
  let audio: ReturnType<typeof createPaperAudio> | undefined;
  let previousFold = currentFold;
  let previousTurn = currentTurn;
  let dirty = true;
  let lastGeometry = '';
  let sampledFrames = 0;
  let sampledTime = 0;
  let pixelRatio = Math.min(window.devicePixelRatio, 1.6);
  const capacity = 18 * 4 * 4 * 6;
  const positions = new Float32Array(capacity * 3);
  const colors = new Float32Array(capacity * 3);
  const edgePositions = new Float32Array(18 * 3 * 2 * 3);
  const geometry = own(new THREE.BufferGeometry());
  geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3).setUsage(THREE.DynamicDrawUsage));
  geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3).setUsage(THREE.DynamicDrawUsage));
  const edgeGeometry = own(new THREE.BufferGeometry());
  edgeGeometry.setAttribute('position', new THREE.BufferAttribute(edgePositions, 3).setUsage(THREE.DynamicDrawUsage));
  const front = own(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .87, metalness: 0, side: THREE.FrontSide }));
  front.shadowSide = THREE.DoubleSide;
  const back = own(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .92, side: THREE.BackSide }));
  const paperFront = new THREE.Mesh(geometry, front);
  const paperBack = new THREE.Mesh(geometry, back);
  paperFront.castShadow = true;
  paperFront.receiveShadow = true;
  paperBack.receiveShadow = true;
  const edges = new THREE.LineSegments(edgeGeometry, own(new THREE.LineBasicMaterial({ color: '#fff6df', transparent: true, opacity: .48 })));
  sculpture.add(paperFront, paperBack, edges);
  scene.add(sculpture);
  scene.background = new THREE.Color('#f0e5d5');
  scene.add(new THREE.HemisphereLight('#fff8ee', '#9c7e90', 2.1));
  const sun = new THREE.DirectionalLight('#fff5df', 3.4);
  sun.position.set(-4, 10, 6);
  sun.castShadow = true;
  sun.shadow.mapSize.set(1024, 1024);
  Object.assign(sun.shadow.camera, { left: -5, right: 5, top: 5, bottom: -5, near: 1, far: 22 });
  sun.shadow.normalBias = .018;
  sun.shadow.bias = -.00015;
  sun.shadow.radius = 3;
  scene.add(sun);
  const fill = new THREE.DirectionalLight('#c3c4ef', .75);
  fill.position.set(6, 3, -6);
  scene.add(fill);
  const floor = new THREE.Mesh(own(new THREE.PlaneGeometry(200, 200)), own(new THREE.MeshStandardMaterial({ color: '#e9dcc9', roughness: 1 })));
  floor.rotation.x = -Math.PI / 2;
  floor.position.y = -.25;
  floor.receiveShadow = true;
  scene.add(floor);
  const plinth = new THREE.Mesh(own(new THREE.CylinderGeometry(4.25, 4.28, .18, 96)), own(new THREE.MeshStandardMaterial({ color: '#fff4dc', roughness: .88 })));
  plinth.position.y = -.09;
  plinth.receiveShadow = true;
  plinth.castShadow = true;
  scene.add(plinth);
  const rim = new THREE.Mesh(own(new THREE.TorusGeometry(4.08, .009, 4, 120)), own(new THREE.MeshBasicMaterial({ color: '#c8b495' })));
  rim.rotation.x = Math.PI / 2;
  rim.position.y = .007;
  scene.add(rim);
  const ticks: number[] = [];
  for (let i = 0; i < 72; i++) {
    const angle = i / 72 * Math.PI * 2;
    for (const r of [3.96, i % 6 === 0 ? 3.84 : 3.91]) ticks.push(Math.cos(angle) * r, .008, Math.sin(angle) * r);
  }
  const tickGeometry = own(new THREE.BufferGeometry());
  tickGeometry.setAttribute('position', new THREE.Float32BufferAttribute(ticks, 3));
  scene.add(new THREE.LineSegments(tickGeometry, own(new THREE.LineBasicMaterial({ color: '#bba68b' }))));

  function own<T extends THREE.BufferGeometry | THREE.Material>(resource: T): T { owned.add(resource); return resource; }

  function rebuild() {
    const model = buildSculpture({ ...settings, turn: currentTurn }, currentFold + (breathing ? Math.sin(clock * .8) * 7 : 0), currentProfile);
    const palette = palettes[settings.paper];
    const tint = new THREE.Color();
    let vertex = 0;
    let edge = 0;
    for (const facet of model.facets) {
      tint.set(palette.front[Math.floor(facet.strip / 2 + facet.segment / 2) % palette.front.length]!);
      for (const index of [0, 2, 1, 0, 3, 2]) {
        const p = facet.corners[index]!;
        positions.set(p, vertex * 3);
        colors.set([tint.r, tint.g, tint.b], vertex * 3);
        vertex++;
      }
    }
    for (const [start, end] of model.creases) {
      edgePositions.set(start, edge++ * 3);
      edgePositions.set(end, edge++ * 3);
    }
    geometry.setDrawRange(0, vertex);
    geometry.getAttribute('position').needsUpdate = true;
    geometry.getAttribute('color').needsUpdate = true;
    geometry.computeVertexNormals();
    geometry.computeBoundingSphere();
    edgeGeometry.setDrawRange(0, edge);
    edgeGeometry.getAttribute('position').needsUpdate = true;
    edgeGeometry.computeBoundingSphere();
    // Tint the reverse with the printed hue so sunlit folds stay visible against the plinth.
    back.color.set(palette.back).multiplyScalar(.64);
    dirty = true;
  }

  function home() {
    // Clear residual orbit momentum before restoring the original framing.
    if (controls) {
      controls.enableDamping = false;
      controls.update();
      controls.enableDamping = !reduced;
    }
    camera.position.set(7.2, 8.8, 10.4);
    camera.zoom = 1;
    camera.updateProjectionMatrix();
    controls?.target.set(0, .65, 0);
    controls?.update();
    dirty = true;
  }

  let aspect = 1;
  let compact = false;
  function frameCamera() {
    // On short editing canvases, use the projected height of the plinth to fit
    // the paper more closely, leaving enough headroom for the upright crown.
    const tilt = controls?.getPolarAngle() ?? 0;
    const span = compact ? Math.max(6.6, 8.8 * Math.cos(tilt) + 1.7 * Math.sin(tilt)) : 8.8;
    const vertical = Math.max(span, 9.6 / aspect);
    camera.left = -vertical * aspect / 2;
    camera.right = vertical * aspect / 2;
    camera.top = vertical / 2;
    camera.bottom = -vertical / 2;
    camera.updateProjectionMatrix();
  }

  function resize() {
    if (!renderer) return;
    const width = host.clientWidth;
    const height = host.clientHeight;
    if (!width || !height) return;
    aspect = width / height;
    compact = height < 370;
    frameCamera();
    renderer.setSize(width, height, false);
    dirty = true;
  }

  function onContextLost(event: Event) {
    event.preventDefault();
    lost = true;
    cancelAnimationFrame(frame);
    audio?.quiet(true);
    fail('The graphics context was interrupted. Reload to reopen the studio; your construction is still in the address bar.');
  }
  function visibility() { hidden = document.hidden; previous = 0; dirty = true; audio?.quiet(hidden); }
  function onChange() { if (compact) frameCamera(); dirty = true; }
  function keydown(event: KeyboardEvent) {
    if (event.target !== host) return;
    if (shaping && ['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].includes(event.key)) {
      event.preventDefault();
      shape(settings.fold + (event.key === 'ArrowUp' ? 2 : event.key === 'ArrowDown' ? -2 : 0), settings.turn + (event.key === 'ArrowRight' ? 2 : event.key === 'ArrowLeft' ? -2 : 0));
      return;
    }
    const actions: Record<string, CameraAction | undefined> = {
      ArrowLeft: 'left', ArrowRight: 'right', ArrowUp: 'up', ArrowDown: 'down', '+': 'in', '=': 'in', '-': 'out', Home: 'home',
    };
    const action = actions[event.key];
    if (action) { event.preventDefault(); controlCamera(action); }
  }
  function pointerdown(event: PointerEvent) {
    if (!shaping || event.button !== 0 || drag) return;
    drag = { id: event.pointerId, x: event.clientX, y: event.clientY, fold: settings.fold, turn: settings.turn };
    host.setPointerCapture(event.pointerId);
    host.focus({ preventScroll: true });
  }
  function pointermove(event: PointerEvent) {
    if (!drag || event.pointerId !== drag.id) return;
    shape(drag.fold - (event.clientY - drag.y) / Math.max(180, host.clientHeight) * 150, drag.turn + (event.clientX - drag.x) / Math.max(280, host.clientWidth) * 180);
  }
  function pointerup(event: PointerEvent) {
    if (event.pointerId !== drag?.id) return;
    drag = undefined;
    if (host.hasPointerCapture(event.pointerId)) host.releasePointerCapture(event.pointerId);
  }
  function controlCamera(action: CameraAction) {
    if (action === 'home') home();
    else if (action === 'in' || action === 'out') {
      camera.zoom = THREE.MathUtils.clamp(camera.zoom * (action === 'in' ? 1.15 : 1 / 1.15), .75, 2.1);
      camera.updateProjectionMatrix();
    } else if (controls && action === 'top') {
      controls.rotateUp(controls.getPolarAngle());
    } else if (controls && (action === 'up' || action === 'down')) {
      controls.rotateUp(action === 'up' ? .2 : -.2);
    } else if (controls) {
      camera.position.sub(controls.target).applyAxisAngle(new THREE.Vector3(0, 1, 0), action === 'left' ? -.22 : .22).add(controls.target);
    }
    controls?.update();
    dirty = true;
  }
  function animate(timestamp: number) {
    if (disposed || lost) return;
    frame = requestAnimationFrame(animate);
    if (hidden) { previous = 0; return; }
    const dt = previous ? Math.min((timestamp - previous) / 1000, .05) : 0;
    previous = timestamp;
    clock += dt;
    const blend = reduced ? 1 : 1 - Math.exp(-dt * 11);
    currentFold += (settings.fold - currentFold) * blend;
    currentTurn += (settings.turn - currentTurn) * blend;
    // Interpolate hinge angles, so changing studies keeps the facets rigid as they open.
    const targetProfile = foldProfile(settings.form);
    for (let i = 0; i < currentProfile.length; i++) currentProfile[i]! += (targetProfile[i]! - currentProfile[i]!) * blend;
    const animatedFold = currentFold + (breathing ? Math.sin(clock * .8) * 7 : 0);
    const speed = dt ? Math.abs(animatedFold - previousFold) / dt + Math.abs(currentTurn - previousTurn) / dt * .35 : 0;
    audio?.update(animatedFold, currentTurn, speed, turning);
    previousFold = animatedFold;
    previousTurn = currentTurn;
    const key = `${settings.form},${settings.cut},${settings.paper},${currentFold.toFixed(3)},${currentTurn.toFixed(3)},${currentProfile.map((angle) => angle.toFixed(3)).join(',')},${breathing ? clock : ''}`;
    if (key !== lastGeometry) { rebuild(); lastGeometry = key; }
    if (turning) { sculpture.rotation.y += dt * .16; dirty = true; }
    controls?.update();
    if (dirty && renderer) {
      renderer.render(scene, camera);
      dirty = false;
    }
    if ((turning || breathing) && dt > 0 && sampledFrames < 100) {
      sampledTime += dt;
      sampledFrames++;
      if (sampledFrames === 100 && sampledTime / sampledFrames > .028) {
        // The expanded canvas can be wider than the editor view; scale to its measured fill cost.
        pixelRatio = Math.min(1, pixelRatio * Math.max(.65, Math.min(.85, Math.sqrt(.024 / (sampledTime / sampledFrames)))));
        renderer?.setPixelRatio(pixelRatio);
        sun.shadow.mapSize.set(512, 512);
        sun.shadow.map?.dispose();
        sun.shadow.map = null;
        if (renderer) renderer.shadowMap.needsUpdate = true;
        resize();
      }
    }
  }

  function dispose() {
    if (disposed) return;
    disposed = true;
    cancelAnimationFrame(frame);
    observer?.disconnect();
    controls?.removeEventListener('change', onChange);
    controls?.dispose();
    document.removeEventListener('visibilitychange', visibility);
    host.removeEventListener('keydown', keydown);
    host.removeEventListener('pointerdown', pointerdown);
    host.removeEventListener('pointermove', pointermove);
    host.removeEventListener('pointerup', pointerup);
    host.removeEventListener('pointercancel', pointerup);
    audio?.dispose();
    renderer?.domElement.removeEventListener('webglcontextlost', onContextLost);
    for (const resource of owned) resource.dispose();
    sun.dispose();
    renderer?.dispose();
    renderer?.domElement.remove();
    scene.clear();
  }

  try {
    renderer = new THREE.WebGLRenderer({ antialias: true, alpha: false });
    renderer.setPixelRatio(pixelRatio);
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFShadowMap;
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = .94;
    renderer.domElement.setAttribute('aria-hidden', 'true');
    renderer.domElement.addEventListener('webglcontextlost', onContextLost);
    host.append(renderer.domElement);
    controls = new OrbitControls(camera, renderer.domElement);
    controls.dampingFactor = .16;
    controls.enablePan = false;
    controls.enableDamping = false;
    controls.minPolarAngle = .001;
    // Keep enough elevation to read the openings and avoid clipping the floor at the horizon.
    controls.maxPolarAngle = Math.PI / 2 - .24;
    controls.minZoom = .75;
    controls.maxZoom = 2.1;
    controls.addEventListener('change', onChange);
    home();
    resize();
    rebuild();
    observer = new ResizeObserver(resize);
    observer.observe(host);
    host.addEventListener('keydown', keydown);
    host.addEventListener('pointerdown', pointerdown);
    host.addEventListener('pointermove', pointermove);
    host.addEventListener('pointerup', pointerup);
    host.addEventListener('pointercancel', pointerup);
    document.addEventListener('visibilitychange', visibility);
    frame = requestAnimationFrame(animate);
  } catch (error) { dispose(); throw error; }

  return {
    update(next, reduce) {
      settings = next;
      reduced = reduce;
      controls.enableDamping = !reduce;
      dirty = true;
    },
    motion(turntable, breathe) {
      turning = turntable;
      breathing = breathe;
      dirty = true;
    },
    async sound(enabled) {
      if (enabled && !audio) audio = createPaperAudio();
      await audio?.enable(enabled);
    },
    shaping(enabled) {
      shaping = enabled;
      controls.enabled = !enabled;
      drag = undefined;
    },
    camera: controlCamera,
    async print() {
      if (!renderer || disposed || lost) throw new Error('The 3D studio is unavailable.');
      const oldAspect = { left: camera.left, right: camera.right, top: camera.top, bottom: camera.bottom };
      const oldSize = renderer.getSize(new THREE.Vector2());
      const oldRatio = renderer.getPixelRatio();
      try {
        const vertical = 9.4;
        camera.left = -vertical * 4 / 3 / 2;
        camera.right = -camera.left;
        camera.top = vertical / 2;
        camera.bottom = -camera.top;
        camera.updateProjectionMatrix();
        renderer.setPixelRatio(1);
        renderer.setSize(1600, 1200, false);
        renderer.render(scene, camera);
        const canvas = document.createElement('canvas');
        canvas.width = 1600;
        canvas.height = 1200;
        const context = canvas.getContext('2d');
        if (!context) throw new Error('Print canvas unavailable.');
        context.drawImage(renderer.domElement, 0, 0);
        context.fillStyle = '#53453e';
        context.font = '16px Georgia';
        context.fillText(`PAPER APERTURE / ${settings.form.toUpperCase()}`, 46, 1151);
        context.font = '12px sans-serif';
        context.fillText(`FOLD ${settings.fold}  /  TURN ${settings.turn}°  /  ${['SOLID', 'SLITS', 'WINDOWS'][settings.cut]}`, 46, 1175);
        return new Promise<Blob>((resolve, reject) => canvas.toBlob((blob) => blob ? resolve(blob) : reject(new Error('Could not encode print.')), 'image/png'));
      } finally {
        renderer.setPixelRatio(oldRatio);
        renderer.setSize(oldSize.x, oldSize.y, false);
        Object.assign(camera, oldAspect);
        camera.updateProjectionMatrix();
        dirty = true;
      }
    },
    dispose,
  };
}
