import { render, download, facts } from "/js/ui.js";
import { createSteps } from "/js/lib/steps.js";
import { createCompare } from "/js/lib/compare.js";
import { loadImage, canvasBlob, baseName } from "/js/lib/image.js";
import { transformers, device, fetchModel, withGpuFallback } from "/js/lib/ml.js";
import { detectFaces } from "/js/lib/faces.js";

const colorModel = "/models/irhamtri/ddcolor-onnx/ddcolor-tiny-512-mixed.onnx";
const faceModel = "/models/Neus/GFPGANv1.4/GFPGANv1.4.onnx";
const template = [[192.98138, 239.94708], [318.90277, 240.1936], [256.63416, 314.01935], [201.26117, 371.41043], [313.08905, 371.15118]];
const maxSide = 2400;
const sessions = {};

async function session(url, onPercent) {
  if (!sessions[url]) {
    const { ort } = await transformers();
    const bytes = await fetchModel(url, onPercent);
    sessions[url] = ort.InferenceSession.create(bytes, { executionProviders: [await device(), "wasm"] });
  }
  return sessions[url];
}

const toLinear = (c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
const toSrgb = (c) => (c <= 0.0031308 ? 12.92 * c : 1.055 * c ** (1 / 2.4) - 0.055);
const f = (t) => (t > 216 / 24389 ? Math.cbrt(t) : (24389 / 27 * t + 16) / 116);
const fInv = (t) => (t ** 3 > 216 / 24389 ? t ** 3 : (116 * t - 16) / (24389 / 27));

function luminance(r, g, b) {
  return 0.2126729 * toLinear(r / 255) + 0.7151522 * toLinear(g / 255) + 0.072175 * toLinear(b / 255);
}

function similarity(points) {
  const src = [...points];
  const eyes = [src[0], src[1]].sort((a, b) => a[0] - b[0]);
  const mouth = [src[3], src[4]].sort((a, b) => a[0] - b[0]);
  const from = [eyes[0], eyes[1], src[2], mouth[0], mouth[1]];
  const mean = (list, k) => list.reduce((sum, p) => sum + p[k], 0) / list.length;
  const [px, py, qx, qy] = [mean(from, 0), mean(from, 1), mean(template, 0), mean(template, 1)];
  let a = 0;
  let b = 0;
  let norm = 0;
  from.forEach(([x, y], i) => {
    const sx = x - px;
    const sy = y - py;
    const dx = template[i][0] - qx;
    const dy = template[i][1] - qy;
    a += sx * dx + sy * dy;
    b += sx * dy - sy * dx;
    norm += sx * sx + sy * sy;
  });
  const c = a / norm;
  const s = b / norm;
  return { c, s, tx: qx - (c * px - s * py), ty: qy - (s * px + c * py) };
}

async function restoreFace(source, face, onPercent) {
  const { ort } = await transformers();
  const model = await session(faceModel, onPercent);
  const m = similarity(face.points);
  const crop = new OffscreenCanvas(512, 512);
  const context = crop.getContext("2d", { willReadFrequently: true });
  context.setTransform(m.c, m.s, -m.s, m.c, m.tx, m.ty);
  context.drawImage(source, 0, 0);
  context.setTransform(1, 0, 0, 1, 0, 0);
  const pixels = context.getImageData(0, 0, 512, 512);
  const plane = 512 * 512;
  const input = new Float32Array(plane * 3);
  for (let i = 0; i < plane; i++) for (let ch = 0; ch < 3; ch++) input[ch * plane + i] = (pixels.data[i * 4 + ch] / 255 - 0.5) / 0.5;
  const out = await model.run({ input: new ort.Tensor("float32", input, [1, 3, 512, 512]) });
  const data = Object.values(out)[0].data;
  for (let i = 0; i < plane; i++) {
    for (let ch = 0; ch < 3; ch++) pixels.data[i * 4 + ch] = Math.max(0, Math.min(255, ((data[ch * plane + i] + 1) / 2) * 255));
    pixels.data[i * 4 + 3] = 255;
  }
  context.putImageData(pixels, 0, 0);
  context.globalCompositeOperation = "destination-in";
  const mask = context.createRadialGradient(256, 290, 120, 256, 290, 250);
  mask.addColorStop(0, "rgba(0,0,0,1)");
  mask.addColorStop(1, "rgba(0,0,0,0)");
  context.fillStyle = mask;
  context.fillRect(0, 0, 512, 512);
  return { crop, m };
}

async function colorize(source, onPercent) {
  const { ort } = await transformers();
  const model = await session(colorModel, onPercent);
  const small = new OffscreenCanvas(512, 512);
  const context = small.getContext("2d", { willReadFrequently: true });
  context.drawImage(source, 0, 0, 512, 512);
  const pixels = context.getImageData(0, 0, 512, 512).data;
  const plane = 512 * 512;
  const input = new Float32Array(plane * 3);
  for (let i = 0; i < plane; i++) {
    const gray = toSrgb(luminance(pixels[i * 4], pixels[i * 4 + 1], pixels[i * 4 + 2]));
    input[i] = input[plane + i] = input[plane * 2 + i] = gray;
  }
  const out = await model.run({ input: new ort.Tensor("float32", input, [1, 3, 512, 512]) });
  return Float32Array.from(Object.values(out)[0].data);
}

function merge(base, ab, strength, target) {
  const { width, height } = base;
  target.width = width;
  target.height = height;
  const context = target.getContext("2d", { willReadFrequently: true });
  context.drawImage(base, 0, 0);
  if (!ab || !strength) return;
  const image = context.getImageData(0, 0, width, height);
  const data = image.data;
  const plane = 512 * 512;
  for (let y = 0; y < height; y++) {
    const fy = Math.min(511, Math.max(0, ((y + 0.5) * 512) / height - 0.5));
    const y0 = Math.floor(fy);
    const y1 = Math.min(511, y0 + 1);
    const wy = fy - y0;
    for (let x = 0; x < width; x++) {
      const fx = Math.min(511, Math.max(0, ((x + 0.5) * 512) / width - 0.5));
      const x0 = Math.floor(fx);
      const x1 = Math.min(511, x0 + 1);
      const wx = fx - x0;
      const sample = (offset) =>
        (ab[offset + y0 * 512 + x0] * (1 - wx) + ab[offset + y0 * 512 + x1] * wx) * (1 - wy) + (ab[offset + y1 * 512 + x0] * (1 - wx) + ab[offset + y1 * 512 + x1] * wx) * wy;
      const i = (y * width + x) * 4;
      const Y = luminance(data[i], data[i + 1], data[i + 2]);
      const L = 116 * f(Y) - 16;
      let a = sample(0) * 0.6 * strength;
      let b = sample(plane) * 0.6 * strength;
      let chroma = Math.hypot(a, b);
      const cap = 35 * Math.min(1, Math.max(0, (L - 4) / 40)) * strength;
      if (chroma > cap && chroma > 0) {
        a *= cap / chroma;
        b *= cap / chroma;
        chroma = cap;
      }
      if (chroma < 12) {
        a *= chroma / 12;
        b *= chroma / 12;
      }
      const fyL = (L + 16) / 116;
      const X = fInv(fyL + a / 500) * 0.95047;
      const Z = fInv(fyL - b / 200) * 1.08883;
      const r = 3.2404542 * X - 1.5371385 * Y - 0.4985314 * Z;
      const g = -0.969266 * X + 1.8760108 * Y + 0.041556 * Z;
      const bl = 0.0556434 * X - 0.2040259 * Y + 1.0572252 * Z;
      data[i] = Math.max(0, Math.min(255, toSrgb(Math.max(0, r)) * 255));
      data[i + 1] = Math.max(0, Math.min(255, toSrgb(Math.max(0, g)) * 255));
      data[i + 2] = Math.max(0, Math.min(255, toSrgb(Math.max(0, bl)) * 255));
    }
  }
  context.putImageData(image, 0, 0);
}

function isGray(source) {
  const canvas = new OffscreenCanvas(64, 64);
  const context = canvas.getContext("2d", { willReadFrequently: true });
  context.drawImage(source, 0, 0, 64, 64);
  const data = context.getImageData(0, 0, 64, 64).data;
  let spread = 0;
  for (let i = 0; i < data.length; i += 4) spread += Math.max(data[i], data[i + 1], data[i + 2]) - Math.min(data[i], data[i + 1], data[i + 2]);
  return spread / (64 * 64) < 12;
}

export default function (root) {
  const $ = render(root, `
    <file-drop accept="image/*" paste></file-drop>
    <div id="options" hidden>
      <div class="options">
        <label class="check"><input type="checkbox" id="faces" checked> відновити обличчя</label>
        <label class="check"><input type="checkbox" id="color" checked> розфарбувати</label>
      </div>
      <div class="actions"><button type="button" class="primary" id="run">оживити</button></div>
    </div>
    <ol class="steps" id="steps"></ol>
    <div id="result" hidden>
      <div id="compare"></div>
      <div class="row">
        <div class="field"><label for="strength">сила кольору: <span id="strength-value"></span></label><input id="strength" type="range" min="0" max="150" value="100"></div>
        <div class="field"><label for="blend">відновлення облич: <span id="blend-value"></span></label><input id="blend" type="range" min="0" max="100" value="100"></div>
      </div>
      <dl class="kv" id="facts"></dl>
      <div class="actions"><button type="button" class="primary" id="save-jpg">завантажити JPG</button><button type="button" id="save-png">PNG</button></div>
    </div>
  `);

  let file;
  let original;
  let restored = [];
  let ab = null;
  let started = 0;
  const steps = createSteps($("#steps"));
  const compare = createCompare($("#compare"));

  function base() {
    const canvas = new OffscreenCanvas(original.width, original.height);
    const context = canvas.getContext("2d");
    context.drawImage(original, 0, 0);
    const blend = Number($("#blend").value) / 100;
    if (blend) {
      for (const { crop, m } of restored) {
        const det = m.c * m.c + m.s * m.s;
        context.save();
        context.globalAlpha = blend;
        context.setTransform(m.c / det, -m.s / det, m.s / det, m.c / det, -(m.c * m.tx + m.s * m.ty) / det, (m.s * m.tx - m.c * m.ty) / det);
        context.drawImage(crop, 0, 0);
        context.restore();
      }
    }
    return canvas;
  }

  function paint() {
    $("#strength-value").textContent = `${$("#strength").value}%`;
    $("#blend-value").textContent = `${$("#blend").value}%`;
    if (!original) return;
    merge(base(), ab, Number($("#strength").value) / 100, compare.canvas);
  }

  $("file-drop").addEventListener("files", async (event) => {
    [file] = event.detail;
    const image = await loadImage(file);
    const scale = Math.min(1, maxSide / Math.max(image.naturalWidth, image.naturalHeight));
    original = new OffscreenCanvas(Math.round(image.naturalWidth * scale), Math.round(image.naturalHeight * scale));
    original.getContext("2d").drawImage(image, 0, 0, original.width, original.height);
    restored = [];
    ab = null;
    steps.reset();
    $("#color").checked = isGray(original);
    $("#options").hidden = false;
    $("#result").hidden = true;
  });

  $("#run").addEventListener("click", async () => {
    $("#run").disabled = true;
    $("#result").hidden = true;
    steps.reset();
    restored = [];
    ab = null;
    started = performance.now();
    let faces = [];
    try {
      if ($("#faces").checked) {
        const finding = steps.add("шукаю обличчя…");
        const found = (await detectFaces(original, 0.7)).filter((face) => face.w >= 24).sort((a, b) => b.w * b.h - a.w * a.h);
        faces = found.slice(0, 12);
        finding.done(found.length > faces.length ? `знайшов обличь: ${found.length},відновлю ${faces.length} найбільших` : found.length ? `знайшов обличь: ${found.length}` : "облич не знайшов");
        for (const [i, face] of faces.entries()) {
          const item = steps.add(`відновлюю обличчя ${i + 1} з ${faces.length}…`);
          restored.push(await withGpuFallback(() => restoreFace(original, face, (percent) => item.set(`качаю модель для облич: ${percent}%`)), () => delete sessions[faceModel]));
          item.done(`обличчя ${i + 1} з ${faces.length} відновлено`);
        }
      }
      if ($("#color").checked) {
        const item = steps.add("розфарбовую…");
        ab = await withGpuFallback(() => colorize(base(), (percent) => item.set(`качаю модель кольору: ${percent}%`)), () => delete sessions[colorModel]);
        item.done("розфарбовано");
      }
      const seconds = ((performance.now() - started) / 1000).toFixed(1).replace(".", ",");
      steps.add(`готово за ${seconds} с`).done();
      $("#result").hidden = false;
      await compare.set(original, original);
      paint();
      facts($("#facts"), [
        ["розмір", `${original.width} × ${original.height}`],
        ["облич відновлено", $("#faces").checked ? restored.length : "вимкнено"],
        ["кольори", ab ? "додано" : "без змін"],
        ["час", `${seconds} с`],
      ]);
    } catch (error) {
      steps.add("").fail(`не вийшло: ${error.message}`);
    } finally {
      $("#run").disabled = false;
    }
  });

  let timer;
  root.addEventListener("input", (event) => {
    if (event.target.id === "strength" || event.target.id === "blend") {
      $("#strength-value").textContent = `${$("#strength").value}%`;
      $("#blend-value").textContent = `${$("#blend").value}%`;
      clearTimeout(timer);
      timer = setTimeout(paint, 60);
    }
  });

  const save = async (type) => {
    const blob = await canvasBlob(compare.canvas, type, 0.93);
    download(blob, `${baseName(file.name)}-restored.${type === "image/png" ? "png" : "jpg"}`);
  };
  $("#save-jpg").addEventListener("click", () => save("image/jpeg"));
  $("#save-png").addEventListener("click", () => save("image/png"));
}
