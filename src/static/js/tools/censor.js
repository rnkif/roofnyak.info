import { plural } from "/js/lib/plural.js";
import { render, say, stored, store, facts, fmtBytes } from "/js/ui.js";
import { loadImage, baseName } from "/js/lib/image.js";
import { saveCanvas, fitSize, pointerPosition, screenPixel } from "/js/lib/canvas.js";

const modes = [
  ["blur", "Розмити"],
  ["pixelate", "Запікселити"],
  ["fill", "Зафарбувати"],
];

function snapshot(canvas) {
  const copy = document.createElement("canvas");
  copy.width = canvas.width;
  copy.height = canvas.height;
  copy.getContext("2d").drawImage(canvas, 0, 0);
  return copy;
}

function apply(canvas, region, k) {
  const context = canvas.getContext("2d");
  const x = region.x * k;
  const y = region.y * k;
  const w = region.w * k;
  const h = region.h * k;
  const side = Math.min(w, h);
  if (region.mode === "fill") {
    context.fillStyle = region.color;
    context.fillRect(x, y, w, h);
    return;
  }
  if (region.mode === "blur") {
    const copy = snapshot(canvas);
    context.save();
    context.beginPath();
    context.rect(x, y, w, h);
    context.clip();
    context.filter = `blur(${Math.max(1, (side * region.strength) / 20)}px)`;
    context.drawImage(copy, 0, 0);
    context.restore();
    return;
  }
  const block = Math.max(2, (side * region.strength) / 20);
  const small = document.createElement("canvas");
  small.width = Math.max(1, Math.ceil(w / block));
  small.height = Math.max(1, Math.ceil(h / block));
  small.getContext("2d").drawImage(canvas, x, y, w, h, 0, 0, small.width, small.height);
  context.save();
  context.imageSmoothingEnabled = false;
  context.drawImage(small, 0, 0, small.width, small.height, x, y, w, h);
  context.restore();
}

export default function (root) {
  const mode = stored("censor.mode", "fill");
  const $ = render(root, `
    <file-drop accept="image/*" paste></file-drop>
    <div id="editor" hidden>
      <fieldset>
        <legend>Як сховати</legend>
        <div class="options">
          ${modes.map(([id, label]) => `<label class="check"><input type="radio" name="mode" value="${id}"${id === mode ? " checked" : ""}> ${label}</label>`).join("")}
        </div>
      </fieldset>
      <div class="row">
        <div class="field" id="strength-field">
          <label for="strength">Сила</label>
          <input id="strength" type="range" min="1" max="10" value="${stored("censor.strength", 6)}">
        </div>
        <div class="field narrow" id="color-field">
          <label for="color">Колір</label>
          <input id="color" type="color" value="#000000">
        </div>
      </div>
      <p class="hint">Виділи мишкою або пальцем ділянки, які треба сховати. Текст надійніше зафарбовувати: розмитий чи запікселений текст іноді вдається відновити.</p>
      <p class="big" id="headline"></p>
      <canvas id="stage" class="preview"></canvas>
      <dl class="kv" id="facts"></dl>
      <div class="actions">
        <button type="button" class="primary" id="png">Завантажити PNG</button>
        <button type="button" id="jpg">Завантажити JPG</button>
        <button type="button" id="undo" disabled>Скасувати останнє</button>
        <button type="button" id="clear" disabled>Прибрати все</button>
      </div>
    </div>
    <p id="status" class="status" role="status"></p>
  `);

  const stage = $("#stage");
  const context = stage.getContext("2d");
  let image;
  let file;
  let regions = [];
  let cache;
  let start = null;

  function paint(canvas, k) {
    const draw = canvas.getContext("2d");
    draw.drawImage(image, 0, 0, canvas.width, canvas.height);
    for (const region of regions) apply(canvas, region, k);
    return canvas;
  }

  function redraw() {
    paint(stage, stage.width / image.naturalWidth);
    cache = snapshot(stage);
    $("#undo").disabled = $("#clear").disabled = !regions.length;
    $("#headline").textContent = regions.length ? `сховано ${regions.length} ${plural(regions.length, "місце", "місця", "місць")}` : "виділи шо сховати";
    facts($("#facts"), [
      ["на виході", `${image.naturalWidth} × ${image.naturalHeight},як оригінал`],
      ["чим", root.querySelector("input[name=mode]:checked").closest("label").textContent.trim()],
      ["метадані", "зникнуть при збереженні"],
      ["файл був", fmtBytes(file.size)],
    ]);
  }

  function settings() {
    const current = root.querySelector("input[name=mode]:checked").value;
    $("#strength-field").hidden = current === "fill";
    $("#color-field").hidden = current !== "fill";
    store("censor.mode", current);
    store("censor.strength", Number($("#strength").value));
    return { mode: current, strength: Number($("#strength").value), color: $("#color").value };
  }

  function rect(a, b) {
    return { x: Math.min(a.x, b.x), y: Math.min(a.y, b.y), w: Math.abs(a.x - b.x), h: Math.abs(a.y - b.y) };
  }

  function imagePoint(event) {
    const { x, y } = pointerPosition(event, stage);
    const k = image.naturalWidth / stage.width;
    return { x: Math.min(image.naturalWidth, Math.max(0, x * k)), y: Math.min(image.naturalHeight, Math.max(0, y * k)) };
  }

  stage.addEventListener("pointerdown", (event) => {
    stage.setPointerCapture(event.pointerId);
    start = imagePoint(event);
  });

  stage.addEventListener("pointermove", (event) => {
    if (!start) return;
    const k = stage.width / image.naturalWidth;
    const area = rect(start, imagePoint(event));
    context.drawImage(cache, 0, 0);
    context.save();
    context.lineWidth = 2 * screenPixel(stage);
    context.setLineDash([6 * screenPixel(stage), 4 * screenPixel(stage)]);
    context.strokeStyle = "#ffffff";
    context.strokeRect(area.x * k, area.y * k, area.w * k, area.h * k);
    context.lineDashOffset = 6 * screenPixel(stage);
    context.strokeStyle = "#000000";
    context.strokeRect(area.x * k, area.y * k, area.w * k, area.h * k);
    context.restore();
  });

  stage.addEventListener("pointerup", (event) => {
    if (!start) return;
    const area = rect(start, imagePoint(event));
    start = null;
    const minimum = 3 * screenPixel(stage) * (image.naturalWidth / stage.width);
    if (area.w >= minimum && area.h >= minimum) regions.push({ ...area, ...settings() });
    redraw();
  });

  root.addEventListener("input", (event) => {
    if (event.target.matches("input[name=mode], #strength")) settings();
  });

  $("#undo").addEventListener("click", () => {
    regions.pop();
    redraw();
  });

  $("#clear").addEventListener("click", () => {
    regions = [];
    redraw();
  });

  document.addEventListener("keydown", (event) => {
    if (image && (event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "z" && !event.target.closest("input, textarea")) {
      event.preventDefault();
      regions.pop();
      redraw();
    }
  });

  function save(type) {
    const canvas = document.createElement("canvas");
    canvas.width = image.naturalWidth;
    canvas.height = image.naturalHeight;
    return saveCanvas(paint(canvas, 1), `${baseName(file.name)}-hidden`, type);
  }

  $("#png").addEventListener("click", () => save("image/png"));
  $("#jpg").addEventListener("click", () => save("image/jpeg"));

  $("file-drop").addEventListener("files", async (event) => {
    [file] = event.detail;
    try {
      image = await loadImage(file);
    } catch (error) {
      say($("#status"), error.message, "error");
      return;
    }
    say($("#status"), "");
    regions = [];
    [stage.width, stage.height] = fitSize(image.naturalWidth, image.naturalHeight, 1600);
    $("#editor").hidden = false;
    settings();
    redraw();
  });
}
