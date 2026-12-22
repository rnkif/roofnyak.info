import { render, say, download, fmtBytes, stored, store } from "/js/ui.js";
import { getMedia, stopStream, fmtTime } from "/js/lib/media.js";

const mimeTypes = ["video/webm;codecs=vp9,opus", "video/webm;codecs=vp8,opus", "video/webm", "video/mp4"];

function stamp() {
  const now = new Date();
  const pad = (value) => String(value).padStart(2, "0");
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}-${pad(now.getHours())}${pad(now.getMinutes())}`;
}

export default function (root) {
  if (!navigator.mediaDevices?.getDisplayMedia || !window.MediaRecorder) {
    render(root, `<p>Запис екрана працює в Chrome, Edge і Firefox на комп'ютері. Браузери на телефонах так не вміють.</p>`);
    return;
  }

  const $ = render(root, `
    <fieldset>
      <legend>Звук</legend>
      <div class="options">
        <label class="check"><input type="checkbox" id="system-audio"> Звук вкладки чи системи</label>
        <label class="check"><input type="checkbox" id="mic"> Мікрофон</label>
      </div>
      <p class="hint">Звук вкладки записують Chrome і Edge, звук усієї системи тільки у Windows. Firefox записує лише мікрофон.</p>
    </fieldset>
    <p id="timer" class="big" hidden>0:00</p>
    <div class="actions">
      <button type="button" class="primary" id="start">Почати запис</button>
      <button type="button" id="stop" hidden>Зупинити запис</button>
    </div>
    <p id="status" class="status" role="status"></p>
    <div id="result" hidden>
      <video id="video" class="preview" controls playsinline></video>
      <div class="actions">
        <button type="button" class="primary" id="save">Завантажити</button>
      </div>
    </div>
  `);

  const status = $("#status");
  let recorder;
  let streams = [];
  let mixer;
  let timer;
  let recording;

  $("#system-audio").checked = stored("screen-record.system-audio", true);
  $("#mic").checked = stored("screen-record.mic", false);

  function finish() {
    clearInterval(timer);
    streams.forEach(stopStream);
    streams = [];
    mixer?.close();
    mixer = null;
    $("#start").hidden = false;
    $("#stop").hidden = true;
  }

  async function combined(display, microphone) {
    const audio = [display, microphone].filter((stream) => stream?.getAudioTracks().length);
    const tracks = display.getVideoTracks();
    if (audio.length === 1) return new MediaStream([...tracks, ...audio[0].getAudioTracks()]);
    if (audio.length === 2) {
      mixer = new AudioContext();
      const destination = mixer.createMediaStreamDestination();
      audio.forEach((stream) => mixer.createMediaStreamSource(stream).connect(destination));
      return new MediaStream([...tracks, ...destination.stream.getAudioTracks()]);
    }
    return new MediaStream(tracks);
  }

  $("#start").addEventListener("click", async () => {
    store("screen-record.system-audio", $("#system-audio").checked);
    store("screen-record.mic", $("#mic").checked);
    say(status, "");
    let display;
    try {
      display = await navigator.mediaDevices.getDisplayMedia({ video: { frameRate: 30 }, audio: $("#system-audio").checked });
    } catch (error) {
      say(status, error.name === "NotAllowedError" ? "Запис скасовано: не вибрано, що записувати, або браузер заборонив запис екрана." : `Не вдалося почати запис: ${error.message}`, "error");
      return;
    }
    streams = [display];
    let microphone = null;
    if ($("#mic").checked) {
      try {
        microphone = await getMedia({ audio: true });
        streams.push(microphone);
      } catch (error) {
        say(status, `${error.message} Записую без мікрофона.`, "error");
      }
    }

    const stream = await combined(display, microphone);
    const mimeType = mimeTypes.find((type) => MediaRecorder.isTypeSupported(type)) ?? "";
    recorder = new MediaRecorder(stream, mimeType ? { mimeType } : {});
    const chunks = [];
    recorder.addEventListener("dataavailable", (event) => chunks.push(event.data));
    recorder.addEventListener("stop", () => {
      finish();
      recording = new Blob(chunks, { type: recorder.mimeType });
      if ($("#video").src) URL.revokeObjectURL($("#video").src);
      $("#video").src = URL.createObjectURL(recording);
      $("#result").hidden = false;
      say(status, `Записано ${$("#timer").textContent}, ${fmtBytes(recording.size)}.`, "ok");
    });
    display.getVideoTracks()[0].addEventListener("ended", () => {
      if (recorder.state !== "inactive") recorder.stop();
    });

    recorder.start(1000);
    const startedAt = performance.now();
    $("#timer").hidden = false;
    $("#timer").textContent = "0:00";
    timer = setInterval(() => ($("#timer").textContent = fmtTime((performance.now() - startedAt) / 1000)), 250);
    $("#start").hidden = true;
    $("#stop").hidden = false;
    $("#result").hidden = true;
  });

  $("#stop").addEventListener("click", () => recorder.stop());

  $("#save").addEventListener("click", () => {
    download(recording, `screen-${stamp()}.${recording.type.includes("mp4") ? "mp4" : "webm"}`);
  });
}
