import { transformers, device, downloadProgress, withGpuFallback } from "/js/lib/ml.js";

let segmenter;
export let cutoutModel = "";

async function load(onPercent) {
  if (!segmenter) {
    const { pipeline } = await transformers();
    const target = await device();
    const [model, dtype] = target === "webgpu" ? ["onnx-community/BiRefNet_lite-ONNX", "fp16"] : ["onnx-community/ormbg-ONNX", "q8"];
    segmenter = await pipeline("background-removal", model, { device: target, dtype, progress_callback: downloadProgress(onPercent) });
    cutoutModel = target === "webgpu" ? "BiRefNet lite,на відеокарті" : "ormbg,на процесорі";
  }
  return segmenter;
}

const reset = () => (segmenter = null);

export function loadCutout(onPercent) {
  return withGpuFallback(() => load(onPercent), reset);
}

export async function cutout(file, onPercent) {
  const source = URL.createObjectURL(file);
  try {
    const result = await withGpuFallback(async () => (await (await load(onPercent))(source)).toCanvas(), reset);
    const canvas = document.createElement("canvas");
    canvas.width = result.width;
    canvas.height = result.height;
    canvas.getContext("2d").drawImage(result, 0, 0);
    return canvas;
  } finally {
    URL.revokeObjectURL(source);
  }
}
