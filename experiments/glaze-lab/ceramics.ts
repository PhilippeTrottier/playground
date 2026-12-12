import {
  LatheGeometry, Mesh, OrthographicCamera, PlaneGeometry, Raycaster,
  Scene, ShaderMaterial, SplineCurve, Vector2, Vector3, WebGLRenderer,
  DataTexture, LinearFilter, RedFormat, RepeatWrapping, Color,
} from 'three';
import { height, width } from './field.ts';
import { colors, threshold } from './core.ts';
import type { Settings, Form } from './core.ts';

// Radius and height of the clay wall, from the foot to the rolled lip.
const profiles: Record<Form, number[][]> = {
  jar: [[.45, .09], [.55, .16], [.71, .41], [.82, .81], [.83, 1.12],
    [.765, 1.39], [.61, 1.57], [.42, 1.7], [.38, 1.8], [.4, 1.9]],
  flask: [[.42, .09], [.56, .16], [.66, .35], [.685, .64], [.64, .89],
    [.51, 1.08], [.28, 1.26], [.21, 1.46], [.2, 1.77], [.236, 1.94]],
  cup: [[.51, .09], [.62, .16], [.678, .32], [.704, .81], [.764, 1.36], [.82, 1.65]],
};

function vessel(form: Form) {
  const curve = new SplineCurve(profiles[form].map(([r, h]) => new Vector2(r, h)));
  const outer = curve.getSpacedPoints(80);
  const foot = outer[0]!.x;
  const lip = outer[80]!;
  const points = [
    new Vector2(.005, 0), new Vector2(foot - .035, 0), new Vector2(foot - .012, .016),
    new Vector2(foot - .012, .074), ...outer,
  ];
  // Continue the cross-section back down inside the hollow, including its floor.
  for (let i = 1; i <= 12; i++) {
    const angle = Math.PI * i / 12;
    points.push(new Vector2(lip.x + .033 * (Math.cos(angle) - 1), lip.y + .033 * Math.sin(angle)));
  }
  for (let i = 79; i > 4; i -= i > 61 ? 1 : 5) points.push(new Vector2(outer[i]!.x - .066, outer[i]!.y));
  points.push(new Vector2(foot - .08, .17), new Vector2(0, .17));
  const geometry = new LatheGeometry(points, 96, -Math.PI);
  const uv = geometry.getAttribute('uv');
  for (let i = 0; i < uv.count; i++) {
    // v = 0 at the lip and 1 at the foot. Keep the clay beyond the print.
    uv.setY(i, (84 - i % points.length) / 80);
  }
  return { geometry, foot, center: (lip.y + .03) / 2 };
}

const vertexShader = `
varying vec2 st;
varying vec3 n;
varying vec3 local;
void main(){
  st = uv;
  n = normalMatrix * normal;
  local = position;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.);
}`;

// Studio lighting in display space. Keep the ink swatches exact on the flat
// proof, then add directional bounce, rough clay and strip reflections in 3D.
const fragmentShader = `
uniform sampler2D field;
uniform vec3 ink;
uniform vec3 base;
uniform float cutoff;
uniform bool flatView;
uniform vec3 brush;
varying vec2 st;
varying vec3 n;
varying vec3 local;

float grain(vec3 p){
  p = fract(p * vec3(.1031,.1030,.0973));
  p += dot(p,p.yxz+33.33);
  return fract((p.x+p.y)*p.z);
}
void main(){
  vec2 uv = flatView ? vec2(st.x,1.-st.y)*5.-2. : st;
  float s = texture2D(field, uv).r - cutoff;
  float aa = max(.0006, .6*fwidth(s));
  float onInk = smoothstep(-aa,aa,s);
  vec3 glaze = mix(base,ink,onInk);
  vec2 dist = abs(fract(uv-brush.xy+.5)-.5)*vec2(192.,96.);
  float ring = length(dist)-brush.z;
  float px = max(.001, fwidth(ring));
  float stroke = brush.z>0. ? 1.-smoothstep(1.2,2.,abs(ring)/px) : 0.;
  vec3 edgeColor = vec3(smoothstep(-.2,.2,ring/px));
  if(flatView) {
    vec2 outside = abs(uv-.5)-.5;
    float ghost = step(0.,max(outside.x,outside.y));
    vec3 proof = mix(glaze,vec3(.91,.86,.79),.79*ghost);
    gl_FragColor = vec4(mix(proof,edgeColor,stroke),1.);
    return;
  }

  float y = local.y;
  vec3 N = normalize(n);
  vec3 clay = vec3(.84,.53,.32);
  float inside = smoothstep(.07,.5,-st.y);
  float band = clamp(min(st.y,1.-st.y)*130.,0.,1.);
  if(st.y<0.) glaze = mix(base,ink,.18);
  if(st.y>1.) glaze = clay;
  // Thin double slip lines at the neck and above the exposed foot.
  float margin = min(st.y,1.-st.y);
  if(margin>=0. && margin<.024) {
    float line = st.y > .5 ? 0. : smoothstep(.006,.008,margin)*(1.-smoothstep(.012,.014,margin));
    glaze = mix(ink,base,line);
  }
  float g = grain(floor(local*225.));
  float wheel = sin(y*185.+sin(y*64.)*.6);
  N.y += wheel*.006 + .022*(g-.5);
  N = normalize(N);
  float light = dot(N,normalize(vec3(-.65,.75,.66)));
  float occlusion = (1.-inside*.73)*(.52+.48*smoothstep(.0,.32,y));
  vec3 ambient = vec3(.56,.52,.54) + .09*(1.-N.z);
  vec3 color = glaze*(ambient + vec3(.54,.54,.49)*smoothstep(-.42,.94,light));
  color += vec3(.22,.105,.055)*max(0.,-N.y)*(1.-inside);
  color += vec3(.17,.15,.12)*smoothstep(.56,1.,N.x);
  color *= .98+.033*g+.009*wheel;
  color *= 1.-.12*smoothstep(.987,.999,g);
  color *= 1.-.075*(1.-smoothstep(.0,.028,abs(s)))*band;
  vec2 d = N.xy-vec2(-.38,.32);
  float strip = exp(-dot(d*d,vec2(76.,8.)));
  float window = (1.-smoothstep(.055,.087,abs(d.x)))*(1.-smoothstep(.19,.27,abs(d.y)));
  float edge = pow(1.-clamp(N.z,0.,1.),3.);
  float shine = .18*strip+.24*window+.18*edge+.09*exp(-pow(abs(N.x-.85)*15.,2.));
  shine += .55*pow(max(0.,dot(N,normalize(vec3(-.21,.79,.59)))),95.);
  color = mix(color,vec3(1.,.98,.91),shine*(st.y>1.?.1:1.));
  gl_FragColor = vec4(mix(color * occlusion,edgeColor,stroke*step(.024,margin)),1.);
}`;

// A stone turntable with a contact shadow. The foot radius follows the form.
const plinthShader = `
uniform float foot;
varying vec3 local;
varying vec3 n;
void main(){
  float x=local.x, y=local.y, z=local.z;
  float grit = fract(sin(dot(floor(local*230.), vec3(31.5,91.4,14.7)))*843.27);
  vec3 stone = vec3(.94,.82,.66) - x*vec3(.055,.079,.086);
  float top = smoothstep(.06,.89,normalize(n).y);
  float r=length(local.xz);
  float contact = 1.-smoothstep(foot-.08,foot+.19,r);
  float shadowAmount = 1.-smoothstep(.43,1.09,length(vec2((x-.54)*.84,z+.07)));
  stone *= .73+.27*top;
  stone *= 1.-.045*(1.-smoothstep(.001,.005,abs(y+.06)));
  stone *= 1.-.25*shadowAmount-.48*contact;
  stone *= .965+.07*grit;
  gl_FragColor = vec4(stone,1.);
}`;

export function createStudio(canvas: HTMLCanvasElement, samples: Uint8Array, lost: () => void) {
  const renderer = new WebGLRenderer({ canvas, antialias: true, alpha: true });
  const field = new DataTexture(samples, width, height, RedFormat);
  field.magFilter = field.minFilter = LinearFilter;
  field.wrapS = field.wrapT = RepeatWrapping;
  const brush = new Vector3(0, 0, -1);
  const uniforms = {
    brush: { value: brush },
    field: { value: field }, ink: { value: new Color() }, base: { value: new Color() },
    cutoff: { value: .35 }, flatView: { value: false },
  };
  const material = new ShaderMaterial({ uniforms, vertexShader, fragmentShader });
  const foot = { value: .45 };
  const stone = new ShaderMaterial({ uniforms: { foot }, vertexShader, fragmentShader: plinthShader });
  const wheel = new Mesh(new LatheGeometry([
    new Vector2(1.28, -2), new Vector2(1.28, -.15), new Vector2(1.28, -.035), new Vector2(1.27, -.012),
    new Vector2(1.25, -.002), new Vector2(1.21, 0), new Vector2(0, 0),
  ], 128), stone);
  const sheet = new Mesh(new PlaneGeometry(10, 5), material);
  const scene = new Scene();
  const camera = new OrthographicCamera(-1, 1, 1, -1, .01, 20);
  const cast = new Raycaster();
  const pointer = new Vector2();
  let current: Form = 'jar';
  let model = vessel(current);
  const pot = new Mesh(model.geometry, material);
  let aspect = 1, pixels = 600;
  let flat = false;
  let disposed = false;

  function onLost(event: Event) {
    event.preventDefault();
    if (!disposed) lost();
  }
  function dispose() {
    disposed = true;
    canvas.removeEventListener('webglcontextlost', onLost);
    for (const item of [pot.geometry, wheel.geometry, sheet.geometry, material, stone, field, renderer]) item.dispose();
  }

  function frame() {
    const space = Math.max(.42, 1 - 178 / pixels);
    const span = flat ? Math.max(1 / space, 2.14 / aspect) : Math.max(2.12 / space, 2.18 / aspect);
    camera.top = span / 2;
    camera.bottom = -span / 2;
    camera.right = span * aspect / 2;
    camera.left = -camera.right;
    const center = (flat ? 0 : model.center) - 20 * span / pixels;
    camera.position.set(0, center + (flat ? 0 : 1.1), 6);
    camera.lookAt(new Vector3(0, center, 0));
    camera.updateProjectionMatrix();
    camera.updateMatrixWorld();
  }

  try {
    canvas.addEventListener('webglcontextlost', onLost);
    scene.add(wheel, pot, sheet);
    return {
      dispose,
      resize(w: number, h: number, quality: number) {
        aspect = w / h; pixels = h;
        const scale = Math.min(devicePixelRatio, 2, Math.sqrt(1_600_000 / (w * h))) * quality;
        renderer.setSize(w * scale, h * scale, false);
        frame();
      },
      configure(settings: Settings, tile: boolean) {
        if (current !== settings.form) {
          current = settings.form;
          model = vessel(current);
          pot.geometry.dispose();
          pot.geometry = model.geometry;
          foot.value = model.foot;
        }
        const palette = colors(settings);
        uniforms.ink.value.set(palette.foreground).convertLinearToSRGB();
        uniforms.base.value.set(palette.background).convertLinearToSRGB();
        uniforms.cutoff.value = threshold(settings.density);
        uniforms.flatView.value = flat = tile;
        sheet.visible = flat;
        wheel.visible = pot.visible = !flat;
        frame();
      },
      render(turn: number, changed: boolean) {
        if (changed) field.needsUpdate = true;
        pot.rotation.y = turn;
        renderer.render(scene, camera);
      },
      cursor(point: { x: number; y: number } | undefined, radius: number) {
        if (!point) brush.z = -1;
        else brush.set((point.x + .5) / width, (point.y + .5) / height, radius);
      },
      pick(x: number, y: number) {
        cast.setFromCamera(pointer.set(x * 2 - 1, 1 - y * 2), camera);
        const uv = cast.intersectObject(flat ? sheet : pot, false)[0]?.uv;
        if (!uv || (!flat && (uv.y < .024 || uv.y > .976))) return;
        if (flat) {
          uv.multiplyScalar(5).subScalar(2);
          if (uv.x < 0 || uv.x > 1 || uv.y < 0 || uv.y > 1) return;
        }
        return { x: uv.x * width - .5, y: (flat ? 1 - uv.y : uv.y) * height - .5 };
      },
    };
  } catch (error) {
    dispose();
    throw error;
  }
}
