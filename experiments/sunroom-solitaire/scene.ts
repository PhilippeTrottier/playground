import * as THREE from 'three';
import { rankName, suits } from './core.ts';
import type { Card, Game } from './core.ts';
import { cardPose } from './motion.ts';
import type { Pose } from './motion.ts';

export interface HitBox { x: number; y: number; width: number; height: number }
export interface TableScene {
  update(game: Game, paused: boolean, dealVersion: number): void;
  beginDrag(id: number, clientX: number, clientY: number): void;
  dragTo(clientX: number, clientY: number): void;
  releaseDrag(): void;
  hover(column: number | undefined): void;
  dispose(): void;
}
type Position = Pose;
interface VisualCard {
  mesh: THREE.Group;
  from: Position;
  target: Position;
  progress: number;
  delay: number;
  flying: boolean;
  faceShown: boolean;
}
const cardWidth = .96;
const cardHeight = 1.40;
const columnX = (column: number) => (column - 3) * 1.12;

export function createTable(
  host: HTMLDivElement,
  callbacks: { layout(boxes: HitBox[], stock: HitBox, discard: HitBox): void; settled(game: Game): void; fail(message: string): void },
): TableScene | null {
  const scene = new THREE.Scene();
  scene.background = new THREE.Color('#eedfc4');
  const camera = new THREE.OrthographicCamera(-6, 6, 5, -5, .1, 80);
  camera.position.set(0, 19, 4.0);
  camera.lookAt(0, 0, -.15);
  const resources = new Set<THREE.BufferGeometry | THREE.Material | THREE.Texture>();
  let renderer: THREE.WebGLRenderer | undefined;
  let shadow: THREE.LightShadow | undefined;
  let observer: ResizeObserver | undefined;
  let frame = 0;
  let last = 0;
  let time = 0;
  let qualityFrames = 0;
  let qualitySeconds = 0;
  let lowerQuality = false;
  let disposed = false;
  let lost = false;
  let dirty = true;
  let settling = false;
  let paused = false;
  let hovered: number | undefined;
  let current: Game | undefined;
  let dealVersion = -1;
  let dragged: number | undefined;
  const dragOffset = new THREE.Vector3();
  const raycaster = new THREE.Raycaster();
  const dragPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), -.7);
  let motionListener: (() => void) | undefined;
  let lossListener: ((event: Event) => void) | undefined;
  let portrait = false;
  const rowZ = (row: number) => portrait ? -4.2 + row : -2.45 + row * .47;
  const stockZ = () => portrait ? 3.5 : 2.05;
  const cloth: THREE.Mesh[] = [];
  let columns: HitBox[] = [];
  let stockBox: HitBox = { x: 0, y: 0, width: 0, height: 0 };
  const visuals: VisualCard[] = [];
  const confetti: THREE.Mesh[] = [];
  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)');
  function own<T extends THREE.BufferGeometry | THREE.Material | THREE.Texture>(value: T): T {
    resources.add(value);
    return value;
  }
  function dispose() {
    if (disposed) return;
    disposed = true;
    cancelAnimationFrame(frame);
    observer?.disconnect();
    if (motionListener) reduced.removeEventListener('change', motionListener);
    if (lossListener) renderer?.domElement.removeEventListener('webglcontextlost', lossListener);
    for (const resource of resources) resource.dispose();
    shadow?.dispose();
    renderer?.dispose();
    renderer?.domElement.remove();
  }
  function material(color: string, roughness = .7, metalness = 0) {
    return own(new THREE.MeshStandardMaterial({ color, roughness, metalness }));
  }
  function mesh(geometry: THREE.BufferGeometry, mat: THREE.Material, x: number, y: number, z: number) {
    const item = new THREE.Mesh(geometry, mat);
    item.position.set(x, y, z);
    item.castShadow = true;
    item.receiveShadow = true;
    scene.add(item);
    return item;
  }
  function rounded(width: number, height: number, radius: number, depth: number) {
    const x = -width / 2;
    const y = -height / 2;
    const shape = new THREE.Shape();
    shape.moveTo(x + radius, y);
    shape.lineTo(x + width - radius, y);
    shape.quadraticCurveTo(x + width, y, x + width, y + radius);
    shape.lineTo(x + width, y + height - radius);
    shape.quadraticCurveTo(x + width, y + height, x + width - radius, y + height);
    shape.lineTo(x + radius, y + height);
    shape.quadraticCurveTo(x, y + height, x, y + height - radius);
    shape.lineTo(x, y + radius);
    shape.quadraticCurveTo(x, y, x + radius, y);
    const geometry = own(new THREE.ExtrudeGeometry(shape, { depth, bevelEnabled: true, bevelSize: .07, bevelThickness: .05, bevelSegments: 3, curveSegments: 12 }));
    geometry.rotateX(-Math.PI / 2);
    return geometry;
  }
  try {
    const cream = material('#fff7df');
    const coral = material('#dc654d', .5);
    const gold = material('#f4bc55', .38, .45);
    const lightGreen = material('#9bc478');
    const wood = material('#b95d40', .55);
    scene.add(new THREE.HemisphereLight('#fff4db', '#6d9c93', 2.5));
    const sun = new THREE.DirectionalLight('#fff0cb', 3.2);
    shadow = sun.shadow;
    sun.position.set(-5, 13, 6);
    sun.castShadow = true;
    sun.shadow.mapSize.set(1024, 1024);
    Object.assign(sun.shadow.camera, { left: -8, right: 8, top: 8, bottom: -8, near: 1, far: 30 });
    sun.shadow.normalBias = .035;
    sun.shadow.bias = -.0002;
    scene.add(sun);
    const rim = new THREE.DirectionalLight('#c5e4df', 1.2);
    rim.position.set(5, 7, -5);
    scene.add(rim);
    mesh(own(new THREE.PlaneGeometry(200, 200)), material('#eedfc4'), 0, -.62, 0).rotation.x = -Math.PI / 2;
    cloth.push(mesh(rounded(10.8, 8.1, 1.65, .25), wood, 0, -.45, 0));
    cloth.push(mesh(rounded(10.35, 7.65, 1.5, .08), gold, 0, -.18, 0));
    cloth.push(mesh(rounded(10.20, 7.5, 1.43, .06), material('#30745e', .95), 0, -.08, 0));

    // A quiet geometric cloth keeps attention on the cards; no filler props.
    const stripe = own(new THREE.MeshBasicMaterial({ color: '#a4d0b3', transparent: true, opacity: .075, depthWrite: false }));
    const stripeGeometry = own(new THREE.PlaneGeometry(.018, 6.5));
    for (let index = -7; index <= 7; index++) {
      const line = mesh(stripeGeometry, stripe, index * .6, .003, -.05);
      line.rotation.x = -Math.PI / 2;
      line.castShadow = false;
      cloth.push(line);
    }

    function texture(card?: Card): THREE.CanvasTexture {
      const canvas = document.createElement('canvas');
      canvas.width = 256;
      canvas.height = 360;
      const context = canvas.getContext('2d');
      if (!context) throw new Error('Your browser could not create the card artwork.');
      context.fillStyle = card ? '#fff9e9' : '#dd674f';
      context.fillRect(0, 0, 256, 360);
      context.lineWidth = 4;
      context.strokeStyle = card ? '#e7d8ba' : '#ffe8bc';
      context.strokeRect(9, 9, 238, 342);
      if (card) {
        const ink = card.suit === 1 || card.suit === 3 ? '#c64339' : '#234f4b';
        context.fillStyle = ink;
        context.textBaseline = 'alphabetic';
        context.font = '700 80px Georgia, serif';
        context.fillText(rankName(card.rank), 17, 83);
        context.font = '67px Georgia, serif';
        context.fillText(suits[card.suit]!, card.rank === 10 ? 124 : 108, 80);
        context.textAlign = 'center';
        context.font = '120px Georgia, serif';
        context.fillText(suits[card.suit]!, 128, 238);
        context.save();
        context.translate(256, 360);
        context.rotate(Math.PI);
        context.textAlign = 'left';
        context.font = '700 38px Georgia, serif';
        context.fillText(`${rankName(card.rank)} ${suits[card.suit]!}`, 19, 48);
        context.restore();
      } else {
        context.strokeStyle = '#f4bd77';
        context.lineWidth = 2;
        for (let index = -360; index < 616; index += 24) {
          context.beginPath(); context.moveTo(index, 0); context.lineTo(index + 360, 360); context.stroke();
          context.beginPath(); context.moveTo(index, 0); context.lineTo(index - 360, 360); context.stroke();
        }
        context.fillStyle = '#fff0cc';
        context.beginPath(); context.arc(128, 180, 45, 0, Math.PI * 2); context.fill();
        context.fillStyle = '#dd674f';
        context.textAlign = 'center'; context.font = '56px Georgia, serif'; context.fillText('✦', 128, 199);
      }
      const map = own(new THREE.CanvasTexture(canvas));
      map.colorSpace = THREE.SRGBColorSpace;
      map.anisotropy = 4;
      return map;
    }
    const backMaterial = own(new THREE.MeshBasicMaterial({ map: texture(), toneMapped: false }));
    const side = material('#e8d6ae');
    const geometry = own(new THREE.BoxGeometry(cardWidth, .035, cardHeight));
    const printedFace = own(new THREE.PlaneGeometry(cardWidth, cardHeight));
    for (let id = 0; id < 52; id++) {
      const card: Card = { id, rank: id % 13 + 1, suit: Math.floor(id / 13) };
      // Keep printed ranks at their authored contrast while lit edges carry depth.
      const face = own(new THREE.MeshBasicMaterial({ map: texture(card), toneMapped: false }));
      const item = new THREE.Group();
      const body = new THREE.Mesh(geometry, side);
      body.castShadow = true;
      const front = new THREE.Mesh(printedFace, face);
      front.rotation.x = -Math.PI / 2;
      front.position.y = .019;
      const back = new THREE.Mesh(printedFace, backMaterial);
      back.rotation.x = Math.PI / 2;
      back.position.y = -.019;
      item.add(body, front, back);
      item.visible = false;
      scene.add(item);
      const start: Position = { x: -1.05, y: .6, z: stockZ(), rotation: Math.PI };
      visuals.push({ mesh: item, from: start, target: start, progress: 1, delay: 0, flying: false, faceShown: true });
    }
    const markerGeometry = own(new THREE.PlaneGeometry(cardWidth + .1, cardHeight + .1));
    const markers = Array.from({ length: 7 }, (_, column) => {
      const item = mesh(markerGeometry, gold, columnX(column), .02, rowZ(4));
      item.rotation.x = -Math.PI / 2;
      item.castShadow = false;
      return item;
    });
    for (let index = 0; index < 24; index++) {
      const bit = mesh(own(new THREE.BoxGeometry(.08, .018, .16)), [coral, gold, lightGreen, cream][index % 4]!, 0, 0, 0);
      bit.visible = false;
      bit.castShadow = false;
      confetti.push(bit);
    }
    function projectBox(x: number, y: number, z: number): HitBox {
      const point = new THREE.Vector3(x, y, z).project(camera);
      const top = new THREE.Vector3(x - cardWidth / 2, y, z - cardHeight / 2).project(camera);
      const bottom = new THREE.Vector3(x + cardWidth / 2, y, z + cardHeight / 2).project(camera);
      return {
        x: (point.x + 1) / 2 * host.clientWidth,
        y: (1 - point.y) / 2 * host.clientHeight,
        width: Math.abs(top.x - bottom.x) / 2 * host.clientWidth,
        height: Math.abs(top.y - bottom.y) / 2 * host.clientHeight,
      };
    }
    function layout() {
      columns = Array.from({ length: 7 }, (_, column) => {
        const row = Math.max(0, (current?.columns[column]?.length ?? 5) - 1);
        return projectBox(columnX(column), .06 + row * .045, rowZ(row));
      });
      stockBox = projectBox(-1.05, .38, stockZ());
      callbacks.layout(columns, stockBox, projectBox(.835, .18, stockZ()));
    }
    function resize() {
      if (!renderer || disposed) return;
      const width = host.clientWidth;
      const height = host.clientHeight;
      if (!width || !height) return;
      const aspect = width / height;
      const viewWidth = Math.max(8.25, 6.3 * aspect);
      const viewHeight = viewWidth / aspect;
      camera.left = -viewWidth / 2; camera.right = viewWidth / 2;
      camera.top = viewHeight / 2; camera.bottom = -viewHeight / 2;
      camera.updateProjectionMatrix();
      renderer.setSize(width, height);
      const nextPortrait = aspect < 1;
      if (portrait !== nextPortrait) {
        portrait = nextPortrait;
        for (const item of cloth) item.scale.z = portrait ? 1.4 : 1;
        if (current) update(current, paused, dealVersion);
      }
      layout();
      dirty = true;
    }
    function onLoss(event: Event) {
      event.preventDefault();
      lost = true;
      callbacks.fail('The graphics context was interrupted. Reload to return to the card table.');
    }
    function onMotionChange() { dirty = true; }
    function animate(now: number) {
      if (disposed || lost) return;
      frame = requestAnimationFrame(animate);
      const elapsed = last ? Math.max(0, (now - last) / 1000) : 0;
      const dt = Math.min(.1, elapsed);
      last = now;
      if (document.hidden) return;
      const activeMotion = dragged !== undefined || visuals.some((visual) => visual.mesh.visible && visual.progress < 1) || current?.status === 'won';
      if (!paused && activeMotion && !reduced.matches && renderer && !lowerQuality && elapsed < .25) {
        qualityFrames++;
        qualitySeconds += elapsed;
        if (qualityFrames >= 45 && qualitySeconds / qualityFrames > .028) {
          lowerQuality = true;
          renderer.shadowMap.enabled = false;
          renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1));
          for (const resource of resources) if (resource instanceof THREE.Material) resource.needsUpdate = true;
          resize();
        }
      }
      if (!paused) time += dt;
      let moving = false;
      const uncoveredDiscard = current?.waste.findLast((card) => visuals[card.id]?.progress === 1)?.id;
      for (const [id, visual] of visuals.entries()) {
        if (!visual.mesh.visible) continue;
        const turning = visual.progress < 1 || id === dragged;
        visual.mesh.children[1]!.visible = turning || ((visual.faceShown || id === uncoveredDiscard) && visual.target.rotation === 0);
        visual.mesh.children[2]!.visible = turning || (visual.faceShown && visual.target.rotation !== 0);
        if (id === dragged) {
          const angle = visual.target.rotation;
          visual.mesh.rotation.x = reduced.matches ? angle : angle + (visual.mesh.rotation.x - angle) * Math.max(0, 1 - dt * 14);
          moving = true;
          continue;
        }
        if (visual.progress < 1 && !paused) {
          visual.delay -= dt;
          if (visual.delay <= 0) visual.progress = Math.min(1, visual.progress + dt / .52);
          moving = true;
        }
        const t = reduced.matches ? 1 : visual.progress;
        const { mesh: item } = visual;
        const pose = cardPose(visual.from, visual.target, t, visual.flying ? .65 : 0);
        item.position.set(pose.x, pose.y, pose.z);
        item.rotation.set(pose.rotation, 0, visual.flying ? Math.sin(t * Math.PI) * -.08 : 0);
      }
      if (!reduced.matches && !paused) {
        if (current?.status === 'won') {
          for (let index = 0; index < confetti.length; index++) {
            const bit = confetti[index]!;
            bit.visible = true;
            const phase = (time * .5 + index * .61) % 3;
            bit.position.set(Math.sin(index * 7) * 4, 4.4 - phase * 1.4, Math.cos(index * 11) * 2.4);
            bit.rotation.set(time + index, index, time * 2);
          }
        }
      }
      if (dirty || moving || (!reduced.matches && !paused && current?.status === 'won')) {
        if (renderer) renderer.shadowMap.needsUpdate = dirty || moving;
        renderer?.render(scene, camera);
        dirty = false;
      }
      if (settling && !paused && dragged === undefined && current && visuals.every((visual) => !visual.mesh.visible || reduced.matches || visual.progress === 1)) {
        settling = false;
        callbacks.settled(current);
      }
    }
    function update(game: Game, isPaused: boolean, version: number) {
      const initial = !current;
      const newDeal = initial || version !== dealVersion;
      dealVersion = version;
      if (newDeal || isPaused) releaseDrag();
      const targets = new Map<number, Position>();
      const visible = new Set<number>();
      game.columns.forEach((column, col) => column.forEach((card, row) => {
        visible.add(card.id);
        targets.set(card.id, { x: columnX(col), y: .07 + row * .045, z: rowZ(row), rotation: 0 });
      }));
      game.stock.forEach((card, index) => {
        visible.add(card.id);
        targets.set(card.id, { x: -1.05, y: .06 + index * .02, z: stockZ(), rotation: Math.PI });
      });
      // Keep transfers alive even when several moves arrive before they land.
      game.waste.forEach((card, index) => {
        visible.add(card.id);
        targets.set(card.id, { x: .8 + (index % 3) * .035, y: .06 + index * .012, z: stockZ(), rotation: 0 });
      });
      for (let id = 0; id < visuals.length; id++) {
        const visual = visuals[id]!;
        const target = targets.get(id);
        if (!target) continue;
        visual.faceShown = game.columns.some((column) => column.some((card) => card.id === id)) || game.stock.at(-1)?.id === id || game.waste.at(-1)?.id === id;
        const changed = newDeal || JSON.stringify(visual.target) !== JSON.stringify(target);
        visual.mesh.visible = visible.has(id);
        if (changed) {
          visual.from = initial ? { x: -1.05, y: .7, z: stockZ(), rotation: Math.PI } : {
            x: visual.mesh.position.x, y: visual.mesh.position.y, z: visual.mesh.position.z, rotation: visual.mesh.rotation.x,
          };
          visual.target = target;
          visual.progress = reduced.matches || isPaused ? 1 : 0;
          visual.delay = newDeal ? Math.max(0, id % 7) * .035 : 0;
          visual.flying = true;
        }
      }
      current = game;
      settling = true;
      paused = isPaused;
      for (const bit of confetti) bit.visible = false;
      refreshMarkers();
      layout();
      dirty = true;
    }
    function refreshMarkers() {
      for (let col = 0; col < markers.length; col++) {
        const row = Math.max(0, (current?.columns[col]?.length ?? 5) - 1);
        const marker = markers[col]!;
        marker.position.set(columnX(col), .04 + row * .045, rowZ(row));
        marker.visible = !!current?.columns[col]?.length && col === hovered;
      }
      dirty = true;
    }
    function pointOnTable(clientX: number, clientY: number) {
      const rect = host.getBoundingClientRect();
      raycaster.setFromCamera(new THREE.Vector2((clientX - rect.left) / rect.width * 2 - 1, 1 - (clientY - rect.top) / rect.height * 2), camera);
      return raycaster.ray.intersectPlane(dragPlane, new THREE.Vector3());
    }
    function beginDrag(id: number, clientX: number, clientY: number) {
      if (paused || !visuals[id]?.mesh.visible) return;
      const point = pointOnTable(clientX, clientY);
      if (!point) return;
      dragged = id;
      const item = visuals[id].mesh;
      dragOffset.copy(item.position).sub(point);
      dragOffset.y = 0;
      item.rotation.z = -.025;
      dirty = true;
    }
    function dragTo(clientX: number, clientY: number) {
      if (dragged === undefined) return;
      const point = pointOnTable(clientX, clientY);
      if (point) visuals[dragged]!.mesh.position.copy(point.add(dragOffset));
      dirty = true;
    }
    function releaseDrag() {
      if (dragged === undefined) return;
      const visual = visuals[dragged]!;
      visual.from = { x: visual.mesh.position.x, y: visual.mesh.position.y, z: visual.mesh.position.z, rotation: visual.mesh.rotation.x };
      visual.progress = reduced.matches ? 1 : 0;
      visual.delay = 0;
      visual.flying = false;
      dragged = undefined;
      dirty = true;
    }
    renderer = new THREE.WebGLRenderer({ antialias: true, alpha: false });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.5));
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.autoUpdate = false;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.05;
    renderer.domElement.setAttribute('aria-hidden', 'true');
    lossListener = onLoss;
    motionListener = onMotionChange;
    renderer.domElement.addEventListener('webglcontextlost', lossListener);
    reduced.addEventListener('change', motionListener);
    host.prepend(renderer.domElement);
    observer = new ResizeObserver(resize);
    observer.observe(host);
    resize();
    frame = requestAnimationFrame(animate);
    return { update, beginDrag, dragTo, releaseDrag, hover(column) { hovered = column; refreshMarkers(); }, dispose };
  } catch {
    dispose();
    callbacks.fail('This card table needs WebGL 2. Enable graphics acceleration in a current browser, then reload.');
    return null;
  }
}
