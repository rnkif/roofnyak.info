import { render, say, download, stored, store, facts, fmtSeconds } from "/js/ui.js";
import { createSteps } from "/js/lib/steps.js";
import { loadImage, canvasBlob, baseName } from "/js/lib/image.js";
import { transformers, device, fetchModel, withGpuFallback } from "/js/lib/ml.js";

const size = 512;
let session;

async function load(onPercent) {
  if (!session) {
    const { ort } = await transformers();
    const model = await fetchModel("/models/Carve/LaMa-ONNX/lama_fp32.onnx", onPercent);
    session = await ort.InferenceSession.create(model, { executionProviders: [await device(), "wasm"] });
  }
  return session;
}

function maskBounds(mask) {
  const { width, height } = mask;
  const data = mask.getContext("2d").getImageData(0, 0, width, height).data;
  let left = width;
  let top = height;
  let right = -1;
  let bottom = -1;
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      if (data[(y * width + x) * 4 + 3] < 128) continue;
      if (x < left) left = x;
      if (x > right) right = x;
      if (y < top) top = y;
      if (y > bottom) bottom = y;
    }
  }
  return right < 0 ? null : { left, top, right, bottom };
}

function contextBox(bounds, width, height) {
  const side = Math.min(Math.max(width, height), Math.max(size, Math.round(Math.max(bounds.right - bounds.left, bounds.bottom - bounds.top) * 2.2)));
  const centerX = (bounds.left + bounds.right) / 2;
  const centerY = (bounds.top + bounds.bottom) / 2;
  const boxWidth = Math.min(side, width);
  const boxHeight = Math.min(side, height);
  const x = Math.round(Math.min(Math.max(centerX - boxWidth / 2, 0), width - boxWidth));
  const y = Math.round(Math.min(Math.max(centerY - boxHeight / 2, 0), height - boxHeight));
  return { x, y, width: boxWidth, height: boxHeight };
}

async function inpaint(model, image, mask, ort) {
  const bounds = maskBounds(mask);
  if (!bounds) return null;
  const box = contextBox(bounds, image.width, image.height);
  const square = document.createElement("canvas");
  square.width = square.height = size;
  const context = square.getContext("2d", { willReadFrequently: true });
  context.drawImage(image, box.x, box.y, box.width, box.height, 0, 0, size, size);
  const pixels = context.getImageData(0, 0, size, size).data;
  context.clearRect(0, 0, size, size);
  context.drawImage(mask, box.x, box.y, box.width, box.height, 0, 0, size, size);
  const maskPixels = context.getImageData(0, 0, size, size).data;

  const imageTensor = new Float32Array(3 * size * size);
  const maskTensor = new Float32Array(size * size);
  for (let i = 0; i < size * size; i++) {
    imageTensor[i] = pixels[i * 4] / 255;
    imageTensor[i + size * size] = pixels[i * 4 + 1] / 255;
    imageTensor[i + 2 * size * size] = pixels[i * 4 + 2] / 255;
    maskTensor[i] = maskPixels[i * 4 + 3] > 0 ? 1 : 0;
  }
  const [imageName, maskName] = model.inputNames.includes("mask") ? [model.inputNames.find((name) => name !== "mask"), "mask"] : model.inputNames;
  const outputs = await model.run({
    [imageName]: new ort.Tensor("float32", imageTensor, [1, 3, size, size]),
    [maskName]: new ort.Tensor("float32", maskTensor, [1, 1, size, size]),
  });
  const result = outputs[model.outputNames[0]].data;
  let peak = 0;
  for (let i = 0; i < result.length; i += 97) peak = Math.max(peak, result[i]);
  const scale = peak <= 1.5 ? 255 : 1;
  const output = context.createImageData(size, size);
  for (let i = 0; i < size * size; i++) {
    output.data[i * 4] = result[i] * scale;
    output.data[i * 4 + 1] = result[i + size * size] * scale;
    output.data[i * 4 + 2] = result[i + 2 * size * size] * scale;
    output.data[i * 4 + 3] = 255;
  }
  context.putImageData(output, 0, 0);

  const patch = document.createElement("canvas");
  patch.width = box.width;
  patch.height = box.height;
  const patchContext = patch.getContext("2d");
  patchContext.drawImage(square, 0, 0, box.width, box.height);
  patchContext.globalCompositeOperation = "destination-in";
  patchContext.filter = `blur(${Math.max(2, Math.round(box.width / 200))}px)`;
  patchContext.drawImage(mask, box.x, box.y, box.width, box.height, 0, 0, box.width, box.height);

  const next = document.createElement("canvas");
  next.width = image.width;
  next.height = image.height;
  const nextContext = next.getContext("2d");
  nextContext.drawImage(image, 0, 0);
  nextContext.drawImage(patch, box.x, box.y);
  return next;
}

export default function (root) {
  const $ = render(root, `
    <file-drop accept="image/*" paste></file-drop>
    <div id="editor" hidden>
      <div class="row">
        <div class="field">
          <label for="brush">пензель: <span id="brush-value"></span></label>
          <input id="brush" type="range" min="4" max="120" value="${stored("object-eraser.brush", 32)}">
        </div>
      </div>
      <canvas id="stage" class="eraser-stage"></canvas>
      <div class="actions">
        <button type="button" class="primary" id="erase">стерти</button>
        <button type="button" id="undo">назад</button>
        <button type="button" id="clear">очистити маску</button>
        <button type="button" id="peek">тримай,шоб побачити оригінал</button>
        <button type="button" id="save">завантажити</button>
      </div>
      <p class="big" id="headline"></p>
      <dl class="kv" id="facts"></dl>
    </div>
    <ol class="steps" id="steps"></ol>
    <p id="status" class="status" role="status"></p>
  `);

  const stage = $("#stage");
  const status = $("#status");
  const mask = document.createElement("canvas");
  const steps = createSteps($("#steps"));
  let file;
  let image;
  let original;
  let passes = 0;
  let history = [];
  let drawing = false;
  let last;

  function brushSize() {
    return Number($("#brush").value) * (image.width / stage.getBoundingClientRect().width);
  }

  function paint() {
    const context = stage.getContext("2d");
    context.drawImage(image, 0, 0);
    context.globalAlpha = 0.55;
    context.drawImage(mask, 0, 0);
    context.globalAlpha = 1;
  }

  function point(event) {
    const rect = stage.getBoundingClientRect();
    return [((event.clientX - rect.left) / rect.width) * image.width, ((event.clientY - rect.top) / rect.height) * image.height];
  }

  function stroke(to) {
    const context = mask.getContext("2d");
    context.strokeStyle = context.fillStyle = "#8a00ff";
    context.lineWidth = brushSize();
    context.lineCap = context.lineJoin = "round";
    context.beginPath();
    context.moveTo(...(last ?? to));
    context.lineTo(...to);
    context.stroke();
    last = to;
    paint();
  }

  function snapshot() {
    const copy = document.createElement("canvas");
    copy.width = mask.width;
    copy.height = mask.height;
    copy.getContext("2d").drawImage(mask, 0, 0);
    history.push({ image, mask: copy });
    if (history.length > 30) history.shift();
  }

  function updateBrush() {
    $("#brush-value").textContent = `${$("#brush").value} px`;
    store("object-eraser.brush", Number($("#brush").value));
  }

  $("file-drop").addEventListener("files", async (event) => {
    [file] = event.detail;
    try {
      const loaded = await loadImage(file);
      image = document.createElement("canvas");
      image.width = loaded.naturalWidth;
      image.height = loaded.naturalHeight;
      image.getContext("2d").drawImage(loaded, 0, 0);
    } catch (error) {
      say(status, error.message, "error");
      return;
    }
    stage.width = mask.width = image.width;
    stage.height = mask.height = image.height;
    original = document.createElement("canvas");
    original.width = image.width;
    original.height = image.height;
    original.getContext("2d").drawImage(image, 0, 0);
    history = [];
    passes = 0;
    $("#headline").textContent = "";
    $("#facts").innerHTML = "";
    $("#editor").hidden = false;
    say(status, "замалюй те шо треба прибрати,потім «стерти»");
    paint();
    if (!session) {
      steps.reset();
      const loading = steps.add("заздалегідь качаю нейронку LaMa…");
      withGpuFallback(() => load((percent) => loading.set(`заздалегідь качаю нейронку LaMa: ${percent}%`)), () => (session = null))
        .then(() => loading.done("нейронка LaMa готова,можна стирати"))
        .catch((error) => loading.fail(`нейронка не завантажилась: ${error.message}`));
    }
  });

  stage.addEventListener("pointerdown", (event) => {
    snapshot();
    drawing = true;
    last = null;
    stage.setPointerCapture(event.pointerId);
    stroke(point(event));
  });
  stage.addEventListener("pointermove", (event) => {
    if (drawing) stroke(point(event));
  });
  stage.addEventListener("pointerup", () => {
    drawing = false;
  });

  $("#brush").addEventListener("input", updateBrush);

  $("#undo").addEventListener("click", () => {
    const previous = history.pop();
    if (!previous) return;
    image = previous.image;
    mask.getContext("2d").clearRect(0, 0, mask.width, mask.height);
    mask.getContext("2d").drawImage(previous.mask, 0, 0);
    paint();
  });

  $("#clear").addEventListener("click", () => {
    snapshot();
    mask.getContext("2d").clearRect(0, 0, mask.width, mask.height);
    paint();
  });

  $("#erase").addEventListener("click", async () => {
    $("#erase").disabled = true;
    try {
      const progress = (percent) => say(status, `качаю модель: ${percent}%`);
      await withGpuFallback(() => load(progress), () => (session = null));
      say(status, "стираю…");
      await new Promise((resolve) => setTimeout(resolve, 30));
      const started = performance.now();
      const { ort } = await transformers();
      const result = await withGpuFallback(async () => inpaint(await load(progress), image, mask, ort), () => (session = null));
      if (!result) {
        say(status, "спочатку замалюй шось на картинці", "error");
        return;
      }
      snapshot();
      image = result;
      mask.getContext("2d").clearRect(0, 0, mask.width, mask.height);
      paint();
      passes++;
      const seconds = (performance.now() - started) / 1000;
      say(status, "");
      $("#headline").textContent = `стерто ${passes} ${passes === 1 ? "раз" : passes < 5 ? "рази" : "разів"}`;
      facts($("#facts"), [
        ["розмір", `${image.width} × ${image.height}`],
        ["останній прохід", fmtSeconds(seconds)],
        ["нейронка", "LaMa"],
        ["порада", "якшо лишились сліди,замалюй їх ще раз і зітри"],
      ]);
    } catch (error) {
      say(status, `не вийшло: ${error.message}`, "error");
    } finally {
      $("#erase").disabled = false;
    }
  });

  const peek = (show) => {
    if (!original) return;
    if (show) stage.getContext("2d").drawImage(original, 0, 0);
    else paint();
  };
  $("#peek").addEventListener("pointerdown", () => peek(true));
  for (const type of ["pointerup", "pointerleave", "pointercancel"]) $("#peek").addEventListener(type, () => peek(false));

  $("#save").addEventListener("click", async () => {
    const type = file.type === "image/jpeg" ? "image/jpeg" : "image/png";
    download(await canvasBlob(image, type, 0.95), `${baseName(file.name)}-cleaned.${type === "image/jpeg" ? "jpg" : "png"}`);
  });

  updateBrush();
}
