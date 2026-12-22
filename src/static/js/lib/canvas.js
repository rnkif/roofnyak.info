import { download, facts, fmtBytes } from "/js/ui.js";
import { canvasBlob, extensions } from "/js/lib/image.js";

export async function saveCanvas(canvas, name, type = "image/png") {
  let source = canvas;
  if (type === "image/jpeg") {
    source = document.createElement("canvas");
    source.width = canvas.width;
    source.height = canvas.height;
    const context = source.getContext("2d");
    context.fillStyle = "#ffffff";
    context.fillRect(0, 0, source.width, source.height);
    context.drawImage(canvas, 0, 0);
  }
  download(await canvasBlob(source, type, 0.92), `${name}.${extensions[type]}`);
}

const estimates = new WeakMap();

export function canvasFacts(element, canvas, type = "image/png", rows = []) {
  const label = type === "image/jpeg" ? "JPG" : "PNG";
  const base = [["розмір", `${canvas.width} × ${canvas.height}`], ...rows];
  facts(element, [...base, ["файл", `${label},рахую…`]]);
  const token = {};
  estimates.set(element, token);
  setTimeout(async () => {
    if (estimates.get(element) !== token) return;
    const blob = await canvasBlob(canvas, type, 0.92);
    if (estimates.get(element) === token) facts(element, [...base, ["файл", `${label},≈ ${fmtBytes(blob.size)}`]]);
  }, 500);
}

export function resample(source, width, height) {
  let current = source;
  let currentWidth = source.naturalWidth || source.width;
  let currentHeight = source.naturalHeight || source.height;
  while (currentWidth / 2 >= width && currentHeight / 2 >= height) {
    currentWidth = Math.round(currentWidth / 2);
    currentHeight = Math.round(currentHeight / 2);
    current = draw(current, currentWidth, currentHeight);
  }
  return draw(current, width, height);
}

function draw(source, width, height) {
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(width));
  canvas.height = Math.max(1, Math.round(height));
  const context = canvas.getContext("2d");
  context.imageSmoothingQuality = "high";
  context.drawImage(source, 0, 0, canvas.width, canvas.height);
  return canvas;
}

export function fitSize(width, height, max) {
  const scale = Math.min(1, max / Math.max(width, height));
  return [Math.max(1, Math.round(width * scale)), Math.max(1, Math.round(height * scale))];
}

export function pointerPosition(event, canvas) {
  const rect = canvas.getBoundingClientRect();
  return {
    x: ((event.clientX - rect.left) * canvas.width) / rect.width,
    y: ((event.clientY - rect.top) * canvas.height) / rect.height,
  };
}

export function screenPixel(canvas) {
  return canvas.width / canvas.getBoundingClientRect().width;
}

export function wrapLines(context, text, maxWidth) {
  const lines = [];
  for (const paragraph of text.split("\n")) {
    let line = "";
    for (const word of paragraph.split(/\s+/).filter(Boolean)) {
      const candidate = line ? `${line} ${word}` : word;
      if (line && context.measureText(candidate).width > maxWidth) {
        lines.push(line);
        line = word;
      } else {
        line = candidate;
      }
    }
    lines.push(line);
  }
  return lines;
}
