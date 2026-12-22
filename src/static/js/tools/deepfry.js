import { createCompare } from "/js/lib/compare.js";
import { render, debounce, fmtSeconds } from "/js/ui.js";
import { loadImage, canvasBlob } from "/js/lib/image.js";
import { saveCanvas, resample, canvasFacts } from "/js/lib/canvas.js";

function sharpen(context, width, height, amount) {
  const source = context.getImageData(0, 0, width, height);
  const out = context.createImageData(width, height);
  const s = source.data;
  const o = out.data;
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const i = (y * width + x) * 4;
      for (let c = 0; c < 3; c++) {
        const up = y ? s[i - width * 4 + c] : s[i + c];
        const down = y < height - 1 ? s[i + width * 4 + c] : s[i + c];
        const left = x ? s[i - 4 + c] : s[i + c];
        const right = x < width - 1 ? s[i + 4 + c] : s[i + c];
        o[i + c] = s[i + c] * (1 + 4 * amount) - (up + down + left + right) * amount;
      }
      o[i + 3] = 255;
    }
  }
  context.putImageData(out, 0, 0);
}

async function fry(image, level) {
  const source = resample(image, ...[image.naturalWidth, image.naturalHeight].map((v) => Math.round(v * Math.min(1, 900 / Math.max(image.naturalWidth, image.naturalHeight)))));
  const canvas = document.createElement("canvas");
  canvas.width = source.width;
  canvas.height = source.height;
  const context = canvas.getContext("2d", { willReadFrequently: true });
  context.filter = `saturate(${1 + level * 0.6}) contrast(${1 + level * 0.25}) brightness(${1 + level * 0.04})`;
  context.drawImage(source, 0, 0);
  context.filter = "none";
  sharpen(context, canvas.width, canvas.height, 0.25 + level * 0.12);
  for (let i = 0; i < Math.ceil(level * 1.5); i++) {
    const blob = await canvasBlob(canvas, "image/jpeg", Math.max(0.02, 0.35 - level * 0.03));
    const crushed = await createImageBitmap(blob);
    context.drawImage(crushed, 0, 0);
  }
  return canvas;
}

export default function (root) {
  const $ = render(root, `
    <file-drop accept="image/*" paste></file-drop>
    <div class="field"><label for="level">прожарка: <span id="level-value"></span></label><input id="level" type="range" min="1" max="10" value="5"></div>
    <div id="compare" hidden></div>
    <dl class="kv" id="facts"></dl>
    <div class="actions"><button type="button" class="primary" id="save" disabled>завантажити</button></div>
  `);

  let image;
  let result;
  const compare = createCompare($("#compare"), { before: "було", after: "зажарено" });

  const update = debounce(async () => {
    $("#level-value").textContent = $("#level").value;
    if (!image) return;
    const started = performance.now();
    result = await fry(image, Number($("#level").value));
    await compare.set(image, result);
    $("#compare").hidden = false;
    canvasFacts($("#facts"), result, "image/jpeg", [["прожарка", `${$("#level").value} з 10,${Math.ceil(Number($("#level").value) * 1.5)} проходів JPEG`], ["зажарено за", fmtSeconds((performance.now() - started) / 1000)]]);
    $("#save").disabled = false;
  }, 200);

  $("file-drop").addEventListener("files", async (event) => {
    image = await loadImage(event.detail[0]);
    update();
  });
  $("#level").addEventListener("input", update);
  $("#save").addEventListener("click", () => saveCanvas(result, "zazhareno", "image/jpeg"));
  update();
}
