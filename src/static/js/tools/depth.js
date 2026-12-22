import { render, say, download, stored, store, facts, fmtSeconds } from "/js/ui.js";
import { createSteps } from "/js/lib/steps.js";
import { loadImage, canvasBlob, baseName } from "/js/lib/image.js";
import { transformers, device, downloadProgress, withGpuFallback } from "/js/lib/ml.js";

const maxSide = 1600;
let estimator;

const vertexShader = `
attribute vec2 position;
varying vec2 uv;
void main() {
  uv = vec2(position.x * 0.5 + 0.5, 0.5 - position.y * 0.5);
  gl_Position = vec4(position, 0.0, 1.0);
}`;

const fragmentShader = `
precision mediump float;
uniform sampler2D picture;
uniform sampler2D depth;
uniform vec2 offset;
varying vec2 uv;
void main() {
  float near = texture2D(depth, uv).r;
  gl_FragColor = texture2D(picture, uv + offset * (near - 0.5));
}`;

async function load(onPercent) {
  if (!estimator) {
    const { pipeline } = await transformers();
    const target = await device();
    estimator = await pipeline("depth-estimation", "onnx-community/depth-anything-v2-small", {
      device: target,
      dtype: target === "webgpu" ? "fp16" : "fp32",
      progress_callback: downloadProgress(onPercent),
    });
  }
  return estimator;
}

function viewer(canvas, picture, depthMap) {
  const gl = canvas.getContext("webgl", { preserveDrawingBuffer: true });
  const program = gl.createProgram();
  for (const [type, source] of [[gl.VERTEX_SHADER, vertexShader], [gl.FRAGMENT_SHADER, fragmentShader]]) {
    const shader = gl.createShader(type);
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    gl.attachShader(program, shader);
  }
  gl.linkProgram(program);
  gl.useProgram(program);
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
  const position = gl.getAttribLocation(program, "position");
  gl.enableVertexAttribArray(position);
  gl.vertexAttribPointer(position, 2, gl.FLOAT, false, 0, 0);
  [picture, depthMap].forEach((source, unit) => {
    gl.activeTexture(gl.TEXTURE0 + unit);
    gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, source);
  });
  gl.uniform1i(gl.getUniformLocation(program, "picture"), 0);
  gl.uniform1i(gl.getUniformLocation(program, "depth"), 1);
  const offset = gl.getUniformLocation(program, "offset");
  return (x, y) => {
    gl.viewport(0, 0, canvas.width, canvas.height);
    gl.uniform2f(offset, x, y);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
  };
}

export default function (root) {
  const $ = render(root, `
    <file-drop accept="image/*" paste></file-drop>
    <ol class="steps" id="steps"></ol>
    <p id="status" class="status" role="status"></p>
    <div id="result" hidden>
      <p class="big">води мишкою чі пальцем по картинці</p>
      <canvas id="view" class="depth-view"></canvas>
      <div class="field">
        <label for="strength">сила 3D: <span id="strength-value"></span></label>
        <input id="strength" type="range" min="1" max="10" value="${stored("depth.strength", 4)}">
      </div>
      <div class="actions">
        <button type="button" id="video">завантажити відео</button>
        <button type="button" id="save-depth">завантажити карту глибини</button>
      </div>
      <dl class="kv" id="facts"></dl>
      <img id="map" class="depth-map" alt="карта глибини: світле ближче,темне далі">
    </div>
  `);

  const status = $("#status");
  const steps = createSteps($("#steps"));
  const view = $("#view");
  let file;
  let draw;
  let depthBlob;
  let pointer = null;
  let frame;

  const strength = () => Number($("#strength").value) * 0.012;

  function animate(time) {
    const [x, y] = pointer ?? [Math.cos(time / 900), Math.sin(time / 900)];
    draw(x * strength(), y * strength());
    frame = requestAnimationFrame(animate);
  }

  function updateStrength() {
    $("#strength-value").textContent = $("#strength").value;
    store("depth.strength", Number($("#strength").value));
  }

  let busy = false;

  $("file-drop").addEventListener("files", (event) => {
    [file] = event.detail;
    run();
  });

  async function run() {
    if (busy) return;
    busy = true;
    steps.reset();
    $("#result").hidden = true;
    const started = performance.now();
    try {
      const image = await loadImage(file);
      const loading = steps.add("завантажую нейронку…");
      const progress = (percent) => loading.set(`качаю нейронку: ${percent}%`);
      await withGpuFallback(() => load(progress), () => (estimator = null));
      loading.done("нейронка Depth Anything готова");
      const thinking = steps.add("рахую глибину…");
      await new Promise((resolve) => setTimeout(resolve, 16));
      const scale = Math.min(1, maxSide / Math.max(image.naturalWidth, image.naturalHeight));
      const picture = document.createElement("canvas");
      picture.width = Math.round(image.naturalWidth * scale);
      picture.height = Math.round(image.naturalHeight * scale);
      picture.getContext("2d").drawImage(image, 0, 0, picture.width, picture.height);
      const { RawImage } = await transformers();
      const { depth } = await withGpuFallback(async () => (await load(progress))(RawImage.fromCanvas(picture)), () => (estimator = null));
      const raw = document.createElement("canvas");
      raw.width = depth.width;
      raw.height = depth.height;
      raw.getContext("2d").drawImage(await depth.toCanvas(), 0, 0);
      thinking.done("глибину пораховано");
      depthBlob = await canvasBlob(raw);
      $("#map").src = URL.createObjectURL(depthBlob);
      const smooth = document.createElement("canvas");
      smooth.width = picture.width;
      smooth.height = picture.height;
      const smoothContext = smooth.getContext("2d");
      smoothContext.filter = `blur(${Math.max(1, Math.round(picture.width / 400))}px)`;
      smoothContext.drawImage(raw, 0, 0, smooth.width, smooth.height);
      view.width = picture.width;
      view.height = picture.height;
      draw = viewer(view, picture, smooth);
      $("#result").hidden = false;
      cancelAnimationFrame(frame);
      if (matchMedia("(prefers-reduced-motion: reduce)").matches) draw(0, 0);
      else frame = requestAnimationFrame(animate);
      steps.add(`готово за ${fmtSeconds((performance.now() - started) / 1000)}`).done();
      facts($("#facts"), [
        ["картинка", `${image.naturalWidth} × ${image.naturalHeight}`],
        ["3D рахується в", `${picture.width} × ${picture.height}`],
        ["карта глибини", `${depth.width} × ${depth.height},світле ближче,темне далі`],
        ["нейронка", "Depth Anything V2 small"],
        ["відео", "4 секунди обертання,WebM"],
      ]);
    } catch (error) {
      steps.add("").fail(`не вийшло: ${error.message}`);
    } finally {
      busy = false;
    }
  }

  view.addEventListener("pointermove", (event) => {
    const rect = view.getBoundingClientRect();
    pointer = [((event.clientX - rect.left) / rect.width) * 2 - 1, ((event.clientY - rect.top) / rect.height) * 2 - 1];
    if (!frame) draw(pointer[0] * strength(), pointer[1] * strength());
  });
  view.addEventListener("pointerleave", () => {
    pointer = null;
  });

  $("#strength").addEventListener("input", updateStrength);
  $("#save-depth").addEventListener("click", () => download(depthBlob, `${baseName(file.name)}-depth.png`));

  $("#video").addEventListener("click", () => {
    const recorder = new MediaRecorder(view.captureStream(30), { mimeType: "video/webm" });
    const chunks = [];
    recorder.addEventListener("dataavailable", (event) => chunks.push(event.data));
    recorder.addEventListener("stop", () => {
      $("#video").disabled = false;
      say(status, "");
      download(new Blob(chunks, { type: "video/webm" }), `${baseName(file.name)}-3d.webm`);
    });
    $("#video").disabled = true;
    const saved = pointer;
    pointer = null;
    const start = performance.now();
    cancelAnimationFrame(frame);
    const orbit = (time) => {
      const t = ((time - start) / 4000) * Math.PI * 2;
      draw(Math.cos(t) * strength(), Math.sin(t) * strength());
      say(status, `записую відео: лишилось ${Math.max(0, Math.ceil((4000 - (time - start)) / 1000))} с`);
      if (time - start < 4000) requestAnimationFrame(orbit);
      else {
        recorder.stop();
        pointer = saved;
        frame = requestAnimationFrame(animate);
      }
    };
    recorder.start();
    requestAnimationFrame(orbit);
  });

  updateStrength();
}
