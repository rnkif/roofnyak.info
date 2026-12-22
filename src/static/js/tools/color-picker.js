import { render, say, fmtNumber } from "/js/ui.js";
import { loadImage } from "/js/lib/image.js";
import { fitSize, pointerPosition } from "/js/lib/canvas.js";
import { toHex, rgbToHsl } from "/js/lib/color.js";

const zoom = 11;

function formats(rgb) {
  const [h, s, l] = rgbToHsl(rgb).map((value) => Math.round(value));
  return { hex: toHex(rgb), rgb: `rgb(${rgb.join(", ")})`, hsl: `hsl(${h}, ${s}%, ${l}%)` };
}

export default function (root) {
  const $ = render(root, `
    <file-drop accept="image/*" paste></file-drop>
    <div id="editor" hidden>
      <div class="row">
        <canvas id="loupe" width="${zoom * 12}" height="${zoom * 12}" class="preview"></canvas>
        <div class="field">
          <p class="label">Під курсором</p>
          <p class="big"><span class="swatch" id="current-swatch"></span> <span class="mono" id="current"></span></p>
          <p class="hint mono" id="where"></p>
          <p class="hint">Клацни по картинці, щоб додати колір у список.</p>
        </div>
      </div>
      <canvas id="stage" class="preview"></canvas>
      <div id="picked-block" hidden>
        <h3>Вибрані кольори</h3>
        <div class="table-scroll">
          <table class="data">
            <thead><tr><th></th><th>HEX</th><th>RGB</th><th>HSL</th></tr></thead>
            <tbody id="picked"></tbody>
          </table>
        </div>
        <div class="actions">
          <button type="button" id="clear">Очистити список</button>
        </div>
      </div>
    </div>
    <p id="status" class="status" role="status"></p>
  `);

  const stage = $("#stage");
  const loupe = $("#loupe").getContext("2d");
  const full = document.createElement("canvas");
  const fullContext = full.getContext("2d", { willReadFrequently: true });
  let picked = 0;

  function pixelAt(event) {
    const { x, y } = pointerPosition(event, stage);
    return {
      x: Math.min(full.width - 1, Math.max(0, Math.floor((x * full.width) / stage.width))),
      y: Math.min(full.height - 1, Math.max(0, Math.floor((y * full.height) / stage.height))),
    };
  }

  function colorAt({ x, y }) {
    return [...fullContext.getImageData(x, y, 1, 1).data.slice(0, 3)];
  }

  function showLoupe({ x, y }) {
    const half = Math.floor(zoom / 2);
    const size = loupe.canvas.width;
    loupe.imageSmoothingEnabled = false;
    loupe.clearRect(0, 0, size, size);
    loupe.drawImage(full, x - half, y - half, zoom, zoom, 0, 0, size, size);
    const cell = size / zoom;
    loupe.strokeStyle = "#ffffff";
    loupe.lineWidth = 2;
    loupe.strokeRect(half * cell, half * cell, cell, cell);
    loupe.strokeStyle = "#000000";
    loupe.lineWidth = 1;
    loupe.strokeRect(half * cell - 1.5, half * cell - 1.5, cell + 3, cell + 3);
  }

  stage.addEventListener("pointermove", (event) => {
    const point = pixelAt(event);
    const { hex, rgb } = formats(colorAt(point));
    $("#current-swatch").style.background = hex;
    $("#current").textContent = hex;
    $("#where").textContent = `${rgb} · піксель ${point.x},${point.y}`;
    showLoupe(point);
  });

  stage.addEventListener("click", (event) => {
    const point = pixelAt(event);
    const values = formats(colorAt(point));
    const n = picked++;
    $("#picked").insertAdjacentHTML(
      "afterbegin",
      `<tr>
        <td><span class="swatch" style="background: ${values.hex}"></span></td>
        ${["hex", "rgb", "hsl"].map((key) => `<td><span class="mono" id="c${n}-${key}">${values[key]}</span> <button type="button" class="link" data-copy="c${n}-${key}">Скопіювати</button></td>`).join("")}
      </tr>`,
    );
    $("#picked-block").hidden = false;
  });

  $("#clear").addEventListener("click", () => {
    $("#picked").innerHTML = "";
    $("#picked-block").hidden = true;
  });

  $("file-drop").addEventListener("files", async (event) => {
    let image;
    try {
      image = await loadImage(event.detail[0]);
    } catch (error) {
      say($("#status"), error.message, "error");
      return;
    }
    say($("#status"), `${fmtNumber(image.naturalWidth)}×${fmtNumber(image.naturalHeight)} px`);
    full.width = image.naturalWidth;
    full.height = image.naturalHeight;
    fullContext.drawImage(image, 0, 0);
    [stage.width, stage.height] = fitSize(full.width, full.height, 1600);
    stage.getContext("2d").drawImage(image, 0, 0, stage.width, stage.height);
    $("#editor").hidden = false;
  });
}
