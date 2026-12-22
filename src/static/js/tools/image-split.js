import { render, say, download, fmtNumber, facts, fmtBytes } from "/js/ui.js";
import { loadImage, canvasBlob, baseName, extensions } from "/js/lib/image.js";
import { fitSize, screenPixel } from "/js/lib/canvas.js";

function count(input) {
  const value = parseInt(input.value, 10);
  return value >= 1 && value <= 30 ? value : null;
}

function edges(size, parts) {
  return Array.from({ length: parts + 1 }, (_, i) => Math.round((size * i) / parts));
}

export default function (root) {
  const $ = render(root, `
    <file-drop accept="image/*" paste></file-drop>
    <div id="editor" hidden>
      <div class="row">
        <div class="field narrow">
          <label for="rows">Рядків</label>
          <input id="rows" type="text" inputmode="numeric" value="3" autocomplete="off">
        </div>
        <div class="field narrow">
          <label for="columns">Стовпців</label>
          <input id="columns" type="text" inputmode="numeric" value="3" autocomplete="off">
        </div>
        <div class="field narrow">
          <label for="type">Формат</label>
          <select id="type">
            <option value="image/png">PNG</option>
            <option value="image/jpeg">JPG</option>
          </select>
        </div>
      </div>
      <p class="big" id="headline"></p>
      <canvas id="preview" class="preview"></canvas>
      <dl class="kv" id="facts"></dl>
      <div class="actions">
        <button type="button" class="primary" id="save">Завантажити частини в ZIP</button>
      </div>
    </div>
    <p id="status" class="status" role="status"></p>
  `);

  const preview = $("#preview");
  const status = $("#status");
  let image;
  let file;

  function update() {
    const rows = count($("#rows"));
    const columns = count($("#columns"));
    $("#save").disabled = !rows || !columns;
    if (!rows || !columns) {
      say(status, "Кількість рядків і стовпців має бути від 1 до 30.", "error");
      return;
    }
    const context = preview.getContext("2d");
    context.drawImage(image, 0, 0, preview.width, preview.height);
    context.lineWidth = 2 * screenPixel(preview);
    context.strokeStyle = "#ffffff";
    context.setLineDash([8 * screenPixel(preview), 6 * screenPixel(preview)]);
    context.beginPath();
    for (const x of edges(preview.width, columns).slice(1, -1)) {
      context.moveTo(x, 0);
      context.lineTo(x, preview.height);
    }
    for (const y of edges(preview.height, rows).slice(1, -1)) {
      context.moveTo(0, y);
      context.lineTo(preview.width, y);
    }
    context.stroke();
    const width = Math.round(image.naturalWidth / columns);
    const height = Math.round(image.naturalHeight / rows);
    say($("#headline"), `${fmtNumber(rows * columns)} частин приблизно по ${width}×${height} px.`);
    say(status, "");
    facts($("#facts"), [
      ["картинка", `${image.naturalWidth} × ${image.naturalHeight},${fmtBytes(file.size)}`],
      ["сітка", `${rows} × ${columns}`],
      ["формат частин", $("#type").selectedOptions[0]?.textContent ?? ""],
      ["для інсти", rows * columns > 10 ? "більше 10,в одну карусель не влізе" : columns === 3 && rows <= 3 ? "сітка 3 в ряд,якраз для профілю" : ""],
    ]);
  }

  root.addEventListener("input", (event) => {
    if (image && event.target.matches("#rows, #columns")) update();
  });

  $("#save").addEventListener("click", async () => {
    const { zipSync } = await import("/vendor/fflate.js");
    const rows = count($("#rows"));
    const columns = count($("#columns"));
    const type = $("#type").value;
    const xs = edges(image.naturalWidth, columns);
    const ys = edges(image.naturalHeight, rows);
    const entries = {};
    for (let row = 0; row < rows; row++) {
      for (let column = 0; column < columns; column++) {
        const canvas = document.createElement("canvas");
        canvas.width = xs[column + 1] - xs[column];
        canvas.height = ys[row + 1] - ys[row];
        const context = canvas.getContext("2d");
        if (type === "image/jpeg") {
          context.fillStyle = "#ffffff";
          context.fillRect(0, 0, canvas.width, canvas.height);
        }
        context.drawImage(image, xs[column], ys[row], canvas.width, canvas.height, 0, 0, canvas.width, canvas.height);
        const blob = await canvasBlob(canvas, type, 0.92);
        entries[`${baseName(file.name)}-${row + 1}-${column + 1}.${extensions[type]}`] = [new Uint8Array(await blob.arrayBuffer()), { level: 0 }];
      }
    }
    download(new Blob([zipSync(entries)], { type: "application/zip" }), `${baseName(file.name)}-parts.zip`);
  });

  $("file-drop").addEventListener("files", async (event) => {
    [file] = event.detail;
    try {
      image = await loadImage(file);
    } catch (error) {
      say(status, error.message, "error");
      return;
    }
    [preview.width, preview.height] = fitSize(image.naturalWidth, image.naturalHeight, 1600);
    $("#editor").hidden = false;
    update();
  });
}
