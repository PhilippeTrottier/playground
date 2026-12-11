import { DURATION, inkColor, positionAt, traceIndex } from "./core.ts";
import type { Ink, Settings, Trace } from "./core.ts";

/** The accumulated ink is painted once; only new segments and the pen move each display frame. */
export function createDrawingRenderer(
  canvas: HTMLCanvasElement,
  pen: SVGGElement,
  tail: SVGLineElement,
  trace: Trace,
  settings: Settings,
  ink: Ink,
) {
  const available = canvas.getContext("2d");
  if (!available) throw new Error("Drawing is unavailable in this browser. SVG export is still available.");
  const context = available;
  let index = -1;
  let time = 0;

  function render(nextTime: number) {
    time = nextTime;
    const end = traceIndex(trace, time);
    if (index > end || index < 0) {
      context.clearRect(0, 0, 800, 800);
      index = 0;
    }
    if (index < end) {
      context.lineWidth = 0.85;
      context.lineCap = "round";
      context.lineJoin = "round";
      let color = "";
      for (let i = index + 1; i <= end; i++) {
        const nextColor = inkColor(ink, i * trace.step);
        if (nextColor !== color) {
          if (color) context.stroke();
          color = nextColor;
          context.strokeStyle = color;
          context.beginPath();
          const previous = trace.points[i - 1]!;
          context.moveTo(previous.x, previous.y);
        }
        const point = trace.points[i]!;
        context.lineTo(point.x, point.y);
      }
      context.stroke();
      index = end;
    }
    const point = positionAt(settings, time);
    const sampled = trace.points[end]!;
    const color = inkColor(ink, time);
    pen.setAttribute("transform", `translate(${point.x} ${point.y})`);
    pen.setAttribute("color", color);
    pen.style.display = time < DURATION ? "" : "none";
    tail.setAttribute("x1", String(sampled.x));
    tail.setAttribute("y1", String(sampled.y));
    tail.setAttribute("x2", String(point.x));
    tail.setAttribute("y2", String(point.y));
    tail.setAttribute("stroke", color);
  }

  function resize() {
    const pixels = Math.max(1, Math.round(canvas.clientWidth * Math.min(window.devicePixelRatio || 1, 2)));
    if (canvas.width !== pixels || canvas.height !== pixels) {
      canvas.width = pixels;
      canvas.height = pixels;
      context.setTransform(pixels / 800, 0, 0, pixels / 800, 0, 0);
      index = -1;
      render(time);
    }
  }
  const observer = new ResizeObserver(resize);
  observer.observe(canvas);
  resize();
  return { render, dispose: () => observer.disconnect() };
}

/** The optional mechanism diagram shares the drawing's display clock rather than the text readout. */
export function updateInstrument(svg: SVGSVGElement, settings: Settings, time: number) {
  const point = positionAt(settings, time);
  const across = String(48 + point.across * 29);
  const along = String(144 + point.along * 29);
  svg.querySelector('[data-motion="across-line"]')?.setAttribute("x2", across);
  svg.querySelector('[data-motion="along-line"]')?.setAttribute("x2", along);
  svg.querySelector('[data-motion="across-bob"]')?.setAttribute("cx", across);
  svg.querySelector('[data-motion="along-bob"]')?.setAttribute("cx", along);
  svg.querySelector('[data-motion="table"]')?.setAttribute("transform", `rotate(${point.angle * 180 / Math.PI} 244 51)`);
  const pen = svg.querySelector('[data-motion="table-pen"]');
  pen?.setAttribute("cx", String(244 + (point.x - 400) / 13));
  pen?.setAttribute("cy", String(51 + (point.y - 400) / 13));
}
