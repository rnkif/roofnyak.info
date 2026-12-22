import { render, say, download, stored, store, escapeHtml, facts, fmtSeconds, fmtNumber } from "/js/ui.js";
import { baseName } from "/js/lib/image.js";
import { languages, loadWhisper, recognize, mono16k, whisperModel } from "/js/lib/whisper.js";
import { createSteps } from "/js/lib/steps.js";
import { fmtTime } from "/js/lib/media.js";

function stamp(seconds, separator) {
  const ms = Math.round(seconds * 1000);
  const pad = (value, size = 2) => String(value).padStart(size, "0");
  return `${pad(Math.floor(ms / 3600000))}:${pad(Math.floor(ms / 60000) % 60)}:${pad(Math.floor(ms / 1000) % 60)}${separator}${pad(ms % 1000, 3)}`;
}

function subtitles(chunks, vtt) {
  const cues = chunks.map(({ timestamp: [start, end], text }, i) => {
    const time = `${stamp(start, vtt ? "." : ",")} --> ${stamp(end ?? start + 2, vtt ? "." : ",")}`;
    return vtt ? `${time}\n${text.trim()}` : `${i + 1}\n${time}\n${text.trim()}`;
  });
  return (vtt ? "WEBVTT\n\n" : "") + cues.join("\n\n") + "\n";
}

export default function (root) {
  const saved = stored("transcribe.language", "");
  const $ = render(root, `
    <file-drop accept="audio/*,video/*,.ogg,.opus,.m4a,.mkv"></file-drop>
    <div class="row">
      <div class="field">
        <label for="language">мова</label>
        <select id="language">${languages.map(([value, label]) => `<option value="${value}"${value === saved ? " selected" : ""}>${escapeHtml(label)}</option>`).join("")}</select>
      </div>
      <div class="field">
        <label for="task">шо зробити</label>
        <select id="task">
          <option value="transcribe">записати текстом</option>
          <option value="translate">перекласти на англійську</option>
        </select>
      </div>
    </div>
    <div class="actions">
      <button type="button" class="primary" id="run" disabled>розпізнати</button>
    </div>
    <ol class="steps" id="steps"></ol>
    <p id="status" class="status" role="status"></p>
    <div id="result" hidden>
      <p class="big" id="headline"></p>
      <dl class="kv" id="facts"></dl>
      <audio id="player" controls preload="metadata" class="wide"></audio>
      <div class="table-scroll"><table class="data"><tbody id="segments"></tbody></table></div>
      <div class="field">
        <label for="text">текст</label>
        <textarea id="text" rows="12"></textarea>
      </div>
      <div class="actions">
        <button type="button" data-copy="text">скопіювати</button>
        <button type="button" id="save-txt">TXT</button>
        <button type="button" id="save-srt">SRT</button>
        <button type="button" id="save-vtt">VTT</button>
      </div>
    </div>
  `);

  const status = $("#status");
  let file;
  let chunks = [];

  $("file-drop").addEventListener("files", (event) => {
    [file] = event.detail;
    $("#run").disabled = false;
    run();
  });

  $("#language").addEventListener("change", () => store("transcribe.language", $("#language").value));

  const steps = createSteps($("#steps"));
  let audioUrl;

  async function run() {
    if (!file) return;
    $("#run").disabled = true;
    $("#result").hidden = true;
    steps.reset();
    const started = performance.now();
    let timer;
    try {
      const reading = steps.add("читаю звук…");
      const audio = await mono16k(file);
      const duration = audio.length / 16000;
      reading.done(`звук прочитано,${fmtTime(duration)}`);
      const loading = steps.add("завантажую нейронку…");
      await loadWhisper((percent) => loading.set(`качаю нейронку: ${percent}%`));
      loading.done(`нейронка готова: ${whisperModel}`);
      const working = steps.add("розпізнаю…");
      const recognizing = performance.now();
      timer = setInterval(() => working.set(`розпізнаю ${fmtTime(duration)} звуку… пройшло ${fmtSeconds((performance.now() - recognizing) / 1000)}`), 1000);
      await new Promise((resolve) => setTimeout(resolve, 16));
      const options = { task: $("#task").value, return_timestamps: true, chunk_length_s: 30, stride_length_s: 5 };
      if ($("#language").value) options.language = $("#language").value;
      const result = await recognize(audio, options, () => {});
      clearInterval(timer);
      const seconds = (performance.now() - recognizing) / 1000;
      working.done("розпізнано");
      chunks = result.chunks ?? [{ timestamp: [0, duration], text: result.text }];
      $("#text").value = result.text.trim();
      const words = ($("#text").value.match(/[\p{L}\p{N}'’]+/gu) ?? []).length;
      $("#headline").textContent = `${fmtNumber(words, 0)} слів за ${fmtTime(duration)} звуку`;
      facts($("#facts"), [
        ["файл", file.name],
        ["тривалість", fmtTime(duration)],
        ["шматків з часом", chunks.length],
        ["нейронка", whisperModel],
        ["розпізнано за", fmtSeconds(seconds)],
        ["швидкість", `${fmtNumber(duration / seconds, 1)}× швидше за реальний час`],
      ]);
      if (audioUrl) URL.revokeObjectURL(audioUrl);
      audioUrl = URL.createObjectURL(file);
      $("#player").src = audioUrl;
      $("#segments").innerHTML = chunks.map(({ timestamp: [from], text }) => `<tr><td><button type="button" class="link mono" data-at="${from ?? 0}">${fmtTime(from ?? 0)}</button></td><td>${escapeHtml(text.trim())}</td></tr>`).join("");
      $("#result").hidden = false;
      steps.add(`готово за ${fmtSeconds((performance.now() - started) / 1000)}`).done();
    } catch (error) {
      steps.add("").fail(`не вийшло: ${error.message}`);
    } finally {
      clearInterval(timer);
      $("#run").disabled = false;
    }
  }

  $("#run").addEventListener("click", run);
  $("#segments").addEventListener("click", (event) => {
    const button = event.target.closest("[data-at]");
    if (!button) return;
    $("#player").currentTime = Number(button.dataset.at);
    $("#player").play();
  });

  $("#save-txt").addEventListener("click", () => download($("#text").value, `${baseName(file.name)}.txt`));
  $("#save-srt").addEventListener("click", () => download(subtitles(chunks, false), `${baseName(file.name)}.srt`));
  $("#save-vtt").addEventListener("click", () => download(subtitles(chunks, true), `${baseName(file.name)}.vtt`, "text/vtt"));
}
