import { render, say, download, stored, store, facts, fmtSeconds } from "/js/ui.js";
import { createSteps } from "/js/lib/steps.js";
import { plural } from "/js/lib/plural.js";
import { baseName } from "/js/lib/image.js";
import { fmtTime } from "/js/lib/media.js";
import { decodeAudio } from "/js/lib/audio.js";
import { transformers, fetchModel } from "/js/lib/ml.js";

const rate = 22050;
const hop = 256;
const fps = Math.floor(rate / hop);
const windowSamples = rate * 2 - hop;
const windowFrames = fps * 2;
const overlapFrames = 30;
const overlapSamples = overlapFrames * hop;
const hopSamples = windowSamples - overlapSamples;
const windowOffset = (hop / rate) * (windowFrames - windowSamples / hop) + 0.0018;
const names = ["до", "до♯", "ре", "ре♯", "мі", "фа", "фа♯", "соль", "соль♯", "ля", "ля♯", "сі"];
const majorProfile = [6.35, 2.23, 3.48, 2.33, 4.38, 4.09, 2.52, 5.19, 2.39, 3.66, 2.29, 2.88];
const minorProfile = [6.33, 2.68, 3.52, 5.38, 2.6, 3.53, 2.54, 4.75, 3.98, 2.69, 3.34, 3.17];
let session;

async function load() {
  if (!session) {
    const { ort } = await transformers();
    session = await ort.InferenceSession.create(await fetchModel("/models/spotify-basic-pitch/nmp.onnx", () => {}), { executionProviders: ["wasm"] });
  }
  return session;
}

async function mono22k(file) {
  const buffer = file instanceof AudioBuffer ? file : await decodeAudio(file);
  const context = new OfflineAudioContext(1, Math.ceil(buffer.duration * rate), rate);
  const source = context.createBufferSource();
  source.buffer = buffer;
  source.connect(context.destination);
  source.start();
  return (await context.startRendering()).getChannelData(0);
}

async function infer(samples, onProgress) {
  const { ort } = await transformers();
  const model = await load();
  const padded = new Float32Array(overlapSamples / 2 + samples.length);
  padded.set(samples, overlapSamples / 2);
  const windows = Math.ceil(padded.length / hopSamples);
  const total = Math.floor(samples.length * (fps / rate));
  const frames = [];
  const onsets = [];
  const batch = 4;
  for (let first = 0; first < windows && frames.length < total; first += batch) {
    const count = Math.min(batch, windows - first);
    const input = new Float32Array(count * windowSamples);
    for (let w = 0; w < count; w++) {
      const start = (first + w) * hopSamples;
      input.set(padded.subarray(start, Math.min(padded.length, start + windowSamples)), w * windowSamples);
    }
    const out = await model.run({ "serving_default_input_2:0": new ort.Tensor("float32", input, [count, windowSamples, 1]) });
    const note = out["StatefulPartitionedCall:1"].data;
    const onset = out["StatefulPartitionedCall:2"].data;
    for (let w = 0; w < count; w++) {
      for (let f = overlapFrames / 2; f < windowFrames - overlapFrames / 2 && frames.length < total; f++) {
        const offset = (w * windowFrames + f) * 88;
        frames.push(Float32Array.from(note.subarray(offset, offset + 88)));
        onsets.push(Float32Array.from(onset.subarray(offset, offset + 88)));
      }
    }
    onProgress(Math.min(1, (first + count) / windows));
    await new Promise((resolve) => setTimeout(resolve));
  }
  return { frames, onsets };
}

function globalMax(rows) {
  let max = 0;
  for (const row of rows) for (const value of row) if (value > max) max = value;
  return max;
}

function inferredOnsets(onsets, frames) {
  const n = frames.length;
  const diff = frames.map(() => new Float32Array(88));
  for (let r = 2; r < n; r++) {
    for (let c = 0; c < 88; c++) {
      const d1 = frames[r][c] - frames[r - 1][c];
      const d2 = frames[r][c] - frames[r - 2][c];
      diff[r][c] = Math.max(0, Math.min(d1, d2));
    }
  }
  const onsetMax = globalMax(onsets);
  const diffMax = globalMax(diff) || 1;
  return onsets.map((row, r) => row.map((value, c) => Math.max(value, (onsetMax * diff[r][c]) / diffMax)));
}

function extractNotes(frames, onsetsRaw, { onsetThresh, frameThresh, minNoteLen }) {
  const n = frames.length;
  if (n < 3) return [];
  const onsets = inferredOnsets(onsetsRaw, frames);
  const starts = [];
  for (let c = 0; c < 88; c++) {
    for (let r = 0; r < n; r++) {
      const value = onsets[r][c];
      if (value <= onsetThresh) continue;
      if ((r > 0 && onsets[r - 1][c] >= value) || (r < n - 1 && onsets[r + 1][c] >= value)) continue;
      starts.push([r, c]);
    }
  }
  starts.sort((a, b) => a[0] - b[0] || a[1] - b[1]).reverse();
  const energy = frames.map((row) => Float32Array.from(row));
  const clear = (i, c) => {
    energy[i][c] = 0;
    if (c < 87) energy[i][c + 1] = 0;
    if (c > 0) energy[i][c - 1] = 0;
  };
  const notes = [];
  for (const [start, c] of starts) {
    if (start >= n - 1) continue;
    let i = start + 1;
    let k = 0;
    while (i < n - 1 && k < 11) {
      k = energy[i][c] < frameThresh ? k + 1 : 0;
      i++;
    }
    i -= k;
    if (i - start <= minNoteLen) continue;
    for (let j = start; j < i; j++) clear(j, c);
    let sum = 0;
    for (let j = start; j < i; j++) sum += frames[j][c];
    notes.push({ start, length: i - start, pitch: c + 21, amplitude: sum / (i - start) });
  }
  const peaks = [];
  for (let r = 0; r < n; r++) for (let col = 0; col < 88; col++) if (energy[r][col] > frameThresh) peaks.push([energy[r][col], r, col]);
  peaks.sort((a, b) => b[0] - a[0] || a[1] - b[1] || a[2] - b[2]);
  for (const [value, mid, c] of peaks) {
    if (energy[mid][c] !== value) continue;
    energy[mid][c] = 0;
    let i = mid + 1;
    let k = 0;
    while (i < n - 1 && k < 11) {
      k = energy[i][c] < frameThresh ? k + 1 : 0;
      clear(i, c);
      i++;
    }
    const end = i - 1 - k;
    i = mid - 1;
    k = 0;
    while (i > 0 && k < 11) {
      k = energy[i][c] < frameThresh ? k + 1 : 0;
      clear(i, c);
      i--;
    }
    const start = i + 1 + k;
    if (end - start <= minNoteLen) continue;
    let sum = 0;
    for (let j = start; j < end; j++) sum += frames[j][c];
    notes.push({ start, length: end - start, pitch: c + 21, amplitude: sum / (end - start) });
  }
  const time = (frame) => (frame * hop) / rate - windowOffset * Math.floor(frame / windowFrames);
  return notes
    .map((note) => ({ pitch: note.pitch, velocity: Math.max(1, Math.min(127, Math.round(note.amplitude * 127))), start: time(note.start), duration: time(note.start + note.length) - time(note.start) }))
    .sort((a, b) => a.start - b.start || a.pitch - b.pitch);
}

function polyphony(notes) {
  const edges = notes.flatMap((note) => [[note.start, 1], [note.start + note.duration, -1]]).sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  let now = 0;
  let most = 0;
  for (const [, change] of edges) {
    now += change;
    most = Math.max(most, now);
  }
  return most;
}

function key(notes) {
  const histogram = new Array(12).fill(0);
  for (const note of notes) histogram[note.pitch % 12] += note.duration * note.velocity;
  if (!histogram.some(Boolean)) return "";
  const correlate = (profile, tonic) => {
    const xs = histogram.map((_, i) => histogram[(i + tonic) % 12]);
    const mx = xs.reduce((a, b) => a + b) / 12;
    const my = profile.reduce((a, b) => a + b) / 12;
    let num = 0;
    let dx = 0;
    let dy = 0;
    for (let i = 0; i < 12; i++) {
      num += (xs[i] - mx) * (profile[i] - my);
      dx += (xs[i] - mx) ** 2;
      dy += (profile[i] - my) ** 2;
    }
    return num / Math.sqrt(dx * dy);
  };
  let best = { score: -Infinity, label: "" };
  for (let tonic = 0; tonic < 12; tonic++) {
    for (const [profile, mode] of [[majorProfile, "мажор"], [minorProfile, "мінор"]]) {
      const score = correlate(profile, tonic);
      if (score > best.score) best = { score, label: `${names[tonic]} ${mode}` };
    }
  }
  return best.label;
}

function midiFile(notes) {
  const ppq = 480;
  const perSecond = ppq * 2;
  const events = [];
  for (const note of notes) {
    const on = Math.round(note.start * perSecond);
    events.push([on, 1, 0x90, note.pitch, note.velocity], [Math.max(on + 1, Math.round((note.start + note.duration) * perSecond)), 0, 0x80, note.pitch, 0]);
  }
  events.sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  const varLen = (value) => {
    const bytes = [value & 0x7f];
    while ((value >>= 7)) bytes.unshift((value & 0x7f) | 0x80);
    return bytes;
  };
  const track = [0, 0xff, 0x51, 3, 0x07, 0xa1, 0x20];
  let last = 0;
  for (const [tick, , status, pitch, velocity] of events) {
    track.push(...varLen(tick - last), status, pitch, velocity);
    last = tick;
  }
  track.push(0, 0xff, 0x2f, 0);
  const header = [0x4d, 0x54, 0x68, 0x64, 0, 0, 0, 6, 0, 0, 0, 1, ppq >> 8, ppq & 0xff];
  const length = track.length;
  return new Blob([new Uint8Array([...header, 0x4d, 0x54, 0x72, 0x6b, length >>> 24, (length >> 16) & 0xff, (length >> 8) & 0xff, length & 0xff, ...track])], { type: "audio/midi" });
}

export default function (root) {
  const settings = stored("audio-midi.settings", { onset: 0.5, frame: 0.3, min: 11 });
  const $ = render(root, `
    <file-drop accept="audio/*,video/*"></file-drop>
    <div class="actions"><button type="button" id="record">наспівати в мікрофон</button></div>
    <ol class="steps" id="steps"></ol>
    <p id="status" class="status" role="status"></p>
    <div id="result" hidden>
      <p class="big" id="headline"></p>
      <div class="player">
        <button type="button" class="primary" id="play-notes">грати ноти</button>
        <button type="button" id="play-original">грати оригінал</button>
        <button type="button" id="play-both">разом</button>
        <button type="button" id="stop">стоп</button>
      </div>
      <div class="roll-wrap"><canvas id="roll"></canvas></div>
      <div class="row">
        <div class="field"><label for="onset">чутливість до нових нот: <span id="onset-value"></span></label><input id="onset" type="range" min="0.1" max="0.9" step="0.05" value="${settings.onset}"></div>
        <div class="field"><label for="frame">поріг тихих нот: <span id="frame-value"></span></label><input id="frame" type="range" min="0.1" max="0.6" step="0.05" value="${settings.frame}"></div>
        <div class="field"><label for="min">найкоротша нота: <span id="min-value"></span></label><input id="min" type="range" min="2" max="30" step="1" value="${settings.min}"></div>
      </div>
      <dl class="kv" id="facts"></dl>
      <div class="actions"><button type="button" class="primary" id="save">завантажити MIDI</button></div>
    </div>
  `);

  const status = $("#status");
  const steps = createSteps($("#steps"));
  const roll = $("#roll");
  let seconds = 0;
  let name = "melody";
  let model = null;
  let notes = [];
  let original = null;
  let context;
  let playing = [];
  let playStart = 0;
  let frame;
  let recorder;

  const current = () => ({ onsetThresh: 1 - Number($("#onset").value), frameThresh: Number($("#frame").value), minNoteLen: Number($("#min").value) });

  function labels() {
    $("#onset-value").textContent = `${Math.round(Number($("#onset").value) * 100)}%`;
    $("#frame-value").textContent = Number($("#frame").value).toFixed(2);
    $("#min-value").textContent = `${Math.round((Number($("#min").value) / fps) * 1000)} мс`;
  }

  function draw(playhead = null) {
    if (!model) return;
    const duration = original.duration;
    const width = Math.max(roll.parentElement.clientWidth, Math.ceil(duration * 60));
    const height = 320;
    roll.width = width * devicePixelRatio;
    roll.height = height * devicePixelRatio;
    roll.style.width = `${width}px`;
    const c = roll.getContext("2d");
    c.scale(devicePixelRatio, devicePixelRatio);
    const pitches = notes.map((note) => note.pitch);
    const low = Math.max(21, Math.min(...pitches, 60) - 3);
    const high = Math.min(108, Math.max(...pitches, 72) + 3);
    const row = height / (high - low + 1);
    for (let p = low; p <= high; p++) {
      c.fillStyle = [1, 3, 6, 8, 10].includes(p % 12) ? "#161616" : "#1d1d1d";
      c.fillRect(0, height - (p - low + 1) * row, width, row);
      if (p % 12 === 0) {
        c.fillStyle = "#555";
        c.font = "10px system-ui, sans-serif";
        c.fillText(`до${Math.floor(p / 12) - 1}`, 4, height - (p - low) * row - 2);
      }
    }
    c.fillStyle = "#333";
    for (let s = 0; s < duration; s++) c.fillRect((s / duration) * width, 0, 1, height);
    for (const note of notes) {
      c.fillStyle = `hsl(272 100% ${45 + (note.velocity / 127) * 30}%)`;
      c.fillRect((note.start / duration) * width, height - (note.pitch - low + 1) * row + 1, Math.max(2, (note.duration / duration) * width), Math.max(2, row - 2));
    }
    if (playhead !== null) {
      c.fillStyle = "#fff";
      c.fillRect((playhead / duration) * width, 0, 2, height);
      const wrap = roll.parentElement;
      const x = (playhead / duration) * width;
      if (x > wrap.scrollLeft + wrap.clientWidth - 40 || x < wrap.scrollLeft) wrap.scrollLeft = x - 40;
    }
  }

  function refresh() {
    labels();
    if (!model) return;
    store("audio-midi.settings", { onset: Number($("#onset").value), frame: Number($("#frame").value), min: Number($("#min").value) });
    notes = extractNotes(model.frames, model.onsets, current());
    const found = key(notes);
    const label = (pitch) => `${names[pitch % 12]}${Math.floor(pitch / 12) - 1}`;
    const pitches = notes.map((note) => note.pitch);
    $("#headline").textContent = notes.length ? `${notes.length} ${plural(notes.length, "нота", "ноти", "нот")}${found ? ` · ${found}` : ""}` : "нот не знайшов,підніми чутливість";
    facts($("#facts"), [
      ["тривалість", fmtTime(original.duration)],
      ["діапазон", notes.length ? `${label(Math.min(...pitches))} - ${label(Math.max(...pitches))}` : ""],
      ["тональність", found ? `схожа на ${found}` : ""],
      ["найдовша нота", notes.length ? fmtSeconds(Math.max(...notes.map((note) => note.duration))) : ""],
      ["одночасно звучить", notes.length ? `до ${polyphony(notes)} нот` : ""],
      ["нейронка", "Spotify Basic Pitch"],
      ["розпізнано за", fmtSeconds(seconds)],
    ]);
    draw();
  }

  async function analyze(source) {
    stop();
    $("#result").hidden = true;
    steps.reset();
    say(status, "");
    try {
      const reading = steps.add("слухаю файл…");
      original = source instanceof AudioBuffer ? source : await decodeAudio(source);
      if (original.duration > 600) throw new Error("довше 10 хвилин не беру");
      const samples = await mono22k(original);
      reading.done(`звук прочитано,${fmtTime(original.duration)}`);
      const finding = steps.add("нейронка шукає ноти…");
      const started = performance.now();
      await new Promise((resolve) => setTimeout(resolve, 16));
      model = await infer(samples, (value) => finding.set(`нейронка шукає ноти: ${Math.round(value * 100)}%`));
      seconds = (performance.now() - started) / 1000;
      finding.done("ноти знайдено");
      $("#result").hidden = false;
      refresh();
      say(status, notes.length ? "крути повзунки,ноти перераховуються одразу" : "");
    } catch (error) {
      steps.add("").fail(`не вийшло: ${error.message}`);
    }
  }

  function stop() {
    for (const node of playing) {
      try {
        node.stop();
      } catch {}
    }
    playing = [];
    cancelAnimationFrame(frame);
    if (model) draw();
  }

  function play(withNotes, withOriginal) {
    stop();
    context ??= new AudioContext();
    const at = context.currentTime + 0.05;
    playStart = at;
    const master = context.createGain();
    master.gain.value = 0.25;
    master.connect(context.destination);
    if (withOriginal) {
      const source = context.createBufferSource();
      source.buffer = original;
      const gain = context.createGain();
      gain.gain.value = withNotes ? 0.5 : 1;
      source.connect(gain).connect(context.destination);
      source.start(at);
      playing.push(source);
    }
    if (withNotes) {
      for (const note of notes) {
        const osc = context.createOscillator();
        const env = context.createGain();
        osc.type = "triangle";
        osc.frequency.value = 440 * 2 ** ((note.pitch - 69) / 12);
        const start = at + note.start;
        const end = start + Math.max(0.05, note.duration);
        env.gain.setValueAtTime(0, start);
        env.gain.linearRampToValueAtTime(note.velocity / 127, start + 0.01);
        env.gain.setTargetAtTime(0, end - 0.02, 0.03);
        osc.connect(env).connect(master);
        osc.start(start);
        osc.stop(end + 0.2);
        playing.push(osc);
      }
    }
    const tick = () => {
      const t = context.currentTime - playStart;
      if (t > original.duration) return stop();
      draw(Math.max(0, t));
      frame = requestAnimationFrame(tick);
    };
    tick();
  }

  $("file-drop").addEventListener("files", (event) => {
    name = baseName(event.detail[0].name);
    analyze(event.detail[0]);
  });

  $("#record").addEventListener("click", async () => {
    if (recorder?.state === "recording") {
      recorder.stop();
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: false, noiseSuppression: false } });
      const chunks = [];
      recorder = new MediaRecorder(stream);
      recorder.ondataavailable = (event) => chunks.push(event.data);
      recorder.onstop = async () => {
        stream.getTracks().forEach((track) => track.stop());
        $("#record").textContent = "наспівати в мікрофон";
        $("#record").classList.remove("recording");
        name = "humming";
        analyze(new File([new Blob(chunks, { type: recorder.mimeType })], "humming.webm"));
      };
      recorder.start();
      $("#record").textContent = "● пишу… натисни щоб зупинити";
      $("#record").classList.add("recording");
      say(status, "співай чі грай,потім натисни ще раз");
    } catch {
      say(status, "мікрофон не дали", "error");
    }
  });

  root.addEventListener("input", (event) => {
    if (event.target.type === "range") refresh();
  });
  $("#play-notes").addEventListener("click", () => play(true, false));
  $("#play-original").addEventListener("click", () => play(false, true));
  $("#play-both").addEventListener("click", () => play(true, true));
  $("#stop").addEventListener("click", stop);
  $("#save").addEventListener("click", () => download(midiFile(notes), `${name}.mid`));
  labels();
}
