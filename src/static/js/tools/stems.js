import { render, say, download, facts, fmtSeconds } from "/js/ui.js";
import { decodeAudio, encodeWav, encodeMp3, sampleRate } from "/js/lib/audio.js";
import { transformers, device, fetchModel, withGpuFallback } from "/js/lib/ml.js";
import { baseName } from "/js/lib/image.js";
import { createSteps } from "/js/lib/steps.js";

const length = 343980;
const overlap = length / 4;
const stride = length - overlap;
const stems = [
  ["vocals", "вокал", 3],
  ["drums", "барабани", 0],
  ["bass", "бас", 1],
  ["other", "решта", 2],
];
const presets = { karaoke: [0, 100, 100, 100], acapella: [100, 0, 0, 0], all: [100, 100, 100, 100], drumless: [100, 0, 100, 100] };
let session;

async function load(onPercent) {
  if (!session) {
    const { ort } = await transformers();
    const model = await fetchModel("/models/timcsy/demucs-web-onnx/htdemucs_embedded.onnx", onPercent);
    session = await ort.InferenceSession.create(model, { executionProviders: [await device(), "wasm"], graphOptimizationLevel: "all" });
  }
  return session;
}

const clock = (seconds) => `${Math.floor(seconds / 60)}:${String(Math.floor(seconds % 60)).padStart(2, "0")}`;

async function separate(buffer, onChunk) {
  const { ort } = await transformers();
  const { prepareModelInput, standaloneMask, standaloneIspec } = await import("/vendor/demucs-web/processor.js");
  const total = buffer.length;
  const left = buffer.getChannelData(0);
  const right = buffer.numberOfChannels > 1 ? buffer.getChannelData(1) : left;
  const outputs = stems.map(() => new AudioBuffer({ numberOfChannels: 2, length: total, sampleRate }));
  const weight = new Float32Array(total);
  const chunks = Math.max(1, Math.ceil(total / stride));
  const segmentLeft = new Float32Array(length);
  const segmentRight = new Float32Array(length);
  for (let i = 0; i < chunks; i++) {
    const start = i * stride;
    const end = Math.min(start + length, total);
    const size = end - start;
    segmentLeft.fill(0);
    segmentRight.fill(0);
    segmentLeft.set(left.subarray(start, end));
    segmentRight.set(right.subarray(start, end));
    const prepared = prepareModelInput(segmentLeft, segmentRight);
    const feeds = {
      input: new ort.Tensor("float32", prepared.waveform, [1, 2, length]),
      x: new ort.Tensor("float32", prepared.magSpec, [1, 4, 2048, 336]),
    };
    const result = await withGpuFallback(async () => (await load(() => {})).run(feeds), () => (session = null));
    const time = result.add_67.data;
    const spectra = standaloneMask(result.output.data);
    const window = new Float32Array(size);
    for (let j = 0; j < size; j++) {
      if (i > 0 && j < overlap) window[j] = j / (overlap - 1);
      else if (end < total && j >= length - overlap) window[j] = (length - 1 - j) / (overlap - 1);
      else window[j] = 1;
      weight[start + j] += window[j];
    }
    stems.forEach(([, , index], s) => {
      const freq = standaloneIspec(spectra[index], length);
      [freq.left, freq.right].forEach((spectral, c) => {
        const target = outputs[s].getChannelData(c);
        const offset = (index * 2 + c) * length;
        for (let j = 0; j < size; j++) target[start + j] += (time[offset + j] + spectral[j]) * window[j];
      });
    });
    onChunk(i + 1, chunks);
    await new Promise((resolve) => setTimeout(resolve));
  }
  for (const output of outputs) {
    for (let c = 0; c < 2; c++) {
      const channel = output.getChannelData(c);
      for (let j = 0; j < total; j++) channel[j] /= Math.max(weight[j], 1e-8);
    }
  }
  return outputs;
}

export default function (root) {
  const $ = render(root, `
    <file-drop accept="audio/*,video/*"></file-drop>
    <ol class="steps" id="steps"></ol>
    <p id="status" class="status" role="status"></p>
    <div id="result" hidden>
      <p class="big" id="headline"></p>
      <dl class="kv" id="facts"></dl>
      <div class="player">
        <button type="button" id="play">грати</button>
        <input type="range" id="seek" min="0" max="1" step="0.1" value="0" aria-label="позиція">
        <span class="time" id="time"></span>
      </div>
      <div class="actions">
        <button type="button" data-preset="karaoke">мінус (без вокалу)</button>
        <button type="button" data-preset="acapella">тільки вокал</button>
        <button type="button" data-preset="drumless">без барабанів</button>
        <button type="button" data-preset="all">все разом</button>
      </div>
      <div class="stem-rows">${stems.map(([id, label], i) => `<label for="gain-${id}">${label}</label><input type="range" id="gain-${id}" data-stem="${i}" min="0" max="150" value="100"><output id="value-${id}">100%</output><button type="button" class="link" data-download="${i}">завантажити</button>`).join("")}</div>
      <div class="row">
        <div class="field narrow"><label for="format">формат</label><select id="format"><option value="mp3">MP3 320</option><option value="wav">WAV</option></select></div>
      </div>
      <div class="actions">
        <button type="button" class="primary" id="mix">завантажити мікс як зараз</button>
        <button type="button" id="zip">всі доріжки в ZIP</button>
      </div>
    </div>
  `);

  const status = $("#status");
  let file;
  let buffers = [];
  let context;
  let gains = [];
  let sources = [];
  let startedAt = 0;
  let position = 0;
  let frame;

  const volume = (i) => Number(root.querySelector(`[data-stem="${i}"]`).value) / 100;
  const duration = () => buffers[0]?.duration ?? 0;
  const now = () => (sources.length ? context.currentTime - startedAt : position);

  function stop() {
    for (const source of sources) {
      source.onended = null;
      source.stop();
    }
    sources = [];
    cancelAnimationFrame(frame);
    $("#play").textContent = "грати";
  }

  function tick() {
    const at = Math.min(now(), duration());
    $("#seek").value = at;
    $("#time").textContent = `${clock(at)} / ${clock(duration())}`;
    if (sources.length) frame = requestAnimationFrame(tick);
  }

  function play() {
    context ??= new AudioContext();
    if (!gains.length) {
      gains = buffers.map((_, i) => {
        const gain = context.createGain();
        gain.gain.value = volume(i);
        gain.connect(context.destination);
        return gain;
      });
    }
    if (position >= duration() - 0.05) position = 0;
    startedAt = context.currentTime - position;
    sources = buffers.map((buffer, i) => {
      const source = context.createBufferSource();
      source.buffer = buffer;
      source.connect(gains[i]);
      source.start(0, position);
      return source;
    });
    sources[0].onended = () => {
      position = 0;
      stop();
      tick();
    };
    $("#play").textContent = "пауза";
    tick();
  }

  function mixdown() {
    const out = new AudioBuffer({ numberOfChannels: 2, length: buffers[0].length, sampleRate });
    for (let c = 0; c < 2; c++) {
      const target = out.getChannelData(c);
      buffers.forEach((buffer, i) => {
        const level = volume(i);
        if (!level) return;
        const source = buffer.getChannelData(c);
        for (let j = 0; j < target.length; j++) target[j] += source[j] * level;
      });
    }
    return out;
  }

  async function encode(buffer) {
    return $("#format").value === "mp3" ? encodeMp3(buffer, 320) : encodeWav(buffer);
  }

  const extension = () => $("#format").value;

  const steps = createSteps($("#steps"));
  let busy = false;

  function loudness(buffer) {
    let sum = 0;
    let count = 0;
    for (let c = 0; c < buffer.numberOfChannels; c++) {
      const data = buffer.getChannelData(c);
      for (let i = 0; i < data.length; i += 16) {
        sum += data[i] * data[i];
        count++;
      }
    }
    const db = 10 * Math.log10(sum / Math.max(1, count) + 1e-12);
    return `${Math.round(db)} дБ${db < -45 ? ",майже нема" : ""}`;
  }

  async function run() {
    if (busy || !file) return;
    busy = true;
    stop();
    $("#result").hidden = true;
    steps.reset();
    const started = performance.now();
    try {
      const reading = steps.add("читаю файл…");
      const audio = await decodeAudio(file);
      if (audio.duration > 600) throw new Error("трек довший за 10 хвилин,на таке браузеру не вистачить памяті");
      reading.done(`файл прочитано,${clock(audio.duration)}`);
      const loading = steps.add("завантажую нейронку…");
      await withGpuFallback(() => load((percent) => loading.set(`качаю нейронку: ${percent}%`)), () => (session = null));
      loading.done("нейронка HT-Demucs готова");
      const splitting = steps.add("розділяю…");
      const splitStarted = performance.now();
      buffers = await separate(audio, (done, total) => {
        const left = ((performance.now() - splitStarted) / done) * (total - done);
        splitting.set(`розділяю: шматок ${done} з ${total}${done < total ? `,лишилось десь ${clock(left / 1000)}` : ""}`);
      });
      const seconds = (performance.now() - splitStarted) / 1000;
      splitting.done("розділено на 4 доріжки");
      gains = [];
      position = 0;
      $("#seek").max = duration();
      tick();
      $("#headline").textContent = `4 доріжки з ${file.name}`;
      facts($("#facts"), [
        ["тривалість", clock(audio.duration)],
        ...stems.map(([, label], i) => [`гучність: ${label}`, loudness(buffers[i])]),
        ["розділено за", fmtSeconds(seconds)],
        ["швидкість", `${(audio.duration / seconds).toFixed(1).replace(".", ",")}× від реального часу`],
      ]);
      $("#result").hidden = false;
      steps.add(`готово за ${fmtSeconds((performance.now() - started) / 1000)}`).done();
    } catch (error) {
      steps.add("").fail(`не вийшло: ${error.message}`);
    } finally {
      busy = false;
    }
  }

  $("file-drop").addEventListener("files", (event) => {
    [file] = event.detail;
    run();
  });

  $("#play").addEventListener("click", () => {
    if (sources.length) {
      position = now();
      stop();
    } else play();
  });

  $("#seek").addEventListener("input", () => {
    const playing = sources.length > 0;
    stop();
    position = Number($("#seek").value);
    if (playing) play();
    else tick();
  });

  function setGain(i, value) {
    const slider = root.querySelector(`[data-stem="${i}"]`);
    slider.value = value;
    $(`#value-${stems[i][0]}`).textContent = `${value}%`;
    if (gains[i]) gains[i].gain.setTargetAtTime(value / 100, context.currentTime, 0.02);
  }

  root.addEventListener("input", (event) => {
    if (event.target.dataset.stem !== undefined) setGain(Number(event.target.dataset.stem), Number(event.target.value));
  });

  root.addEventListener("click", async (event) => {
    const preset = event.target.closest("[data-preset]")?.dataset.preset;
    if (preset) presets[preset].forEach((value, i) => setGain(i, value));
    const index = event.target.closest("[data-download]")?.dataset.download;
    if (index === undefined) return;
    say(status, "кодую…");
    download(await encode(buffers[Number(index)]), `${baseName(file.name)}-${stems[Number(index)][0]}.${extension()}`);
    say(status, "");
  });

  $("#mix").addEventListener("click", async () => {
    say(status, "зводжу і кодую…");
    download(await encode(mixdown()), `${baseName(file.name)}-mix.${extension()}`);
    say(status, "");
  });

  $("#zip").addEventListener("click", async () => {
    const { zipSync } = await import("/vendor/fflate.js");
    const entries = {};
    for (const [i, [id]] of stems.entries()) {
      say(status, `кодую ${i + 1} з ${stems.length}…`);
      entries[`${baseName(file.name)}-${id}.${extension()}`] = [new Uint8Array(await (await encode(buffers[i])).arrayBuffer()), { level: 0 }];
    }
    download(new Blob([zipSync(entries)], { type: "application/zip" }), `${baseName(file.name)}-stems.zip`);
    say(status, "");
  });
}
