import { render, say, escapeHtml, fmtNumber, facts, fmtBytes } from "/js/ui.js";
import { loadImage } from "/js/lib/image.js";
import { saveCanvas } from "/js/lib/canvas.js";

const maxSide = 16384;
const maxArea = 120e6;

export default function (root) {
  const $ = render(root, `
    <file-drop accept="image/*" multiple paste></file-drop>
    <ul class="files" id="files"></ul>
    <div id="editor" hidden>
      <div class="row">
        <div class="field">
          <label for="direction">Напрямок</label>
          <select id="direction">
            <option value="horizontal">По горизонталі</option>
            <option value="vertical">По вертикалі</option>
          </select>
        </div>
        <div class="field narrow">
          <label for="gap">Відступ, px</label>
          <input id="gap" type="text" inputmode="numeric" value="0" autocomplete="off">
        </div>
        <div class="field narrow">
          <label for="background">Фон</label>
          <input id="background" type="color" value="#ffffff">
        </div>
      </div>
      <label class="check"><input type="checkbox" id="align" checked> <span id="align-label"></span></label>
      <p class="big" id="headline"></p>
      <canvas id="preview" class="preview"></canvas>
      <dl class="kv" id="facts"></dl>
      <div class="actions">
        <button type="button" class="primary" id="png">Завантажити PNG</button>
        <button type="button" id="jpg">Завантажити JPG</button>
      </div>
    </div>
    <p id="status" class="status" role="status"></p>
  `);

  const status = $("#status");
  let images = [];

  function layout() {
    const horizontal = $("#direction").value === "horizontal";
    const gap = Math.max(0, parseInt($("#gap").value, 10) || 0);
    const align = $("#align").checked;
    const across = (image) => (horizontal ? image.naturalHeight : image.naturalWidth);
    const along = (image) => (horizontal ? image.naturalWidth : image.naturalHeight);
    const target = align ? Math.min(...images.map(({ image }) => across(image))) : Math.max(...images.map(({ image }) => across(image)));
    let position = 0;
    const placed = images.map(({ image }) => {
      const scale = align ? target / across(image) : 1;
      const length = along(image) * scale;
      const thickness = across(image) * scale;
      const offset = (target - thickness) / 2;
      const box = horizontal ? { x: position, y: offset, w: length, h: thickness } : { x: offset, y: position, w: thickness, h: length };
      position += length + gap;
      return { image, ...box };
    });
    const total = position - gap;
    return { placed, width: horizontal ? total : target, height: horizontal ? target : total };
  }

  function paint(canvas, limit) {
    const { placed, width, height } = layout();
    const scale = Math.min(1, limit / Math.max(width, height), Math.sqrt(maxArea / (width * height)));
    canvas.width = Math.max(1, Math.round(width * scale));
    canvas.height = Math.max(1, Math.round(height * scale));
    const context = canvas.getContext("2d");
    context.fillStyle = $("#background").value;
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.imageSmoothingQuality = "high";
    for (const { image, x, y, w, h } of placed) context.drawImage(image, x * scale, y * scale, w * scale, h * scale);
    return { canvas, width, height };
  }

  function update() {
    $("#files").innerHTML = images
      .map(({ file, image }, i) => `
        <li>
          <span>${escapeHtml(file.name)} <span class="muted">${image.naturalWidth}×${image.naturalHeight}</span></span>
          <button type="button" class="link" data-move="${i}" data-by="-1"${i === 0 ? " disabled" : ""}>Вище</button>
          <button type="button" class="link" data-move="${i}" data-by="1"${i === images.length - 1 ? " disabled" : ""}>Нижче</button>
          <button type="button" class="link" data-remove="${i}">Прибрати</button>
        </li>`)
      .join("");
    $("#editor").hidden = !images.length;
    $("#align-label").textContent = $("#direction").value === "horizontal" ? "Підігнати до однакової висоти" : "Підігнати до однакової ширини";
    if (!images.length) return;
    const { width, height } = paint($("#preview"), 1600);
    say($("#headline"), `Результат: ${fmtNumber(Math.round(width))}×${fmtNumber(Math.round(height))} px.`);
    say(status, "");
    if (Math.max(width, height) > maxSide || width * height > maxArea) {
      const full = Math.min(maxSide / Math.max(width, height), Math.sqrt(maxArea / (width * height)));
      say(status, `Результат завеликий для браузера, його буде зменшено до ${fmtNumber(Math.round(width * full))}×${fmtNumber(Math.round(height * full))} px.`);
    }
    facts($("#facts"), [
      ["картинок", images.length],
      ["як", $("#direction").selectedOptions[0]?.textContent ?? ""],
      ["разом важили", fmtBytes(images.reduce((sum, { file }) => sum + file.size, 0))],
    ]);
  }

  $("#files").addEventListener("click", (event) => {
    const move = event.target.closest("[data-move]");
    const remove = event.target.closest("[data-remove]");
    if (move) {
      const from = Number(move.dataset.move);
      const to = from + Number(move.dataset.by);
      [images[from], images[to]] = [images[to], images[from]];
    }
    if (remove) images.splice(Number(remove.dataset.remove), 1);
    if (move || remove) update();
  });

  root.addEventListener("input", (event) => {
    if (images.length && event.target.matches("#direction, #gap, #background, #align")) update();
  });

  const save = (type) => saveCanvas(paint(document.createElement("canvas"), maxSide).canvas, "stitched", type);
  $("#png").addEventListener("click", () => save("image/png"));
  $("#jpg").addEventListener("click", () => save("image/jpeg"));

  $("file-drop").addEventListener("files", async (event) => {
    let failure = null;
    for (const file of event.detail) {
      try {
        images.push({ file, image: await loadImage(file) });
      } catch (error) {
        failure = error;
      }
    }
    update();
    if (failure) say(status, failure.message, "error");
  });
}
