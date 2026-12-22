import { createCompare } from "/js/lib/compare.js";
import { render } from "/js/ui.js";
import { loadImage } from "/js/lib/image.js";
import { saveCanvas, resample, canvasFacts } from "/js/lib/canvas.js";

function random(seed) {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function glitch(image, seed, strength) {
  const scale = Math.min(1, 1400 / Math.max(image.naturalWidth, image.naturalHeight));
  const source = resample(image, Math.round(image.naturalWidth * scale), Math.round(image.naturalHeight * scale));
  const { width, height } = source;
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext("2d", { willReadFrequently: true });
  context.drawImage(source, 0, 0);
  const rand = random(seed);
  const pixels = context.getImageData(0, 0, width, height);
  const original = new Uint8ClampedArray(pixels.data);
  const shift = Math.round(width * 0.012 * strength);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const i = (y * width + x) * 4;
      const red = (y * width + Math.min(width - 1, x + shift)) * 4;
      const blue = (y * width + Math.max(0, x - shift)) * 4;
      pixels.data[i] = original[red];
      pixels.data[i + 2] = original[blue + 2];
    }
  }
  context.putImageData(pixels, 0, 0);
  for (let n = 0; n < strength * 3; n++) {
    const y = Math.floor(rand() * height);
    const h = Math.max(2, Math.floor(rand() * height * 0.06));
    const dx = Math.round((rand() - 0.5) * width * 0.18 * (strength / 5));
    context.drawImage(canvas, 0, y, width, h, dx, y, width, h);
  }
  const noisy = context.getImageData(0, 0, width, height);
  for (let n = 0; n < strength * 40; n++) {
    const x = Math.floor(rand() * width);
    const y = Math.floor(rand() * height);
    const length = Math.floor(rand() * 40 * strength);
    const color = [rand() * 255, rand() * 255, rand() * 255];
    for (let k = 0; k < length && x + k < width; k++) {
      const i = (y * width + x + k) * 4;
      noisy.data[i] = color[0];
      noisy.data[i + 1] = color[1];
      noisy.data[i + 2] = color[2];
    }
  }
  for (let y = 0; y < height; y += 3) {
    for (let x = 0; x < width; x++) {
      const i = (y * width + x) * 4;
      noisy.data[i] *= 0.85;
      noisy.data[i + 1] *= 0.85;
      noisy.data[i + 2] *= 0.85;
    }
  }
  context.putImageData(noisy, 0, 0);
  return canvas;
}

export default function (root) {
  const $ = render(root, `
    <file-drop accept="image/*" paste></file-drop>
    <div class="field"><label for="strength">сила: <span id="strength-value"></span></label><input id="strength" type="range" min="1" max="10" value="5"></div>
    <div class="actions">
      <button type="button" id="again" disabled>ще раз інакше</button>
      <button type="button" class="primary" id="save" disabled>завантажити</button>
    </div>
    <div id="compare" hidden></div>
    <dl class="kv" id="facts"></dl>
  `);

  let image;
  let seed = 200;
  let result;
  const compare = createCompare($("#compare"), { before: "було", after: "глітч" });

  function update() {
    $("#strength-value").textContent = $("#strength").value;
    if (!image) return;
    result = glitch(image, seed, Number($("#strength").value));
    compare.set(image, result);
    $("#compare").hidden = false;
    canvasFacts($("#facts"), result, "image/png", [["сила", `${$("#strength").value} з 10`], ["варіант", seed]]);
  }

  $("file-drop").addEventListener("files", async (event) => {
    image = await loadImage(event.detail[0]);
    $("#again").disabled = $("#save").disabled = false;
    update();
  });
  $("#strength").addEventListener("input", update);
  $("#again").addEventListener("click", () => {
    seed = crypto.getRandomValues(new Uint32Array(1))[0];
    update();
  });
  $("#save").addEventListener("click", () => saveCanvas(result, "glitch"));
  update();
}
