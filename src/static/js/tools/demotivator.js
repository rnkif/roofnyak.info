import { render } from "/js/ui.js";
import { loadImage } from "/js/lib/image.js";
import { saveCanvas, wrapLines, resample, canvasFacts } from "/js/lib/canvas.js";

export default function (root) {
  const $ = render(root, `
    <file-drop accept="image/*" paste></file-drop>
    <div class="field"><label for="title">заголовок</label><input id="title" type="text" autocomplete="off"></div>
    <div class="field"><label for="subtitle">підпис</label><input id="subtitle" type="text" autocomplete="off"></div>
    <canvas id="canvas" class="preview" hidden></canvas>
    <dl class="kv" id="facts"></dl>
    <div class="actions"><button type="button" class="primary" id="save" disabled>завантажити</button></div>
  `);

  let image;

  function draw() {
    if (!image) return;
    const inner = image.naturalWidth > 1200 ? resample(image, 1200, Math.round((image.naturalHeight * 1200) / image.naturalWidth)) : image;
    const width = inner.naturalWidth || inner.width;
    const height = inner.naturalHeight || inner.height;
    const pad = Math.round(width * 0.09);
    const gap = Math.max(3, Math.round(width / 160));
    const titleSize = Math.round(width / 11);
    const subtitleSize = Math.round(width / 26);
    const canvas = $("#canvas");
    const measure = canvas.getContext("2d");
    measure.font = `${titleSize}px "Times New Roman", Times, serif`;
    const titleLines = $("#title").value.trim() ? wrapLines(measure, $("#title").value, width + pad) : [];
    measure.font = `${subtitleSize}px "Times New Roman", Times, serif`;
    const subtitleLines = $("#subtitle").value.trim() ? wrapLines(measure, $("#subtitle").value, width + pad) : [];
    canvas.width = width + pad * 2;
    canvas.height = pad + height + pad * 0.6 + titleLines.length * titleSize * 1.15 + subtitleLines.length * subtitleSize * 1.3 + pad * 0.6;
    const context = canvas.getContext("2d");
    context.fillStyle = "#000";
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.strokeStyle = "#fff";
    context.lineWidth = gap / 1.5;
    context.strokeRect(pad - gap * 2, pad - gap * 2, width + gap * 4, height + gap * 4);
    context.drawImage(inner, pad, pad, width, height);
    context.fillStyle = "#fff";
    context.textAlign = "center";
    let y = pad + height + pad * 0.6;
    context.font = `${titleSize}px "Times New Roman", Times, serif`;
    for (const line of titleLines) {
      y += titleSize;
      context.fillText(line, canvas.width / 2, y);
      y += titleSize * 0.15;
    }
    context.font = `${subtitleSize}px "Times New Roman", Times, serif`;
    for (const line of subtitleLines) {
      y += subtitleSize * 1.3;
      context.fillText(line, canvas.width / 2, y);
    }
    canvasFacts($("#facts"), canvas, "image/jpeg");
  }

  $("file-drop").addEventListener("files", async (event) => {
    image = await loadImage(event.detail[0]);
    $("#canvas").hidden = false;
    $("#save").disabled = false;
    draw();
  });
  root.addEventListener("input", draw);
  $("#save").addEventListener("click", () => saveCanvas($("#canvas"), "demotivator", "image/jpeg"));
}
