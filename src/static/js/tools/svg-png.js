import { canvasFacts } from "/js/lib/canvas.js";
import { render, say, debounce, download, fmtBytes, fmtNumber } from "/js/ui.js";
import { loadImage, canvasBlob, baseName } from "/js/lib/image.js";

function length(value) {
  const match = /^\s*([\d.]+)\s*(px)?\s*$/.exec(value ?? "");
  return match ? Number(match[1]) : null;
}

function readSvg(text) {
  const document = new DOMParser().parseFromString(text, "image/svg+xml");
  const svg = document.documentElement;
  if (svg.nodeName !== "svg" || document.querySelector("parsererror")) throw new Error("Це не схоже на SVG. Перевір, що код починається з <svg і закритий правильно.");
  const viewBox = (svg.getAttribute("viewBox") ?? "").split(/[\s,]+/).map(Number);
  let width = length(svg.getAttribute("width"));
  let height = length(svg.getAttribute("height"));
  if (viewBox.length === 4 && viewBox[2] > 0 && viewBox[3] > 0) {
    if (!width && !height) [width, height] = [viewBox[2], viewBox[3]];
    else if (!width) width = (height * viewBox[2]) / viewBox[3];
    else if (!height) height = (width * viewBox[3]) / viewBox[2];
  }
  return { svg, width: width || 300, height: height || 150 };
}

export default function (root) {
  const $ = render(root, `
    <file-drop accept=".svg,image/svg+xml"></file-drop>
    <div class="field">
      <label for="code">Або встав код SVG</label>
      <textarea id="code" rows="5" class="mono" spellcheck="false" placeholder="&lt;svg xmlns=&quot;http://www.w3.org/2000/svg&quot; viewBox=&quot;0 0 24 24&quot;&gt;…&lt;/svg&gt;"></textarea>
    </div>
    <div class="row">
      <div class="field narrow">
        <label for="width">Ширина, px</label>
        <input id="width" type="text" inputmode="numeric" autocomplete="off">
      </div>
      <div class="field narrow">
        <label for="height">Висота, px</label>
        <input id="height" type="text" inputmode="numeric" autocomplete="off">
      </div>
      <div class="field narrow">
        <label for="background">Фон</label>
        <input id="background" type="color" value="#ffffff">
      </div>
      <div class="field">
        <label class="check"><input type="checkbox" id="transparent" checked> Прозорий фон</label>
      </div>
    </div>
    <canvas id="preview" class="preview" hidden></canvas>
    <dl class="kv" id="facts"></dl>
    <div class="actions">
      <button type="button" class="primary" id="save" disabled>Завантажити PNG</button>
    </div>
    <p id="status" class="status" role="status"></p>
  `);

  const status = $("#status");
  const canvas = $("#preview");
  let source = null;
  let name = "image";

  async function draw() {
    if (!source) return;
    const width = Math.round(parseFloat($("#width").value));
    const height = Math.round(parseFloat($("#height").value));
    if (!(width > 0 && height > 0) || width > 16384 || height > 16384) {
      say(status, "Ширина і висота мають бути від 1 до 16 384 пікселів.", "error");
      return;
    }
    source.svg.setAttribute("width", width);
    source.svg.setAttribute("height", height);
    if (!source.svg.getAttribute("viewBox")) source.svg.setAttribute("viewBox", `0 0 ${source.width} ${source.height}`);
    const markup = new XMLSerializer().serializeToString(source.svg);
    try {
      const image = await loadImage(new File([markup], `${name}.svg`, { type: "image/svg+xml" }));
      canvas.width = width;
      canvas.height = height;
      const context = canvas.getContext("2d");
      if (!$("#transparent").checked) {
        context.fillStyle = $("#background").value;
        context.fillRect(0, 0, width, height);
      }
      context.drawImage(image, 0, 0, width, height);
      canvas.hidden = false;
      $("#save").disabled = false;
      say(status, "");
      canvasFacts($("#facts"), canvas, "image/png", [["SVG", `${Math.round(source.width)} × ${Math.round(source.height)},${fmtBytes(markup.length)}`], ["масштаб", `×${fmtNumber(width / source.width, 2)}`], ["фон", $("#transparent").checked ? "прозорий" : $("#background").value]]);
    } catch {
      say(status, "Браузер не зміг намалювати цей SVG. Можливо, в ньому зовнішні картинки чи шрифти.", "error");
    }
  }

  function load(text) {
    try {
      source = readSvg(text);
    } catch (error) {
      source = null;
      canvas.hidden = true;
      $("#save").disabled = true;
      say(status, error.message, "error");
      return;
    }
    $("#width").value = Math.round(source.width);
    $("#height").value = Math.round(source.height);
    draw();
  }

  $("file-drop").addEventListener("files", async (event) => {
    const [file] = event.detail;
    name = baseName(file.name);
    $("#code").value = await file.text();
    load($("#code").value);
  });

  $("#code").addEventListener(
    "input",
    debounce(() => {
      name = "image";
      load($("#code").value);
    }, 400),
  );

  $("#width").addEventListener("input", () => {
    const width = parseFloat($("#width").value);
    if (source && width > 0) $("#height").value = Math.round((width * source.height) / source.width);
    draw();
  });

  $("#height").addEventListener("input", () => {
    const height = parseFloat($("#height").value);
    if (source && height > 0) $("#width").value = Math.round((height * source.width) / source.height);
    draw();
  });

  root.addEventListener("input", (event) => {
    if (event.target.matches("#background, #transparent")) draw();
  });

  $("#save").addEventListener("click", async () => {
    const blob = await canvasBlob(canvas);
    download(blob, `${name}.png`);
  });
}
