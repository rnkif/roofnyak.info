import { render, stored, store } from "/js/ui.js";
import { decodeAudio, encodeWav, encodeMp3 } from "/js/lib/audio.js";
import { fmtTime } from "/js/lib/media.js";
import { setupBatch } from "/js/lib/batch.js";

export default function (root) {
  const $ = render(root, `
    <file-drop accept="audio/*,.mp3,.ogg,.oga,.opus,.m4a,.aac,.flac,.wav,.weba,.webm" multiple></file-drop>
    <div class="row">
      <div class="field">
        <label for="format">формат</label>
        <select id="format">
          <option value="mp3">MP3</option>
          <option value="wav">WAV</option>
        </select>
      </div>
      <div class="field" id="bitrate-field">
        <label for="bitrate">бітрейт MP3</label>
        <select id="bitrate">
          ${[128, 192, 256, 320].map((kbps) => `<option value="${kbps}">${kbps} кбіт/с</option>`).join("")}
        </select>
      </div>
    </div>
    <ul class="files" id="files"></ul>
    <div class="actions">
      <button type="button" class="primary" id="run" disabled>конвертувати</button>
      <button type="button" id="zip" hidden>всі в ZIP</button>
    </div>
    <p id="status" class="status" role="status"></p>
  `);

  $("#format").value = stored("audio-convert.format", "mp3");
  $("#bitrate").value = stored("audio-convert.bitrate", 192);

  async function convert(file) {
    const buffer = await decodeAudio(file);
    const mp3 = $("#format").value === "mp3";
    const blob = mp3 ? await encodeMp3(buffer, Number($("#bitrate").value)) : encodeWav(buffer);
    return { blob, detail: `${fmtTime(buffer.duration)},${buffer.numberOfChannels === 1 ? "моно" : "стерео"},${mp3 ? `${$("#bitrate").value} кбіт/с` : `${buffer.sampleRate / 1000} кГц`}` };
  }

  const batch = setupBatch($, convert, "audio.zip", { preview: "audio", extension: (item) => (item.blob.type === "audio/mpeg" ? "mp3" : "wav") });

  function updateFields() {
    $("#bitrate-field").hidden = $("#format").value !== "mp3";
    store("audio-convert.format", $("#format").value);
    store("audio-convert.bitrate", Number($("#bitrate").value));
  }

  root.addEventListener("change", (event) => {
    if (!event.target.matches("#format, #bitrate")) return;
    updateFields();
    batch.reset();
  });

  updateFields();
}
