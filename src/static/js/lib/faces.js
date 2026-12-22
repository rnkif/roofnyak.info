import { transformers, fetchModel } from "/js/lib/ml.js";

const sessions = {};

export async function onnxSession(url) {
  if (!sessions[url]) {
    const { ort } = await transformers();
    sessions[url] = ort.InferenceSession.create(await fetchModel(url, () => {}), { executionProviders: ["wasm"] });
  }
  return sessions[url];
}

export function bgrTensor(ort, source, region, width, height) {
  const canvas = new OffscreenCanvas(width, height);
  const context = canvas.getContext("2d", { willReadFrequently: true });
  const scale = Math.min(width / region.w, height / region.h);
  context.drawImage(source, region.x, region.y, region.w, region.h, 0, 0, region.w * scale, region.h * scale);
  const pixels = context.getImageData(0, 0, width, height).data;
  const plane = width * height;
  const data = new Float32Array(plane * 3);
  for (let i = 0; i < plane; i++) {
    data[i] = pixels[i * 4 + 2];
    data[plane + i] = pixels[i * 4 + 1];
    data[plane * 2 + i] = pixels[i * 4];
  }
  return { tensor: new ort.Tensor("float32", data, [1, 3, height, width]), scale };
}

async function detectRegion(source, region, threshold) {
  const { ort } = await transformers();
  const model = await onnxSession("/models/opencv/face_detection_yunet/face_detection_yunet_2023mar.onnx");
  const { tensor, scale } = bgrTensor(ort, source, region, 640, 640);
  const out = await model.run({ input: tensor });
  const boxes = [];
  for (const stride of [8, 16, 32]) {
    const cols = 640 / stride;
    const cls = out[`cls_${stride}`].data;
    const obj = out[`obj_${stride}`].data;
    const bbox = out[`bbox_${stride}`].data;
    const kps = out[`kps_${stride}`].data;
    for (let idx = 0; idx < cls.length; idx++) {
      const score = Math.sqrt(Math.min(1, Math.max(0, cls[idx])) * Math.min(1, Math.max(0, obj[idx])));
      if (score < threshold) continue;
      const c = idx % cols;
      const r = Math.floor(idx / cols);
      const cx = (c + bbox[idx * 4]) * stride;
      const cy = (r + bbox[idx * 4 + 1]) * stride;
      const w = Math.exp(bbox[idx * 4 + 2]) * stride;
      const h = Math.exp(bbox[idx * 4 + 3]) * stride;
      const points = [];
      for (let k = 0; k < 5; k++) points.push([region.x + ((c + kps[idx * 10 + k * 2]) * stride) / scale, region.y + ((r + kps[idx * 10 + k * 2 + 1]) * stride) / scale]);
      boxes.push({ x: region.x + (cx - w / 2) / scale, y: region.y + (cy - h / 2) / scale, w: w / scale, h: h / scale, score, kind: "face", points });
    }
  }
  return boxes;
}

export function tiles(width, height, size) {
  const regions = [{ x: 0, y: 0, w: width, h: height }];
  if (Math.max(width, height) <= size * 1.2) return regions;
  const step = size * 0.75;
  for (let y = 0; y < height; y += step) {
    for (let x = 0; x < width; x += step) {
      regions.push({ x: Math.min(x, Math.max(0, width - size)), y: Math.min(y, Math.max(0, height - size)), w: Math.min(size, width), h: Math.min(size, height) });
      if (x + size >= width) break;
    }
    if (y + size >= height) break;
  }
  return regions;
}

function overlap(a, b) {
  const w = Math.max(0, Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x));
  const h = Math.max(0, Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y));
  const inter = w * h;
  return Math.max(inter / (a.w * a.h + b.w * b.h - inter), inter / Math.min(a.w * a.h, b.w * b.h) - 0.3);
}

export function suppress(boxes) {
  const kept = [];
  for (const box of boxes.sort((a, b) => b.score - a.score)) {
    if (!kept.some((other) => other.kind === box.kind && overlap(box, other) > 0.3)) kept.push(box);
  }
  return kept;
}

export async function detectFaces(source, threshold, onTile = () => {}) {
  const width = source.naturalWidth ?? source.width;
  const height = source.naturalHeight ?? source.height;
  const regions = tiles(width, height, Math.max(640, Math.ceil(Math.max(width, height) / 8)));
  const found = [];
  for (const [i, region] of regions.entries()) {
    onTile(i + 1, regions.length);
    found.push(...(await detectRegion(source, region, threshold)));
  }
  return suppress(found);
}
