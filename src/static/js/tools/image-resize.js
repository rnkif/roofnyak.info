import { render, stored, store } from "/js/ui.js";
import { loadImage, canvasBlob } from "/js/lib/image.js";
import { resample } from "/js/lib/canvas.js";
import { setupBatch } from "/js/lib/batch.js";

const keepFormat = new Set(["image/png", "image/jpeg", "image/webp"]);

function number(input) {
  const value = parseFloat(input.value.replace(",", "."));
  return value > 0 ? value : null;
}

export default function (root) {
  const mode = stored("image-resize.mode", "pixels");
  const $ = render(root, `
    <file-drop accept="image/*" multiple paste></file-drop>
    <fieldset>
      <legend>Новий розмір</legend>
      <div class="options">
        <label class="check"><input type="radio" name="mode" value="pixels"${mode === "pixels" ? " checked" : ""}> У пікселях</label>
        <label class="check"><input type="radio" name="mode" value="percent"${mode === "percent" ? " checked" : ""}> У відсотках</label>
      </div>
    </fieldset>
    <div id="pixels">
      <div class="row">
        <div class="field">
          <label for="width">Ширина, px</label>
          <input id="width" type="text" inputmode="numeric" placeholder="1920" autocomplete="off">
        </div>
        <div class="field">
          <label for="height">Висота, px</label>
          <input id="height" type="text" inputmode="numeric" placeholder="1080" autocomplete="off">
        </div>
      </div>
      <label class="check"><input type="checkbox" id="keep" checked> Зберігати пропорції</label>
      <p class="hint">Можна задати тільки одну сторону, друга порахується сама. З пропорціями картинка впишеться в задані розміри.</p>
    </div>
    <div class="row" id="percent">
      <div class="field narrow">
        <label for="scale">Відсоток</label>
        <input id="scale" type="text" inputmode="decimal" value="50" autocomplete="off">
      </div>
    </div>
    <ul class="files" id="files"></ul>
    <div class="actions">
      <button type="button" class="primary" id="run" disabled>Змінити розмір</button>
      <button type="button" id="zip" hidden>Завантажити всі в ZIP</button>
    </div>
    <p id="status" class="status" role="status"></p>
  `);

  function targetSize(width, height) {
    if (root.querySelector("input[name=mode]:checked").value === "percent") {
      const scale = number($("#scale"));
      if (!scale) throw new Error("Вкажи відсоток більше нуля.");
      return [width * (scale / 100), height * (scale / 100)];
    }
    const newWidth = number($("#width"));
    const newHeight = number($("#height"));
    if (!newWidth && !newHeight) throw new Error("Вкажи ширину, висоту або обидві.");
    if (!$("#keep").checked) return [newWidth ?? width, newHeight ?? height];
    const scale = Math.min(newWidth ? newWidth / width : Infinity, newHeight ? newHeight / height : Infinity);
    return [width * scale, height * scale];
  }

  async function resize(file) {
    const image = await loadImage(file);
    const [width, height] = targetSize(image.naturalWidth, image.naturalHeight).map((side) => Math.max(1, Math.round(side)));
    const type = keepFormat.has(file.type) ? file.type : "image/png";
    const canvas = resample(image, width, height);
    return { blob: await canvasBlob(canvas, type, 0.92), detail: `${width}×${height}` };
  }

  const batch = setupBatch($, resize, "resized.zip");

  function update() {
    const current = root.querySelector("input[name=mode]:checked").value;
    $("#pixels").hidden = current !== "pixels";
    $("#percent").hidden = current !== "percent";
    store("image-resize.mode", current);
  }

  root.addEventListener("input", (event) => {
    if (event.target.closest("file-drop")) return;
    update();
    batch.reset();
  });

  update();
}
