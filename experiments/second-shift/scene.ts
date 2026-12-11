import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { cogPosition, snapshot } from './core.ts';
import type { Game } from './core.ts';

interface Options {
  read(): { game: Game; alpha: number };
  advance(seconds: number): void;
  fail(message: string): void;
}
export interface FactoryScene { dispose(): void }

export function createFactoryScene(host: HTMLDivElement, options: Options): FactoryScene {
  const scene = new THREE.Scene();
  scene.background = new THREE.Color('#193c50');
  scene.fog = new THREE.Fog('#193c50', 34, 72);
  const camera = new THREE.OrthographicCamera(-12, 12, 5, -5, .1, 90);
  const resources = new Set<THREE.BufferGeometry | THREE.Material | THREE.Texture>();
  const roomResources = new Set<THREE.BufferGeometry>();
  let renderer: THREE.WebGLRenderer | undefined;
  let observer: ResizeObserver | undefined;
  let frame = 0;
  let previousTime = 0;
  let disposed = false;
  let lost = false;
  let currentRoom = '';
  let previousSerial = -1;
  let feedback = 10;
  let frameCount = 0;
  let cameraX = 8;
  let visibleWidth = 20;
  let clock = 0;
  const media = window.matchMedia('(prefers-reduced-motion: reduce)');
  let reduced = media.matches;
  const world = new THREE.Group(); scene.add(world);
  const roomGroup = new THREE.Group(); world.add(roomGroup);
  const dynamic = new THREE.Group(); world.add(dynamic);
  function own<T extends THREE.BufferGeometry | THREE.Material | THREE.Texture>(value: T): T { resources.add(value); return value; }
  function mat(color: string, glow = '#000000') {
    return own(new THREE.MeshStandardMaterial({ color, roughness: .55, metalness: .22, emissive: glow, emissiveIntensity: .6 }));
  }
  const navy = mat('#16364c');
  const dark = mat('#244d65');
  const teal = mat('#26bba6');
  const mint = mat('#a1f3cc', '#185b39');
  const coral = mat('#ff795f');
  const gold = mat('#ffc44b');
  const cream = mat('#fff0c8');
  const purple = mat('#7876c0');
  const backBrass = mat('#887653');
  const windowMat = mat('#286467');
  const tealGlow = mat('#53e6dc', '#0a9b9b');
  const lampMat = mat('#fff6c9', '#ffd47b');
  const box = own(new THREE.BoxGeometry(1, 1, 1));
  const sphere = own(new THREE.SphereGeometry(1, 12, 8));
  const cylinder = own(new THREE.CylinderGeometry(1, 1, 1, 16));
  const torus = own(new THREE.TorusGeometry(1, .13, 6, 24));
  const cogGeometry = own(new THREE.CylinderGeometry(.34, .34, .14, 12));
  const haloGeometry = own(new THREE.TorusGeometry(.54, .025, 5, 24));
  const shadeGeometry = own(new THREE.ConeGeometry(.5, .3, 12));
  const stampGeometry = own(new THREE.OctahedronGeometry(.24));
  // One shared draw per gear, rather than a draw for each tooth and spoke.
  const gearParts: THREE.BufferGeometry[] = [torus.clone().scale(.72, .72, .72), cylinder.clone().rotateX(Math.PI / 2).scale(.22, .22, .25)];
  for (let index = 0; index < 12; index++) {
    const angle = index / 12 * Math.PI * 2;
    gearParts.push(box.clone().scale(.38, .25, .24).rotateZ(angle).translate(Math.cos(angle) * .83, Math.sin(angle) * .83, 0));
  }
  for (let index = 0; index < 4; index++) gearParts.push(box.clone().scale(1.4, .12, .17).rotateZ(index * Math.PI / 4));
  const gearGeometry = own(mergeGeometries(gearParts));
  gearParts.forEach((part) => part.dispose());
  function mesh(geometry: THREE.BufferGeometry, material: THREE.Material, x: number, y: number, z: number, parent: THREE.Group = roomGroup) {
    const object = new THREE.Mesh(geometry, material); object.position.set(x, y, z); parent.add(object); return object;
  }
  function block(material: THREE.Material, x: number, y: number, z: number, sx: number, sy: number, sz: number, parent = roomGroup) {
    const object = mesh(box, material, x, y, z, parent); object.scale.set(sx, sy, sz); return object;
  }
  function batchStatic(group: THREE.Group) {
    const parts = new Map<THREE.Material, THREE.BufferGeometry[]>();
    for (const child of [...group.children]) {
      if (!(child instanceof THREE.Mesh) || Array.isArray(child.material)) continue;
      child.updateMatrix();
      const material = child.material as THREE.Material;
      const geometry = (child.geometry as THREE.BufferGeometry).clone().applyMatrix4(child.matrix);
      const list = parts.get(material) ?? []; list.push(geometry); parts.set(material, list); group.remove(child);
    }
    for (const [material, geometries] of parts) {
      const geometry = own(mergeGeometries(geometries)); roomResources.add(geometry);
      mesh(geometry, material, 0, 0, 0, group); geometries.forEach((part) => part.dispose());
    }
  }
  function gear(radius: number, material: THREE.Material, parent = roomGroup) {
    const group = new THREE.Group(); parent.add(group);
    mesh(gearGeometry, material, 0, 0, 0, group).scale.setScalar(radius);
    return group;
  }
  function arrow(material: THREE.Material, direction: number, x: number, y: number, z: number, parent = roomGroup) {
    const group = new THREE.Group(); group.position.set(x, y, z); group.scale.x = direction; parent.add(group);
    block(material, -.1, 0, 0, .65, .09, .08, group);
    const upper = block(material, .18, .12, 0, .38, .09, .08, group); upper.rotation.z = -.7;
    const lower = block(material, .18, -.12, 0, .38, .09, .08, group); lower.rotation.z = .7;
    return group;
  }
  scene.add(new THREE.HemisphereLight('#cbf4ed', '#273455', 2.2));
  const keyLight = new THREE.DirectionalLight('#ffda9d', 3.7); keyLight.position.set(-8, 15, 12); scene.add(keyLight);
  const fillLight = new THREE.DirectionalLight('#78dce6', 2.1); fillLight.position.set(18, 8, -5); scene.add(fillLight);

  // A tiny mechanical courier with a winding key and an expressive two-eye visor.
  const robot = new THREE.Group(); dynamic.add(robot);
  const torso = block(gold, 0, .48, 0, .55, .5, .42, robot);
  const chest = block(cream, 0, .5, .23, .35, .27, .04, robot);
  const badge = mesh(cylinder, coral, 0, .51, .27, robot); badge.rotation.x = Math.PI / 2; badge.scale.set(.07, .03, .07);
  const head = mesh(sphere, gold, 0, .87, 0, robot); head.scale.set(.36, .31, .29);
  block(navy, 0, .87, .245, .49, .18, .11, robot);
  for (const sign of [-1, 1]) {
    const eye = mesh(sphere, mint, sign * .115, .88, .31, robot); eye.scale.set(.045, .055, .025);
  }
  block(gold, 0, 1.19, 0, .04, .13, .04, robot);
  const antenna = mesh(sphere, coral, 0, 1.28, 0, robot); antenna.scale.setScalar(.085);
  const feet = [-1, 1].map((sign) => {
    const group = new THREE.Group(); group.position.set(sign * .16, .25, 0); robot.add(group);
    block(dark, 0, -.07, 0, .12, .25, .15, group);
    block(coral, 0, -.2, .06, .21, .15, .32, group); return group;
  });
  const arms = [-1, 1].map((sign) => {
    const arm = block(teal, sign * .37, .45, 0, .16, .34, .17, robot); arm.rotation.z = sign * .15; return arm;
  });
  const windingKey = new THREE.Group(); windingKey.position.set(0, .55, -.35); robot.add(windingKey);
  block(cream, 0, 0, 0, .08, .35, .08, windingKey);
  for (const sign of [-1, 1]) {
    const loop = mesh(torus, cream, sign * .13, .19, 0, windingKey); loop.scale.setScalar(.12);
  }
  const shadow = mesh(own(new THREE.CircleGeometry(.45, 24)), own(new THREE.MeshBasicMaterial({ color: '#112b36', transparent: true, opacity: .3, depthWrite: false })), 0, .015, 0, dynamic);
  shadow.rotation.x = -Math.PI / 2;

  let platforms: THREE.Group[] = [];
  let liftIndicators: (THREE.Group | null)[] = [];
  let arrows: THREE.Group[][] = [];
  let cogs: THREE.Group[] = [];
  let stamps: THREE.Mesh[] = [];
  let gears: THREE.Group[] = [];
  let saws: THREE.Group[] = [];
  let exitLight: THREE.Mesh | undefined;
  let flag: THREE.Mesh | undefined;
  let exitArrow: THREE.Group | undefined;
  let sockets: THREE.Mesh[] = [];
  const burst = Array.from({ length: 16 }, (_, index) => {
    const particle = mesh(own(new THREE.OctahedronGeometry(.065)), [gold, mint, coral, cream][index % 4]!, 0, 0, 0, dynamic);
    return particle;
  });
  const burstOrigin = new THREE.Vector3();

  function buildRoom(game: Game) {
    roomResources.forEach((resource) => { resource.dispose(); resources.delete(resource); }); roomResources.clear();
    roomGroup.clear(); platforms = []; liftIndicators = []; arrows = []; cogs = []; stamps = []; gears = []; saws = []; sockets = [];
    const definition = game.course[game.room]!;
    const backdrop = new THREE.Group(); roomGroup.add(backdrop);
    // Deep wall, glazed windows, brass piping, and giant working gears.
    block(navy, definition.width / 2, 2, -4.8, definition.width + 30, 20, 1, backdrop);
    block(dark, definition.width / 2, -.8, -3.8, definition.width + 12, .18, .2, backdrop);
    for (let x = -8; x < definition.width + 12; x += 5.5) {
      block(dark, x, 3.7, -4.05, .22, 10, .45, backdrop);
      block(windowMat, x + 2.5, 5.3, -4.2, 3.4, 2.7, .08, backdrop);
      block(dark, x + 2.5, 5.3, -4.1, .13, 2.8, .12, backdrop);
      block(dark, x + 2.5, 5.3, -4.1, 3.5, .13, .12, backdrop);
      block(gold, x, 7.3, -3.2, 5.3, .12, .15, backdrop);
      block(gold, x + .3, 4.8, -3.1, .1, 5, .1, backdrop);
      const backGear = gear(1.5, x % 11 === -8 ? purple : dark);
      backGear.position.set(x + 1.6, 1.8, -3); gears.push(backGear);
      const smallGear = gear(.8, backBrass); smallGear.position.set(x + 3.5, 2.9, -2.9); gears.push(smallGear);
      block(navy, x + 2, 6.9, -1.7, .04, .8, .04, backdrop);
      const lamp = mesh(cylinder, lampMat, x + 2, 6.45, -1.7, backdrop); lamp.scale.set(.3, .13, .3);
      const shade = mesh(shadeGeometry, coral, x + 2, 6.65, -1.7, backdrop); shade.rotation.x = Math.PI;
    }
    batchStatic(backdrop);
    for (const [platformIndex, platform] of definition.platforms.entries()) {
      const group = new THREE.Group(); group.position.x = platform.x; roomGroup.add(group);
      const isLift = !!platform.lift;
      block(isLift ? coral : purple, platform.width / 2, -.32, 0, platform.width, .6, 1.2, group);
      block(isLift ? gold : teal, platform.width / 2, -.07, 0, platform.width, .14, 1.25, group);
      block(navy, platform.width / 2, -.36, .64, platform.width - .15, .22, .06, group);
      for (let x = .3; x < platform.width; x += .65) {
        const bolt = mesh(sphere, gold, x, -.36, .68, group); bolt.scale.setScalar(.045);
      }
      const platformArrows: THREE.Group[] = [];
      let indicator: THREE.Group | null = null;
      if (platform.belt) {
        block(navy, platform.width / 2, -.005, 0, platform.width - .12, .015, .9, group);
        for (let x = .65; x < platform.width - .15; x += 1.2) {
          const a = arrow(gold, 1, x, -.31, .7, group); a.scale.setScalar(.65); platformArrows.push(a);
        }
        for (const x of [.25, platform.width - .25]) {
          const roller = mesh(cylinder, coral, x, -.16, 0, group); roller.rotation.x = Math.PI / 2; roller.scale.set(.14, 1.3, .14);
        }
      }
      if (isLift) {
        const lift = platform.lift!;
        for (const x of [platform.x + .2, platform.x + platform.width - .2]) {
          block(gold, x, (lift.low + lift.high) / 2, -.85, .07, lift.high - lift.low + 1.1, .07);
          block(navy, x, (lift.low + lift.high) / 2, -.95, .24, lift.high - lift.low + 1.4, .14);
        }
        indicator = arrow(cream, 1, platform.width / 2, -.32, .72, group);
        indicator.rotation.z = Math.PI / 2;
      } else {
        block(dark, platform.width / 2, -2.3, -.4, Math.min(1.3, platform.width * .4), 3.6, 1.1, group);
        const brace = block(coral, platform.width * .3, -1, -.3, .16, 1.5, .2, group); brace.rotation.z = -.55;
      }
      group.position.y = platform.lift?.start ?? platform.y;
      batchStatic(group);
      platforms[platformIndex] = group; arrows.push(platformArrows); liftIndicators.push(indicator);
    }
    for (const cog of definition.cogs) {
      const group = gear(.38, gold); group.position.set(cog.x, cog.y, .2);
      const center = mesh(cogGeometry, cream, 0, 0, .02, group); center.rotation.x = Math.PI / 2; center.scale.setScalar(.33);
      mesh(haloGeometry, mint, 0, 0, -.1, group);
      cogs.push(group);
    }
    for (const stamp of definition.stamps) stamps.push(mesh(stampGeometry, mint, stamp.x, stamp.y, .25));
    for (const saw of definition.saws) {
      const group = gear(saw.radius, coral); group.position.set(saw.x, saw.y, .1); saws.push(group);
      block(dark, saw.x, (saw.y - 3.3) / 2, -.1, .15, saw.y + 3.3, .2);
    }
    const exit = definition.exit;
    for (const offset of [-.85, .85]) block(gold, exit.x + offset, exit.y + 1.1, -.25, .25, 2.4, .5);
    block(gold, exit.x, exit.y + 2.3, -.25, 1.95, .28, .55);
    exitLight = block(navy, exit.x, exit.y + 1.1, -.45, 1.45, 2.1, .13);
    exitArrow = arrow(tealGlow, 1, exit.x, exit.y + 2.85, .1);
    for (let index = 0; index < definition.cogs.length; index++) {
      const rivet = mesh(sphere, cream, exit.x - .65 + index * 1.3 / (definition.cogs.length - 1), exit.y + 2.35, .08); rivet.scale.setScalar(.075); sockets.push(rivet);
    }
    const point = definition.checkpoint;
    block(cream, point.x, point.y + .9, -.65, .06, 1.8, .06);
    flag = block(coral, point.x + .24, point.y + 1.55, -.65, .45, .36, .055);
    currentRoom = `${game.seed}:${game.difficulty}:${game.room}`;
    cameraX = Math.min(definition.width / 2, visibleWidth / 2 - .4);
  }
  function resize() {
    if (!renderer || disposed) return;
    const width = host.clientWidth, height = host.clientHeight;
    const aspect = width / Math.max(1, height);
    const viewHeight = aspect < 1.1 ? Math.max(9, 6.8 / aspect) : 8.2;
    visibleWidth = viewHeight * aspect;
    camera.left = -visibleWidth / 2; camera.right = visibleWidth / 2;
    camera.top = viewHeight / 2; camera.bottom = -viewHeight / 2; camera.updateProjectionMatrix();
    renderer.setSize(width, height, false);
  }
  function contextLost(event: Event) {
    event.preventDefault(); lost = true;
    options.fail('The graphics context was interrupted. Reload to reopen the factory.');
  }
  function motionChange() { reduced = media.matches; }
  function dispose() {
    if (disposed) return;
    disposed = true; cancelAnimationFrame(frame); observer?.disconnect();
    media.removeEventListener('change', motionChange);
    renderer?.domElement.removeEventListener('webglcontextlost', contextLost);
    resources.forEach((resource) => resource.dispose()); resources.clear();
    renderer?.dispose(); renderer?.domElement.remove();
  }
  try {
    renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.5));
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.domElement.setAttribute('aria-hidden', 'true');
    renderer.domElement.addEventListener('webglcontextlost', contextLost);
    host.append(renderer.domElement);
    observer = new ResizeObserver(resize); observer.observe(host); resize();
    media.addEventListener('change', motionChange);
    function animate(now: number) {
      if (disposed || lost) return;
      const elapsed = previousTime ? Math.min(.06, (now - previousTime) / 1000) : 0; previousTime = now;
      if (!document.hidden) {
        options.advance(elapsed);
        const { game, alpha } = options.read();
        if (`${game.seed}:${game.difficulty}:${game.room}` !== currentRoom) buildRoom(game);
        const active = !game.paused && game.phase === 'playing';
        if (active || game.phase === 'ready') clock += elapsed;
        feedback += elapsed;
        if (game.serial < previousSerial) previousSerial = -1;
        if (game.serial !== previousSerial) {
          const event = game.events.findLast((event) => event.id > previousSerial && ['cog', 'stamp', 'clear', 'reverse', 'retry', 'checkpoint'].includes(event.type));
          if (event) {
            feedback = 0; burstOrigin.set(event.x, event.y + .7, .4);
          }
          previousSerial = game.serial;
        }
        const definition = game.course[game.room]!;
        const x = THREE.MathUtils.lerp(game.previousX, game.x, alpha);
        const y = THREE.MathUtils.lerp(game.previousY, game.y, alpha);
        robot.position.set(x, y, .15);
        robot.rotation.y = THREE.MathUtils.damp(robot.rotation.y, game.facing * .3, 14, elapsed);
        robot.rotation.z = reduced ? 0 : Math.max(-.12, Math.min(.12, -game.vx * .018));
        const walk = active && game.grounded >= 0 ? Math.sin(game.time * 20) * Math.min(1, Math.abs(game.vx) / 3) : 0;
        feet[0]!.rotation.x = walk * .65; feet[1]!.rotation.x = -walk * .65;
        arms[0]!.rotation.x = -walk * .6; arms[1]!.rotation.x = walk * .6;
        torso.position.y = .48 + (reduced ? 0 : Math.abs(walk) * .015);
        chest.position.y = torso.position.y + .02;
        windingKey.rotation.z = reduced ? 0 : clock * game.direction * 2;
        robot.visible = game.flash <= 0 || Math.floor(game.flash * 15) % 2 === 0;
        const support = definition.platforms.findIndex((p, i) => x >= p.x && x <= p.x + p.width && game.lifts[i]!.y <= y + .1);
        shadow.visible = support >= 0;
        if (support >= 0) {
          shadow.position.set(x, game.lifts[support]!.y + .095, .1);
          shadow.scale.setScalar(Math.max(.35, 1 - Math.max(0, y - game.lifts[support]!.y) * .2));
        }
        for (const [index, group] of platforms.entries()) {
          const lift = game.lifts[index]!;
          group.position.y = THREE.MathUtils.lerp(lift.previous, lift.y, alpha);
          const beltDirection = (definition.platforms[index]!.belt ?? 0) * game.direction;
          for (const a of arrows[index]!) a.scale.x = .65 * beltDirection;
          const indicator = liftIndicators[index];
          if (indicator) indicator.rotation.z = Math.PI / 2 * lift.travel * game.direction;
        }
        for (const [index, cog] of cogs.entries()) {
          cog.visible = !game.collected[index];
          cog.rotation.z = reduced ? .3 : clock * 1.5;
          cog.position.y = cogPosition(game, definition.cogs[index]!).y + (reduced ? 0 : Math.sin(clock * 3 + index) * .06);
        }
        stamps.forEach((stamp, index) => { stamp.visible = !game.stamps[index]; stamp.rotation.y = reduced ? .3 : clock; });
        gears.forEach((g, i) => { g.rotation.z = reduced ? .2 : clock * game.direction * (i % 2 ? -.5 : .24); });
        saws.forEach((g) => { g.rotation.z = reduced ? 0 : clock * -4; });
        if (flag) flag.material = game.checkpoint ? mint : coral;
        const unlocked = game.collected.every(Boolean);
        sockets.forEach((socket, index) => { socket.material = game.collected[index] ? mint : cream; });
        if (exitLight) exitLight.material = unlocked ? mint : navy;
        if (exitArrow) exitArrow.position.y = definition.exit.y + 2.85 + (!reduced && unlocked ? Math.sin(clock * 4) * .08 : 0);
        burst.forEach((particle, index) => {
          particle.visible = !reduced && feedback < .65;
          if (!particle.visible) return;
          const angle = index / burst.length * Math.PI * 2;
          const radius = feedback * 3;
          particle.position.set(burstOrigin.x + Math.cos(angle) * radius, burstOrigin.y + Math.sin(angle) * radius - feedback * feedback, .5 + Math.sin(index * 3) * feedback);
          particle.scale.setScalar(1 - feedback / .65); particle.rotation.z = feedback * 8;
        });
        const half = visibleWidth / 2;
        const targetX = visibleWidth >= definition.width + 1 ? definition.width / 2 : Math.max(half - .6, Math.min(definition.width - half + .6, x + game.facing * 1.6));
        cameraX = reduced ? targetX : THREE.MathUtils.damp(cameraX, targetX, 5, elapsed);
        camera.position.set(cameraX, 5.6, 24); camera.lookAt(cameraX, 2.6, 0);
        renderer!.render(scene, camera);
        frameCount++;
        host.dataset['frame'] = String(frameCount);
        host.dataset['renderPosition'] = `${x.toFixed(4)},${y.toFixed(4)}`;
        host.dataset['drawCalls'] = String(renderer!.info.render.calls);
        host.dataset['simulation'] = JSON.stringify({ ...snapshot(game), collected: game.collected, stampsCollected: game.stamps });
      }
      frame = requestAnimationFrame(animate);
    }
    frame = requestAnimationFrame(animate);
  } catch (error) {
    dispose(); throw error;
  }
  return { dispose };
}
