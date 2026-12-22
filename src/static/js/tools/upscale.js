import { render, download, stored, store, facts, fmtBytes, fmtSeconds } from "/js/ui.js";
import { createSteps } from "/js/lib/steps.js";
import { createCompare } from "/js/lib/compare.js";
import { loadImage, canvasBlob, baseName } from "/js/lib/image.js";
import { transformers, device, downloadProgress, withGpuFallback } from "/js/lib/ml.js";

const tile = 128;
const overlap = 16;
const limit = 2048;
let upscaler;

async function load(onPercent) {
  if (!upscaler) {
    const { pipeline } = await transformers();
    const target = await device();
    upscaler = await pipeline("image-to-image", "Xenova/swin2SR-realworld-sr-x4-64-bsrgan-psnr", {
      device: target,
      dtype: target === "webgpu" ? "fp16" : "fp32",
      progress_callback: downloadProgress(onPercent),
    });
  }
  return upscaler;
}

async function upscale(model, image, onTile, live) {
  const { RawImage } = await transformers();
  const width = image.naturalWidth;
  const height = image.naturalHeight;
  const output = document.createElement("canvas");
  output.width = width * 4;
  output.height = height * 4;
  const outputContext = output.getContext("2d");
  live(output);
  const piece = document.createElement("canvas");
  const pieceContext = piece.getContext("2d", { willReadFrequently: true });
  const columns = Math.ceil(width / tile);
  const rows = Math.ceil(height / tile);
  for (let row = 0; row < rows; row++) {
    for (let column = 0; column < columns; column++) {
      onTile(row * columns + column + 1, rows * columns);
      await new Promise((resolve) => setTimeout(resolve, 16));
      const x = column * tile;
      const y = row * tile;
      const innerWidth = Math.min(tile, width - x);
      const innerHeight = Math.min(tile, height - y);
      const left = Math.max(0, x - overlap);
      const top = Math.max(0, y - overlap);
      const right = Math.min(width, x + innerWidth + overlap);
      const bottom = Math.min(height, y + innerHeight + overlap);
      piece.width = right - left;
      piece.height = bottom - top;
      pieceContext.drawImage(image, left, top, piece.width, piece.height, 0, 0, piece.width, piece.height);
      const result = await (await model(RawImage.fromCanvas(piece))).toCanvas();
      outputContext.drawImage(result, (x - left) * 4, (y - top) * 4, innerWidth * 4, innerHeight * 4, x * 4, y * 4, innerWidth * 4, innerHeight * 4);
      live(output);
      await new Promise((resolve) => setTimeout(resolve, 16));
    }
  }
  return output;
}

function half(canvas) {
  const small = document.createElement("canvas");
  small.width = Math.round(canvas.width / 2);
  small.height = Math.round(canvas.height / 2);
  const context = small.getContext("2d");
  context.imageSmoothingQuality = "high";
  context.drawImage(canvas, 0, 0, small.width, small.height);
  return small;
}

export default function (root) {
  const $ = render(root, `
    <file-drop accept="image/*" paste></file-drop>
    <fieldset>
      <legend>збільшити в</legend>
      <div class="options">
        <label class="check"><input type="radio" name="scale" value="4"${stored("upscale.scale", 4) === 4 ? " checked" : ""}> 4 рази</label>
        <label class="check"><input type="radio" name="scale" value="2"${stored("upscale.scale", 4) === 2 ? " checked" : ""}> 2 рази</label>
      </div>
    </fieldset>
    <ol class="steps" id="steps"></ol>
    <canvas id="live" class="preview" hidden></canvas>
    <div id="result" hidden>
      <p class="big" id="headline"></p>
      <div id="compare"></div>
      <dl class="kv" id="facts"></dl>
      <div class="actions"><button type="button" class="primary" id="save">завантажити</button></div>
    </div>
  `);

  const steps = createSteps($("#steps"));
  const compare = createCompare($("#compare"), { before: "оригінал", after: "збільшено" });
  let file;
  let blob;
  let busy = false;

  const scale = () => Number(root.querySelector("input[name=scale]:checked").value);
  const name = () => `${baseName(file.name)}-x${scale()}.${blob.type === "image/jpeg" ? "jpg" : "png"}`;

  async function run() {
    if (busy || !file) return;
    busy = true;
    steps.reset();
    $("#result").hidden = true;
    const started = performance.now();
    try {
      const image = await loadImage(file);
      if (Math.max(image.naturalWidth, image.naturalHeight) > limit) {
        steps.add("").fail(`картинка завелика: до ${limit} пікселів по довшій стороні,а тут ${Math.max(image.naturalWidth, image.naturalHeight)}`);
        return;
      }
      const loading = steps.add("завантажую нейронку…");
      await withGpuFallback(() => load((percent) => loading.set(`качаю нейронку: ${percent}%`)), () => (upscaler = null));
      loading.done("нейронка Swin2SR готова");
      const working = steps.add("збільшую…");
      const tilesStarted = performance.now();
      let tiles = 0;
      const live = $("#live");
      live.hidden = false;
      let result = await withGpuFallback(async () => upscale(await load(() => {}), image, (done, total) => {
        tiles = total;
        const left = done > 1 ? ((performance.now() - tilesStarted) / (done - 1)) * (total - done + 1) / 1000 : 0;
        working.set(`шматок ${done} з ${total}${left > 1 ? `,лишилось десь ${fmtSeconds(left)}` : ""}`);
      }, (canvas) => {
        if (live.width !== canvas.width) {
          live.width = canvas.width;
          live.height = canvas.height;
        }
        live.getContext("2d").drawImage(canvas, 0, 0);
      }), () => (upscaler = null));
      working.done(`збільшено,${tiles} шматків`);
      if (scale() === 2) result = half(result);
      const type = file.type === "image/jpeg" ? "image/jpeg" : "image/png";
      blob = await canvasBlob(result, type, 0.95);
      live.hidden = true;
      steps.add(`готово за ${fmtSeconds((performance.now() - started) / 1000)}`).done();
      $("#headline").textContent = `${image.naturalWidth} × ${image.naturalHeight} → ${result.width} × ${result.height}`;
      $("#result").hidden = false;
      await compare.set(image, blob);
      facts($("#facts"), [
        ["збільшено", `в ${scale()} рази`],
        ["пікселів стало", `${((result.width * result.height) / 1e6).toFixed(1).replace(".", ",")} Мп,було ${((image.naturalWidth * image.naturalHeight) / 1e6).toFixed(2).replace(".", ",")} Мп`],
        ["нейронка", "Swin2SR x4"],
        ["оброблено за", fmtSeconds((performance.now() - started) / 1000)],
        ["файл", `${type === "image/jpeg" ? "JPG" : "PNG"},${fmtBytes(blob.size)}`],
      ]);
      $("#save").textContent = `завантажити ${name()}`;
    } catch (error) {
      steps.add("").fail(`не вийшло: ${error.message}`);
    } finally {
      busy = false;
    }
  }

  $("file-drop").addEventListener("files", (event) => {
    [file] = event.detail;
    run();
  });

  root.addEventListener("change", (event) => {
    if (event.target.name !== "scale") return;
    store("upscale.scale", Number(event.target.value));
    run();
  });

  $("#save").addEventListener("click", () => download(blob, name()));
}
