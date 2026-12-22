import { render, say, fmtNumber, stored, store } from "/js/ui.js";
import { loadImage } from "/js/lib/image.js";
import { fitSize } from "/js/lib/canvas.js";
import { toHex, rgbToOklch, oklchToRgb } from "/js/lib/color.js";

function toLab(rgb) {
  const [l, c, h] = rgbToOklch(rgb);
  const angle = (h * Math.PI) / 180;
  return [l, c * Math.cos(angle), c * Math.sin(angle)];
}

function fromLab([l, a, b]) {
  return oklchToRgb([l, Math.hypot(a, b), ((Math.atan2(b, a) * 180) / Math.PI + 360) % 360]).map((v) => Math.round(Math.min(255, Math.max(0, v))));
}

const distance = (p, q) => (p[0] - q[0]) ** 2 + (p[1] - q[1]) ** 2 + (p[2] - q[2]) ** 2;

function cluster(points, k) {
  let seed = 7;
  const random = () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646;
  const centers = [points[Math.floor(random() * points.length)]];
  const nearest = points.map((point) => distance(point, centers[0]));
  while (centers.length < k) {
    const total = nearest.reduce((sum, d) => sum + d, 0);
    let target = random() * total;
    let index = 0;
    while (index < points.length - 1 && (target -= nearest[index]) > 0) index++;
    centers.push(points[index]);
    points.forEach((point, i) => (nearest[i] = Math.min(nearest[i], distance(point, points[index]))));
  }

  const owner = new Int32Array(points.length);
  for (let round = 0; round < 25; round++) {
    points.forEach((point, i) => {
      let best = 0;
      for (let c = 1; c < centers.length; c++) if (distance(point, centers[c]) < distance(point, centers[best])) best = c;
      owner[i] = best;
    });
    const sums = centers.map(() => [0, 0, 0, 0]);
    points.forEach((point, i) => {
      const sum = sums[owner[i]];
      sum[0] += point[0];
      sum[1] += point[1];
      sum[2] += point[2];
      sum[3]++;
    });
    sums.forEach((sum, c) => sum[3] && (centers[c] = [sum[0] / sum[3], sum[1] / sum[3], sum[2] / sum[3]]));
  }
  const sizes = new Array(centers.length).fill(0);
  owner.forEach((c) => sizes[c]++);
  return centers.map((center, c) => ({ rgb: fromLab(center), share: sizes[c] / points.length })).filter((c) => c.share > 0).sort((a, b) => b.share - a.share);
}

export default function (root) {
  const $ = render(root, `
    <file-drop accept="image/*" paste></file-drop>
    <div id="editor" hidden>
      <div class="row">
        <div class="field narrow">
          <label for="count">Кольорів</label>
          <select id="count">${[3, 4, 5, 6, 8, 10, 12].map((n) => `<option>${n}</option>`).join("")}</select>
        </div>
      </div>
      <canvas id="preview" class="preview"></canvas>
      <div class="palette-bar" id="bar"></div>
      <div class="table-scroll">
        <table class="data">
          <thead><tr><th></th><th>HEX</th><th>RGB</th><th class="num">Частка</th></tr></thead>
          <tbody id="colors"></tbody>
        </table>
      </div>
      <div class="field">
        <label for="css">CSS-змінні</label>
        <textarea id="css" rows="6" class="mono" readonly></textarea>
      </div>
      <div class="actions">
        <button type="button" class="primary" data-copy="css">Скопіювати</button>
      </div>
    </div>
    <p id="status" class="status" role="status"></p>
  `);

  $("#count").value = stored("palette.count", 6);
  let points = [];

  function update() {
    store("palette.count", Number($("#count").value));
    const colors = cluster(points, Math.min(Number($("#count").value), points.length));
    $("#colors").innerHTML = colors
      .map(({ rgb, share }, i) => {
        const hex = toHex(rgb);
        return `<tr>
          <td><span class="swatch" style="background: ${hex}"></span></td>
          <td><span class="mono" id="hex-${i}">${hex}</span> <button type="button" class="link" data-copy="hex-${i}">Скопіювати</button></td>
          <td class="mono">${rgb.join(", ")}</td>
          <td class="num">${fmtNumber(share * 100, 0)}%</td>
        </tr>`;
      })
      .join("");
    $("#bar").innerHTML = colors.map(({ rgb, share }) => `<span style="background: ${toHex(rgb)}; flex-grow: ${Math.max(0.04, share)}" title="${toHex(rgb)}"></span>`).join("");
    $("#css").value = `:root {\n${colors.map(({ rgb }, i) => `  --color-${i + 1}: ${toHex(rgb)};`).join("\n")}\n}`;
  }

  $("#count").addEventListener("change", update);

  $("file-drop").addEventListener("files", async (event) => {
    let image;
    try {
      image = await loadImage(event.detail[0]);
    } catch (error) {
      say($("#status"), error.message, "error");
      return;
    }
    const preview = $("#preview");
    [preview.width, preview.height] = fitSize(image.naturalWidth, image.naturalHeight, 800);
    preview.getContext("2d").drawImage(image, 0, 0, preview.width, preview.height);

    const sample = document.createElement("canvas");
    [sample.width, sample.height] = fitSize(image.naturalWidth, image.naturalHeight, 120);
    const context = sample.getContext("2d", { willReadFrequently: true });
    context.drawImage(image, 0, 0, sample.width, sample.height);
    const data = context.getImageData(0, 0, sample.width, sample.height).data;
    points = [];
    for (let i = 0; i < data.length; i += 4) if (data[i + 3] >= 128) points.push(toLab([data[i], data[i + 1], data[i + 2]]));
    if (!points.length) {
      say($("#status"), "Картинка повністю прозора, кольорів нема.", "error");
      return;
    }
    say($("#status"), "");
    $("#editor").hidden = false;
    update();
  });
}
