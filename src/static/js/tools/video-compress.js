import { render, say, download, fmtBytes, stored, store, facts, fmtSeconds } from "/js/ui.js";
import { baseName } from "/js/lib/image.js";

const presets = [
  ["10", "discord,10 МБ"],
  ["16", "whatsapp,16 МБ"],
  ["25", "25 МБ"],
  ["50", "50 МБ"],
  ["custom", "свій розмір"],
];

const clock = (seconds) => `${Math.floor(seconds / 60)}:${String(Math.floor(seconds % 60)).padStart(2, "0")}`;

function parseTime(text) {
  const value = text.trim();
  if (!value) return null;
  const parts = value.split(":").map((part) => Number(part.replace(",", ".")));
  if (parts.some((part) => !Number.isFinite(part) || part < 0)) return NaN;
  return parts.reduce((total, part) => total * 60 + part, 0);
}

function pickHeight(bitrate, sourceHeight) {
  const limit = bitrate < 350_000 ? 360 : bitrate < 800_000 ? 480 : bitrate < 1_800_000 ? 720 : bitrate < 4_500_000 ? 1080 : 1440;
  return Math.min(sourceHeight, limit);
}

export default function (root) {
  const saved = stored("video-compress.preset", "10");
  const $ = render(root, `
    <file-drop accept="video/*"></file-drop>
    <fieldset>
      <legend>до якого розміру</legend>
      <div class="options">${presets.map(([value, label]) => `<label class="check"><input type="radio" name="preset" value="${value}"${value === saved ? " checked" : ""}> ${label}</label>`).join("")}</div>
    </fieldset>
    <div class="row">
      <div class="field narrow" id="custom-field" hidden><label for="custom">розмір,МБ</label><input id="custom" type="text" inputmode="decimal" value="8"></div>
      <div class="field narrow"><label for="start">з якого моменту</label><input id="start" type="text" placeholder="0:00" autocomplete="off"></div>
      <div class="field narrow"><label for="end">до якого</label><input id="end" type="text" placeholder="до кінця" autocomplete="off"></div>
    </div>
    <label class="check"><input type="checkbox" id="mute"> без звуку</label>
    <p class="big" id="info"></p>
    <p class="hint" id="info-detail"></p>
    <div class="actions">
      <button type="button" class="primary" id="run" disabled>стиснути</button>
      <button type="button" id="cancel" hidden>скасувати</button>
    </div>
    <progress id="progress" max="1" value="0" hidden></progress>
    <p id="status" class="status" role="status"></p>
    <div id="result" hidden>
      <p class="big" id="headline"></p>
      <video id="preview" controls playsinline></video>
      <dl class="kv" id="facts"></dl>
      <div class="actions"><button type="button" class="primary" id="save">завантажити</button></div>
    </div>
  `);

  const status = $("#status");
  let file;
  let meta;
  let blob;
  let conversion;
  let library;
  let phase = "стискаю";

  const preset = () => root.querySelector("input[name=preset]:checked").value;
  const targetBytes = () => (preset() === "custom" ? Number($("#custom").value.replace(",", ".")) : Number(preset())) * 1024 * 1024;

  async function mediabunny() {
    library ??= await import("/vendor/mediabunny.js");
    return library;
  }

  function range() {
    const start = parseTime($("#start").value) ?? 0;
    const end = parseTime($("#end").value) ?? meta.duration;
    if (Number.isNaN(start) || Number.isNaN(end)) throw new Error("час пиши як 1:30 чі просто в секундах");
    if (end <= start) throw new Error("кінець має бути пізніше за початок");
    return { start: Math.max(0, start), end: Math.min(meta.duration, end) };
  }

  function updateInfo() {
    $("#custom-field").hidden = preset() !== "custom";
    store("video-compress.preset", preset());
    if (!meta) return;
    let text = `${meta.width} × ${meta.height},${clock(meta.duration)}`;
    $("#info").textContent = `${fmtBytes(file.size)} → до ${fmtBytes(targetBytes())}`;
    try {
      const { start, end } = range();
      const kbps = Math.round((targetBytes() * 8 * 0.94) / (end - start) / 1000);
      text += `,на відео лишиться десь ${kbps} кбіт/с`;
      if (file.size <= targetBytes() && start === 0 && end === meta.duration) text += " (файл і так менший)";
    } catch {}
    $("#info-detail").textContent = text;
  }

  async function encode(videoBitrate, audioBitrate, codecs, { start, end }) {
    const { Input, Output, Conversion, BlobSource, BufferTarget, Mp4OutputFormat, WebMOutputFormat, ALL_FORMATS } = await mediabunny();
    const input = new Input({ source: new BlobSource(file), formats: ALL_FORMATS });
    const height = pickHeight(videoBitrate, meta.height);
    const width = Math.round((meta.width * height) / meta.height / 2) * 2;
    const output = new Output({ format: codecs.video === "avc" ? new Mp4OutputFormat({ fastStart: "in-memory" }) : new WebMOutputFormat(), target: new BufferTarget() });
    conversion = await Conversion.init({
      input,
      output,
      video: { codec: codecs.video, bitrate: videoBitrate, width, height: Math.round(height / 2) * 2, fit: "contain", keyFrameInterval: 4 },
      audio: audioBitrate ? { codec: codecs.audio, bitrate: audioBitrate } : { discard: true },
      trim: { start, end },
      tags: {},
      showWarnings: false,
    });
    if (!conversion.isValid) {
      const undecodable = conversion.discardedTracks.some((track) => track.reason === "undecodable_source_codec");
      throw new Error(undecodable ? "цей браузер не вміє читати кодек цього відео,відкрий сайт в хромі,едж чі фаєрфоксі" : "цей браузер не вміє кодувати відео в потрібний формат");
    }
    conversion.onProgress = (progress) => {
      $("#progress").value = progress;
      say($("#status"), `${phase}: ${Math.round(progress * 100)}%`);
    };
    await conversion.execute();
    return new Blob([output.target.buffer], { type: codecs.video === "avc" ? "video/mp4" : "video/webm" });
  }

  $("file-drop").addEventListener("files", async (event) => {
    [file] = event.detail;
    meta = null;
    $("#run").disabled = true;
    $("#result").hidden = true;
    say(status, "читаю відео…");
    try {
      const { Input, BlobSource, ALL_FORMATS } = await mediabunny();
      const input = new Input({ source: new BlobSource(file), formats: ALL_FORMATS });
      const track = await input.getPrimaryVideoTrack();
      if (!track) throw new Error("в цьому файлі нема відео");
      meta = { width: track.displayWidth, height: track.displayHeight, duration: await input.computeDuration(), audio: Boolean(await input.getPrimaryAudioTrack()) };
      $("#run").disabled = false;
      say(status, "");
    } catch (error) {
      say(status, `не вийшло прочитати: ${error.message}`, "error");
    }
    updateInfo();
  });

  root.addEventListener("input", updateInfo);
  root.addEventListener("change", updateInfo);

  $("#run").addEventListener("click", async () => {
    let span;
    try {
      span = range();
    } catch (error) {
      say(status, error.message, "error");
      return;
    }
    const { getFirstEncodableVideoCodec, getFirstEncodableAudioCodec } = await mediabunny();
    const target = targetBytes();
    const seconds = span.end - span.start;
    const withAudio = meta.audio && !$("#mute").checked;
    const audioBitrate = withAudio ? (target / seconds < 40_000 ? 48_000 : 96_000) : 0;
    let videoBitrate = Math.floor((target * 8 * 0.94) / seconds - audioBitrate);
    if (!(target > 0) || videoBitrate < 80_000) {
      say(status, "для такого розміру відео задовге,обріж його чі вибери більший розмір", "error");
      return;
    }
    const video = await getFirstEncodableVideoCodec(["avc", "vp9", "av1", "vp8"], { width: 1280, height: 720 });
    if (!video) {
      say(status, "цей браузер не вміє кодувати відео,спробуй свіжий хром чі фаєрфокс", "error");
      return;
    }
    const audio = withAudio ? await getFirstEncodableAudioCodec(video === "avc" ? ["aac", "opus"] : ["opus", "vorbis"]) : null;
    const codecs = { video, audio };
    phase = "стискаю";
    let attempts = 1;
    let usedBitrate = videoBitrate;
    const started = performance.now();
    $("#run").disabled = true;
    $("#cancel").hidden = false;
    $("#progress").hidden = false;
    $("#result").hidden = true;
    try {
      for (let attempt = 1; attempt <= 3; attempt++) {
        $("#progress").value = 0;
        phase = attempt === 1 ? "стискаю" : `вийшло ${fmtBytes(blob.size)},перестискаю сильніше (спроба ${attempt})`;
        say(status, `${phase}…`);
        attempts = attempt;
        usedBitrate = videoBitrate;
        blob = await encode(videoBitrate, audio ? audioBitrate : 0, codecs, span);
        if (blob.size <= target) break;
        videoBitrate = Math.floor(videoBitrate * (target / blob.size) * 0.93);
        if (videoBitrate < 80_000) break;
      }
      $("#preview").src = URL.createObjectURL(blob);
      $("#result").hidden = false;
      const height = Math.round(pickHeight(usedBitrate, meta.height) / 2) * 2;
      const width = Math.round((meta.width * height) / meta.height / 2) * 2;
      const percent = Math.round((1 - blob.size / file.size) * 100);
      $("#headline").textContent = `${fmtBytes(file.size)} → ${fmtBytes(blob.size)}${percent > 0 ? ` (−${percent}%)` : ""}`;
      facts($("#facts"), [
        ["тривалість", `${clock(span.end - span.start)}${span.start > 0 || span.end < meta.duration ? `,обрізано ${clock(span.start)}-${clock(span.end)}` : ""}`],
        ["кадр", `${meta.width} × ${meta.height} → ${width} × ${height}`],
        ["відео", `${codecs.video === "avc" ? "H.264 (MP4)" : codecs.video.toUpperCase() + " (WebM)"},${Math.round(usedBitrate / 1000)} кбіт/с`],
        ["звук", audio ? `${audio.toUpperCase()},${Math.round(audioBitrate / 1000)} кбіт/с` : "без звуку"],
        ["спроб", attempts],
        ["стиснуто за", fmtSeconds((performance.now() - started) / 1000)],
        ["в ліміт", blob.size <= target ? `влізло,ліміт ${fmtBytes(target)}` : `не влізло,ліміт ${fmtBytes(target)},обріж відео`],
      ]);
      say(status, blob.size > target ? "в ліміт не влізло,обріж відео чі вибери більший розмір" : "", blob.size > target ? "error" : "");
    } catch (error) {
      say(status, error.name === "ConversionCanceledError" ? "скасовано" : `не вийшло: ${error.message}`, "error");
    } finally {
      $("#run").disabled = false;
      $("#cancel").hidden = true;
      $("#progress").hidden = true;
      conversion = null;
    }
  });

  $("#cancel").addEventListener("click", () => conversion?.cancel());
  $("#save").addEventListener("click", () => download(blob, `${baseName(file.name)}-${Math.round(targetBytes() / 1024 / 1024)}mb.${blob.type === "video/mp4" ? "mp4" : "webm"}`));
  updateInfo();
}
