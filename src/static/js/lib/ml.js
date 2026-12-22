let library;

export async function transformers() {
  if (!library) {
    library = await import("/vendor/transformers.js");
    library.env.allowRemoteModels = false;
    library.env.allowLocalModels = true;
    library.env.localModelPath = "/models/";
    library.env.backends.onnx.wasm.wasmPaths = "/vendor/ort/";
    library.ort.env.wasm.wasmPaths = "/vendor/ort/";
  }
  return library;
}

let gpuBroken = /Firefox\//.test(navigator.userAgent);

export async function device() {
  if (gpuBroken) return "wasm";
  const adapter = await navigator.gpu?.requestAdapter();
  return adapter ? "webgpu" : "wasm";
}

export async function withGpuFallback(task, reset) {
  try {
    return await task();
  } catch (error) {
    if (gpuBroken || (await device()) !== "webgpu") throw error;
    gpuBroken = true;
    reset();
    return task();
  }
}

export function downloadProgress(onPercent) {
  const files = new Map();
  return (event) => {
    if (event.status !== "progress" || !event.total) return;
    files.set(event.file, [event.loaded, event.total]);
    let loaded = 0;
    let total = 0;
    for (const [done, size] of files.values()) {
      loaded += done;
      total += size;
    }
    onPercent(Math.floor((loaded / total) * 100));
  };
}

export async function fetchModel(url, onPercent) {
  const cache = await caches.open("roofnyak-models").catch(() => null);
  const cached = await cache?.match(url).catch(() => null);
  if (cached) return new Uint8Array(await cached.arrayBuffer());
  const response = await fetch(url);
  if (!response.ok) throw new Error(`сервер віддав ${response.status} на ${url}`);
  const total = Number(response.headers.get("content-length"));
  const reader = response.body.getReader();
  const bytes = new Uint8Array(total);
  let loaded = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    bytes.set(value, loaded);
    loaded += value.length;
    onPercent(Math.floor((loaded / total) * 100));
  }
  await cache?.put(url, new Response(bytes, { headers: { "content-type": "application/octet-stream" } })).catch(() => {});
  return bytes;
}
