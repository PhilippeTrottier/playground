import { fragment, vertex } from './shaders.ts';
import { allocateResources } from './resources.ts';
import { drawingSize, nextQuality, nextTime, palettes } from './settings.ts';
import type { Scene } from './settings.ts';
import { addWake, advanceWakes, approach } from './interaction.ts';
import type { Point, Wake } from './interaction.ts';

export interface Renderer {
  update(scene: Scene): void;
  play(playing: boolean): void;
  pointer(x: number, y: number): void;
  ripple(x: number, y: number, strength?: number): void;
  time(): number;
  resetPointer(): void;
  capture(): Promise<Blob>;
  destroy(): void;
}

export function createRenderer(
  canvas: HTMLCanvasElement,
  initial: Scene,
  onLost: () => void,
): Renderer {
  const gl = canvas.getContext('webgl2', {
    alpha: false,
    antialias: false,
    powerPreference: 'low-power',
    preserveDrawingBuffer: false,
  });
  if (!gl) throw new Error('WebGL 2 is unavailable. Try a browser with hardware graphics enabled.');
  const context: WebGL2RenderingContext = gl;
  function compile(type: number, source: string): WebGLShader {
    const shader = context.createShader(type);
    if (!shader) throw new Error('Could not allocate a shader.');
    context.shaderSource(shader, source);
    context.compileShader(shader);
    if (!context.getShaderParameter(shader, context.COMPILE_STATUS)) {
      const log = context.getShaderInfoLog(shader);
      context.deleteShader(shader);
      throw new Error(`Could not compile the liquid-light shader: ${log ?? 'unknown error'}`);
    }
    return shader;
  }
  const { program, buffer } = allocateResources(context);
  let vert: WebGLShader | undefined;
  let frag: WebGLShader | undefined;
  try {
    vert = compile(context.VERTEX_SHADER, vertex);
    frag = compile(context.FRAGMENT_SHADER, fragment);
    context.attachShader(program, vert);
    context.attachShader(program, frag);
    context.linkProgram(program);
    if (!context.getProgramParameter(program, context.LINK_STATUS))
      throw new Error('Could not link the liquid-light shader.');
  } catch (error) {
    context.deleteBuffer(buffer);
    context.deleteProgram(program);
    throw error;
  } finally {
    if (vert) context.deleteShader(vert);
    if (frag) context.deleteShader(frag);
  }
  context.useProgram(program);
  context.bindBuffer(context.ARRAY_BUFFER, buffer);
  context.bufferData(
    context.ARRAY_BUFFER,
    new Float32Array([-1, -1, 3, -1, -1, 3]),
    context.STATIC_DRAW,
  );
  const position = context.getAttribLocation(program, 'a_position');
  context.enableVertexAttribArray(position);
  context.vertexAttribPointer(position, 2, context.FLOAT, false, 0, 0);
  const uniforms = {
    resolution: context.getUniformLocation(program, 'u_resolution'),
    pointer: context.getUniformLocation(program, 'u_pointer'),
    time: context.getUniformLocation(program, 'u_time'),
    seed: context.getUniformLocation(program, 'u_seed'),
    scale: context.getUniformLocation(program, 'u_scale'),
    palette: context.getUniformLocation(program, 'u_palette'),
    wakes: context.getUniformLocation(program, 'u_wakes[0]'),
  };
  let scene = initial;
  let time = initial.time;
  let pointer: Point = [0, 0];
  let target: Point = [0, 0];
  let wakes: Wake[] = [];
  const wakeData = new Float32Array(12);
  let playing = false;
  let frame = 0;
  let last = 0;
  let destroyed = false;
  let quality = 1;
  let sampleTime = 0;
  let sampleFrames = 0;

  function draw(): void {
    if (destroyed || context.isContextLost()) return;
    const [width, height] = drawingSize(
      canvas.clientWidth,
      canvas.clientHeight,
      window.devicePixelRatio,
      quality,
    );
    if (canvas.width !== width || canvas.height !== height) {
      canvas.width = width;
      canvas.height = height;
    }
    context.viewport(0, 0, width, height);
    context.uniform2f(uniforms.resolution, width, height);
    context.uniform2f(uniforms.pointer, ...pointer);
    context.uniform1f(uniforms.time, time);
    context.uniform1f(uniforms.seed, scene.seed % 10_000);
    context.uniform1f(uniforms.scale, scene.scale);
    context.uniform1i(uniforms.palette, palettes.indexOf(scene.palette));
    wakeData.fill(0);
    wakes.forEach((wake, index) => {
      wakeData.set([...wake.point, wake.age, wake.strength], index * 4);
    });
    context.uniform4fv(uniforms.wakes, wakeData);
    context.drawArrays(context.TRIANGLES, 0, 3);
  }
  function tick(now: number): void {
    if (!playing || destroyed || document.hidden) return;
    const elapsed = last ? now - last : 0;
    const seconds = Math.min(elapsed / 1_000, 0.05);
    if (elapsed > 0 && elapsed < 250) {
      sampleTime += elapsed;
      sampleFrames++;
      if (sampleFrames >= 60) {
        quality = nextQuality(quality, sampleTime / sampleFrames);
        sampleFrames = 0;
        sampleTime = 0;
      }
    }
    time = nextTime(time, seconds, scene.speed);
    pointer = approach(pointer, target, seconds);
    wakes = advanceWakes(wakes, seconds);
    last = now;
    draw();
    frame = requestAnimationFrame(tick);
  }
  function resume(): void {
    cancelAnimationFrame(frame);
    last = 0;
    sampleFrames = 0;
    sampleTime = 0;
    if (playing && !document.hidden && !destroyed) frame = requestAnimationFrame(tick);
  }
  function visibility(): void {
    resume();
  }
  function lost(event: Event): void {
    event.preventDefault();
    cancelAnimationFrame(frame);
    onLost();
  }
  const observer = new ResizeObserver(draw);
  observer.observe(canvas);
  canvas.addEventListener('webglcontextlost', lost);
  document.addEventListener('visibilitychange', visibility);
  draw();
  return {
    update(next) {
      if (next.time !== scene.time || next.seed !== scene.seed) {
        time = next.time;
        wakes = [];
      }
      scene = next;
      draw();
    },
    play(value) {
      playing = value;
      // Stills and shared links use the full budget, independent of adaptive playback history.
      if (!value && quality !== 1) {
        quality = 1;
        draw();
      }
      resume();
    },
    pointer(x, y) {
      target = [Math.max(-1, Math.min(1, x)), Math.max(-1, Math.min(1, y))];
      if (!playing) {
        pointer = target;
        draw();
      }
    },
    ripple(x, y, strength = 1) {
      wakes = addWake(wakes, [x, y], strength);
      if (!playing) draw();
    },
    resetPointer() {
      pointer = [0, 0];
      target = [0, 0];
      wakes = [];
      draw();
    },
    time: () => time,
    capture: () =>
      new Promise((resolve, reject) => {
        draw();
        canvas.toBlob(
          (blob) => (blob ? resolve(blob) : reject(new Error('Could not export this frame.'))),
          'image/png',
        );
      }),
    destroy() {
      destroyed = true;
      cancelAnimationFrame(frame);
      observer.disconnect();
      canvas.removeEventListener('webglcontextlost', lost);
      document.removeEventListener('visibilitychange', visibility);
      context.deleteBuffer(buffer);
      context.deleteProgram(program);
    },
  };
}
