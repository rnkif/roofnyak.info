import { render } from "/js/ui.js";
import { loadImage } from "/js/lib/image.js";
import { saveCanvas, wrapLines, resample, canvasFacts } from "/js/lib/canvas.js";

const font = (size) => `900 ${size}px Impact, "Anton", "Arial Black", sans-serif`;

function caption(context, text, width, height, top) {
  if (!text.trim()) return;
  let size = Math.round(height / 8);
  let lines;
  do {
    context.font = font(size);
    lines = wrapLines(context, text, width * 0.94);
    size -= 2;
  } while (size > 12 && lines.length * size * 1.1 > height * 0.3);
  size += 2;
  context.textAlign = "center";
  context.lineJoin = "round";
  context.lineWidth = Math.max(2, size / 8);
  context.strokeStyle = "#000";
  context.fillStyle = "#fff";
  lines.forEach((line, i) => {
    const y = top ? size * 0.1 + (i + 1) * size * 1.05 : height - size * 0.25 - (lines.length - 1 - i) * size * 1.05;
    context.strokeText(line, width / 2, y);
    context.fillText(line, width / 2, y);
  });
}

export default function (root) {
  const $ = render(root, `
    <file-drop accept="image/*" paste></file-drop>
    <div class="row">
      <div class="field"><label for="top">текст зверху</label><input id="top" type="text" autocomplete="off"></div>
      <div class="field"><label for="bottom">текст знизу</label><input id="bottom" type="text" autocomplete="off"></div>
    </div>
    <label class="check"><input type="checkbox" id="upper" checked> великими буквами</label>
    <canvas id="canvas" class="preview" hidden></canvas>
    <dl class="kv" id="facts"></dl>
    <div class="actions"><button type="button" class="primary" id="save" disabled>завантажити</button></div>
  `);

  let image;

  function draw() {
    if (!image) return;
    const canvas = $("#canvas");
    const source = image.naturalWidth > 1600 ? resample(image, 1600, Math.round((image.naturalHeight * 1600) / image.naturalWidth)) : image;
    canvas.width = source.naturalWidth || source.width;
    canvas.height = source.naturalHeight || source.height;
    const context = canvas.getContext("2d");
    context.drawImage(source, 0, 0);
    const prepare = (text) => ($("#upper").checked ? text.toLocaleUpperCase("uk") : text);
    caption(context, prepare($("#top").value), canvas.width, canvas.height, true);
    caption(context, prepare($("#bottom").value), canvas.width, canvas.height, false);
    canvasFacts($("#facts"), canvas, "image/jpeg");
  }

  $("file-drop").addEventListener("files", async (event) => {
    image = await loadImage(event.detail[0]);
    $("#canvas").hidden = false;
    $("#save").disabled = false;
    draw();
  });
  root.addEventListener("input", draw);
  $("#save").addEventListener("click", () => saveCanvas($("#canvas"), "mem", "image/jpeg"));
}
