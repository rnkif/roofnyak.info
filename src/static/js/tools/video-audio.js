import { render, say, fmtBytes, stored, store, fmtSeconds } from "/js/ui.js";
import { baseName } from "/js/lib/image.js";
import { decodeAudio, encodeWav, encodeMp3 } from "/js/lib/audio.js";
import { fmtTime } from "/js/lib/media.js";
import { createResult } from "/js/lib/result.js";

export default function (root) {
  const $ = render(root, `
    <file-drop accept="video/*,audio/*"></file-drop>
    <div class="row">
      <div class="field">
        <label for="format">Формат</label>
        <select id="format">
          <option value="mp3">MP3</option>
          <option value="wav">WAV</option>
        </select>
      </div>
      <div class="field" id="bitrate-field">
        <label for="bitrate">Бітрейт MP3</label>
        <select id="bitrate">
          ${[128, 192, 256, 320].map((kbps) => `<option value="${kbps}">${kbps} кбіт/с</option>`).join("")}
        </select>
      </div>
    </div>
    <p id="status" class="status" role="status"></p>
    <div id="result"></div>
  `);

  const status = $("#status");
  const card = createResult($("#result"));
  let file;

  $("#format").value = stored("video-audio.format", "mp3");
  $("#bitrate").value = stored("video-audio.bitrate", 192);

  async function extract() {
    if (!file) return;
    const format = $("#format").value;
    card.hide();
    const started = performance.now();
    say(status, "читаю звук…");
    try {
      const buffer = await decodeAudio(file);
      say(status, "кодую…");
      const blob = format === "mp3" ? await encodeMp3(buffer, Number($("#bitrate").value)) : encodeWav(buffer);
      say(status, "");
      card.show({
        blob,
        name: `${baseName(file.name)}.${format}`,
        rows: [
          ["тривалість", fmtTime(buffer.duration)],
          ["канали", buffer.numberOfChannels === 1 ? "моно" : "стерео"],
          ["формат", format === "mp3" ? `MP3,${$("#bitrate").value} кбіт/с` : `WAV,${buffer.sampleRate / 1000} кГц`],
          ["було", `${file.name},${fmtBytes(file.size)}`],
          ["стало", fmtBytes(blob.size)],
          ["оброблено за", fmtSeconds((performance.now() - started) / 1000)],
        ],
      });
    } catch (error) {
      say(status, error.message, "error");
    }
  }

  function updateFields() {
    $("#bitrate-field").hidden = $("#format").value !== "mp3";
    store("video-audio.format", $("#format").value);
    store("video-audio.bitrate", Number($("#bitrate").value));
  }

  $("file-drop").addEventListener("files", (event) => {
    [file] = event.detail;
    extract();
  });

  root.addEventListener("change", (event) => {
    if (!event.target.matches("#format, #bitrate")) return;
    updateFields();
    extract();
  });


  updateFields();
}
