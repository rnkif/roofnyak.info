import { render, stored, store } from "/js/ui.js";
import { loadImage, canvasBlob } from "/js/lib/image.js";
import { resample, fitSize } from "/js/lib/canvas.js";
import { setupBatch } from "/js/lib/batch.js";

const formats = [
  ["image/jpeg", "JPG"],
  ["image/webp", "WebP"],
  ["image/avif", "AVIF"],
];

async function browserCanEncode(type) {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 1;
  const blob = await new Promise((resolve) => canvas.toBlob(resolve, type));
  return blob?.type === type;
}

export default async function (root) {
  const supported = new Map(await Promise.all(formats.map(async ([type]) => [type, await browserCanEncode(type)])));
  const savedType = stored("image-compress.type", "image/jpeg");

  const $ = render(root, `
    <file-drop accept="image/*" multiple paste></file-drop>
    <div class="row">
      <div class="field">
        <label for="type">Формат</label>
        <select id="type">
          ${formats.map(([type, label]) => `<option value="${type}"${supported.get(type) ? "" : " disabled"}${type === savedType && supported.get(type) ? " selected" : ""}>${label}${supported.get(type) ? "" : " (цей браузер не вміє)"}</option>`).join("")}
        </select>
      </div>
      <div class="field">
        <label for="quality">Якість: <span id="quality-value"></span></label>
        <input id="quality" type="range" min="10" max="100" value="${stored("image-compress.quality", 75)}">
      </div>
      <div class="field">
        <label for="max">Довша сторона, px</label>
        <input id="max" type="text" inputmode="numeric" placeholder="без змін" value="${stored("image-compress.max", "")}" autocomplete="off">
      </div>
    </div>
    <p class="hint" id="jpg-hint">Прозорі ділянки в JPG стануть білими.</p>
    <ul class="files" id="files"></ul>
    <div class="actions">
      <button type="button" class="primary" id="run" disabled>Стиснути</button>
      <button type="button" id="zip" hidden>Завантажити всі в ZIP</button>
    </div>
    <p id="status" class="status" role="status"></p>
  `);

  async function compress(file) {
    const image = await loadImage(file);
    const max = parseInt($("#max").value, 10);
    const [width, height] = max > 0 ? fitSize(image.naturalWidth, image.naturalHeight, max) : [image.naturalWidth, image.naturalHeight];
    const resized = resample(image, width, height);
    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const context = canvas.getContext("2d");
    const type = $("#type").value;
    if (type === "image/jpeg") {
      context.fillStyle = "#ffffff";
      context.fillRect(0, 0, width, height);
    }
    context.drawImage(resized, 0, 0);
    return { blob: await canvasBlob(canvas, type, $("#quality").value / 100), detail: `${width}×${height}` };
  }

  const batch = setupBatch($, compress, "compressed.zip");

  function update() {
    $("#quality-value").textContent = `${$("#quality").value}%`;
    $("#jpg-hint").hidden = $("#type").value !== "image/jpeg";
    store("image-compress.type", $("#type").value);
    store("image-compress.quality", Number($("#quality").value));
    store("image-compress.max", $("#max").value.trim());
  }

  root.addEventListener("input", (event) => {
    if (!event.target.matches("#type, #quality, #max")) return;
    update();
    batch.reset();
  });

  update();
}
