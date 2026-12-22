import { render, say, fmtBytes, fmtSeconds, facts } from "/js/ui.js";
import { createResult } from "/js/lib/result.js";
import { baseName } from "/js/lib/image.js";
import { decodeAudio, encodeMp3 } from "/js/lib/audio.js";

const step = 0.01;

const clock = (seconds) => `${Math.floor(seconds / 60)}:${String(Math.floor(seconds % 60)).padStart(2, "0")}`;

function envelope(buffer) {
  const channels = Array.from({ length: buffer.numberOfChannels }, (_, c) => buffer.getChannelData(c));
  const size = Math.round(buffer.sampleRate * step);
  const levels = new Float32Array(Math.ceil(buffer.length / size));
  for (let w = 0; w < levels.length; w++) {
    let sum = 0;
    let count = 0;
    for (let i = w * size; i < Math.min(buffer.length, (w + 1) * size); i++) {
      let value = 0;
      for (const channel of channels) value += channel[i];
      value /= channels.length;
      sum += value * value;
      count++;
    }
    levels[w] = 20 * Math.log10(Math.sqrt(sum / Math.max(1, count)) + 1e-9);
  }
  return levels;
}

function autoThreshold(levels) {
  const sorted = [...levels].filter((value) => value > -120).sort((a, b) => a - b);
  if (!sorted.length) return -40;
  const floor = sorted[Math.floor(sorted.length * 0.1)];
  const speech = sorted[Math.floor(sorted.length * 0.9)];
  return Math.round(floor + (speech - floor) * 0.35);
}

function keptRanges(levels, threshold, minPause, padding, duration) {
  const ranges = [];
  let start = null;
  levels.forEach((level, i) => {
    if (level >= threshold && start === null) start = i;
    if (level < threshold && start !== null) {
      ranges.push([start * step, i * step]);
      start = null;
    }
  });
  if (start !== null) ranges.push([start * step, levels.length * step]);
  const merged = [];
  for (const [from, to] of ranges) {
    const last = merged.at(-1);
    if (last && from - last[1] < minPause) last[1] = to;
    else merged.push([from, to]);
  }
  const padded = merged.map(([from, to]) => [Math.max(0, from - padding), Math.min(duration, to + padding)]);
  const result = [];
  for (const range of padded) {
    const last = result.at(-1);
    if (last && range[0] <= last[1]) last[1] = Math.max(last[1], range[1]);
    else result.push(range);
  }
  return result;
}

function joinAudio(buffer, ranges) {
  const fade = Math.round(buffer.sampleRate * 0.005);
  const pieces = ranges.map(([from, to]) => [Math.round(from * buffer.sampleRate), Math.min(buffer.length, Math.round(to * buffer.sampleRate))]);
  const length = pieces.reduce((sum, [from, to]) => sum + (to - from), 0);
  const out = new AudioBuffer({ numberOfChannels: buffer.numberOfChannels, length: Math.max(1, length), sampleRate: buffer.sampleRate });
  for (let c = 0; c < buffer.numberOfChannels; c++) {
    const source = buffer.getChannelData(c);
    const target = out.getChannelData(c);
    let offset = 0;
    for (const [from, to] of pieces) {
      const piece = source.subarray(from, to);
      target.set(piece, offset);
      for (let i = 0; i < Math.min(fade, piece.length); i++) {
        target[offset + i] *= i / fade;
        target[offset + piece.length - 1 - i] *= i / fade;
      }
      offset += piece.length;
    }
  }
  return out;
}

export default function (root) {
  const $ = render(root, `
    <file-drop accept="video/*,audio/*"></file-drop>
    <div id="controls" hidden>
      <canvas id="wave"></canvas>
      <div class="row">
        <div class="field"><label for="threshold">тиша це тихіше ніж: <span id="threshold-value"></span></label><input id="threshold" type="range" min="-70" max="-10" step="1" value="-40"></div>
        <div class="field"><label for="pause">різати паузи від: <span id="pause-value"></span></label><input id="pause" type="range" min="0.15" max="3" step="0.05" value="0.5"></div>
        <div class="field"><label for="padding">запас навколо мови: <span id="padding-value"></span></label><input id="padding" type="range" min="0" max="0.5" step="0.01" value="0.1"></div>
      </div>
      <p class="big" id="summary"></p>
      <dl class="kv" id="plan"></dl>
      <div class="actions">
        <button type="button" class="primary" id="run">вирізати</button>
        <button type="button" id="cancel" hidden>скасувати</button>
      </div>
      <progress id="progress" max="1" value="0" hidden></progress>
    </div>
    <p id="status" class="status" role="status"></p>
    <div id="result"></div>
  `);

  const status = $("#status");
  const card = createResult($("#result"));
  let file;
  let audio;
  let levels;
  let ranges = [];
  let hasVideo = false;
  let blob;
  let canceled = false;

  function settings() {
    return { threshold: Number($("#threshold").value), pause: Number($("#pause").value), padding: Number($("#padding").value) };
  }

  function update() {
    const { threshold, pause, padding } = settings();
    $("#threshold-value").textContent = `${threshold} дБ`;
    $("#pause-value").textContent = `${pause.toFixed(2)} с`;
    $("#padding-value").textContent = `${padding.toFixed(2)} с`;
    if (!levels) return;
    ranges = keptRanges(levels, threshold, pause, padding, audio.duration);
    const kept = ranges.reduce((sum, [from, to]) => sum + to - from, 0);
    const cuts = ranges.length + (ranges[0]?.[0] > 0 ? 0 : -1) + (ranges.at(-1)?.[1] < audio.duration - 0.01 ? 1 : 0);
    $("#summary").textContent = ranges.length ? `${clock(audio.duration)} → ${clock(kept)} (−${fmtSeconds(audio.duration - kept)})` : "все тихіше за поріг,посунь повзунок вліво";
    const gaps = ranges.slice(1).map(([from], i) => from - ranges[i][1]);
    facts($("#plan"), ranges.length ? [
      ["пауз вирізаю", Math.max(0, cuts)],
      ["шматків з мовою", ranges.length],
      ["найдовша пауза", gaps.length ? fmtSeconds(Math.max(...gaps)) : "нема"],
      ["лишається", `${Math.round((kept / audio.duration) * 100)}% довжини`],
      ["на виході", hasVideo ? "відео,звук склеєний з плавними стиками" : "MP3,192 кбіт/с"],
    ] : []);
    $("#run").disabled = !ranges.length;
    const canvas = $("#wave");
    canvas.width = canvas.clientWidth * devicePixelRatio;
    canvas.height = canvas.clientHeight * devicePixelRatio;
    const context = canvas.getContext("2d");
    const { width, height } = canvas;
    context.clearRect(0, 0, width, height);
    context.fillStyle = "rgba(220, 40, 40, 0.35)";
    let cursor = 0;
    for (const [from, to] of [...ranges, [audio.duration, audio.duration]]) {
      if (from > cursor) context.fillRect((cursor / audio.duration) * width, 0, ((from - cursor) / audio.duration) * width, height);
      cursor = to;
    }
    context.fillStyle = getComputedStyle(document.body).color;
    const columns = Math.min(width, levels.length);
    for (let x = 0; x < columns; x++) {
      const index = Math.floor((x / columns) * levels.length);
      const level = Math.max(-70, levels[index]);
      const bar = ((level + 70) / 70) * height * 0.9;
      context.fillRect((x / columns) * width, (height - bar) / 2, Math.max(1, width / columns - 0.5), bar);
    }
    const y = height / 2 - (((threshold + 70) / 70) * height * 0.9) / 2;
    context.fillStyle = "#8a00ff";
    context.fillRect(0, y, width, 2 * devicePixelRatio);
    context.fillRect(0, height - y, width, 2 * devicePixelRatio);
  }

  $("file-drop").addEventListener("files", async (event) => {
    [file] = event.detail;
    $("#controls").hidden = true;
    card.hide();
    levels = null;
    say(status, "слухаю файл…");
    try {
      audio = await decodeAudio(file);
      levels = envelope(audio);
      const { Input, BlobSource, ALL_FORMATS } = await import("/vendor/mediabunny.js");
      hasVideo = Boolean(await new Input({ source: new BlobSource(file), formats: ALL_FORMATS }).getPrimaryVideoTrack().catch(() => null));
      $("#threshold").value = autoThreshold(levels);
      $("#controls").hidden = false;
      say(status, hasVideo ? "" : "відео нема,виріжу паузи зі звуку і дам MP3");
      update();
    } catch (error) {
      say(status, error.message, "error");
    }
  });

  root.addEventListener("input", (event) => {
    if (event.target.type === "range") update();
  });
  addEventListener("resize", update);

  async function cutVideo(onProgress) {
    const { Input, Output, BlobSource, BufferTarget, Mp4OutputFormat, WebMOutputFormat, ALL_FORMATS, VideoSampleSink, VideoSampleSource, AudioBufferSource, QUALITY_HIGH, getFirstEncodableVideoCodec, getFirstEncodableAudioCodec } = await import("/vendor/mediabunny.js");
    const input = new Input({ source: new BlobSource(file), formats: ALL_FORMATS });
    const track = await input.getPrimaryVideoTrack();
    if (!(await track.canDecode())) throw new Error("цей браузер не вміє читати кодек цього відео,відкрий сайт в хромі,едж чі фаєрфоксі");
    const codec = await getFirstEncodableVideoCodec(["avc", "vp9", "av1", "vp8"], { width: track.displayWidth, height: track.displayHeight });
    if (!codec) throw new Error("цей браузер не вміє кодувати відео");
    const mp4 = codec === "avc";
    const audioCodec = await getFirstEncodableAudioCodec(mp4 ? ["aac", "opus"] : ["opus", "vorbis"]);
    const output = new Output({ format: mp4 ? new Mp4OutputFormat({ fastStart: "in-memory" }) : new WebMOutputFormat(), target: new BufferTarget() });
    const videoSource = new VideoSampleSource({ codec, bitrate: QUALITY_HIGH });
    output.addVideoTrack(videoSource, { rotation: track.rotation });
    const audioSource = audioCodec ? new AudioBufferSource({ codec: audioCodec, bitrate: 160_000 }) : null;
    if (audioSource) output.addAudioTrack(audioSource);
    await output.start();
    const sink = new VideoSampleSink(track);
    const total = ranges.reduce((sum, [from, to]) => sum + to - from, 0);
    let before = 0;
    for (const [from, to] of ranges) {
      for await (const sample of sink.samples(from, to)) {
        if (canceled) {
          sample.close();
          throw new Error("скасовано");
        }
        if (sample.timestamp >= from - 0.001 && sample.timestamp < to) {
          sample.setTimestamp(sample.timestamp - from + before);
          await videoSource.add(sample);
          onProgress(sample.timestamp / total);
        }
        sample.close();
      }
      before += to - from;
    }
    videoSource.close();
    if (audioSource) {
      await audioSource.add(joinAudio(audio, ranges));
      audioSource.close();
    }
    await output.finalize();
    return new Blob([output.target.buffer], { type: mp4 ? "video/mp4" : "video/webm" });
  }

  $("#run").addEventListener("click", async () => {
    canceled = false;
    $("#run").disabled = true;
    $("#cancel").hidden = !hasVideo;
    $("#progress").hidden = false;
    $("#progress").value = 0;
    card.hide();
    const started = performance.now();
    say(status, "ріжу…");
    try {
      blob = hasVideo
        ? await cutVideo((value) => {
            $("#progress").value = value;
            say(status, `ріжу: ${Math.round(value * 100)}%`);
          })
        : await encodeMp3(joinAudio(audio, ranges), 192);
      say(status, "");
      const kept = ranges.reduce((sum, [from, to]) => sum + to - from, 0);
      const extension = blob.type === "video/mp4" ? "mp4" : blob.type === "video/webm" ? "webm" : "mp3";
      card.show({
        blob,
        name: `${baseName(file.name)}-cut.${extension}`,
        title: `${clock(audio.duration)} → ${clock(kept)}`,
        rows: [
          ["вирізано", `${fmtSeconds(audio.duration - kept)} тиші`],
          ["шматків склеєно", ranges.length],
          ["розмір", `${fmtBytes(file.size)} → ${fmtBytes(blob.size)}`],
          ["формат", extension.toUpperCase()],
          ["зроблено за", fmtSeconds((performance.now() - started) / 1000)],
        ],
      });
    } catch (error) {
      say(status, error.message === "скасовано" ? "скасовано" : `не вийшло: ${error.message}`, "error");
    } finally {
      $("#run").disabled = false;
      $("#cancel").hidden = true;
      $("#progress").hidden = true;
    }
  });

  $("#cancel").addEventListener("click", () => (canceled = true));
  update();
}
