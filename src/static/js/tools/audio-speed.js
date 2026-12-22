import { render, say, download, fmtNumber, fmtBytes, stored, store, facts } from "/js/ui.js";
import { baseName } from "/js/lib/image.js";
import { decodeAudio, encodeWav, encodeMp3 } from "/js/lib/audio.js";
import { fmtTime, playBuffer, stopPlayback } from "/js/lib/media.js";

function reversed(buffer) {
  const out = new AudioBuffer({ length: buffer.length, numberOfChannels: buffer.numberOfChannels, sampleRate: buffer.sampleRate });
  for (let c = 0; c < buffer.numberOfChannels; c++) out.copyToChannel(buffer.getChannelData(c).slice().reverse(), c);
  return out;
}

async function changeSpeed(buffer, speed) {
  const context = new OfflineAudioContext(buffer.numberOfChannels, Math.ceil(buffer.length / speed), buffer.sampleRate);
  const source = context.createBufferSource();
  source.buffer = buffer;
  source.playbackRate.value = speed;
  source.connect(context.destination);
  source.start();
  return context.startRendering();
}

export default function (root) {
  const $ = render(root, `
    <file-drop accept="audio/*,.mp3,.ogg,.oga,.opus,.m4a,.aac,.flac,.wav"></file-drop>
    <p id="status" class="status" role="status"></p>
    <div id="editor" hidden>
      <div class="field">
        <label for="speed">Швидкість: <span id="speed-value"></span></label>
        <input id="speed" type="range" min="0.25" max="3" step="0.05">
        <p class="hint">Висота звуку змінюється разом зі швидкістю, як на платівці: повільніше звучить нижче, швидше вище.</p>
      </div>
      <label class="check"><input type="checkbox" id="reverse"> Задом наперед</label>
      <div class="row">
        <div class="field narrow">
          <label for="format">Формат</label>
          <select id="format">
            <option value="mp3">MP3</option>
            <option value="wav">WAV</option>
          </select>
        </div>
      </div>
      <p id="length" class="big"></p>
      <dl class="kv" id="facts"></dl>
      <div class="actions">
        <button type="button" id="play">Прослухати</button>
        <button type="button" class="primary" id="save">Зберегти</button>
      </div>
    </div>
  `);

  const status = $("#status");
  let file;
  let buffer;
  let backwards;
  let playing = false;

  $("#speed").value = stored("audio-speed.speed", 0.8);
  $("#format").value = stored("audio-speed.format", "mp3");

  function source() {
    if (!$("#reverse").checked) return buffer;
    backwards ??= reversed(buffer);
    return backwards;
  }

  function update() {
    const speed = Number($("#speed").value);
    $("#speed-value").textContent = `${fmtNumber(speed)}×`;
    store("audio-speed.speed", speed);
    store("audio-speed.format", $("#format").value);
    if (!buffer) return;
    $("#length").textContent = `${fmtTime(buffer.duration, 1)} → ${fmtTime(buffer.duration / speed, 1)}`;
    facts($("#facts"), [
      ["файл", `${file.name},${fmtBytes(file.size)}`],
      ["швидкість", `${fmtNumber(speed)}×${speed < 1 ? ",нижче і повільніше" : speed > 1 ? ",вище і швидше" : ""}`],
      ["задом наперед", $("#reverse").checked ? "так" : "нє"],
      ["канали", buffer.numberOfChannels === 1 ? "моно" : "стерео"],
      ["частота", `${buffer.sampleRate / 1000} кГц`],
      ["формат результату", $("#format").value.toUpperCase()],
    ]);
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
    backwards = null;
    say(status, "");
    $("#editor").hidden = false;
    update();
  });

  root.addEventListener("input", (event) => {
    if (event.target.matches("#speed, #format, #reverse")) update();
    if (event.target.matches("#speed, #reverse") && playing) stopPlayback();
  });

  $("#play").addEventListener("click", () => {
    if (playing) {
      stopPlayback();
      return;
    }
    playing = true;
    $("#play").textContent = "Зупинити";
    playBuffer(source(), {
      rate: Number($("#speed").value),
      onEnded: () => {
        playing = false;
        $("#play").textContent = "Прослухати";
      },
    });
  });

  $("#save").addEventListener("click", async () => {
    const speed = Number($("#speed").value);
    const format = $("#format").value;
    say(status, "Обробляю…");
    const out = await changeSpeed(source(), speed);
    const blob = format === "mp3" ? await encodeMp3(out) : encodeWav(out);
    say(status, `Готово: ${fmtTime(out.duration, 1)}, ${fmtBytes(blob.size)}.`, "ok");
    const suffix = [speed !== 1 && `${String(speed).replace(".", "_")}x`, $("#reverse").checked && "reverse"].filter(Boolean).join("-");
    download(blob, `${baseName(file.name)}${suffix ? `-${suffix}` : ""}.${format}`);
  });
}
