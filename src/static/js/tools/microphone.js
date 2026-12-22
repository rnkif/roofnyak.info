import { render, say, escapeHtml, fmtNumber, stored, store } from "/js/ui.js";
import { getMedia, listDevices, stopStream, watchLevel } from "/js/lib/media.js";

const processing = [
  ["noiseSuppression", "Шумозаглушення"],
  ["echoCancellation", "Ехоподавлення"],
  ["autoGainControl", "Автоматична гучність"],
];

export default function (root) {
  const $ = render(root, `
    <div class="field">
      <label for="device">Мікрофон</label>
      <select id="device"><option value="">Стандартний</option></select>
    </div>
    <fieldset>
      <legend>Обробка браузером</legend>
      <div class="options">
        ${processing.map(([id, label]) => `<label class="check"><input type="checkbox" id="${id}"> ${label}</label>`).join("")}
      </div>
    </fieldset>
    <div class="actions">
      <button type="button" class="primary" id="toggle">Увімкнути мікрофон</button>
      <button type="button" id="record" hidden>Записати 5 секунд</button>
    </div>
    <p id="status" class="status" role="status"></p>
    <div id="live" hidden>
      <meter id="level" min="0" max="1" low="0.75" high="0.95" optimum="0.5" value="0"></meter>
      <p id="level-text"></p>
      <label class="check"><input type="checkbox" id="monitor"> Чути себе (тільки в навушниках, інакше буде свист)</label>
      <dl class="kv">
        <dt>Пристрій</dt><dd id="label"></dd>
        <dt>Частота дискретизації</dt><dd id="rate"></dd>
        <dt>Канали</dt><dd id="channels"></dd>
      </dl>
    </div>
    <div id="playback" hidden>
      <h2>Запис</h2>
      <audio id="recording" controls class="preview"></audio>
    </div>
    <audio id="monitor-audio"></audio>
  `);

  const status = $("#status");
  let stream;
  let stopLevel;
  let peak = -Infinity;

  for (const [id] of processing) $(`#${id}`).checked = stored(`microphone.${id}`, true);

  async function fillDevices() {
    const devices = await listDevices("audioinput");
    if (!devices.length) return;
    const current = stream?.getAudioTracks()[0].getSettings().deviceId ?? $("#device").value;
    $("#device").innerHTML = devices.map((device, i) => `<option value="${device.deviceId}">${escapeHtml(device.label || `Мікрофон ${i + 1}`)}</option>`).join("");
    if (devices.some((device) => device.deviceId === current)) $("#device").value = current;
  }

  function stop() {
    stopLevel?.();
    stopLevel = null;
    stopStream(stream);
    stream = null;
    $("#monitor-audio").srcObject = null;
    $("#live").hidden = true;
    $("#record").hidden = true;
    $("#toggle").textContent = "Увімкнути мікрофон";
  }

  async function start() {
    stop();
    say(status, "");
    const deviceId = $("#device").value;
    const audio = Object.fromEntries(processing.map(([id]) => [id, $(`#${id}`).checked]));
    if (deviceId) audio.deviceId = { exact: deviceId };
    try {
      stream = await getMedia({ audio });
    } catch (error) {
      say(status, error.message, "error");
      return;
    }
    await fillDevices();
    const track = stream.getAudioTracks()[0];
    const settings = track.getSettings();
    $("#label").textContent = track.label || "-";
    $("#rate").textContent = settings.sampleRate ? `${fmtNumber(settings.sampleRate / 1000, 1)} кГц` : "невідомо";
    $("#channels").textContent = settings.channelCount === 2 ? "стерео" : settings.channelCount === 1 ? "моно" : "невідомо";
    $("#monitor-audio").srcObject = stream;
    $("#monitor-audio").muted = !$("#monitor").checked;
    $("#monitor-audio").play();
    peak = -Infinity;
    stopLevel = watchLevel(stream, (db) => {
      peak = Math.max(peak, db);
      $("#level").value = Math.max(0, 1 + db / 60);
      const now = Number.isFinite(db) ? `${fmtNumber(Math.max(db, -90), 0)} дБ` : "тиша";
      const loudest = Number.isFinite(peak) ? `${fmtNumber(Math.max(peak, -90), 0)} дБ` : "-";
      $("#level-text").textContent = `Зараз ${now}, найгучніше ${loudest}${peak > -0.5 ? ", є перевантаження: відсунь мікрофон або зменш чутливість" : ""}.`;
    });
    $("#live").hidden = false;
    $("#record").hidden = false;
    $("#toggle").textContent = "Вимкнути мікрофон";
  }

  $("#toggle").addEventListener("click", () => (stream ? stop() : start()));

  $("#monitor").addEventListener("change", () => ($("#monitor-audio").muted = !$("#monitor").checked));

  root.addEventListener("change", (event) => {
    if (!event.target.matches("#device, #noiseSuppression, #echoCancellation, #autoGainControl")) return;
    for (const [id] of processing) store(`microphone.${id}`, $(`#${id}`).checked);
    if (stream) start();
  });

  $("#record").addEventListener("click", () => {
    const recorder = new MediaRecorder(stream);
    const chunks = [];
    recorder.addEventListener("dataavailable", (event) => chunks.push(event.data));
    recorder.addEventListener("stop", () => {
      const blob = new Blob(chunks, { type: recorder.mimeType });
      if ($("#recording").src) URL.revokeObjectURL($("#recording").src);
      $("#recording").src = URL.createObjectURL(blob);
      $("#playback").hidden = false;
      $("#record").disabled = false;
      $("#record").textContent = "Записати 5 секунд";
      $("#recording").play();
    });
    recorder.start();
    $("#record").disabled = true;
    $("#record").textContent = "Записую…";
    setTimeout(() => recorder.state !== "inactive" && recorder.stop(), 5000);
  });

  if (navigator.mediaDevices) fillDevices();
  addEventListener("pagehide", stop);
}
