import { render, say, download, fmtBytes, facts, fmtSeconds } from "/js/ui.js";
import { createSteps } from "/js/lib/steps.js";
import { baseName } from "/js/lib/image.js";
import { loadCutout, cutout, cutoutModel } from "/js/lib/cutout.js";

const targets = {
  sticker: { label: "телеграм відео-стікер", size: 512, square: false, limit: 256 * 1024 },
  emoji: { label: "телеграм відео-емодзі", size: 100, square: true, limit: 64 * 1024 },
};

async function encode(frames, width, height, fps, bitrate) {
  const { Output, WebMOutputFormat, BufferTarget, CanvasSource } = await import("/vendor/mediabunny.js");
  const canvas = new OffscreenCanvas(width, height);
  const context = canvas.getContext("2d");
  const output = new Output({ format: new WebMOutputFormat(), target: new BufferTarget() });
  const source = new CanvasSource(canvas, { codec: "vp9", bitrate, alpha: "keep" });
  output.addVideoTrack(source, { frameRate: fps });
  await output.start();
  for (const [i, frame] of frames.entries()) {
    context.clearRect(0, 0, width, height);
    context.drawImage(frame, 0, 0);
    await source.add(i / fps, 1 / fps);
  }
  source.close();
  await output.finalize();
  return new Blob([output.target.buffer], { type: "video/webm" });
}

export default function (root) {
  const $ = render(root, `
    <file-drop accept="video/*"></file-drop>
    <div id="controls" hidden>
      <video id="source" controls muted playsinline></video>
      <div class="row">
        <div class="field"><label for="start">початок: <span id="start-value"></span></label><input id="start" type="range" min="0" max="1" step="0.05" value="0"></div>
        <div class="field narrow"><label for="length">довжина: <span id="length-value"></span></label><input id="length" type="range" min="0.5" max="3" step="0.1" value="3"></div>
      </div>
      <fieldset>
        <legend>шо робимо</legend>
        <div class="options">${Object.entries(targets).map(([id, { label }], i) => `<label class="check"><input type="radio" name="target" value="${id}"${i ? "" : " checked"}> ${label}</label>`).join("")}</div>
      </fieldset>
      <label class="check"><input type="checkbox" id="cut" checked> прибрати фон (довше,кожен кадр через нейронку)</label>
      <p class="big" id="plan"></p>
      <div class="actions">
        <button type="button" class="primary" id="run">зробити</button>
        <button type="button" id="cancel" hidden>скасувати</button>
      </div>
      <progress id="progress" max="1" value="0" hidden></progress>
    </div>
    <ol class="steps" id="steps"></ol>
    <p id="status" class="status" role="status"></p>
    <div id="result" hidden>
      <p class="big" id="headline"></p>
      <div class="sticker-stage"><video id="preview" autoplay loop muted playsinline></video></div>
      <dl class="kv" id="facts"></dl>
      <div class="actions"><button type="button" class="primary" id="save">завантажити</button></div>
      <p class="hint">кидай файл боту @Stickers в телеграмі,команда /newvideo</p>
    </div>
  `);

  const status = $("#status");
  const steps = createSteps($("#steps"));
  const sourceVideo = $("#source");
  let file;
  let blob;
  let canceled = false;

  const target = () => targets[root.querySelector("input[name=target]:checked").value];

  function size(spec, sourceWidth, sourceHeight) {
    if (spec.square) return [spec.size, spec.size];
    const scale = spec.size / Math.max(sourceWidth, sourceHeight);
    return [Math.max(2, Math.round((sourceWidth * scale) / 2) * 2), Math.max(2, Math.round((sourceHeight * scale) / 2) * 2)];
  }

  function labels() {
    $("#start-value").textContent = `${Number($("#start").value).toFixed(1)} с`;
    $("#length-value").textContent = `${Number($("#length").value).toFixed(1)} с`;
    if (!sourceVideo.videoWidth) return;
    const spec = target();
    const [width, height] = size(spec, sourceVideo.videoWidth, sourceVideo.videoHeight);
    const fps = $("#cut").checked ? 20 : 30;
    const length = Math.min(3, Number($("#length").value), sourceVideo.duration - Number($("#start").value));
    $("#plan").textContent = `${length.toFixed(1).replace(".", ",")} с · ${Math.max(1, Math.floor(length * fps))} кадрів · ${width} × ${height} · до ${fmtBytes(spec.limit)}`;
  }

  $("file-drop").addEventListener("files", (event) => {
    [file] = event.detail;
    $("#result").hidden = true;
    sourceVideo.src = URL.createObjectURL(file);
    say(status, "");
  });

  sourceVideo.addEventListener("loadedmetadata", () => {
    $("#start").max = Math.max(0, sourceVideo.duration - 0.5).toFixed(2);
    $("#start").value = 0;
    $("#length").value = Math.min(3, sourceVideo.duration).toFixed(1);
    $("#controls").hidden = false;
    labels();
  });

  $("#start").addEventListener("input", () => {
    sourceVideo.currentTime = Number($("#start").value);
    labels();
  });
  $("#length").addEventListener("input", labels);
  root.addEventListener("change", (event) => {
    if (event.target.matches("input[name=target], #cut")) labels();
  });

  $("#run").addEventListener("click", async () => {
    canceled = false;
    $("#run").disabled = true;
    $("#cancel").hidden = false;
    $("#progress").hidden = false;
    $("#result").hidden = true;
    steps.reset();
    const started = performance.now();
    const frames = [];
    try {
      const { Input, BlobSource, ALL_FORMATS, VideoSampleSink, canEncodeVideo } = await import("/vendor/mediabunny.js");
      const spec = target();
      const removeBackground = $("#cut").checked;
      const input = new Input({ source: new BlobSource(file), formats: ALL_FORMATS });
      const track = await input.getPrimaryVideoTrack();
      if (!track || !(await track.canDecode())) throw new Error("цей браузер не вміє читати це відео,спробуй хром чі фаєрфокс");
      const [width, height] = size(spec, track.displayWidth, track.displayHeight);
      if (!(await canEncodeVideo("vp9", { width, height }))) throw new Error("цей браузер не вміє кодувати VP9,спробуй хром чі фаєрфокс");
      const fps = removeBackground ? 20 : 30;
      const start = Number($("#start").value);
      const length = Math.min(3, Number($("#length").value), (await input.computeDuration()) - start);
      const count = Math.max(1, Math.floor(length * fps));
      const timestamps = Array.from({ length: count }, (_, i) => start + i / fps);
      if (removeBackground) {
        const loading = steps.add("завантажую нейронку…");
        await loadCutout((percent) => loading.set(`качаю нейронку: ${percent}%`));
        loading.done(`нейронка готова: ${cutoutModel}`);
      }
      const sink = new VideoSampleSink(track);
      const framing = steps.add(removeBackground ? "вирізаю фон з кадрів…" : "беру кадри…");
      const framesStarted = performance.now();
      let i = 0;
      for await (const sample of sink.samplesAtTimestamps(timestamps)) {
        if (canceled) throw new Error("скасовано");
        const canvas = new OffscreenCanvas(width, height);
        if (sample) {
          sample.drawWithFit(canvas.getContext("2d"), { fit: "contain" });
          sample.close();
        }
        const left = i ? ((performance.now() - framesStarted) / i) * (count - i) / 1000 : 0;
        framing.set(`${removeBackground ? "вирізаю фон" : "беру кадри"}: ${i + 1} з ${count}${left > 2 ? `,лишилось десь ${fmtSeconds(left)}` : ""}`);
        await new Promise((resolve) => setTimeout(resolve, 16));
        frames.push(removeBackground ? await createImageBitmap(await cutout(await canvas.convertToBlob(), () => {})) : canvas.transferToImageBitmap());
        $("#progress").value = (i + 1) / count / 1.1;
        i++;
      }
      framing.done(`${count} кадрів ${removeBackground ? "без фону" : "готові"}`);
      let bitrate = Math.floor((spec.limit * 8 * 0.9) / length);
      let attempts = 0;
      const encoding = steps.add("кодую VP9 з прозорістю…");
      for (let attempt = 1; attempt <= 6; attempt++) {
        attempts = attempt;
        if (attempt > 1) encoding.set(`вийшло ${fmtBytes(blob.size)},жму сильніше (спроба ${attempt})…`);
        await new Promise((resolve) => setTimeout(resolve, 16));
        blob = await encode(frames, width, height, fps, bitrate);
        if (blob.size <= spec.limit) break;
        bitrate = Math.floor(bitrate * (spec.limit / blob.size) * 0.85);
      }
      const fits = blob.size <= spec.limit;
      encoding.done(`закодовано,${fmtBytes(blob.size)}`);
      steps.add(`готово за ${fmtSeconds((performance.now() - started) / 1000)}`).done();
      $("#preview").src = URL.createObjectURL(blob);
      $("#result").hidden = false;
      $("#headline").textContent = `${fmtBytes(blob.size)} з ${fmtBytes(spec.limit)}${fits ? "" : ",не влізло"}`;
      facts($("#facts"), [
        ["під шо", spec.label],
        ["кадр", `${width} × ${height}`],
        ["тривалість", `${length.toFixed(1).replace(".", ",")} с,${count} кадрів,${fps} к/с`],
        ["фон", removeBackground ? `прозорий,${cutoutModel}` : "як у відео"],
        ["відео", `WebM,VP9 з альфа-каналом,${Math.round(bitrate / 1000)} кбіт/с`],
        ["спроб стиснути", attempts],
        ["в ліміт", fits ? "влізло" : "не влізло,зроби коротше чі без фону"],
      ]);
      say(status, fits ? "" : "в ліміт телеграму не влізло,зроби коротше", fits ? "" : "error");
    } catch (error) {
      steps.add("").fail(error.message === "скасовано" ? "скасовано" : `не вийшло: ${error.message}`);
    } finally {
      for (const frame of frames) frame.close?.();
      $("#run").disabled = false;
      $("#cancel").hidden = true;
      $("#progress").hidden = true;
    }
  });

  $("#cancel").addEventListener("click", () => (canceled = true));
  $("#save").addEventListener("click", () => download(blob, `${baseName(file.name)}-sticker.webm`));
}
