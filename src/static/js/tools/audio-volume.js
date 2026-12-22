import { render, say, download, fmtNumber, fmtBytes, stored, store } from "/js/ui.js";
import { baseName } from "/js/lib/image.js";
import { decodeAudio, encodeWav, encodeMp3 } from "/js/lib/audio.js";
import { fmtTime, playBuffer, stopPlayback } from "/js/lib/media.js";

const decibels = (value) => 20 * Math.log10(value);
const number = (input) => Number(input.value.trim().replace(",", "."));
const db = (value) => `${value > 0 ? "+" : ""}${fmtNumber(value, 1)} дБ`;

function measure(buffer) {
  let peak = 0;
  let sum = 0;
  for (let c = 0; c < buffer.numberOfChannels; c++) {
    const data = buffer.getChannelData(c);
    for (let i = 0; i < data.length; i++) {
      const value = Math.abs(data[i]);
      if (value > peak) peak = value;
      sum += data[i] * data[i];
    }
  }
  return { peak, rms: Math.sqrt(sum / (buffer.length * buffer.numberOfChannels)) };
}

export default function (root) {
  const $ = render(root, `
    <file-drop accept="audio/*,.mp3,.ogg,.oga,.opus,.m4a,.aac,.flac,.wav"></file-drop>
    <p id="status" class="status" role="status"></p>
    <div id="editor" hidden>
      <dl class="kv">
        <dt>Тривалість</dt><dd id="duration"></dd>
        <dt>Пік</dt><dd id="peak"></dd>
        <dt>Середня гучність (RMS)</dt><dd id="rms"></dd>
      </dl>
      <fieldset>
        <legend>Що зробити</legend>
        <div class="options">
          <label class="check"><input type="radio" name="mode" value="normalize" checked> Нормалізувати пік</label>
          <label class="check"><input type="radio" name="mode" value="gain"> Змінити гучність</label>
        </div>
      </fieldset>
      <div class="row">
        <div class="field" id="target-field">
          <label for="target">Пік після нормалізації, дБFS</label>
          <input id="target" type="text" inputmode="decimal" autocomplete="off">
        </div>
        <div class="field" id="gain-field" hidden>
          <label for="gain">Підсилення, дБ</label>
          <input id="gain" type="text" inputmode="decimal" autocomplete="off">
        </div>
        <div class="field narrow">
          <label for="format">Формат</label>
          <select id="format">
            <option value="mp3">MP3</option>
            <option value="wav">WAV</option>
          </select>
        </div>
      </div>
      <p id="headline" class="big"></p>
      <p id="effect" class="hint"></p>
      <div class="actions">
        <button type="button" id="play">Прослухати</button>
        <button type="button" class="primary" id="save">Зберегти</button>
      </div>
    </div>
  `);

  const status = $("#status");
  let file;
  let buffer;
  let levels;
  let playing = false;

  $("#target").value = stored("audio-volume.target", "-1");
  $("#gain").value = stored("audio-volume.gain", "3");
  $("#format").value = stored("audio-volume.format", "mp3");

  function gainDb() {
    const mode = root.querySelector("input[name=mode]:checked").value;
    return mode === "normalize" ? number($("#target")) - decibels(levels.peak) : number($("#gain"));
  }

  function update() {
    const mode = root.querySelector("input[name=mode]:checked").value;
    $("#target-field").hidden = mode !== "normalize";
    $("#gain-field").hidden = mode !== "gain";
    store("audio-volume.target", $("#target").value);
    store("audio-volume.gain", $("#gain").value);
    store("audio-volume.format", $("#format").value);
    if (!buffer) return;
    const change = gainDb();
    if (!Number.isFinite(change)) {
      say($("#effect"), "Введи число, наприклад -1 або 3,5.", "error");
      $("#headline").textContent = "";
      $("#save").disabled = true;
      return;
    }
    $("#save").disabled = false;
    const newPeak = decibels(levels.peak) + change;
    $("#headline").textContent = `${db(change)} · пік ${fmtNumber(decibels(levels.peak), 1)} → ${fmtNumber(newPeak, 1)} дБFS`;
    const text = `Гучність зміниться на ${db(change)}, пік стане ${fmtNumber(newPeak, 1)} дБFS.`;
    if (newPeak > 0.05) {
      say($("#effect"), `${text} Це вище 0 дБFS, гучні місця обріжуться і будуть хрипіти. Щоб без цього, підсилюй не більше ніж на ${db(-decibels(levels.peak))}.`, "error");
    } else {
      say($("#effect"), text);
    }
  }

  function rendered() {
    const factor = 10 ** (gainDb() / 20);
    const out = new AudioBuffer({ length: buffer.length, numberOfChannels: buffer.numberOfChannels, sampleRate: buffer.sampleRate });
    for (let c = 0; c < buffer.numberOfChannels; c++) {
      const data = buffer.getChannelData(c).map((sample) => Math.max(-1, Math.min(1, sample * factor)));
      out.copyToChannel(data, c);
    }
    return out;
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
    levels = measure(buffer);
    if (levels.peak === 0) {
      say(status, "У файлі сама тиша, нема що підсилювати.", "error");
      return;
    }
    say(status, "");
    $("#duration").textContent = fmtTime(buffer.duration, 1);
    $("#peak").textContent = `${fmtNumber(decibels(levels.peak), 1)} дБFS`;
    $("#rms").textContent = `${fmtNumber(decibels(levels.rms), 1)} дБFS`;
    $("#editor").hidden = false;
    update();
  });

  root.addEventListener("input", (event) => {
    if (event.target.matches("#target, #gain, #format, input[name=mode]")) update();
  });

  $("#play").addEventListener("click", () => {
    if (playing) {
      stopPlayback();
      return;
    }
    playing = true;
    $("#play").textContent = "Зупинити";
    playBuffer(buffer, {
      gain: 10 ** (gainDb() / 20),
      onEnded: () => {
        playing = false;
        $("#play").textContent = "Прослухати";
      },
    });
  });

  $("#save").addEventListener("click", async () => {
    const format = $("#format").value;
    say(status, "Кодую…");
    const out = rendered();
    const blob = format === "mp3" ? await encodeMp3(out) : encodeWav(out);
    say(status, `Готово: ${fmtBytes(blob.size)}.`, "ok");
    download(blob, `${baseName(file.name)}-volume.${format}`);
  });
}
