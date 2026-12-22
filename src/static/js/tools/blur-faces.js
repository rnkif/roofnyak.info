import { render, download, stored, store, facts, fmtSeconds } from "/js/ui.js";
import { createSteps } from "/js/lib/steps.js";
import { plural } from "/js/lib/plural.js";
import { loadImage, canvasBlob, baseName } from "/js/lib/image.js";
import { transformers } from "/js/lib/ml.js";
import { onnxSession, bgrTensor, detectFaces, tiles, suppress } from "/js/lib/faces.js";

const plateModel = "/models/opencv/license_plate_detection_yunet/license_plate_detection_lpd_yunet_2023mar.onnx";

const priorCache = {};

function priors(width, height) {
  const key = `${width}x${height}`;
  if (priorCache[key]) return priorCache[key];
  const minSizes = [[10, 16, 24], [32, 48], [64, 96], [128, 192, 256]];
  const steps = [8, 16, 32, 64];
  let fh = Math.floor(Math.floor((height + 1) / 2) / 2);
  let fw = Math.floor(Math.floor((width + 1) / 2) / 2);
  const maps = [];
  for (let k = 0; k < 4; k++) {
    fh = Math.floor(fh / 2);
    fw = Math.floor(fw / 2);
    maps.push([fh, fw]);
  }
  const list = [];
  maps.forEach(([rows, cols], k) => {
    for (let i = 0; i < rows; i++) {
      for (let j = 0; j < cols; j++) {
        for (const size of minSizes[k]) list.push([((j + 0.5) * steps[k]) / width, ((i + 0.5) * steps[k]) / height, size / width, size / height]);
      }
    }
  });
  return (priorCache[key] = list);
}

async function detectPlates(source, region, threshold) {
  const { ort } = await transformers();
  const model = await onnxSession(plateModel);
  const { tensor, scale } = bgrTensor(ort, source, region, 320, 240);
  const out = await model.run({ input: tensor });
  const loc = out.loc.data;
  const conf = out.conf.data;
  const iou = out.iou.data;
  const boxes = [];
  priors(320, 240).forEach(([px, py, sx, sy], n) => {
    const score = Math.sqrt(conf[n * 2 + 1] * Math.min(1, Math.max(0, iou[n])));
    if (score < threshold) return;
    const xs = [];
    const ys = [];
    for (const offset of [4, 6, 10, 12]) {
      xs.push((px + loc[n * 14 + offset] * 0.1 * sx) * 320);
      ys.push((py + loc[n * 14 + offset + 1] * 0.1 * sy) * 240);
    }
    const x1 = Math.min(...xs);
    const y1 = Math.min(...ys);
    boxes.push({ x: region.x + x1 / scale, y: region.y + y1 / scale, w: (Math.max(...xs) - x1) / scale, h: (Math.max(...ys) - y1) / scale, score, kind: "plate" });
  });
  return boxes;
}

export default function (root) {
  const settings = stored("blur-faces.settings", { faces: true, plates: true, effect: "blur", strength: 60 });
  const $ = render(root, `
    <file-drop accept="image/*" paste></file-drop>
    <div class="options">
      <label class="check"><input type="checkbox" id="faces"${settings.faces ? " checked" : ""}> обличчя</label>
      <label class="check"><input type="checkbox" id="plates"${settings.plates ? " checked" : ""}> номери машин</label>
    </div>
    <div class="row">
      <div class="field narrow"><label for="effect">чим ховати</label><select id="effect">
        <option value="blur"${settings.effect === "blur" ? " selected" : ""}>розмиттям</option>
        <option value="pixel"${settings.effect === "pixel" ? " selected" : ""}>пікселями</option>
        <option value="black"${settings.effect === "black" ? " selected" : ""}>чорним</option>
      </select></div>
      <div class="field"><label for="strength">сила: <span id="strength-value"></span></label><input id="strength" type="range" min="20" max="100" value="${settings.strength}"></div>
    </div>
    <ol class="steps" id="steps"></ol>
    <p class="big" id="headline" hidden></p>
    <canvas id="canvas" hidden></canvas>
    <p class="hint" id="hint" hidden>клацни по рамці,щоб не ховати це місце. потягни мишкою чі пальцем,щоб сховати те шо нейронка пропустила</p>
    <dl class="kv" id="facts"></dl>
    <div class="actions">
      <button type="button" class="primary" id="save" disabled>завантажити</button>
      <button type="button" id="peek" hidden>тримай,шоб побачити оригінал</button>
    </div>
    <p class="note">при збереженні з фотки зникають і метадані: геолокація,модель телефона,дата</p>
  `);

  const steps = createSteps($("#steps"));
  const canvas = $("#canvas");
  let seconds = 0;
  let image;
  let file;
  let boxes = [];
  let drag = null;

  const current = () => ({ faces: $("#faces").checked, plates: $("#plates").checked, effect: $("#effect").value, strength: Number($("#strength").value) });

  function hide(context, box, effect, strength) {
    const pad = box.kind === "face" ? 0.12 : 0.08;
    const x = box.x - box.w * pad;
    const y = box.y - box.h * pad * (box.kind === "face" ? 2 : 1);
    const w = box.w * (1 + pad * 2);
    const h = box.h * (1 + pad * (box.kind === "face" ? 3 : 2));
    context.save();
    context.beginPath();
    if (box.kind === "face") context.ellipse(x + w / 2, y + h / 2, w / 2, h / 2, 0, 0, Math.PI * 2);
    else context.rect(x, y, w, h);
    context.clip();
    if (effect === "black") {
      context.fillStyle = "#000";
      context.fillRect(x, y, w, h);
    } else if (effect === "pixel") {
      const cells = Math.max(3, Math.round(16 - strength / 8));
      const small = new OffscreenCanvas(cells, Math.max(2, Math.round((cells * h) / w)));
      small.getContext("2d").drawImage(image, x, y, w, h, 0, 0, small.width, small.height);
      context.imageSmoothingEnabled = false;
      context.drawImage(small, x, y, w, h);
    } else {
      context.filter = `blur(${Math.max(4, (Math.max(w, h) * strength) / 400)}px)`;
      for (let pass = 0; pass < 2; pass++) context.drawImage(pass ? canvas : image, 0, 0);
    }
    context.restore();
  }

  function summary() {
    const { effect, faces, plates } = current();
    const shown = boxes.filter((box) => box.manual || (box.kind === "face" ? faces : plates));
    const hidden = shown.filter((box) => box.on);
    const count = (kind) => hidden.filter((box) => !box.manual && box.kind === kind).length;
    $("#headline").hidden = false;
    $("#headline").textContent = hidden.length ? `сховано ${hidden.length} ${plural(hidden.length, "місце", "місця", "місць")}` : "нічого не сховано";
    facts($("#facts"), [
      ["фото", `${image.naturalWidth} × ${image.naturalHeight}`],
      ["обличь", faces ? `${count("face")} з ${boxes.filter((box) => !box.manual && box.kind === "face").length} знайдених` : "не шукаю"],
      ["номерів", plates ? `${count("plate")} з ${boxes.filter((box) => !box.manual && box.kind === "plate").length} знайдених` : "не шукаю"],
      ["додано руками", boxes.filter((box) => box.manual && box.on).length || ""],
      ["чим", { blur: "розмиття", pixel: "пікселі", black: "чорний" }[effect]],
      ["нейронки", [faces && "YuNet (обличчя)", plates && "LPD-YuNet (номери)"].filter(Boolean).join(",") || "вимкнені"],
      ["знайдено за", seconds ? fmtSeconds(seconds) : ""],
    ]);
  }

  function draw(withFrames) {
    if (!image) return;
    if (withFrames) summary();
    const { effect, strength, faces, plates } = current();
    const context = canvas.getContext("2d");
    context.filter = "none";
    context.drawImage(image, 0, 0);
    const active = boxes.filter((box) => box.on && (box.manual || (box.kind === "face" ? faces : plates)));
    for (const box of active) hide(context, box, effect, strength);
    if (!withFrames) return;
    context.lineWidth = Math.max(2, canvas.width / 500);
    for (const box of boxes) {
      if (!box.manual && !(box.kind === "face" ? faces : plates)) continue;
      context.strokeStyle = box.on ? "#8a00ff" : "rgba(255, 255, 255, 0.8)";
      context.setLineDash(box.on ? [] : [8, 6]);
      context.strokeRect(box.x, box.y, box.w, box.h);
    }
    context.setLineDash([]);
    if (drag) {
      context.strokeStyle = "#8a00ff";
      context.strokeRect(drag.x, drag.y, drag.w, drag.h);
    }
  }

  async function detect() {
    const { faces, plates } = current();
    const found = [];
    const started = performance.now();
    steps.reset();
    if (faces) {
      const step = steps.add("шукаю обличчя…");
      await new Promise((resolve) => setTimeout(resolve, 16));
      const list = await detectFaces(image, 0.55, (i, total) => step.set(`шукаю обличчя: шматок ${i} з ${total}…`));
      found.push(...list);
      step.done(`обличь знайдено: ${list.length}`);
    }
    if (plates) {
      const step = steps.add("шукаю номери машин…");
      const regions = tiles(image.naturalWidth, image.naturalHeight, Math.max(640, Math.ceil(Math.max(image.naturalWidth, image.naturalHeight) / 6)));
      let count = 0;
      for (const [i, region] of regions.entries()) {
        step.set(`шукаю номери: шматок ${i + 1} з ${regions.length}…`);
        await new Promise((resolve) => setTimeout(resolve, 16));
        const list = await detectPlates(image, region, 0.75);
        count += list.length;
        found.push(...list);
      }
      step.done(`номерів знайдено: ${count}`);
    }
    seconds = (performance.now() - started) / 1000;
    return suppress(found).map((box) => ({ ...box, on: true }));
  }

  $("file-drop").addEventListener("files", async (event) => {
    [file] = event.detail;
    try {
      image = await loadImage(file);
      canvas.width = image.naturalWidth;
      canvas.height = image.naturalHeight;
      canvas.hidden = false;
      boxes = [];
      $("#headline").hidden = true;
      draw(false);
      boxes = await detect();
      $("#hint").hidden = false;
      $("#save").disabled = false;
      $("#peek").hidden = false;
      draw(true);
    } catch (error) {
      steps.add("").fail(`не вийшло: ${error.message}`);
    }
  });

  root.addEventListener("input", () => {
    store("blur-faces.settings", current());
    $("#strength-value").textContent = `${$("#strength").value}%`;
    draw(true);
  });
  root.addEventListener("change", async (event) => {
    if (image && (event.target.id === "faces" || event.target.id === "plates") && event.target.checked && !boxes.some((box) => box.kind === (event.target.id === "faces" ? "face" : "plate"))) {
      boxes = [...boxes.filter((box) => box.manual), ...(await detect())];
    }
    draw(true);
  });

  const point = (event) => {
    const rect = canvas.getBoundingClientRect();
    return { x: ((event.clientX - rect.left) / rect.width) * canvas.width, y: ((event.clientY - rect.top) / rect.height) * canvas.height };
  };

  canvas.addEventListener("pointerdown", (event) => {
    canvas.setPointerCapture(event.pointerId);
    const p = point(event);
    drag = { startX: p.x, startY: p.y, x: p.x, y: p.y, w: 0, h: 0 };
  });
  canvas.addEventListener("pointermove", (event) => {
    if (!drag) return;
    const p = point(event);
    Object.assign(drag, { x: Math.min(p.x, drag.startX), y: Math.min(p.y, drag.startY), w: Math.abs(p.x - drag.startX), h: Math.abs(p.y - drag.startY) });
    draw(true);
  });
  canvas.addEventListener("pointerup", (event) => {
    if (!drag) return;
    const p = point(event);
    if (drag.w > canvas.width / 100 && drag.h > canvas.height / 100) {
      boxes.push({ x: drag.x, y: drag.y, w: drag.w, h: drag.h, kind: "plate", manual: true, on: true, score: 1 });
    } else {
      const hit = boxes.filter((box) => p.x >= box.x && p.x <= box.x + box.w && p.y >= box.y && p.y <= box.y + box.h).at(-1);
      if (hit) hit.on = !hit.on;
    }
    drag = null;
    draw(true);
  });

  $("#save").addEventListener("click", async () => {
    draw(false);
    const jpeg = /jpe?g/i.test(file.type);
    download(await canvasBlob(canvas, jpeg ? "image/jpeg" : "image/png", 0.92), `${baseName(file.name)}-hidden.${jpeg ? "jpg" : "png"}`);
    draw(true);
  });

  const peek = (on) => {
    if (!image) return;
    if (on) canvas.getContext("2d").drawImage(image, 0, 0);
    else draw(true);
  };
  $("#peek").addEventListener("pointerdown", () => peek(true));
  for (const type of ["pointerup", "pointerleave", "pointercancel"]) $("#peek").addEventListener(type, () => peek(false));

  $("#strength-value").textContent = `${$("#strength").value}%`;
}
