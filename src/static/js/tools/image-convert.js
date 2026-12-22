import { render, stored, store } from "/js/ui.js";
import { loadImage, canvasBlob, encodeIco } from "/js/lib/image.js";
import { setupBatch } from "/js/lib/batch.js";

const formats = [
  ["image/png", "PNG"],
  ["image/jpeg", "JPG"],
  ["image/webp", "WebP"],
  ["image/avif", "AVIF"],
  ["image/bmp", "BMP"],
  ["image/x-icon", "ICO"],
];
const lossy = new Set(["image/jpeg", "image/webp", "image/avif"]);
const opaque = new Set(["image/jpeg", "image/bmp"]);
const native = new Set(["image/png", "image/jpeg", "image/webp", "image/avif"]);

async function browserCanEncode(type) {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 1;
  const blob = await new Promise((resolve) => canvas.toBlob(resolve, type));
  return blob?.type === type;
}

function encodeBmp(canvas) {
  const { width, height } = canvas;
  const pixels = canvas.getContext("2d").getImageData(0, 0, width, height).data;
  const rowSize = Math.ceil((width * 3) / 4) * 4;
  const view = new DataView(new ArrayBuffer(54 + rowSize * height));
  view.setUint16(0, 0x4d42, true);
  view.setUint32(2, view.byteLength, true);
  view.setUint32(10, 54, true);
  view.setUint32(14, 40, true);
  view.setInt32(18, width, true);
  view.setInt32(22, height, true);
  view.setUint16(26, 1, true);
  view.setUint16(28, 24, true);
  view.setUint32(34, rowSize * height, true);
  for (let y = 0; y < height; y++) {
    const row = 54 + (height - 1 - y) * rowSize;
    for (let x = 0; x < width; x++) {
      const source = (y * width + x) * 4;
      view.setUint8(row + x * 3, pixels[source + 2]);
      view.setUint8(row + x * 3 + 1, pixels[source + 1]);
      view.setUint8(row + x * 3 + 2, pixels[source]);
    }
  }
  return new Blob([view], { type: "image/bmp" });
}

async function convert(file, { type, quality, background }) {
  const image = await loadImage(file);
  let width = image.naturalWidth;
  let height = image.naturalHeight;
  if (type === "image/x-icon" && Math.max(width, height) > 256) {
    const scale = 256 / Math.max(width, height);
    width *= scale;
    height *= scale;
  }
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(width));
  canvas.height = Math.max(1, Math.round(height));
  const context = canvas.getContext("2d");
  if (opaque.has(type)) {
    context.fillStyle = background;
    context.fillRect(0, 0, canvas.width, canvas.height);
  }
  context.drawImage(image, 0, 0, canvas.width, canvas.height);
  const detail = `${canvas.width}×${canvas.height}`;
  if (type === "image/bmp") return { blob: encodeBmp(canvas), detail };
  if (type === "image/x-icon") return { blob: await encodeIco([canvas]), detail };
  return { blob: await canvasBlob(canvas, type, lossy.has(type) ? quality : undefined), detail };
}

export default async function (root) {
  const supported = new Map(await Promise.all(formats.map(async ([type]) => [type, !native.has(type) || (await browserCanEncode(type))])));
  const savedType = stored("image-convert.type", "image/jpeg");

  const $ = render(root, `
    <file-drop accept="image/*" multiple paste></file-drop>
    <div class="row">
      <div class="field">
        <label for="type">формат</label>
        <select id="type">
          ${formats.map(([type, label]) => `<option value="${type}"${supported.get(type) ? "" : " disabled"}${type === savedType && supported.get(type) ? " selected" : ""}>${label}${supported.get(type) ? "" : " (цей браузер не вміє)"}</option>`).join("")}
        </select>
      </div>
      <div class="field" id="quality-field">
        <label for="quality">якість: <span id="quality-value"></span></label>
        <input id="quality" type="range" min="10" max="100" value="${stored("image-convert.quality", 90)}">
      </div>
      <div class="field narrow" id="background-field">
        <label for="background">фон</label>
        <input id="background" type="color" value="#ffffff">
      </div>
    </div>
    <p class="hint" id="ico-hint" hidden>більші картинки зменшаться до 256 пікселів по довшій стороні</p>
    <ul class="files" id="files"></ul>
    <div class="actions">
      <button type="button" class="primary" id="run" disabled>конвертувати</button>
      <button type="button" id="zip" hidden>всі в ZIP</button>
    </div>
    <p id="status" class="status" role="status"></p>
  `);

  const settings = () => ({ type: $("#type").value, quality: $("#quality").value / 100, background: $("#background").value });
  const batch = setupBatch($, (file) => convert(file, settings()), "converted.zip");

  function updateFields() {
    const { type } = settings();
    $("#quality-field").hidden = !lossy.has(type);
    $("#background-field").hidden = !opaque.has(type);
    $("#ico-hint").hidden = type !== "image/x-icon";
    $("#quality-value").textContent = `${$("#quality").value}%`;
    store("image-convert.type", type);
    store("image-convert.quality", Number($("#quality").value));
  }

  root.addEventListener("input", (event) => {
    if (!event.target.matches("#type, #quality, #background")) return;
    updateFields();
    batch.reset();
  });

  updateFields();
}
