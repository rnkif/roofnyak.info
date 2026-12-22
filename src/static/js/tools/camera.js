import { render, say, download, escapeHtml, fmtNumber, stored, store } from "/js/ui.js";
import { canvasBlob } from "/js/lib/image.js";
import { getMedia, listDevices, stopStream } from "/js/lib/media.js";

const resolutions = [
  ["", "Найкраща, яку дасть камера"],
  ["3840x2160", "3840×2160 (4K)"],
  ["1920x1080", "1920×1080 (Full HD)"],
  ["1280x720", "1280×720 (HD)"],
  ["640x480", "640×480"],
];

export default function (root) {
  const $ = render(root, `
    <div class="row">
      <div class="field">
        <label for="device">Камера</label>
        <select id="device"><option value="">Стандартна</option></select>
      </div>
      <div class="field">
        <label for="resolution">Роздільність</label>
        <select id="resolution">
          ${resolutions.map(([value, label]) => `<option value="${value}">${label}</option>`).join("")}
        </select>
      </div>
    </div>
    <label class="check"><input type="checkbox" id="mirror"> Дзеркально</label>
    <div class="actions">
      <button type="button" class="primary" id="toggle">Увімкнути камеру</button>
      <button type="button" id="snapshot" hidden>Зберегти знімок</button>
    </div>
    <p id="status" class="status" role="status"></p>
    <video id="video" class="preview" autoplay playsinline muted hidden></video>
    <dl class="kv" id="info" hidden>
      <dt>Роздільність</dt><dd id="size"></dd>
      <dt>Частота кадрів</dt><dd id="fps"></dd>
      <dt>Пристрій</dt><dd id="label"></dd>
    </dl>
  `);

  const video = $("#video");
  const status = $("#status");
  let stream;

  $("#mirror").checked = stored("camera.mirror", true);
  $("#resolution").value = stored("camera.resolution", "");
  video.classList.toggle("mirror", $("#mirror").checked);

  async function fillDevices() {
    const devices = await listDevices("videoinput");
    if (!devices.length) return;
    const current = stream?.getVideoTracks()[0].getSettings().deviceId ?? $("#device").value;
    $("#device").innerHTML = devices.map((device, i) => `<option value="${device.deviceId}">${escapeHtml(device.label || `Камера ${i + 1}`)}</option>`).join("");
    if (devices.some((device) => device.deviceId === current)) $("#device").value = current;
  }

  function stop() {
    stopStream(stream);
    stream = null;
    video.hidden = true;
    $("#info").hidden = true;
    $("#snapshot").hidden = true;
    $("#toggle").textContent = "Увімкнути камеру";
  }

  async function start() {
    stopStream(stream);
    say(status, "");
    const [width, height] = $("#resolution").value.split("x").map(Number);
    const deviceId = $("#device").value;
    const constraints = {
      ...(deviceId && { deviceId: { exact: deviceId } }),
      ...(width ? { width: { ideal: width }, height: { ideal: height } } : { width: { ideal: 4096 }, height: { ideal: 2160 } }),
    };
    try {
      stream = await getMedia({ video: constraints });
    } catch (error) {
      say(status, error.message, "error");
      stop();
      return;
    }
    video.srcObject = stream;
    video.hidden = false;
    $("#snapshot").hidden = false;
    $("#toggle").textContent = "Вимкнути камеру";
    await fillDevices();
    const track = stream.getVideoTracks()[0];
    const settings = track.getSettings();
    $("#size").textContent = `${settings.width}×${settings.height}`;
    $("#fps").textContent = settings.frameRate ? `${fmtNumber(settings.frameRate, 1)} кадрів за секунду` : "невідомо";
    $("#label").textContent = track.label || "-";
    $("#info").hidden = false;
  }

  $("#toggle").addEventListener("click", () => (stream ? stop() : start()));

  root.addEventListener("change", (event) => {
    if (event.target.matches("#mirror")) {
      video.classList.toggle("mirror", $("#mirror").checked);
      store("camera.mirror", $("#mirror").checked);
    }
    if (event.target.matches("#device, #resolution")) {
      store("camera.resolution", $("#resolution").value);
      if (stream) start();
    }
  });

  $("#snapshot").addEventListener("click", async () => {
    const canvas = document.createElement("canvas");
    canvas.width = video.videoWidth;
    canvas.height = video.videoHeight;
    const context = canvas.getContext("2d");
    if ($("#mirror").checked) {
      context.translate(canvas.width, 0);
      context.scale(-1, 1);
    }
    context.drawImage(video, 0, 0);
    const now = new Date();
    const pad = (value) => String(value).padStart(2, "0");
    download(await canvasBlob(canvas), `photo-${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}-${pad(now.getHours())}${pad(now.getMinutes())}${pad(now.getSeconds())}.png`);
  });

  if (navigator.mediaDevices) fillDevices();
  addEventListener("pagehide", stop);
}
