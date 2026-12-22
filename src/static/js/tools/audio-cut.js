import { render, say, download, fmtNumber, fmtBytes, stored, store } from "/js/ui.js";
import { baseName } from "/js/lib/image.js";
import { decodeAudio, encodeWav, encodeMp3 } from "/js/lib/audio.js";
import { fmtTime, playBuffer, stopPlayback } from "/js/lib/media.js";

const number = (input) => Number(input.value.trim().replace(",", "."));
const seconds = (value) => fmtNumber(value, 2).replace(/\s/g, "");

export default function (root) {
  const $ = render(root, `
    <file-drop accept="audio/*,.mp3,.ogg,.oga,.opus,.m4a,.aac,.flac,.wav"></file-drop>
    <p id="status" class="status" role="status"></p>
    <div id="editor" hidden>
      <canvas id="wave" class="wave" aria-label="Хвиля звуку. Перетягуй, щоб вибрати початок і кінець."></canvas>
      <div class="row">
        <div class="field">
          <label for="start">Початок, с</label>
          <input id="start" type="text" inputmode="decimal" autocomplete="off">
        </div>
        <div class="field">
          <label for="end">Кінець, с</label>
          <input id="end" type="text" inputmode="decimal" autocomplete="off">
        </div>
        <div class="field">
          <label for="fade-in">Плавний початок, с</label>
          <input id="fade-in" type="text" inputmode="decimal" value="0" autocomplete="off">
        </div>
        <div class="field">
          <label for="fade-out">Плавний кінець, с</label>
          <input id="fade-out" type="text" inputmode="decimal" value="0" autocomplete="off">
        </div>
      </div>
      <p id="length" class="big"></p>
      <div class="row">
        <div class="field narrow">
          <label for="format">Формат</label>
          <select id="format">
            <option value="mp3">MP3</option>
            <option value="wav">WAV</option>
          </select>
        </div>
        <div class="field">
          <div class="actions">
            <button type="button" id="play">Прослухати шматок</button>
            <button type="button" class="primary" id="save">Зберегти шматок</button>
          </div>
        </div>
      </div>
    </div>
  `);

  const canvas = $("#wave");
  const status = $("#status");
  let file;
  let buffer;
  let peaks = [];
  let start = 0;
  let end = 0;
  let position = null;
  let dragging = null;

  $("#format").value = stored("audio-cut.format", "mp3");

  function computePeaks() {
    const width = Math.max(1, Math.round(canvas.clientWidth * devicePixelRatio));
    canvas.width = width;
    canvas.height = Math.round(canvas.clientHeight * devicePixelRatio);
    const channels = Array.from({ length: buffer.numberOfChannels }, (_, c) => buffer.getChannelData(c));
    const perColumn = buffer.length / width;
    peaks = Array.from({ length: width }, (_, x) => {
      let max = 0;
      const from = Math.floor(x * perColumn);
      const to = Math.min(buffer.length, Math.floor((x + 1) * perColumn));
      for (const data of channels) {
        for (let i = from; i < to; i++) {
          const value = Math.abs(data[i]);
          if (value > max) max = value;
        }
      }
      return max;
    });
  }

  function draw() {
    const context = canvas.getContext("2d");
    const style = getComputedStyle(document.documentElement);
    const { width, height } = canvas;
    const toX = (time) => (time / buffer.duration) * width;
    context.clearRect(0, 0, width, height);
    peaks.forEach((peak, x) => {
      const inside = x >= toX(start) && x <= toX(end);
      context.fillStyle = style.getPropertyValue(inside ? "--accent" : "--field-line");
      const bar = Math.max(1, peak * height * 0.9);
      context.fillRect(x, (height - bar) / 2, 1, bar);
    });
    context.fillStyle = style.getPropertyValue("--text");
    for (const time of [start, end]) context.fillRect(Math.min(width - 2 * devicePixelRatio, toX(time)), 0, 2 * devicePixelRatio, height);
    if (position !== null) {
      context.fillStyle = style.getPropertyValue("--error");
      context.fillRect(toX(position), 0, devicePixelRatio, height);
    }
  }

  function showRange() {
    $("#start").value = seconds(start);
    $("#end").value = seconds(end);
    $("#length").textContent = `шматок ${fmtTime(end - start, 2)} з ${fmtTime(buffer.duration, 2)} · ${fmtTime(start, 2)} → ${fmtTime(end, 2)}`;
    draw();
  }

  function timeAt(event) {
    const rect = canvas.getBoundingClientRect();
    return Math.min(buffer.duration, Math.max(0, ((event.clientX - rect.left) / rect.width) * buffer.duration));
  }

  function moveHandle(time) {
    if (dragging === "start") start = Math.min(time, end - 0.01);
    else end = Math.max(time, start + 0.01);
    showRange();
  }

  $("file-drop").addEventListener("files", async (event) => {
    [file] = event.detail;
    stopPlayback();
    $("#editor").hidden = true;
    say(status, "Читаю звук…");
    try {
      buffer = await decodeAudio(file);
    } catch (error) {
      say(status, error.message, "error");
      return;
    }
    say(status, `${file.name}: ${fmtTime(buffer.duration, 2)}, ${buffer.numberOfChannels === 1 ? "моно" : "стерео"}.`);
    $("#editor").hidden = false;
    start = 0;
    end = buffer.duration;
    computePeaks();
    showRange();
  });

  canvas.addEventListener("pointerdown", (event) => {
    const time = timeAt(event);
    dragging = Math.abs(time - start) <= Math.abs(time - end) ? "start" : "end";
    canvas.setPointerCapture(event.pointerId);
    moveHandle(time);
  });
  canvas.addEventListener("pointermove", (event) => {
    if (dragging) moveHandle(timeAt(event));
  });
  canvas.addEventListener("pointerup", () => {
    dragging = null;
  });

  root.addEventListener("change", (event) => {
    if (event.target.matches("#start, #end")) {
      const from = number($("#start"));
      const to = number($("#end"));
      if (from >= 0 && to <= buffer.duration && from < to) {
        start = from;
        end = to;
      }
      showRange();
    }
    if (event.target.matches("#format")) store("audio-cut.format", $("#format").value);
  });

  window.addEventListener("resize", () => {
    if (!buffer) return;
    computePeaks();
    draw();
  });

  $("#play").addEventListener("click", () => {
    if (position !== null) {
      stopPlayback();
      return;
    }
    const current = playBuffer(buffer, {
      offset: start,
      duration: end - start,
      onEnded: () => {
        position = null;
        $("#play").textContent = "Прослухати шматок";
        draw();
      },
    });
    $("#play").textContent = "Зупинити";
    const tick = () => {
      position = current();
      if (position === null) return;
      draw();
      requestAnimationFrame(tick);
    };
    tick();
  });

  $("#save").addEventListener("click", async () => {
    const fadeIn = number($("#fade-in"));
    const fadeOut = number($("#fade-out"));
    if (!(fadeIn >= 0 && fadeOut >= 0) || fadeIn + fadeOut > end - start) {
      say(status, "Плавний початок і кінець разом мають бути не довші за сам шматок.", "error");
      return;
    }
    const rate = buffer.sampleRate;
    const from = Math.floor(start * rate);
    const length = Math.max(1, Math.floor(end * rate) - from);
    const piece = new AudioBuffer({ length, numberOfChannels: buffer.numberOfChannels, sampleRate: rate });
    const fadeInLength = Math.floor(fadeIn * rate);
    const fadeOutLength = Math.floor(fadeOut * rate);
    for (let c = 0; c < buffer.numberOfChannels; c++) {
      const data = buffer.getChannelData(c).slice(from, from + length);
      for (let i = 0; i < fadeInLength; i++) data[i] *= i / fadeInLength;
      for (let i = 0; i < fadeOutLength; i++) data[length - 1 - i] *= i / fadeOutLength;
      piece.copyToChannel(data, c);
    }
    const format = $("#format").value;
    say(status, "Кодую…");
    const blob = format === "mp3" ? await encodeMp3(piece) : encodeWav(piece);
    say(status, `Готово: ${fmtTime(piece.duration, 2)}, ${fmtBytes(blob.size)}.`, "ok");
    download(blob, `${baseName(file.name)}-cut.${format}`);
  });
}
