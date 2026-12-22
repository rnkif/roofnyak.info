import { render, say, download, facts, fmtSeconds } from "/js/ui.js";
import { createSteps } from "/js/lib/steps.js";
import { canvasBlob, baseName } from "/js/lib/image.js";
import { transformers, device, downloadProgress, withGpuFallback } from "/js/lib/ml.js";

const modelId = "onnx-community/sam2.1-hiera-small-ONNX";
let loaded;

async function load(onPercent) {
  if (!loaded) {
    const { Sam2Model, AutoProcessor } = await transformers();
    const target = await device();
    const dtype = target === "webgpu" ? "fp16" : "q8";
    const progress_callback = downloadProgress(onPercent);
    loaded = {
      model: await Sam2Model.from_pretrained(modelId, { device: target, dtype: { vision_encoder: dtype, prompt_encoder_mask_decoder: dtype }, progress_callback }),
      processor: await AutoProcessor.from_pretrained(modelId, { progress_callback }),
    };
  }
  return loaded;
}

export default function (root) {
  const $ = render(root, `
    <file-drop accept="image/*" paste></file-drop>
    <div id="editor" hidden>
      <fieldset>
        <legend>клік</legend>
        <div class="options">
          <label class="check"><input type="radio" name="mode" value="1" checked> додати</label>
          <label class="check"><input type="radio" name="mode" value="0"> відняти</label>
        </div>
      </fieldset>
      <canvas id="stage" class="cut-stage"></canvas>
      <div class="actions">
        <button type="button" class="primary" id="save">завантажити вирізане</button>
        <button type="button" id="save-inverse">все крім нього</button>
        <button type="button" id="save-mask">маска</button>
        <button type="button" id="undo">назад</button>
        <button type="button" id="reset">скинути</button>
      </div>
      <div class="cut-result" id="cut-result" hidden>
        <img id="cut-preview" alt="вирізаний об'єкт">
        <div>
          <p class="big" id="headline"></p>
          <dl class="kv" id="facts"></dl>
        </div>
      </div>
    </div>
    <ol class="steps" id="steps"></ol>
    <p id="status" class="status" role="status"></p>
  `);

  const stage = $("#stage");
  const status = $("#status");
  let file;
  let picture;
  let inputs;
  let embeddings;
  let points = [];
  let mask;
  let busy = false;
  let previewUrl;
  const steps = createSteps($("#steps"));

  function paint() {
    const context = stage.getContext("2d");
    context.drawImage(picture, 0, 0);
    if (mask) {
      context.globalAlpha = 0.5;
      const tint = document.createElement("canvas");
      tint.width = mask.width;
      tint.height = mask.height;
      const tintContext = tint.getContext("2d");
      tintContext.drawImage(mask, 0, 0);
      tintContext.globalCompositeOperation = "source-in";
      tintContext.fillStyle = "#8a00ff";
      tintContext.fillRect(0, 0, tint.width, tint.height);
      context.drawImage(tint, 0, 0);
      context.globalAlpha = 1;
    }
    const radius = Math.max(5, picture.width / 150);
    for (const [x, y, label] of points) {
      context.beginPath();
      context.arc(x, y, radius, 0, Math.PI * 2);
      context.fillStyle = label ? "#1d7330" : "#b3261e";
      context.fill();
      context.lineWidth = radius / 3;
      context.strokeStyle = "#fff";
      context.stroke();
    }
  }

  async function segment() {
    if (!points.length) {
      mask = null;
      paint();
      $("#cut-result").hidden = true;
      return;
    }
    say(status, "виділяю…");
    await new Promise((resolve) => setTimeout(resolve, 16));
    const started = performance.now();
    const { model, processor } = loaded;
    const input_points = processor.image_processor.reshape_input_points([[points.map(([x, y]) => [x, y])]], inputs.original_sizes, inputs.reshaped_input_sizes);
    const input_labels = processor.image_processor.add_input_labels([[points.map(([, , label]) => label)]], input_points);
    const { pred_masks, iou_scores } = await model({ ...embeddings, input_points, input_labels });
    const [masks] = await processor.post_process_masks(pred_masks, inputs.original_sizes, inputs.reshaped_input_sizes);
    const scores = Array.from(iou_scores.data);
    const best = scores.indexOf(Math.max(...scores));
    const [, , height, width] = masks.dims;
    const plane = masks.data.subarray(best * width * height, (best + 1) * width * height);
    mask = document.createElement("canvas");
    mask.width = width;
    mask.height = height;
    const context = mask.getContext("2d");
    const pixels = context.createImageData(width, height);
    let selected = 0;
    let left = width;
    let top = height;
    let right = 0;
    let bottom = 0;
    for (let i = 0; i < plane.length; i++) {
      if (!plane[i]) continue;
      pixels.data[i * 4 + 3] = 255;
      selected++;
      const x = i % width;
      const y = Math.floor(i / width);
      if (x < left) left = x;
      if (x > right) right = x;
      if (y < top) top = y;
      if (y > bottom) bottom = y;
    }
    context.putImageData(pixels, 0, 0);
    paint();
    say(status, "");
    const added = points.filter(([, , label]) => label).length;
    $("#headline").textContent = selected ? `виділено ${Math.max(1, Math.round((selected / plane.length) * 100))}% кадру` : "нічого не виділилось,клацни точніше";
    facts($("#facts"), [
      ["точки", `${added} додати,${points.length - added} відняти`],
      ["розмір вирізаного", selected ? `${right - left + 1} × ${bottom - top + 1}` : ""],
      ["впевненість", `${Math.round(Math.max(...scores) * 100)}%`],
      ["відповідь за", fmtSeconds((performance.now() - started) / 1000)],
      ["нейронка", "SAM 2.1 small"],
    ]);
    if (previewUrl) URL.revokeObjectURL(previewUrl);
    previewUrl = URL.createObjectURL(await canvasBlob(cut(false)));
    $("#cut-preview").src = previewUrl;
    $("#cut-result").hidden = false;
  }

  function cut(inverse) {
    const canvas = document.createElement("canvas");
    canvas.width = picture.width;
    canvas.height = picture.height;
    const context = canvas.getContext("2d");
    context.drawImage(picture, 0, 0);
    context.globalCompositeOperation = inverse ? "destination-out" : "destination-in";
    context.drawImage(mask, 0, 0);
    return canvas;
  }

  $("file-drop").addEventListener("files", async (event) => {
    [file] = event.detail;
    points = [];
    mask = null;
    try {
      const { RawImage } = await transformers();
      picture = await createImageBitmap(file);
      stage.width = picture.width;
      stage.height = picture.height;
      $("#editor").hidden = false;
      paint();
      busy = true;
      steps.reset();
      $("#cut-result").hidden = true;
      const loading = steps.add("завантажую нейронку SAM…");
      const progress = (percent) => loading.set(`качаю нейронку SAM: ${percent}%`);
      await withGpuFallback(() => load(progress), () => (loaded = null));
      loading.done("нейронка SAM готова");
      const looking = steps.add("розглядаю картинку…");
      await new Promise((resolve) => setTimeout(resolve, 16));
      embeddings = await withGpuFallback(async () => {
        const { processor, model } = await load(progress);
        inputs = await processor(await RawImage.fromBlob(file));
        return model.get_image_embeddings(inputs);
      }, () => (loaded = null));
      looking.done(`картинку розглянуто,${picture.width} × ${picture.height}`);
      say(status, "клацни по тому шо треба вирізати,правою кнопкою відняти");
    } catch (error) {
      say(status, `не вийшло: ${error.message}`, "error");
    } finally {
      busy = false;
    }
  });

  async function click(event, label) {
    if (busy || !embeddings) return;
    const rect = stage.getBoundingClientRect();
    points.push([((event.clientX - rect.left) / rect.width) * picture.width, ((event.clientY - rect.top) / rect.height) * picture.height, label]);
    busy = true;
    try {
      await segment();
    } catch (error) {
      say(status, `не вийшло: ${error.message}`, "error");
    } finally {
      busy = false;
    }
  }

  stage.addEventListener("click", (event) => click(event, Number(root.querySelector("input[name=mode]:checked").value)));
  stage.addEventListener("contextmenu", (event) => {
    event.preventDefault();
    click(event, 0);
  });

  $("#undo").addEventListener("click", async () => {
    points.pop();
    await segment();
  });
  $("#reset").addEventListener("click", async () => {
    points = [];
    await segment();
  });

  async function save(canvas, suffix) {
    if (!mask) {
      say(status, "спочатку клацни по об'єкту", "error");
      return;
    }
    download(await canvasBlob(canvas), `${baseName(file.name)}-${suffix}.png`);
  }

  $("#save").addEventListener("click", () => save(cut(false), "cutout"));
  $("#save-inverse").addEventListener("click", () => save(cut(true), "bez-obiekta"));
  $("#save-mask").addEventListener("click", () => {
    if (!mask) return save(null);
    const canvas = document.createElement("canvas");
    canvas.width = mask.width;
    canvas.height = mask.height;
    const context = canvas.getContext("2d");
    context.fillStyle = "#000";
    context.fillRect(0, 0, canvas.width, canvas.height);
    const white = document.createElement("canvas");
    white.width = mask.width;
    white.height = mask.height;
    const whiteContext = white.getContext("2d");
    whiteContext.drawImage(mask, 0, 0);
    whiteContext.globalCompositeOperation = "source-in";
    whiteContext.fillStyle = "#fff";
    whiteContext.fillRect(0, 0, white.width, white.height);
    context.drawImage(white, 0, 0);
    return save(canvas, "mask");
  });
}
