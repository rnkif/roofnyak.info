import { render, download, fmtBytes, escapeHtml, facts, stored, store, fmtSeconds } from "/js/ui.js";
import { canvasBlob, baseName } from "/js/lib/image.js";
import { loadCutout, cutout, cutoutModel } from "/js/lib/cutout.js";
import { createSteps } from "/js/lib/steps.js";
import { createCompare } from "/js/lib/compare.js";

function compose(item, mode, color) {
  const { width, height } = item.cutout;
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext("2d");
  if (mode === "color") {
    context.fillStyle = color;
    context.fillRect(0, 0, width, height);
  } else if (mode === "blur") {
    context.filter = `blur(${Math.max(4, Math.round(Math.max(width, height) / 60))}px)`;
    context.drawImage(item.original, 0, 0, width, height);
    context.filter = "none";
  }
  context.drawImage(item.cutout, 0, 0);
  return canvas;
}

function coverage(canvas) {
  const small = new OffscreenCanvas(128, 128);
  const context = small.getContext("2d", { willReadFrequently: true });
  context.drawImage(canvas, 0, 0, 128, 128);
  const data = context.getImageData(0, 0, 128, 128).data;
  let solid = 0;
  for (let i = 3; i < data.length; i += 4) if (data[i] > 128) solid++;
  return Math.round((solid / (128 * 128)) * 100);
}

export default function (root) {
  const saved = stored("remove-background.settings", { mode: "transparent", color: "#ffffff" });
  const $ = render(root, `
    <file-drop accept="image/*" multiple paste></file-drop>
    <fieldset>
      <legend>фон</legend>
      <div class="options">
        <label class="check"><input type="radio" name="background" value="transparent"${saved.mode === "transparent" ? " checked" : ""}> прозорий</label>
        <label class="check"><input type="radio" name="background" value="color"${saved.mode === "color" ? " checked" : ""}> колір <input id="color" type="color" value="${saved.color}" aria-label="колір фону"></label>
        <label class="check"><input type="radio" name="background" value="blur"${saved.mode === "blur" ? " checked" : ""}> розмитий оригінал</label>
      </div>
    </fieldset>
    <ol class="steps" id="steps"></ol>
    <div id="result" hidden>
      <p class="big" id="headline"></p>
      <div id="compare"></div>
      <dl class="kv" id="facts"></dl>
      <div class="actions">
        <button type="button" class="primary" id="save">завантажити</button>
        <button type="button" id="zip" hidden>всі в ZIP</button>
      </div>
      <div class="cutouts" id="cutouts"></div>
    </div>
  `);

  const steps = createSteps($("#steps"));
  const compare = createCompare($("#compare"), { before: "було", after: "без фону" });
  let items = [];
  let selected = 0;
  let busy = false;

  const mode = () => root.querySelector("input[name=background]:checked").value;
  const outputName = (item) => `${baseName(item.file.name)}.${item.blob.type === "image/png" ? "png" : "jpg"}`;

  async function finish(item) {
    const canvas = compose(item, mode(), $("#color").value);
    item.composed = canvas;
    item.blob = mode() === "transparent" ? await canvasBlob(canvas) : await canvasBlob(canvas, "image/jpeg", 0.92);
    if (item.url) URL.revokeObjectURL(item.url);
    item.url = URL.createObjectURL(item.blob);
  }

  async function showSelected() {
    const item = items[selected];
    if (!item?.blob) return;
    await compare.set(item.original, item.composed);
    facts($("#facts"), [
      ["розмір", `${item.cutout.width} × ${item.cutout.height}`],
      ["об'єкт займає", `${item.coverage}% кадру`],
      ["фон", { transparent: "прозорий", color: `колір ${$("#color").value}`, blur: "розмитий оригінал" }[mode()]],
      ["модель", cutoutModel],
      ["оброблено за", fmtSeconds(item.seconds)],
      ["файл", `${item.blob.type === "image/png" ? "PNG" : "JPG"},${fmtBytes(item.blob.size)}`],
    ]);
    $("#save").textContent = `завантажити ${outputName(item)}`;
  }

  function drawGrid() {
    const done = items.filter((item) => item.blob).length;
    $("#headline").textContent = busy ? `обробляю: ${done} з ${items.length}` : `фон прибрано: ${done} ${done === 1 ? "фото" : "фото"}`;
    $("#cutouts").innerHTML = items
      .map((item, i) => {
        const caption = `<figcaption><span>${escapeHtml(item.file.name)}</span>${item.error ? `<span class="error">${escapeHtml(item.error)}</span>` : item.blob ? `<span class="muted">${fmtBytes(item.blob.size)}</span>` : '<span class="muted">чекає</span>'}</figcaption>`;
        return `<figure class="${i === selected ? "selected" : ""}" data-pick="${i}">${item.url ? `<img src="${item.url}" alt="${escapeHtml(item.file.name)} без фону">` : '<div class="placeholder"></div>'}${caption}</figure>`;
      })
      .join("");
    $("#zip").hidden = done < 2;
    $("#result").hidden = !items.length;
  }

  async function run() {
    if (busy) return;
    busy = true;
    const pending = items.filter((item) => !item.cutout && !item.error);
    drawGrid();
    try {
      const loading = steps.add("завантажую нейронку…");
      await loadCutout((percent) => loading.set(`качаю нейронку: ${percent}%`));
      loading.done(`нейронка готова: ${cutoutModel}`);
    } catch (error) {
      steps.add("").fail(`нейронка не завантажилась: ${error.message}`);
      busy = false;
      return;
    }
    for (const [i, item] of pending.entries()) {
      const step = steps.add(`прибираю фон: ${item.file.name} (${i + 1} з ${pending.length})`);
      const started = performance.now();
      try {
        item.original = await createImageBitmap(item.file);
        item.cutout = await cutout(item.file, () => {});
        item.seconds = (performance.now() - started) / 1000;
        item.coverage = coverage(item.cutout);
        await finish(item);
        step.done(`${item.file.name}: готово`);
        if (items.indexOf(item) === selected || !items[selected]?.blob) selected = items.indexOf(item);
        drawGrid();
        await showSelected();
      } catch (error) {
        item.error = `не вийшло: ${error.message}`;
        step.fail(`${item.file.name}: ${error.message}`);
        drawGrid();
      }
    }
    busy = false;
    drawGrid();
  }

  $("file-drop").addEventListener("files", (event) => {
    items = [...items, ...event.detail.map((file) => ({ file }))];
    run();
  });

  root.addEventListener("change", async (event) => {
    if (!event.target.matches("input[name=background], #color")) return;
    store("remove-background.settings", { mode: mode(), color: $("#color").value });
    for (const item of items) if (item.cutout) await finish(item);
    drawGrid();
    await showSelected();
  });
  $("#color").addEventListener("input", () => {
    root.querySelector("input[value=color]").checked = true;
    root.dispatchEvent(new Event("change", { bubbles: true }));
  });

  $("#cutouts").addEventListener("click", async (event) => {
    const figure = event.target.closest("[data-pick]");
    if (!figure) return;
    selected = Number(figure.dataset.pick);
    drawGrid();
    await showSelected();
  });

  $("#save").addEventListener("click", () => {
    const item = items[selected];
    if (item?.blob) download(item.blob, outputName(item));
  });

  $("#zip").addEventListener("click", async () => {
    const { zipSync } = await import("/vendor/fflate.js");
    const entries = {};
    for (const item of items.filter((item) => item.blob)) {
      let name = outputName(item);
      for (let n = 2; name in entries; n++) name = `${baseName(item.file.name)}-${n}.${name.split(".").pop()}`;
      entries[name] = [new Uint8Array(await item.blob.arrayBuffer()), { level: 0 }];
    }
    download(new Blob([zipSync(entries)], { type: "application/zip" }), "bez-fonu.zip");
  });
}
