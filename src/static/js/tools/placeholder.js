import { render, download, escapeHtml } from "/js/ui.js";
import { saveCanvas } from "/js/lib/canvas.js";

export default function (root) {
  const $ = render(root, `
    <div class="row">
      <div class="field narrow"><label for="width">ширина,px</label><input id="width" type="number" min="1" max="8000" value="1200"></div>
      <div class="field narrow"><label for="height">висота,px</label><input id="height" type="number" min="1" max="8000" value="630"></div>
      <div class="field narrow"><label for="background">фон</label><input id="background" type="color" value="#d9d9d9"></div>
      <div class="field narrow"><label for="color">текст</label><input id="color" type="color" value="#555555"></div>
    </div>
    <div class="field"><label for="text">підпис</label><input id="text" type="text" placeholder="розмір,якшо пусто" autocomplete="off"></div>
    <canvas id="canvas" class="preview"></canvas>
    <div class="actions">
      <button type="button" class="primary" id="png">PNG</button>
      <button type="button" id="jpg">JPG</button>
      <button type="button" id="svg">SVG</button>
    </div>
  `);

  const size = () => [Math.min(8000, Math.max(1, Number($("#width").value) || 1)), Math.min(8000, Math.max(1, Number($("#height").value) || 1))];
  const label = () => $("#text").value.trim() || size().join(" × ");

  function draw() {
    const [width, height] = size();
    const canvas = $("#canvas");
    canvas.width = width;
    canvas.height = height;
    const context = canvas.getContext("2d");
    context.fillStyle = $("#background").value;
    context.fillRect(0, 0, width, height);
    let fontSize = Math.min(height / 4, width / 6);
    context.font = `600 ${fontSize}px system-ui, sans-serif`;
    while (fontSize > 8 && context.measureText(label()).width > width * 0.9) {
      fontSize -= 2;
      context.font = `600 ${fontSize}px system-ui, sans-serif`;
    }
    context.fillStyle = $("#color").value;
    context.textAlign = "center";
    context.textBaseline = "middle";
    context.fillText(label(), width / 2, height / 2);
  }

  root.addEventListener("input", draw);
  $("#png").addEventListener("click", () => saveCanvas($("#canvas"), `placeholder-${size().join("x")}`));
  $("#jpg").addEventListener("click", () => saveCanvas($("#canvas"), `placeholder-${size().join("x")}`, "image/jpeg"));
  $("#svg").addEventListener("click", () => {
    const [width, height] = size();
    const fontSize = Math.round(Math.min(height / 4, width / 6));
    download(`<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}"><rect width="100%" height="100%" fill="${$("#background").value}"/><text x="50%" y="50%" fill="${$("#color").value}" font-family="system-ui, sans-serif" font-weight="600" font-size="${fontSize}" text-anchor="middle" dominant-baseline="middle">${escapeHtml(label())}</text></svg>`, `placeholder-${width}x${height}.svg`, "image/svg+xml");
  });
  draw();
}
