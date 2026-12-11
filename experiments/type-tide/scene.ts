import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { advanceTime, glyphContours, initial, layoutPhrase, palettes, pose, signedArea, simplifyContour, springPulse, wavePhase } from './core.ts';
import { createTypeAudio } from './audio.ts';
import type { Glyph, Settings } from './core.ts';

export interface TypeScene {
  update(settings: Settings): void;
  play(value: boolean): void;
  rewind(): void;
  kick(): void;
  sound(value: boolean): Promise<boolean>;
  view(action: 'left' | 'right' | 'home'): void;
  print(): Promise<Blob>;
  dispose(): void;
}

export function createTypeScene(host: HTMLDivElement, fail: (message: string) => void, onInteract: () => void): TypeScene {
  const scene = new THREE.Scene();
  const audio = createTypeAudio();
  const raycaster = new THREE.Raycaster();
  const pointer = new THREE.Vector2();
  const letterBounds = new THREE.Box3();
  const camera = new THREE.OrthographicCamera(-6, 6, 5, -5, .1, 80);
  const group = new THREE.Group();
  const letters = new THREE.Group();
  group.add(letters);
  scene.add(group);
  const resources = new Set<THREE.BufferGeometry | THREE.Material>();
  const glyphGeometry = new Map<string, THREE.ExtrudeGeometry>();
  let renderer: THREE.WebGLRenderer | undefined;
  let controls: OrbitControls | undefined;
  let observer: ResizeObserver | undefined;
  let settings = initial;
  let glyphs: Glyph[] = [];
  let meshes: THREE.Mesh[] = [];
  let time = 1.25;
  let previous = 0;
  let playing = false;
  let kickTime = -100;
  let kickSource = 0;
  let highDetail = true;
  let pointerStart: { x: number; y: number } | undefined;
  let cameraGoal: THREE.Vector3 | undefined;
  let frame = 0;
  let dirty = true;
  let disposed = false;
  let lost = false;
  let targetY = 1.7;
  let horizontalSpan = 8.2;
  let pixelRatio = Math.min(devicePixelRatio, 1.5);
  let sampleFrames = 0;
  let sampleTime = 0;
  function own<T extends THREE.BufferGeometry | THREE.Material>(value: T): T { resources.add(value); return value; }
  function material(color: string, roughness = .3, metalness = .05) {
    return own(new THREE.MeshStandardMaterial({ color, roughness, metalness }));
  }
  const letterMaterials = palettes.sorbet.colors.map((color) => material(color));
  const sideMaterials = palettes.sorbet.colors.map((color) => material(color, .46));
  const floorMaterial = material(palettes.sorbet.floor, .85, 0);
  const stageMaterial = material('#fff6eb', .6, 0);
  const accentMaterial = material('#f8a0a7', .4);

  const floor = new THREE.Mesh(own(new THREE.PlaneGeometry(150, 150)), floorMaterial);
  floor.rotation.x = -Math.PI / 2;
  floor.position.y = -.62;
  floor.receiveShadow = true;
  scene.add(floor);
  const pedestal = new THREE.Mesh(own(new THREE.CylinderGeometry(5.7, 5.9, .32, 80)), stageMaterial);
  pedestal.scale.z = .46;
  pedestal.position.y = -.33;
  pedestal.receiveShadow = true;
  pedestal.castShadow = true;
  group.add(pedestal);
  const stripe = new THREE.Mesh(own(new THREE.TorusGeometry(5.7, .035, 8, 100)), accentMaterial);
  stripe.rotation.x = -Math.PI / 2;
  stripe.scale.y = .46;
  stripe.position.y = -.14;
  group.add(stripe);
  const foot = new THREE.Mesh(own(new THREE.CylinderGeometry(5.45, 5.65, .16, 64)), accentMaterial);
  foot.scale.z = .46;
  foot.position.y = -.52;
  foot.castShadow = true;
  group.add(foot);
  scene.add(new THREE.HemisphereLight('#fff8ee', '#7a6a9e', 3));
  const sun = new THREE.DirectionalLight('#fff2df', 4.2);
  sun.position.set(-5, 9, 7);
  sun.castShadow = true;
  sun.shadow.mapSize.set(1024, 1024);
  Object.assign(sun.shadow.camera, { left: -8, right: 8, top: 8, bottom: -6, near: 1, far: 28 });
  sun.shadow.normalBias = .035;
  sun.shadow.bias = -.0002;
  scene.add(sun);
  const rim = new THREE.DirectionalLight('#b0d9ff', 2);
  rim.position.set(4, 5, -5);
  scene.add(rim);

  function geometry(character: string, detail = highDetail): THREE.ExtrudeGeometry {
    const key = character + (detail ? ':high' : ':low');
    const cached = glyphGeometry.get(key);
    if (cached) return cached;
    const paths = new THREE.ShapePath();
    // ShapePath assigns counter contours to their containing letter silhouette.
    const contours = glyphContours(character).map(simplifyContour).sort((a, b) => signedArea(b) - signedArea(a));
    for (const points of contours) {
      paths.moveTo((points[0]![0] - 2.5) * .17, points[0]![1] * .17);
      for (const point of points.slice(1)) paths.lineTo((point[0] - 2.5) * .17, point[1] * .17);
    }
    const result = own(new THREE.ExtrudeGeometry(paths.toShapes(), {
      depth: .32, steps: 1, bevelEnabled: true, bevelThickness: .045, bevelSize: .036, bevelSegments: detail ? 3 : 1, curveSegments: 1,
    }));
    result.translate(0, 0, -.16);
    result.computeBoundingBox();
    glyphGeometry.set(key, result);
    return result;
  }
  function rebuild() {
    letters.clear();
    const layout = layoutPhrase(settings.text);
    glyphs = layout.glyphs;
    meshes = glyphs.map((glyph) => {
      const colorIndex = glyph.index % letterMaterials.length;
      const mesh = new THREE.Mesh(geometry(glyph.character), [letterMaterials[colorIndex]!, sideMaterials[colorIndex]!]);
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      letters.add(mesh);
      return mesh;
    });
    targetY = layout.lines.length === 1 ? .8 : 1.7;
    horizontalSpan = Math.max(7.3, layout.width + 2.8);
    const stageWidth = Math.max(5.8, layout.width + 1.5);
    pedestal.scale.x = stageWidth / 11.4;
    stripe.scale.x = stageWidth / 11.4;
    foot.scale.x = stageWidth / 11.4;
    home();
    resize();
    dirty = true;
  }
  function resize() {
    if (!renderer || disposed) return;
    const width = Math.max(1, host.clientWidth);
    const height = Math.max(1, host.clientHeight);
    const aspect = width / height;
    const editingPhone = host.closest<HTMLElement>('[data-editing]')?.dataset['editing'] === 'true' && width < 800 && height < 430;
    const span = Math.max(6.6, horizontalSpan / aspect, editingPhone ? 9.5 : 0);
    camera.left = -span * aspect / 2;
    camera.right = -camera.left;
    const offset = editingPhone ? -.12 : Math.min(.6, span * .07);
    camera.top = span / 2 - offset;
    camera.bottom = -span / 2 - offset;
    camera.updateProjectionMatrix();
    renderer.setSize(width, height);
    setDetail(height * pixelRatio * 1.19 / span >= 90);
    dirty = true;
  }
  function setDetail(detail: boolean) {
    highDetail = detail;
    meshes.forEach((mesh, index) => { mesh.geometry = geometry(glyphs[index]!.character); });
  }
  function home(smooth = false) {
    if (smooth) { cameraGoal = new THREE.Vector3(2.6, targetY + 3.1, 13); dirty = true; return; }
    cameraGoal = undefined;
    camera.position.set(2.6, targetY + 3.1, 13);
    camera.zoom = 1;
    controls?.target.set(0, targetY, 0);
    camera.lookAt(0, targetY, 0);
    controls?.update();
    camera.updateProjectionMatrix();
    dirty = true;
  }
  function view(action: 'left' | 'right' | 'home') {
    if (action === 'home') home(true);
    else {
      const offset = (cameraGoal ?? camera.position).clone().sub(controls?.target ?? new THREE.Vector3(0, targetY, 0));
      offset.applyAxisAngle(new THREE.Vector3(0, 1, 0), action === 'left' ? -.12 : .12);
      const spherical = new THREE.Spherical().setFromVector3(offset);
      spherical.theta = THREE.MathUtils.clamp(spherical.theta, controls?.minAzimuthAngle ?? -.45, controls?.maxAzimuthAngle ?? .45);
      offset.setFromSpherical(spherical);
      cameraGoal = offset.add(controls?.target ?? new THREE.Vector3(0, targetY, 0));
      dirty = true;
    }
  }
  function keydown(event: KeyboardEvent) {
    if (event.key === ' ') { event.preventDefault(); kick(); onInteract(); }
    if (event.key === 'ArrowLeft' || event.key === 'ArrowRight' || event.key === 'Home') {
      event.preventDefault();
      view(event.key === 'Home' ? 'home' : event.key === 'ArrowLeft' ? 'left' : 'right');
    }
  }
  function kick(index = Math.floor(glyphs.length / 2)) {
    if (disposed || lost) return;
    playing = true;
    audio.active(!document.hidden);
    kickSource = index;
    kickTime = time;
    audio.pluck(index, 100, settings.motion, glyphs[index]!.x / horizontalSpan);
    dirty = true;
  }
  function pointerdown(event: PointerEvent) {
    pointerStart = { x: event.clientX, y: event.clientY };
    cameraGoal = undefined;
  }
  function pointercancel() { pointerStart = undefined; }
  function pointerup(event: PointerEvent) {
    const start = pointerStart;
    pointerStart = undefined;
    if (!start || Math.hypot(event.clientX - start.x, event.clientY - start.y) > 8 || lost) return;
    const bounds = host.getBoundingClientRect();
    pointer.set((event.clientX - bounds.left) / bounds.width * 2 - 1, -(event.clientY - bounds.top) / bounds.height * 2 + 1);
    raycaster.setFromCamera(pointer, camera);
    const hit = raycaster.intersectObjects(meshes, false)[0];
    if (!hit) return;
    onInteract();
    audio.active(!document.hidden);
    kick(meshes.indexOf(hit.object as THREE.Mesh));
  }
  function change() { dirty = true; }
  function visibility() { previous = 0; dirty = true; audio.active(playing && !document.hidden); }
  function contextLost(event: Event) {
    event.preventDefault();
    lost = true;
    audio.active(false);
    cancelAnimationFrame(frame);
    fail('The graphics context was interrupted. Reload to reopen the studio. Your phrase is still in the controls.');
  }
  function draw() {
    for (let i = 0; i < meshes.length; i++) {
      const transform = pose(glyphs[i]!, time, settings);
      const kick = springPulse(glyphs[i]!, glyphs[kickSource] ?? glyphs[0]!, time - kickTime);
      const mesh = meshes[i]!;
      mesh.position.set(transform.x, transform.y + kick, transform.z);
      mesh.rotation.set(transform.rx, transform.ry, transform.rz + kick * .3);
      mesh.scale.y = transform.scaleY;
      // Keep the moving silhouette above the podium instead of passing through it.
      mesh.updateMatrix();
      letterBounds.copy(mesh.geometry.boundingBox!).applyMatrix4(mesh.matrix);
      mesh.position.y += Math.max(0, -.14 - letterBounds.min.y);
    }
    renderer?.render(scene, camera);
  }
  function animate(now: number) {
    if (disposed || lost) return;
    frame = requestAnimationFrame(animate);
    const dt = previous ? Math.max(0, (now - previous) / 1000) : 0;
    previous = now;
    if (document.hidden) return;
    const before = time;
    time = advanceTime(time, dt, playing, true);
    if (playing && time > before && settings.energy > 0) {
      for (const glyph of glyphs) {
        const offset = settings.motion === 'bounce' ? 0 : settings.motion === 'ripple' ? Math.PI / 2 : -Math.PI / 2;
        const crest = (value: number) => Math.floor((wavePhase(glyph, value, settings.tempo) + offset) / (Math.PI * 2));
        if (crest(time) !== crest(before)) audio.pluck(glyph.index, settings.energy, settings.motion, glyph.x / horizontalSpan * 2);
      }
    }
    if (cameraGoal) {
      camera.position.lerp(cameraGoal, 1 - Math.exp(-Math.min(dt, .05) * 18));
      if (camera.position.distanceTo(cameraGoal) < .002) { camera.position.copy(cameraGoal); cameraGoal = undefined; }
      controls?.update();
      dirty = true;
    }
    if (playing || dirty) { draw(); dirty = false; }
    if (playing && dt > 0 && sampleFrames < 60) {
      sampleFrames++;
      sampleTime += dt;
      if (sampleFrames === 60 && sampleTime / sampleFrames > .027) {
        pixelRatio = Math.max(.7, Math.min(1, pixelRatio * .72));
        renderer?.setPixelRatio(pixelRatio);
        sun.shadow.mapSize.set(512, 512);
        sun.shadow.map?.dispose();
        sun.shadow.map = null;
        resize();
      }
    }
  }
  function dispose() {
    if (disposed) return;
    disposed = true;
    cancelAnimationFrame(frame);
    audio.dispose();
    observer?.disconnect();
    controls?.removeEventListener('change', change);
    controls?.dispose();
    host.removeEventListener('keydown', keydown);
    host.removeEventListener('pointerdown', pointerdown);
    host.removeEventListener('pointerup', pointerup);
    host.removeEventListener('pointercancel', pointercancel);
    document.removeEventListener('visibilitychange', visibility);
    renderer?.domElement.removeEventListener('webglcontextlost', contextLost);
    for (const resource of resources) resource.dispose();
    sun.dispose();
    renderer?.dispose();
    renderer?.domElement.remove();
    scene.clear();
  }
  try {
    renderer = new THREE.WebGLRenderer({ antialias: true, alpha: false });
    renderer.setPixelRatio(pixelRatio);
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.14;
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.domElement.setAttribute('aria-hidden', 'true');
    renderer.domElement.addEventListener('webglcontextlost', contextLost);
    host.append(renderer.domElement);
    controls = new OrbitControls(camera, renderer.domElement);
    controls.enablePan = false;
    controls.enableZoom = false;
    controls.enableDamping = false;
    controls.minAzimuthAngle = -.45;
    controls.maxAzimuthAngle = .45;
    controls.minPolarAngle = .95;
    controls.maxPolarAngle = 1.6;
    controls.addEventListener('change', change);
    observer = new ResizeObserver(resize);
    observer.observe(host);
    host.addEventListener('keydown', keydown);
    host.addEventListener('pointerdown', pointerdown);
    host.addEventListener('pointerup', pointerup);
    host.addEventListener('pointercancel', pointercancel);
    document.addEventListener('visibilitychange', visibility);
    rebuild();
    resize();
    frame = requestAnimationFrame(animate);
  } catch (error) { dispose(); throw error; }

  return {
    update(next) {
      const changedText = next.text !== settings.text;
      settings = next;
      const palette = palettes[settings.colorway];
      scene.background = new THREE.Color(palette.background);
      floorMaterial.color.set(palette.floor);
      stageMaterial.color.set(settings.colorway === 'after-hours' ? '#424e7b' : '#fff6eb');
      accentMaterial.color.set(palette.colors[0]);

      for (let i = 0; i < letterMaterials.length; i++) {
        letterMaterials[i]!.color.set(palette.colors[i]!);
        sideMaterials[i]!.color.set(palette.colors[i]!).multiplyScalar(.79);
      }
      if (changedText) rebuild();
      dirty = true;
    },
    play(value) { playing = value; previous = 0; dirty = true; audio.active(value && !document.hidden && !lost); },
    rewind() { time = 1.25; kickTime = -100; home(); dirty = true; },
    kick,
    sound: (value) => audio.enable(value),
    view,
    async print() {
      if (!renderer || disposed || lost) throw new Error('The 3D scene is unavailable.');
      const size = renderer.getSize(new THREE.Vector2());
      const ratio = renderer.getPixelRatio();
      const detail = highDetail;
      const frustum = { left: camera.left, right: camera.right, top: camera.top, bottom: camera.bottom };
      try {
        const printSpan = Math.max(10.24, horizontalSpan);
        camera.left = -printSpan / 2;
        camera.right = printSpan / 2;
        camera.top = printSpan / 3.2;
        camera.bottom = -camera.top;
        camera.updateProjectionMatrix();
        renderer.setPixelRatio(1);
        renderer.setSize(1920, 1200, false);
        setDetail(true);
        draw();
        const canvas = document.createElement('canvas');
        canvas.width = 1920;
        canvas.height = 1200;
        const context = canvas.getContext('2d');
        if (!context) throw new Error('Image canvas unavailable.');
        context.drawImage(renderer.domElement, 0, 0);
        return await new Promise<Blob>((resolve, reject) => canvas.toBlob((blob) => blob ? resolve(blob) : reject(new Error('Image encoding failed.')), 'image/png'));
      } finally {
        if (!disposed) {
          setDetail(detail);
          renderer.setPixelRatio(ratio);
          renderer.setSize(size.x, size.y, false);
          Object.assign(camera, frustum);
          camera.updateProjectionMatrix();
          dirty = true;
        }
      }
    },
    dispose,
  };
}
