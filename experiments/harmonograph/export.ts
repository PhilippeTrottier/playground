import { activeStudy, boundedTime, inks, traceIndex } from "./core.ts";
import type { Scene, Trace } from "./core.ts";

export function pngBlob(scene: Scene, trace: Trace): Promise<Blob> {
  const canvas = document.createElement("canvas");
  canvas.width = 1800;
  canvas.height = 1800;
  const context = canvas.getContext("2d");
  if (!context)
    return Promise.reject(
      new Error(
        "Image export is unavailable in this browser. Try SVG instead.",
      ),
    );
  context.scale(2.25, 2.25);
  context.fillStyle = "#fffdf5";
  context.fillRect(0, 0, 800, 800);
  context.strokeStyle = "#d9d3c4";
  context.lineWidth = 1;
  context.strokeRect(25, 25, 750, 750);
  context.fillStyle = "#3a4945";
  context.font = "16px Georgia, serif";
  context.fillText(
    `Harmonograph / ${activeStudy(scene.settings)?.name ?? "Custom study"}`,
    48,
    59,
  );
  context.fillStyle = "#657169";
  context.font = "10px monospace";
  context.textAlign = "right";
  context.fillText("A STUDY IN MOTION", 752, 59);
  context.textAlign = "left";
  context.beginPath();
  trace.points
    .slice(0, traceIndex(trace, scene.time) + 1)
    .forEach((point, index) => {
      if (index === 0) context.moveTo(point.x, point.y);
      else context.lineTo(point.x, point.y);
    });
  context.strokeStyle =
    inks.find((ink) => ink.id === scene.ink)?.color ?? inks[0].color;
  context.lineWidth = 0.8;
  context.lineCap = "round";
  context.lineJoin = "round";
  context.stroke();
  context.font = "9px monospace";
  context.fillText(
    `${scene.settings.x}:${scene.settings.y} / turn ${scene.settings.turn.toFixed(3)} / decay ${scene.settings.decay.toFixed(3)} / phase ${scene.settings.phase}° / ${boundedTime(scene.time).toFixed(1)} s`,
    48,
    750,
  );
  return new Promise((resolve, reject) => {
    canvas.toBlob((blob) => {
      if (blob) resolve(blob);
      else
        reject(new Error("The image could not be encoded. Try SVG instead."));
    }, "image/png");
  });
}

export function download(blob: Blob, name: string): void {
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = name;
  link.click();
  // The download has captured the Blob URL before it is released.
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}
