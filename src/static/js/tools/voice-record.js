import { render, say, download, escapeHtml, stored, store } from "/js/ui.js";
import { decodeAudio, encodeWav, encodeMp3 } from "/js/lib/audio.js";
import { getMedia, listDevices, stopStream, fmtTime, watchLevel } from "/js/lib/media.js";

const mimeTypes = ["audio/webm;codecs=opus", "audio/ogg;codecs=opus", "audio/webm", "audio/mp4"];

function originalExtension(blob) {
  if (blob.type.includes("ogg")) return "ogg";
  if (blob.type.includes("mp4")) return "m4a";
  return "webm";
}

export default function (root) {
  if (!window.MediaRecorder) {
    render(root, `<p>Цей браузер не вміє записувати звук. Відкрий сторінку в Chrome, Firefox, Edge чи Safari.</p>`);
    return;
  }

  const $ = render(root, `
    <div class="row">
      <div class="field">
        <label for="device">Мікрофон</label>
        <select id="device"><option value="">Стандартний</option></select>
      </div>
      <div class="field narrow">
        <label for="format">Зберігати як</label>
        <select id="format">
          <option value="original">Без перекодування</option>
          <option value="mp3">MP3</option>
          <option value="wav">WAV</option>
        </select>
      </div>
    </div>
    <div id="live" hidden>
      <p id="timer" class="big">0:00</p>
      <meter id="level" min="0" max="1" low="0.75" high="0.95" optimum="0.5" value="0"></meter>
    </div>
    <div class="actions">
      <button type="button" class="primary" id="start">Почати запис</button>
      <button type="button" id="pause" hidden>Пауза</button>
      <button type="button" id="stop" hidden>Зупинити</button>
    </div>
    <p id="status" class="status" role="status"></p>
    <ul class="files" id="recordings"></ul>
  `);

  const status = $("#status");
  const recordings = [];
  let recorder;
  let stream;
  let stopLevel;
  let timer;
  let elapsed = 0;
  let resumedAt = 0;

  $("#format").value = stored("voice-record.format", "original");

  async function fillDevices() {
    const devices = await listDevices("audioinput");
    if (!devices.length) return;
    const current = $("#device").value;
    $("#device").innerHTML = devices.map((device, i) => `<option value="${device.deviceId}">${escapeHtml(device.label || `Мікрофон ${i + 1}`)}</option>`).join("");
    if (devices.some((device) => device.deviceId === current)) $("#device").value = current;
  }

  function time() {
    return elapsed + (recorder?.state === "recording" ? (performance.now() - resumedAt) / 1000 : 0);
  }

  function drawList() {
    $("#recordings").innerHTML = recordings
      .map(
        (item, i) => `<li>
          <span>Запис ${i + 1}, ${fmtTime(item.duration)}</span>
          <audio controls src="${item.url}"></audio>
          <button type="button" class="link" data-save="${i}">Завантажити</button>
        </li>`,
      )
      .join("");
  }

  $("#start").addEventListener("click", async () => {
    say(status, "");
    const deviceId = $("#device").value;
    try {
      stream = await getMedia({ audio: deviceId ? { deviceId: { exact: deviceId } } : true });
    } catch (error) {
      say(status, error.message, "error");
      return;
    }
    await fillDevices();
    const mimeType = mimeTypes.find((type) => MediaRecorder.isTypeSupported(type)) ?? "";
    recorder = new MediaRecorder(stream, mimeType ? { mimeType } : {});
    const chunks = [];
    recorder.addEventListener("dataavailable", (event) => chunks.push(event.data));
    recorder.addEventListener("stop", () => {
      const blob = new Blob(chunks, { type: recorder.mimeType });
      recordings.push({ blob, url: URL.createObjectURL(blob), duration: elapsed });
      drawList();
    });
    stopLevel = watchLevel(stream, (db) => ($("#level").value = Math.max(0, 1 + db / 60)));
    elapsed = 0;
    resumedAt = performance.now();
    recorder.start();
    timer = setInterval(() => ($("#timer").textContent = fmtTime(time())), 200);
    $("#live").hidden = false;
    $("#start").hidden = true;
    $("#pause").hidden = false;
    $("#stop").hidden = false;
    $("#pause").textContent = "Пауза";
  });

  $("#pause").addEventListener("click", () => {
    if (recorder.state === "recording") {
      elapsed = time();
      recorder.pause();
      $("#pause").textContent = "Продовжити";
    } else {
      resumedAt = performance.now();
      recorder.resume();
      $("#pause").textContent = "Пауза";
    }
  });

  $("#stop").addEventListener("click", () => {
    elapsed = time();
    clearInterval(timer);
    stopLevel();
    recorder.stop();
    stopStream(stream);
    $("#live").hidden = true;
    $("#start").hidden = false;
    $("#pause").hidden = true;
    $("#stop").hidden = true;
  });

  $("#format").addEventListener("change", () => store("voice-record.format", $("#format").value));

  $("#recordings").addEventListener("click", async (event) => {
    const button = event.target.closest("[data-save]");
    if (!button) return;
    const index = Number(button.dataset.save);
    const { blob } = recordings[index];
    const format = $("#format").value;
    const name = `record-${index + 1}`;
    if (format === "original") {
      download(blob, `${name}.${originalExtension(blob)}`);
      return;
    }
    say(status, "Кодую…");
    try {
      const buffer = await decodeAudio(new File([blob], `${name}.${originalExtension(blob)}`));
      download(format === "mp3" ? await encodeMp3(buffer, 128) : encodeWav(buffer), `${name}.${format}`);
      say(status, "");
    } catch (error) {
      say(status, error.message, "error");
    }
  });

  if (navigator.mediaDevices) fillDevices();
  addEventListener("pagehide", () => stopStream(stream));
}
