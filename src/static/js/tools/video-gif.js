import { render, say, download, fmtBytes, fmtNumber, stored, store, facts, fmtSeconds } from "/js/ui.js";
import { baseName } from "/js/lib/image.js";
import { fmtTime } from "/js/lib/media.js";

const maxFrames = 300;

function buildPalette(pixels) {
  const stride = Math.max(1, Math.floor(pixels.length / 4 / 20000));
  const samples = [];
  for (let i = 0; i < pixels.length; i += 4 * stride) samples.push([pixels[i], pixels[i + 1], pixels[i + 2]]);

  const boxes = [samples];
  while (boxes.length < 256) {
    let widest = -1;
    let channel = 0;
    let range = 0;
    boxes.forEach((box, index) => {
      if (box.length < 2) return;
      for (let c = 0; c < 3; c++) {
        let min = 255;
        let max = 0;
        for (const color of box) {
          if (color[c] < min) min = color[c];
          if (color[c] > max) max = color[c];
        }
        if (max - min > range) {
          range = max - min;
          widest = index;
          channel = c;
        }
      }
    });
    if (widest < 0 || range === 0) break;
    const box = boxes[widest].sort((a, b) => a[channel] - b[channel]);
    const middle = box.length >> 1;
    boxes.splice(widest, 1, box.slice(0, middle), box.slice(middle));
  }

  const palette = new Uint8Array(256 * 3);
  boxes.forEach((box, index) => {
    for (let c = 0; c < 3; c++) palette[index * 3 + c] = Math.round(box.reduce((sum, color) => sum + color[c], 0) / box.length);
  });
  return { palette, size: boxes.length };
}

function mapPixels(pixels, { palette, size }) {
  const cache = new Int16Array(32768).fill(-1);
  const indices = new Uint8Array(pixels.length / 4);
  for (let i = 0, p = 0; i < pixels.length; i += 4, p++) {
    const r = pixels[i];
    const g = pixels[i + 1];
    const b = pixels[i + 2];
    const key = ((r >> 3) << 10) | ((g >> 3) << 5) | (b >> 3);
    let index = cache[key];
    if (index < 0) {
      let best = Infinity;
      for (let j = 0; j < size; j++) {
        const dr = r - palette[j * 3];
        const dg = g - palette[j * 3 + 1];
        const db = b - palette[j * 3 + 2];
        const distance = dr * dr + dg * dg + db * db;
        if (distance < best) {
          best = distance;
          index = j;
        }
      }
      cache[key] = index;
    }
    indices[p] = index;
  }
  return indices;
}

function lzw(indices) {
  const minCodeSize = 8;
  const clearCode = 1 << minCodeSize;
  const endCode = clearCode + 1;
  const out = [];
  let codeSize = minCodeSize + 1;
  let nextCode = endCode + 1;
  let table = new Map();
  let buffer = 0;
  let bits = 0;

  const emit = (code) => {
    buffer |= code << bits;
    bits += codeSize;
    while (bits >= 8) {
      out.push(buffer & 0xff);
      buffer >>>= 8;
      bits -= 8;
    }
  };

  emit(clearCode);
  let current = indices[0];
  for (let i = 1; i < indices.length; i++) {
    const next = indices[i];
    const key = (current << 8) | next;
    const found = table.get(key);
    if (found !== undefined) {
      current = found;
      continue;
    }
    emit(current);
    if (nextCode === 4096) {
      emit(clearCode);
      table = new Map();
      codeSize = minCodeSize + 1;
      nextCode = endCode + 1;
    } else {
      if (nextCode >= 1 << codeSize) codeSize++;
      table.set(key, nextCode++);
    }
    current = next;
  }
  emit(current);
  emit(endCode);
  if (bits > 0) out.push(buffer & 0xff);
  return out;
}

function encodeFrame(pixels, width, height, delay) {
  const colors = buildPalette(pixels);
  const data = lzw(mapPixels(pixels, colors));
  const blocks = [];
  for (let i = 0; i < data.length; i += 255) {
    const chunk = data.slice(i, i + 255);
    blocks.push(chunk.length, ...chunk);
  }
  return new Uint8Array([
    0x21, 0xf9, 0x04, 0x04, delay & 0xff, delay >> 8, 0x00, 0x00,
    0x2c, 0, 0, 0, 0, width & 0xff, width >> 8, height & 0xff, height >> 8, 0x87,
    ...colors.palette,
    8,
    ...blocks,
    0x00,
  ]);
}

function gifHeader(width, height) {
  const text = (value) => [...value].map((char) => char.charCodeAt(0));
  return new Uint8Array([
    ...text("GIF89a"),
    width & 0xff, width >> 8, height & 0xff, height >> 8, 0x00, 0x00, 0x00,
    0x21, 0xff, 0x0b, ...text("NETSCAPE2.0"), 0x03, 0x01, 0x00, 0x00, 0x00,
  ]);
}

function seek(video, time) {
  return new Promise((resolve) => {
    video.addEventListener("seeked", resolve, { once: true });
    video.currentTime = time;
  });
}

export default function (root) {
  const $ = render(root, `
    <file-drop accept="video/*"></file-drop>
    <p id="error" class="status" role="status"></p>
    <div id="editor" hidden>
      <video id="video" class="preview" controls playsinline muted preload="auto"></video>
      <div class="row">
        <div class="field">
          <label for="start">Початок, с</label>
          <input id="start" type="text" inputmode="decimal" autocomplete="off">
          <p class="hint"><button type="button" class="link" id="start-here">Взяти поточний момент</button></p>
        </div>
        <div class="field">
          <label for="end">Кінець, с</label>
          <input id="end" type="text" inputmode="decimal" autocomplete="off">
          <p class="hint"><button type="button" class="link" id="end-here">Взяти поточний момент</button></p>
        </div>
      </div>
      <div class="row">
        <div class="field">
          <label for="width">Ширина, px</label>
          <input id="width" type="number" min="16" max="1280" step="1">
        </div>
        <div class="field">
          <label for="fps">Кадрів на секунду</label>
          <select id="fps">
            ${[5, 8, 10, 12, 15, 20, 25].map((fps) => `<option>${fps}</option>`).join("")}
          </select>
        </div>
      </div>
      <p id="estimate" class="big"></p>
      <div class="actions">
        <button type="button" class="primary" id="make">Створити GIF</button>
        <button type="button" id="cancel" hidden>Зупинити</button>
      </div>
      <p id="status" class="status" role="status"></p>
      <div id="result" hidden>
        <p class="big" id="headline"></p>
        <img id="gif" class="preview" alt="Готова GIF-анімація">
        <dl class="kv" id="facts"></dl>
        <div class="actions">
          <button type="button" class="primary" id="save">Завантажити GIF</button>
        </div>
      </div>
    </div>
  `);

  const video = $("#video");
  const status = $("#status");
  let file;
  let gif;
  let cancelled = false;

  $("#width").value = stored("video-gif.width", 480);
  $("#fps").value = stored("video-gif.fps", 10);

  const number = (input) => Number(input.value.replace(",", "."));

  function settings() {
    const start = number($("#start"));
    const end = number($("#end"));
    const fps = Number($("#fps").value);
    const width = Math.round(number($("#width")));
    const height = Math.max(1, Math.round((width * video.videoHeight) / video.videoWidth));
    return { start, end, fps, width, height, frames: Math.floor((end - start) * fps) };
  }

  function problem({ start, end, width, frames }) {
    if (!(start >= 0) || !(end <= video.duration + 0.01) || !(end > start)) return `Початок і кінець мають бути між 0 і ${fmtNumber(video.duration)} с, а кінець пізніше за початок.`;
    if (!(width >= 16 && width <= 1280)) return "Ширина має бути від 16 до 1280 пікселів.";
    if (frames > maxFrames) return `Вийде ${frames} кадрів, а максимум ${maxFrames}. Скороти шматок або зменш кількість кадрів на секунду.`;
    if (frames < 1) return "Шматок закороткий навіть для одного кадру.";
    return "";
  }

  function updateEstimate() {
    const current = settings();
    const error = problem(current);
    $("#estimate").textContent = error || `${current.frames} кадрів, ${current.width}×${current.height} px, ${fmtNumber(current.end - current.start, 1)} с.`;
    $("#estimate").classList.toggle("error", Boolean(error));
    $("#make").disabled = Boolean(error);
    store("video-gif.width", current.width);
    store("video-gif.fps", current.fps);
  }

  $("file-drop").addEventListener("files", (event) => {
    [file] = event.detail;
    if (video.src) URL.revokeObjectURL(video.src);
    video.src = URL.createObjectURL(file);
    $("#result").hidden = true;
    say($("#error"), "");
  });

  video.addEventListener("loadedmetadata", () => {
    $("#editor").hidden = false;
    $("#start").value = "0";
    $("#end").value = fmtNumber(Math.min(video.duration, 5), 2).replace(/\s/g, "");
    if (Number($("#width").value) > video.videoWidth) $("#width").value = video.videoWidth;
    updateEstimate();
  });
  video.addEventListener("error", () => {
    $("#editor").hidden = true;
    say($("#error"), `Не вдалося відкрити ${file.name}. Браузер не знає цього формату або кодека.`, "error");
  });

  $("#start-here").addEventListener("click", () => {
    $("#start").value = fmtNumber(video.currentTime, 2).replace(/\s/g, "");
    updateEstimate();
  });
  $("#end-here").addEventListener("click", () => {
    $("#end").value = fmtNumber(video.currentTime, 2).replace(/\s/g, "");
    updateEstimate();
  });
  root.addEventListener("input", (event) => {
    if (event.target.matches("#start, #end, #width, #fps")) updateEstimate();
  });

  $("#cancel").addEventListener("click", () => {
    cancelled = true;
  });

  $("#make").addEventListener("click", async () => {
    const { start, fps, width, height, frames } = settings();
    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const context = canvas.getContext("2d", { willReadFrequently: true });
    const delay = Math.round(100 / fps);
    const parts = [gifHeader(width, height)];

    cancelled = false;
    video.pause();
    $("#make").disabled = true;
    $("#cancel").hidden = false;
    $("#result").hidden = true;
    const started = performance.now();

    for (let frame = 0; frame < frames; frame++) {
      if (cancelled) break;
      const left = frame ? ((performance.now() - started) / frame) * (frames - frame) / 1000 : 0;
      say(status, `Кадр ${frame + 1} з ${frames}…${left > 2 ? ` лишилось десь ${fmtSeconds(left)}` : ""}`);
      await seek(video, start + frame / fps);
      context.drawImage(video, 0, 0, width, height);
      parts.push(encodeFrame(context.getImageData(0, 0, width, height).data, width, height, delay));
    }

    $("#cancel").hidden = true;
    $("#make").disabled = false;
    if (cancelled) {
      say(status, "Зупинено.");
      return;
    }
    parts.push(new Uint8Array([0x3b]));
    gif = new Blob(parts, { type: "image/gif" });
    if ($("#gif").src) URL.revokeObjectURL($("#gif").src);
    $("#gif").src = URL.createObjectURL(gif);
    $("#result").hidden = false;
    say(status, "");
    $("#headline").textContent = `GIF ${fmtBytes(gif.size)}`;
    facts($("#facts"), [
      ["кадр", `${width} × ${height}`],
      ["кадрів", `${frames},${fps} к/с`],
      ["тривалість", `${fmtNumber(frames / fps, 1)} с,з ${fmtTime(start)}`],
      ["кольори", "до 256 на кадр"],
      ["зроблено за", fmtSeconds((performance.now() - started) / 1000)],
    ]);
  });

  $("#save").addEventListener("click", () => download(gif, `${baseName(file.name)}.gif`));
}
