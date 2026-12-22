import { render, say, download, stored, store, escapeHtml, fmtSeconds, fmtBytes } from "/js/ui.js";
import { baseName } from "/js/lib/image.js";
import { languages, loadWhisper, recognize, mono16k } from "/js/lib/whisper.js";
import { createSteps } from "/js/lib/steps.js";
import { createResult } from "/js/lib/result.js";

const styles = {
  yellow: ["жовте слово", { fill: "#ffffff", active: "#ffe14d", stroke: "#000000" }],
  purple: ["фіолетове слово", { fill: "#ffffff", active: "#c266ff", stroke: "#000000" }],
  box: ["плашка", { fill: "#ffffff", active: "#ffe14d", box: "rgba(0, 0, 0, 0.72)" }],
  plain: ["просто текст", { fill: "#ffffff", active: "#ffffff", stroke: "#000000" }],
};
const positions = [["0.8", "знизу"], ["0.5", "по центру"], ["0.2", "зверху"]];

function makeGroups(words, perGroup) {
  const groups = [];
  let current = [];
  words.forEach((word, i) => {
    current.push(i);
    const next = words[i + 1];
    const pause = next ? next.start - word.end : Infinity;
    if (current.length >= perGroup || (/[.!?…]$/.test(word.text) && current.length > 1) || pause > 0.7) {
      groups.push(current);
      current = [];
    }
  });
  if (current.length) groups.push(current);
  return groups.map((indexes, g) => {
    const start = words[indexes[0]].start;
    const nextStart = groups[g + 1] ? words[groups[g + 1][0]].start : Infinity;
    return { indexes, start, end: Math.min(words[indexes.at(-1)].end + 0.4, nextStart) };
  });
}

function drawCaptions(context, width, height, time, words, groups, settings) {
  const group = groups.find((item) => time >= item.start && time < item.end);
  if (!group) return;
  const style = styles[settings.style][1];
  const size = Math.round((Math.min(width, height) * settings.size) / 100);
  context.font = `900 ${size}px "Arial Black", Impact, system-ui, sans-serif`;
  context.textBaseline = "middle";
  context.textAlign = "left";
  context.lineJoin = "round";
  const space = context.measureText(" ").width;
  const lines = [[]];
  let lineWidth = 0;
  group.indexes.forEach((index, i) => {
    const word = words[index];
    const text = settings.upper ? word.text.toLocaleUpperCase("uk") : word.text;
    const wordWidth = context.measureText(text).width;
    if (lines.at(-1).length && lineWidth + space + wordWidth > width * 0.86) {
      lines.push([]);
      lineWidth = 0;
    }
    const until = i + 1 < group.indexes.length ? words[group.indexes[i + 1]].start : group.end;
    lines.at(-1).push({ text, width: wordWidth, start: word.start, until });
    lineWidth += (lineWidth ? space : 0) + wordWidth;
  });
  const lineHeight = size * 1.2;
  let y = height * settings.position - (lines.length * lineHeight) / 2 + lineHeight / 2;
  for (const line of lines) {
    const total = line.reduce((sum, word) => sum + word.width, 0) + space * (line.length - 1);
    let x = (width - total) / 2;
    if (style.box) {
      const pad = size * 0.28;
      context.fillStyle = style.box;
      context.beginPath();
      context.roundRect(x - pad, y - lineHeight / 2, total + pad * 2, lineHeight, size * 0.2);
      context.fill();
    }
    for (const word of line) {
      const active = time >= word.start && time < word.until;
      const scale = active && settings.pop ? 1 + 0.16 * Math.max(0, 1 - (time - word.start) / 0.15) : 1;
      context.save();
      context.translate(x + word.width / 2, y);
      context.scale(scale, scale);
      if (style.stroke) {
        context.lineWidth = size * 0.18;
        context.strokeStyle = style.stroke;
        context.strokeText(word.text, -word.width / 2, 0);
      }
      context.fillStyle = active ? style.active : style.fill;
      context.fillText(word.text, -word.width / 2, 0);
      context.restore();
      x += word.width + space;
    }
    y += lineHeight;
  }
}

export default function (root) {
  const settings = stored("captions.settings", { style: "yellow", position: 0.8, size: 7, perGroup: 3, upper: true, pop: true, language: "" });
  const $ = render(root, `
    <file-drop accept="video/*"></file-drop>
    <div class="row">
      <div class="field narrow"><label for="language">мова</label><select id="language">${languages.map(([value, label]) => `<option value="${value}"${value === settings.language ? " selected" : ""}>${escapeHtml(label)}</option>`).join("")}</select></div>
      <div class="field narrow"><label for="style">стиль</label><select id="style">${Object.entries(styles).map(([id, [label]]) => `<option value="${id}"${id === settings.style ? " selected" : ""}>${label}</option>`).join("")}</select></div>
      <div class="field narrow"><label for="position">де</label><select id="position">${positions.map(([value, label]) => `<option value="${value}"${Number(value) === settings.position ? " selected" : ""}>${label}</option>`).join("")}</select></div>
      <div class="field narrow"><label for="per-group">слів на екрані</label><input id="per-group" type="number" min="1" max="8" value="${settings.perGroup}"></div>
    </div>
    <div class="field"><label for="size">розмір: <span id="size-value"></span></label><input id="size" type="range" min="3" max="14" step="0.5" value="${settings.size}"></div>
    <div class="options">
      <label class="check"><input type="checkbox" id="upper"${settings.upper ? " checked" : ""}> великими буквами</label>
      <label class="check"><input type="checkbox" id="pop"${settings.pop ? " checked" : ""}> слово підстрибує</label>
    </div>
    <div class="actions"><button type="button" id="recognize" disabled>розпізнати ще раз</button></div>
    <ol class="steps" id="steps"></ol>
    <p id="status" class="status" role="status"></p>
    <div id="editor" hidden>
      <div class="captions-stage"><video id="video" controls playsinline></video><canvas id="overlay"></canvas></div>
      <div class="field"><label for="text">текст субтитрів</label><textarea id="text" rows="8"></textarea></div>
      <p class="hint">один рядок це один субтитр. можна правити слова,таймінги підженуться самі</p>
      <div class="actions">
        <button type="button" class="primary" id="export">зробити відео</button>
        <button type="button" id="cancel" hidden>скасувати</button>
        <button type="button" id="srt">SRT</button>
      </div>
      <progress id="progress" max="1" value="0" hidden></progress>
      <div id="result"></div>
    </div>
  `);

  const status = $("#status");
  const steps = createSteps($("#steps"));
  const card = createResult($("#result"));
  const video = $("#video");
  const overlay = $("#overlay");
  let file;
  let words = [];
  let groups = [];
  let conversion;
  let frame;

  function current() {
    return {
      style: $("#style").value,
      position: Number($("#position").value),
      size: Number($("#size").value),
      perGroup: Math.min(8, Math.max(1, Number($("#per-group").value) || 3)),
      upper: $("#upper").checked,
      pop: $("#pop").checked,
      language: $("#language").value,
    };
  }

  function regroup() {
    groups = makeGroups(words, current().perGroup);
    $("#text").value = groups.map((group) => group.indexes.map((index) => words[index].text).join(" ")).join("\n");
    paint();
  }

  function paint() {
    if (!video.videoWidth) return;
    overlay.width = video.videoWidth;
    overlay.height = video.videoHeight;
    const context = overlay.getContext("2d");
    context.clearRect(0, 0, overlay.width, overlay.height);
    drawCaptions(context, overlay.width, overlay.height, video.currentTime, words, groups, current());
  }

  function loop() {
    paint();
    if (!video.paused) frame = requestAnimationFrame(loop);
  }

  function applyText() {
    const lines = $("#text").value.split("\n").map((line) => line.trim().split(/\s+/).filter(Boolean));
    const rebuilt = [];
    groups.forEach((group, g) => {
      const old = group.indexes.map((index) => words[index]);
      const replacement = lines[g] ?? [];
      if (!replacement.length) return;
      if (replacement.length === old.length) {
        replacement.forEach((text, i) => rebuilt.push({ ...old[i], text }));
        return;
      }
      const start = old[0].start;
      const end = old.at(-1).end;
      const step = (end - start) / replacement.length;
      replacement.forEach((text, i) => rebuilt.push({ text, start: start + step * i, end: start + step * (i + 1) }));
    });
    words = rebuilt;
    groups = makeGroups(words, current().perGroup);
    paint();
  }

  $("file-drop").addEventListener("files", (event) => {
    [file] = event.detail;
    words = [];
    groups = [];
    $("#editor").hidden = true;
    $("#recognize").disabled = false;
    video.src = URL.createObjectURL(file);
    card.hide();
    recognizeWords();
  });

  root.addEventListener("input", (event) => {
    $("#size-value").textContent = $("#size").value;
    store("captions.settings", current());
    if (event.target.id === "per-group" && words.length) regroup();
    else if (event.target.id !== "text") paint();
  });
  root.addEventListener("change", (event) => {
    store("captions.settings", current());
    if (event.target.id === "text") applyText();
    else paint();
  });

  video.addEventListener("loadedmetadata", paint);
  video.addEventListener("seeked", paint);
  video.addEventListener("play", loop);
  video.addEventListener("pause", paint);

  async function recognizeWords() {
    $("#recognize").disabled = true;
    steps.reset();
    let timer;
    try {
      const reading = steps.add("читаю звук…");
      const audio = await mono16k(file);
      reading.done("звук прочитано");
      const loading = steps.add("завантажую нейронку…");
      const progress = (percent) => loading.set(`качаю нейронку: ${percent}%`);
      await loadWhisper(progress);
      loading.done("нейронка Whisper готова");
      const working = steps.add("розпізнаю слова…");
      const started = Date.now();
      timer = setInterval(() => working.set(`розпізнаю слова… пройшло ${Math.round((Date.now() - started) / 1000)} с`), 1000);
      await new Promise((resolve) => setTimeout(resolve, 16));
      const options = { return_timestamps: "word", chunk_length_s: 30, stride_length_s: 5 };
      if ($("#language").value) options.language = $("#language").value;
      const result = await recognize(audio, options, progress);
      words = (result.chunks ?? [])
        .map(({ text, timestamp: [start, end] }) => ({ text: text.trim(), start, end: end ?? start + 0.3 }))
        .filter((word) => word.text);
      if (!words.length) throw new Error("не почув жодного слова");
      regroup();
      $("#editor").hidden = false;
      working.done(`знайшов ${words.length} слів,${groups.length} субтитрів`);
      say(status, "подивись превʼю,поправ текст якшо треба,і тисни «зробити відео»");
    } catch (error) {
      steps.add("").fail(`не вийшло: ${error.message}`);
    } finally {
      clearInterval(timer);
      $("#recognize").disabled = false;
    }
  }

  $("#recognize").addEventListener("click", recognizeWords);

  $("#srt").addEventListener("click", () => {
    const stamp = (seconds) => new Date(Math.round(seconds * 1000)).toISOString().slice(11, 23).replace(".", ",");
    const text = groups.map((group, i) => `${i + 1}\n${stamp(group.start)} --> ${stamp(group.end)}\n${group.indexes.map((index) => words[index].text).join(" ")}`).join("\n\n");
    download(`${text}\n`, `${baseName(file.name)}.srt`);
  });

  $("#export").addEventListener("click", async () => {
    const { Input, Output, Conversion, BlobSource, BufferTarget, Mp4OutputFormat, WebMOutputFormat, ALL_FORMATS, QUALITY_HIGH, getFirstEncodableVideoCodec } = await import("/vendor/mediabunny.js");
    const codec = await getFirstEncodableVideoCodec(["avc", "vp9", "av1", "vp8"], { width: video.videoWidth, height: video.videoHeight });
    if (!codec) {
      say(status, "цей браузер не вміє кодувати відео,спробуй свіжий хром чі фаєрфокс", "error");
      return;
    }
    const settingsNow = current();
    const canvas = new OffscreenCanvas(1, 1);
    const context = canvas.getContext("2d");
    const input = new Input({ source: new BlobSource(file), formats: ALL_FORMATS });
    const output = new Output({ format: codec === "avc" ? new Mp4OutputFormat({ fastStart: "in-memory" }) : new WebMOutputFormat(), target: new BufferTarget() });
    $("#export").disabled = true;
    $("#cancel").hidden = false;
    $("#progress").hidden = false;
    $("#progress").value = 0;
    const exportStarted = performance.now();
    card.hide();
    say(status, "вшиваю субтитри…");
    try {
      conversion = await Conversion.init({
        input,
        output,
        video: {
          codec,
          bitrate: QUALITY_HIGH,
          forceTranscode: true,
          process: (sample) => {
            if (canvas.width !== sample.displayWidth || canvas.height !== sample.displayHeight) {
              canvas.width = sample.displayWidth;
              canvas.height = sample.displayHeight;
            }
            sample.drawWithFit(context, { fit: "fill" });
            drawCaptions(context, canvas.width, canvas.height, sample.timestamp, words, groups, settingsNow);
            return canvas;
          },
        },
        showWarnings: false,
      });
      if (!conversion.isValid) {
        const undecodable = conversion.discardedTracks.some((track) => track.reason === "undecodable_source_codec");
        throw new Error(undecodable ? "цей браузер не вміє читати кодек цього відео,відкрий сайт в хромі,едж чі фаєрфоксі" : "цей браузер не вміє кодувати відео в потрібний формат");
      }
      conversion.onProgress = (progress) => {
        $("#progress").value = progress;
        say(status, `вшиваю субтитри: ${Math.round(progress * 100)}%`);
      };
      await conversion.execute();
      const blob = new Blob([output.target.buffer], { type: codec === "avc" ? "video/mp4" : "video/webm" });
      const name = `${baseName(file.name)}-subs.${codec === "avc" ? "mp4" : "webm"}`;
      say(status, "");
      card.show({
        blob,
        name,
        title: `готово: ${groups.length} субтитрів вшито`,
        rows: [
          ["слів", words.length],
          ["стиль", styles[settingsNow.style][0]],
          ["кадр", `${video.videoWidth} × ${video.videoHeight}`],
          ["відео", `${codec === "avc" ? "H.264 (MP4)" : codec.toUpperCase() + " (WebM)"},звук без змін`],
          ["файл", fmtBytes(blob.size)],
          ["зроблено за", fmtSeconds((performance.now() - exportStarted) / 1000)],
        ],
      });
      download(blob, name);
    } catch (error) {
      say(status, error.name === "ConversionCanceledError" ? "скасовано" : `не вийшло: ${error.message}`, "error");
    } finally {
      $("#export").disabled = false;
      $("#cancel").hidden = true;
      $("#progress").hidden = true;
      conversion = null;
    }
  });

  $("#cancel").addEventListener("click", () => conversion?.cancel());
  $("#size-value").textContent = $("#size").value;
}
