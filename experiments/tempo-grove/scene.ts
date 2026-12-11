import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { advance, colors, notes, preset, swing } from './core.ts';
import type { Settings } from './core.ts';

export interface GroveScene {
  update(settings: Settings): void;
  play(value: boolean): void;
  rewind(): void;
  camera(action: 'left' | 'right' | 'home'): void;
  select(index: number): void;
  dispose(): void;
}

export function createGroveScene(
  host: HTMLDivElement,
  callbacks: { strike(voice: number): void; beat(beat: number): void; select(voice: number): void; fail(message: string): void },
): GroveScene {
  const scene = new THREE.Scene();
  scene.background = new THREE.Color('#f7e9d9');
  scene.fog = new THREE.Fog('#f7e9d9', 22, 65);
  const camera = new THREE.PerspectiveCamera(36, 1, .1, 100);
  const resources = new Set<THREE.BufferGeometry | THREE.Material | THREE.Texture>();
  const pendulums: THREE.Group[] = [];
  const bobs: THREE.Mesh[] = [];
  const markers: THREE.Mesh[] = [];
  const halos: THREE.Mesh[] = [];
  const gears: THREE.Group[] = [];
  const lastStrike = [-100, -100, -100, -100, -100];
  const lengths = [2.65, 3.05, 3.45, 3.05, 2.65];
  const labels: { context: CanvasRenderingContext2D; texture: THREE.CanvasTexture }[] = [];
  let settings = preset('Tide');
  let playing = false;
  let beat = 0;
  let previous = 0;
  let frame = 0;
  let drawFrame = 0;
  let dirty = true;
  let disposed = false;
  let lost = false;
  let selected = 0;
  let lastReadout = -1;
  let sampledFrames = 0;
  let sampledSeconds = 0;
  let pixelRatio = Math.min(window.devicePixelRatio, 1.5);
  let down: { x: number; y: number } | undefined;
  let renderer: THREE.WebGLRenderer | undefined;
  let controls: OrbitControls | undefined;
  let observer: ResizeObserver | undefined;
  const raycaster = new THREE.Raycaster();
  const pointer = new THREE.Vector2();
  function own<T extends THREE.BufferGeometry | THREE.Material | THREE.Texture>(resource: T): T { resources.add(resource); return resource; }
  function material(color: string, metalness = 0, roughness = .4) {
    return own(new THREE.MeshStandardMaterial({ color, metalness, roughness }));
  }
  const navy = material('#203a50', .38);
  const brass = material('#e9ad39', .65, .26);
  const ivory = material('#fff9e8', .08, .66);
  const rod = material('#b2c3bd', .75, .3);
  const sphere = own(new THREE.SphereGeometry(.35, 24, 16));
  const ring = own(new THREE.TorusGeometry(.46, .025, 8, 48));
  function mesh(geometry: THREE.BufferGeometry, mat: THREE.Material, x: number, y: number, z: number, parent: THREE.Object3D = scene) {
    const item = new THREE.Mesh(geometry, mat);
    item.position.set(x, y, z);
    item.castShadow = true;
    item.receiveShadow = true;
    parent.add(item);
    return item;
  }
  scene.add(new THREE.HemisphereLight('#fff9e7', '#708bb0', 2.5));
  const sun = new THREE.DirectionalLight('#fff3cf', 3.7);
  sun.position.set(-4, 10, 7);
  sun.castShadow = true;
  sun.shadow.mapSize.set(1024, 1024);
  Object.assign(sun.shadow.camera, { left: -7, right: 7, top: 7, bottom: -7, near: 1, far: 25 });
  sun.shadow.normalBias = .03;
  sun.shadow.bias = -.0002;
  scene.add(sun);
  const rimLight = new THREE.DirectionalLight('#aad5ff', 1.6);
  rimLight.position.set(4, 5, -7);
  scene.add(rimLight);
  const floor = mesh(own(new THREE.PlaneGeometry(200, 200)), material('#f2e1cc', 0, .85), 0, -.23, 0);
  floor.castShadow = false;
  floor.rotation.x = -Math.PI / 2;
  const base = mesh(own(new THREE.CylinderGeometry(5.1, 5.2, .26, 80)), navy, 0, -.08, 0);
  base.castShadow = false;
  base.scale.z = .66;
  const platform = mesh(own(new THREE.CylinderGeometry(4.95, 5, .12, 80)), ivory, 0, .1, 0);
  platform.castShadow = false;
  platform.scale.z = .66;
  for (const x of [-3.75, 3.75]) {
    mesh(own(new THREE.CylinderGeometry(.13, .18, 5.25, 16)), navy, x, 2.8, 0);
    const foot = mesh(own(new THREE.CylinderGeometry(.35, .4, .2, 24)), brass, x, .27, 0);
    foot.scale.z = 1.3;
    mesh(own(new THREE.SphereGeometry(.21, 16, 12)), brass, x, 5.48, 0);
  }
  const beam = mesh(own(new THREE.CylinderGeometry(.12, .12, 7.5, 20)), brass, 0, 5.45, 0);
  beam.rotation.z = Math.PI / 2;
  const strut = mesh(own(new THREE.BoxGeometry(7.45, .16, .11)), navy, 0, 5.05, -.13);
  strut.castShadow = false;

  for (let index = 0; index < 5; index++) {
    const x = (index - 2) * 1.42;
    const color = colors[index]!;
    const length = lengths[index]!;
    const tint = material(color, .23, .25);
    const wheel = new THREE.Group();
    wheel.position.set(x, 5.45, .04);
    const wheelRim = mesh(own(new THREE.TorusGeometry(.28, .048, 8, 28)), tint, 0, 0, 0, wheel);
    wheelRim.castShadow = false;
    for (let spoke = 0; spoke < 3; spoke++) {
      const part = mesh(own(new THREE.BoxGeometry(.47, .035, .04)), brass, 0, 0, 0, wheel);
      part.rotation.z = spoke * Math.PI / 3;
    }
    scene.add(wheel);
    gears.push(wheel);
    const arm = new THREE.Group();
    arm.position.set(x, 5.17, 0);
    mesh(own(new THREE.CylinderGeometry(.022, .022, length, 8)), rod, 0, -length / 2, 0, arm);
    mesh(own(new THREE.CylinderGeometry(.065, .065, .3, 12)), brass, 0, -.17, 0, arm);
    const bob = mesh(sphere, tint, 0, -length, 0, arm);
    bob.scale.set(1, 1.1, 1);
    bob.userData['voice'] = index;
    bobs.push(bob);
    const belt = mesh(own(new THREE.TorusGeometry(.35, .035, 8, 32)), brass, 0, -length, 0, arm);
    belt.rotation.x = Math.PI / 2;
    const halo = mesh(ring, own(new THREE.MeshBasicMaterial({ color, transparent: true, opacity: .8 })), 0, -length, .03, arm);
    halos.push(halo);
    pendulums.push(arm);
    scene.add(arm);
    const track = mesh(own(new THREE.BoxGeometry(.018, .008, 3.8)), material('#c6c6b1'), x, .166, 0);
    track.castShadow = false;
    const marker = mesh(own(new THREE.CylinderGeometry(.28, .28, .06, 32)), tint, x, .2, 0);
    markers.push(marker);
    const markerRing = mesh(ring, material(color, .1), x, .17, 0);
    markerRing.rotation.x = Math.PI / 2;
    for (const z of [-1.75, 1.75]) {
      const stop = mesh(own(new THREE.BoxGeometry(.2, .01, .035)), brass, x, .175, z);
      stop.castShadow = false;
    }
    const canvas = document.createElement('canvas');
    canvas.width = 128;
    canvas.height = 64;
    const context = canvas.getContext('2d');
    if (!context) { dispose(); throw new Error('Canvas labels unavailable.'); }
    const texture = own(new THREE.CanvasTexture(canvas));
    texture.colorSpace = THREE.SRGBColorSpace;
    labels.push({ context, texture });
    const label = mesh(own(new THREE.PlaneGeometry(.8, .4)), own(new THREE.MeshBasicMaterial({ map: texture, transparent: true, depthWrite: false })), x, .18, 2.3);
    label.rotation.x = -Math.PI / 2;
    label.castShadow = false;
  }

  function updateLabels() {
    labels.forEach(({ context, texture }, index) => {
      context.clearRect(0, 0, 128, 64);
      context.fillStyle = '#203a50';
      context.font = 'bold 35px sans-serif';
      context.textAlign = 'center';
      context.fillText(notes[settings.voices[index]!.note]!.name, 64, 45);
      texture.needsUpdate = true;
    });
  }
  function home() {
    camera.position.set(7.2, 6.5, 11.7);
    controls?.target.set(0, 2.55, 0);
    controls?.update();
    dirty = true;
  }
  function controlCamera(action: 'left' | 'right' | 'home') {
    if (action === 'home') home();
    else if (controls) {
      camera.position.sub(controls.target).applyAxisAngle(new THREE.Vector3(0, 1, 0), action === 'left' ? -.3 : .3).add(controls.target);
      controls.update();
      dirty = true;
    }
  }
  function resize() {
    if (!renderer) return;
    const width = host.clientWidth;
    const height = host.clientHeight;
    if (!width || !height) return;
    camera.aspect = width / height;
    const verticalFov = camera.aspect < 1.1 ? 43 : 36;
    const portraitScale = Math.min(1, camera.aspect / 1.1);
    camera.fov = THREE.MathUtils.radToDeg(2 * Math.atan(Math.tan(THREE.MathUtils.degToRad(verticalFov) / 2) / portraitScale));
    camera.updateProjectionMatrix();
    renderer.setSize(width, height, false);
    dirty = true;
  }
  function contextLost(event: Event) {
    event.preventDefault();
    lost = true;
    cancelAnimationFrame(frame);
    callbacks.fail('The graphics connection was interrupted. Export your scene, then reload to reopen the sculpture.');
  }
  function visibility() { previous = 0; dirty = true; }
  function changeCamera() { dirty = true; }
  function pointerDown(event: PointerEvent) { down = { x: event.clientX, y: event.clientY }; }
  function pointerUp(event: PointerEvent) {
    if (!down || Math.hypot(event.clientX - down.x, event.clientY - down.y) > 7) { down = undefined; return; }
    down = undefined;
    const bounds = host.getBoundingClientRect();
    pointer.set((event.clientX - bounds.left) / bounds.width * 2 - 1, -(event.clientY - bounds.top) / bounds.height * 2 + 1);
    raycaster.setFromCamera(pointer, camera);
    const hit = raycaster.intersectObjects(bobs)[0];
    if (hit) callbacks.select(hit.object.userData['voice'] as number);
  }
  function keyDown(event: KeyboardEvent) {
    if (event.target !== host) return;
    if (event.key === 'ArrowLeft' || event.key === 'ArrowRight' || event.key === 'Home') {
      event.preventDefault();
      controlCamera(event.key === 'Home' ? 'home' : event.key === 'ArrowLeft' ? 'left' : 'right');
    }
  }
  function animate(timestamp: number) {
    if (disposed || lost) return;
    frame = requestAnimationFrame(animate);
    if (document.hidden) { previous = 0; return; }
    const elapsed = previous ? (timestamp - previous) / 1000 : 0;
    const dt = Math.min(elapsed, .05);
    previous = timestamp;
    if (playing && elapsed > 0 && sampledFrames < 80) {
      sampledSeconds += elapsed;
      sampledFrames++;
      if (sampledFrames === 80 && sampledSeconds / sampledFrames > .027) {
        pixelRatio = Math.min(.85, pixelRatio * .8);
        renderer?.setPixelRatio(pixelRatio);
        sun.shadow.mapSize.set(512, 512);
        sun.shadow.map?.dispose();
        sun.shadow.map = null;
        resize();
      }
    }
    if (playing) {
      const next = advance(settings, beat, dt);
      beat = next.beat;
      for (const strike of next.strikes) {
        lastStrike[strike.voice] = strike.beat;
        callbacks.strike(strike.voice);
      }
      dirty = true;
    }
    if (dirty) {
      for (let index = 0; index < 5; index++) {
        const voice = settings.voices[index]!;
        pendulums[index]!.rotation.x = swing(settings, index, beat);
        gears[index]!.rotation.z = -Math.PI * 2 * (beat * voice.cycles / 16 + voice.offset / 8);
        const flash = playing ? Math.max(0, 1 - (beat - lastStrike[index]!) * 3) : 0;
        const bobMaterial = bobs[index]!.material as THREE.MeshStandardMaterial;
        bobMaterial.emissive.set(colors[index]!);
        bobMaterial.emissiveIntensity = flash * .7;
        bobMaterial.color.set(voice.enabled ? colors[index]! : '#a8b1b3');
        const markerMaterial = markers[index]!.material as THREE.MeshStandardMaterial;
        markerMaterial.emissive.set(colors[index]!);
        markerMaterial.emissiveIntensity = flash * 1.8;
        markers[index]!.scale.setScalar(1 + flash * .22);
        halos[index]!.visible = selected === index;
      }
      controls?.update();
      renderer?.render(scene, camera);
      host.dataset['drawFrame'] = String(++drawFrame);
      dirty = false;
    }
    if (Math.abs(beat - lastReadout) > .1 || lastReadout < 0) {
      callbacks.beat(beat);
      lastReadout = beat;
    }
  }
  function dispose() {
    if (disposed) return;
    disposed = true;
    cancelAnimationFrame(frame);
    observer?.disconnect();
    controls?.removeEventListener('change', changeCamera);
    controls?.dispose();
    document.removeEventListener('visibilitychange', visibility);
    host.removeEventListener('pointerdown', pointerDown);
    host.removeEventListener('pointerup', pointerUp);
    host.removeEventListener('keydown', keyDown);
    renderer?.domElement.removeEventListener('webglcontextlost', contextLost);
    for (const resource of resources) resource.dispose();
    sun.dispose();
    renderer?.dispose();
    renderer?.domElement.remove();
    scene.clear();
  }
  try {
    renderer = new THREE.WebGLRenderer({ antialias: true });
    renderer.setPixelRatio(pixelRatio);
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.05;
    renderer.domElement.setAttribute('aria-hidden', 'true');
    renderer.domElement.addEventListener('webglcontextlost', contextLost);
    host.append(renderer.domElement);
    controls = new OrbitControls(camera, renderer.domElement);
    controls.enablePan = false;
    controls.enableDamping = false;
    controls.minDistance = 11;
    controls.maxDistance = 24;
    controls.minPolarAngle = .3;
    controls.maxPolarAngle = Math.PI / 2 - .04;
    controls.addEventListener('change', changeCamera);
    host.addEventListener('pointerdown', pointerDown);
    host.addEventListener('pointerup', pointerUp);
    host.addEventListener('keydown', keyDown);
    document.addEventListener('visibilitychange', visibility);
    observer = new ResizeObserver(resize);
    observer.observe(host);
    updateLabels();
    home();
    resize();
    frame = requestAnimationFrame(animate);
  } catch (error) { dispose(); throw error; }
  return {
    update(next) { settings = next; updateLabels(); dirty = true; },
    play(value) { playing = value; previous = 0; dirty = true; },
    rewind() { beat = 0; previous = 0; lastReadout = -1; lastStrike.fill(-100); dirty = true; },
    camera: controlCamera,
    select(index) { selected = index; dirty = true; },
    dispose,
  };
}
