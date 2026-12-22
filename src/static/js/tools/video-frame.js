import { render, say, download, stored, store, facts, fmtBytes, escapeHtml } from "/js/ui.js";
import { canvasBlob, baseName, extensions } from "/js/lib/image.js";
import { fmtTime } from "/js/lib/media.js";

const step = 1 / 30;

export default function (root) {
  const $ = render(root, `
    <file-drop accept="video/*"></file-drop>
    <p id="status" class="status" role="status"></p>
    <div id="editor" hidden>
      <video id="video" class="preview" controls playsinline preload="auto"></video>
      <p id="position" class="big mono"></p>
      <dl class="kv" id="facts"></dl>
      <div class="actions">
        <button type="button" id="back">Кадр назад</button>
        <button type="button" id="forward">Кадр вперед</button>
      </div>
      <div class="row">
        <div class="field narrow">
          <label for="type">Формат</label>
          <select id="type">
            <option value="image/png">PNG</option>
            <option value="image/jpeg">JPG</option>
          </select>
        </div>
        <div class="field">
          <button type="button" class="primary" id="save">Зберегти кадр</button>
        </div>
      </div>
      <ul class="files" id="shots"></ul>
    </div>
  `);

  const video = $("#video");
  const status = $("#status");
  let file;

  $("#type").value = stored("video-frame.type", "image/png");

  function showPosition() {
    $("#position").textContent = `${fmtTime(video.currentTime, 2)} з ${fmtTime(video.duration, 2)}`;
    facts($("#facts"), [
      ["кадр", `${video.videoWidth} × ${video.videoHeight}`],
      ["номер кадру", `≈ ${Math.round(video.currentTime / step) + 1},якшо 30 к/с`],
      ["файл", `${file.name},${fmtBytes(file.size)}`],
    ]);
  }

  $("file-drop").addEventListener("files", (event) => {
    [file] = event.detail;
    if (video.src) URL.revokeObjectURL(video.src);
    video.src = URL.createObjectURL(file);
    say(status, "");
  });

  video.addEventListener("loadedmetadata", () => {
    $("#editor").hidden = false;
    showPosition();
  });
  video.addEventListener("error", () => {
    $("#editor").hidden = true;
    say(status, `Не вдалося відкрити ${file.name}. Браузер не знає цього формату або кодека.`, "error");
  });
  video.addEventListener("timeupdate", showPosition);
  video.addEventListener("seeked", showPosition);

  $("#back").addEventListener("click", () => {
    video.pause();
    video.currentTime = Math.max(0, video.currentTime - step);
  });
  $("#forward").addEventListener("click", () => {
    video.pause();
    video.currentTime = Math.min(video.duration, video.currentTime + step);
  });

  $("#type").addEventListener("change", () => store("video-frame.type", $("#type").value));

  $("#save").addEventListener("click", async () => {
    const type = $("#type").value;
    const canvas = document.createElement("canvas");
    canvas.width = video.videoWidth;
    canvas.height = video.videoHeight;
    canvas.getContext("2d").drawImage(video, 0, 0);
    const blob = await canvasBlob(canvas, type, 0.92);
    const time = fmtTime(video.currentTime, 2).replace(/[:,]/g, "-");
    const name = `${baseName(file.name)}-${time}.${extensions[type]}`;
    download(blob, name);
    const item = document.createElement("li");
    item.innerHTML = `<img src="${URL.createObjectURL(blob)}" alt="" width="80"> <span>${escapeHtml(fmtTime(video.currentTime, 2))} · ${escapeHtml(extensions[type].toUpperCase())} · ${escapeHtml(fmtBytes(blob.size))}</span>`;
    $("#shots").prepend(item);
  });
}
