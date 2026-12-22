import { render, download, fmtBytes, fmtSeconds, escapeHtml, facts } from "/js/ui.js";
import { createSteps } from "/js/lib/steps.js";
import { plural } from "/js/lib/plural.js";
import { canvasBlob, baseName, toCanvas } from "/js/lib/image.js";
import { wrapLines } from "/js/lib/canvas.js";
import { loadCutout, cutout, cutoutModel } from "/js/lib/cutout.js";

const targets = {
  telegram: { label: "телеграм стікер", size: 512, square: false, type: "image/png", limit: 512 * 1024 },
  emoji: { label: "телеграм емодзі", size: 100, square: true, type: "image/png", limit: 64 * 1024 },
  whatsapp: { label: "whatsapp", size: 512, square: true, type: "image/webp", limit: 100 * 1024 },
  discord: { label: "discord", size: 320, square: true, type: "image/png" },
};

const font = (size) => `900 ${size}px Impact, "Anton", "Arial Black", sans-serif`;

function blank(width, height) {
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  return canvas;
}

function trim(source) {
  const scale = Math.min(1, 1024 / Math.max(source.width, source.height));
  const canvas = toCanvas(source, Math.round(source.width * scale), Math.round(source.height * scale));
  const { width, height } = canvas;
  const data = canvas.getContext("2d", { willReadFrequently: true }).getImageData(0, 0, width, height).data;
  let left = width;
  let top = height;
  let right = -1;
  let bottom = -1;
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      if (data[(y * width + x) * 4 + 3] < 12) continue;
      if (x < left) left = x;
      if (x > right) right = x;
      if (y < top) top = y;
      if (y > bottom) bottom = y;
    }
  }
  if (right < 0) return null;
  const out = blank(right - left + 1, bottom - top + 1);
  out.getContext("2d").drawImage(canvas, -left, -top);
  return out;
}

function makeSticker(source, target, { outline, color, shadow, caption }) {
  const size = target.size;
  const k = size / 512;
  const line = Math.round(outline * k);
  const margin = line + (shadow ? Math.round(12 * k) + 1 : Math.max(1, Math.round(2 * k)));
  const fontSize = Math.round(size * 0.12);
  const measure = blank(1, 1).getContext("2d");
  measure.font = font(fontSize);
  const lines = caption.trim() ? wrapLines(measure, caption.trim(), size * 0.94) : [];
  const captionHeight = lines.length ? lines.length * fontSize * 1.05 + fontSize * 0.2 : 0;
  const scale = Math.min((size - 2 * margin) / source.width, (size - 2 * margin - captionHeight) / source.height);
  const w = Math.max(1, Math.round(source.width * scale));
  const h = Math.max(1, Math.round(source.height * scale));
  const width = target.square || lines.length ? size : w + 2 * margin;
  const height = target.square ? size : Math.min(size, h + 2 * margin + Math.ceil(captionHeight));
  const x = Math.round((width - w) / 2);
  const y = target.square ? Math.round(margin + (size - 2 * margin - captionHeight - h) / 2) : margin;

  const layer = blank(width, height);
  const context = layer.getContext("2d");
  if (line > 0) {
    const silhouette = blank(width, height);
    const s = silhouette.getContext("2d");
    s.drawImage(source, x, y, w, h);
    s.globalCompositeOperation = "source-in";
    s.fillStyle = color;
    s.fillRect(0, 0, width, height);
    const steps = Math.max(24, Math.min(64, line * 4));
    for (const radius of [line, line * 0.66, line * 0.33]) {
      for (let i = 0; i < steps; i++) {
        const angle = (i / steps) * Math.PI * 2;
        context.drawImage(silhouette, Math.cos(angle) * radius, Math.sin(angle) * radius);
      }
    }
  }
  context.drawImage(source, x, y, w, h);
  if (lines.length) {
    context.font = font(fontSize);
    context.textAlign = "center";
    context.lineJoin = "round";
    context.lineWidth = Math.max(2, fontSize * 0.18);
    context.strokeStyle = "#000";
    context.fillStyle = "#fff";
    lines.forEach((text, i) => {
      const baseline = height - margin - (lines.length - 1 - i) * fontSize * 1.05 - fontSize * 0.12;
      context.strokeText(text, width / 2, baseline);
      context.fillText(text, width / 2, baseline);
    });
  }

  const out = blank(width, height);
  const final = out.getContext("2d");
  if (shadow) {
    final.shadowColor = "rgba(0, 0, 0, 0.35)";
    final.shadowBlur = 10 * k;
    final.shadowOffsetY = 3 * k;
  }
  final.drawImage(layer, 0, 0);
  return out;
}

async function encode(canvas, target) {
  if (target.type === "image/png") {
    const png = await canvasBlob(canvas);
    if (!target.limit || png.size <= target.limit) return png;
  }
  let blob;
  for (let quality = 0.95; quality > 0.15; quality -= 0.1) {
    blob = await canvasBlob(canvas, "image/webp", quality);
    if (blob.type !== "image/webp" || blob.size <= (target.limit ?? Infinity)) return blob;
  }
  return blob;
}

export default function (root) {
  const $ = render(root, `
    <file-drop accept="image/*" multiple paste></file-drop>
    <fieldset>
      <legend>під шо</legend>
      <div class="options">${Object.entries(targets).map(([id, { label }], i) => `<label class="check"><input type="radio" name="target" value="${id}"${i ? "" : " checked"}> ${label}</label>`).join("")}</div>
    </fieldset>
    <div class="row">
      <div class="field"><label for="outline">обводка: <span id="outline-value"></span></label><input id="outline" type="range" min="0" max="40" value="14"></div>
      <div class="field narrow"><label for="color">колір обводки</label><input id="color" type="color" value="#ffffff"></div>
    </div>
    <div class="options">
      <label class="check"><input type="checkbox" id="cut" checked> вирізати фон</label>
      <label class="check"><input type="checkbox" id="shadow" checked> тінь</label>
      <label class="check"><input type="checkbox" id="dark"> темний фон прев'ю</label>
    </div>
    <ol class="steps" id="steps"></ol>
    <p class="big" id="headline" hidden></p>
    <dl class="kv" id="facts"></dl>
    <div class="actions"><button type="button" class="primary" id="zip" hidden>завантажити всі в ZIP</button></div>
    <div class="stickers" id="stickers"></div>
    <p class="hint">для телеграму: кидай файли боту @Stickers,команда /newpack</p>
  `);

  const steps = createSteps($("#steps"));
  let items = [];
  let busy = false;
  let cutSeconds = 0;

  const target = () => targets[root.querySelector("input[name=target]:checked").value];
  const extension = (blob) => (blob.type === "image/webp" ? "webp" : "png");
  const fileName = (item) => `${baseName(item.file.name)}-sticker.${extension(item.blob)}`;
  const source = (item) => ($("#cut").checked ? item.cut : item.plain);

  async function finish(item) {
    if (!source(item)) return;
    const canvas = makeSticker(source(item), target(), { outline: Number($("#outline").value), color: $("#color").value, shadow: $("#shadow").checked, caption: item.caption ?? "" });
    item.blob = await encode(canvas, target());
    if (item.url) URL.revokeObjectURL(item.url);
    item.url = URL.createObjectURL(item.blob);
  }

  function draw() {
    const dark = $("#dark").checked ? " dark" : "";
    $("#stickers").innerHTML = items
      .map((item, i) => {
        const view = item.error ? `<span class="error">${escapeHtml(item.error)}</span>` : item.url && source(item) ? `<img src="${item.url}" alt="стікер з ${escapeHtml(item.file.name)}">` : `<span class="muted">чекає</span>`;
        const save = item.url && source(item) ? `<button type="button" class="link" data-save="${i}">завантажити</button>` : "";
        return `<figure><div class="sticker-view${dark}">${view}</div><input type="text" data-caption="${i}" value="${escapeHtml(item.caption ?? "")}" placeholder="підпис" aria-label="підпис до стікера ${i + 1}"><figcaption><span>${escapeHtml(item.file.name)}${item.blob && source(item) ? ` · ${fmtBytes(item.blob.size)}` : ""}</span>${save}</figcaption></figure>`;
      })
      .join("");
    const ready = items.filter((item) => item.blob && source(item));
    $("#zip").hidden = ready.length < 2;
    $("#headline").hidden = !ready.length;
    if (!ready.length) {
      facts($("#facts"), []);
      return;
    }
    const goal = target();
    const sizes = ready.map((item) => item.blob.size);
    const over = goal.limit ? ready.filter((item) => item.blob.size > goal.limit).length : 0;
    $("#headline").textContent = `${ready.length} ${plural(ready.length, "стікер готовий", "стікери готові", "стікерів готово")}`;
    facts($("#facts"), [
      ["під шо", goal.label],
      ["розмір", goal.square ? `${goal.size} × ${goal.size}` : `${goal.size} по довшій стороні`],
      ["формат", [...new Set(ready.map((item) => extension(item.blob).toUpperCase()))].join(",")],
      ["вага", ready.length > 1 ? `${fmtBytes(Math.min(...sizes))} - ${fmtBytes(Math.max(...sizes))}` : fmtBytes(sizes[0])],
      ["ліміт", goal.limit ? (over ? `${fmtBytes(goal.limit)},не влізло: ${over}` : `${fmtBytes(goal.limit)},всі влізли`) : "нема"],
      ["фон", $("#cut").checked ? `вирізаний,${cutoutModel}` : "як на фотці"],
      ["вирізано за", $("#cut").checked && cutSeconds ? fmtSeconds(cutSeconds) : ""],
    ]);
  }

  async function refresh() {
    $("#outline-value").textContent = `${$("#outline").value} px`;
    for (const item of items) await finish(item);
    draw();
  }

  $("file-drop").addEventListener("files", async (event) => {
    for (const file of event.detail) {
      const item = { file };
      try {
        item.plain = trim(await createImageBitmap(file));
        if (!item.plain) item.error = "картинка повністю прозора";
      } catch {
        item.error = "це не картинка чі браузер її не відкриває";
      }
      items.push(item);
    }
    await refresh();
    cutPending();
  });

  root.addEventListener("change", (event) => {
    if (event.target.matches("input[name=target], #color, #cut, #shadow, #dark")) refresh();
    if (event.target.id === "cut") cutPending();
  });
  $("#outline").addEventListener("input", refresh);

  $("#stickers").addEventListener("change", async (event) => {
    const input = event.target.closest("[data-caption]");
    if (!input) return;
    const item = items[Number(input.dataset.caption)];
    item.caption = input.value;
    await finish(item);
    draw();
  });

  $("#stickers").addEventListener("click", (event) => {
    const button = event.target.closest("[data-save]");
    if (!button) return;
    const item = items[Number(button.dataset.save)];
    download(item.blob, fileName(item));
  });

  async function cutPending() {
    const pending = items.filter((item) => !item.cut && !item.error);
    if (busy || !$("#cut").checked || !pending.length) return;
    busy = true;
    steps.reset();
    const started = performance.now();
    const loading = steps.add("завантажую нейронку…");
    try {
      await loadCutout((percent) => loading.set(`качаю нейронку: ${percent}%`));
      loading.done(`нейронка готова: ${cutoutModel}`);
    } catch (error) {
      loading.fail(`нейронка не завантажилась: ${error.message}`);
      busy = false;
      return;
    }
    for (const item of pending) {
      const step = steps.add(`${item.file.name}: вирізаю фон…`);
      await new Promise((resolve) => setTimeout(resolve, 16));
      try {
        item.cut = trim(await cutout(item.file, () => {}));
        if (!item.cut) item.error = "нейронка нічого не знайшла на фотці";
        await finish(item);
        if (item.error) step.fail(`${item.file.name}: ${item.error}`);
        else step.done(`${item.file.name}: готово`);
      } catch (error) {
        item.error = `не вийшло: ${error.message}`;
        step.fail(`${item.file.name}: ${item.error}`);
      }
      draw();
    }
    cutSeconds = (performance.now() - started) / 1000;
    busy = false;
    draw();
    cutPending();
  }

  $("#zip").addEventListener("click", async () => {
    const { zipSync } = await import("/vendor/fflate.js");
    const entries = {};
    for (const item of items.filter((item) => item.blob && source(item))) {
      let name = fileName(item);
      for (let n = 2; name in entries; n++) name = `${baseName(item.file.name)}-sticker-${n}.${extension(item.blob)}`;
      entries[name] = [new Uint8Array(await item.blob.arrayBuffer()), { level: 0 }];
    }
    download(new Blob([zipSync(entries)], { type: "application/zip" }), "stickers.zip");
  });

  $("#outline-value").textContent = `${$("#outline").value} px`;
}
