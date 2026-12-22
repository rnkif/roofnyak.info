import { render, escapeHtml } from "/js/ui.js";
import { parseColor, toHex, rgbToOklch, oklchToRgb } from "/js/lib/color.js";

const harmonies = {
  analogous: ["схожі", [-30, -15, 0, 15, 30]],
  complementary: ["протилежні", [0, 180]],
  triadic: ["тріада", [0, 120, 240]],
  split: ["розщеплені", [0, 150, 210]],
  tetradic: ["квадрат", [0, 90, 180, 270]],
  shades: ["відтінки одного", null],
};

function clampChroma([L, C, H]) {
  let chroma = C;
  for (let i = 0; i < 30; i++) {
    const rgb = oklchToRgb([L, chroma, H]);
    if (rgb.every((v) => v >= -0.5 && v <= 255.5)) return rgb;
    chroma *= 0.92;
  }
  return oklchToRgb([L, 0, H]);
}

export default function (root) {
  const $ = render(root, `
    <div class="row">
      <div class="field"><label for="base">базовий колір</label><input id="base" type="text" class="mono" value="#8a00ff" autocomplete="off"></div>
      <div class="field narrow"><label for="picker">вибрати</label><input id="picker" type="color" value="#8a00ff"></div>
      <div class="field"><label for="harmony">схема</label><select id="harmony">${Object.entries(harmonies).map(([id, [label]]) => `<option value="${id}">${label}</option>`).join("")}</select></div>
    </div>
    <p id="status" class="status error" role="status"></p>
    <div class="table-scroll"><table class="data"><tbody id="out"></tbody></table></div>
    <div class="field"><label for="css">CSS-змінні</label><textarea id="css" rows="6" class="mono" readonly></textarea></div>
    <div class="actions"><button type="button" data-copy="css">скопіювати CSS</button></div>
  `);

  function update() {
    const rgb = parseColor($("#base").value);
    if (!rgb) {
      $("#status").textContent = "такого кольору браузер не знає";
      return;
    }
    $("#status").textContent = "";
    $("#picker").value = toHex(rgb);
    const [L, C, H] = rgbToOklch(rgb);
    const [, offsets] = harmonies[$("#harmony").value];
    const colors = offsets
      ? offsets.map((offset) => toHex(clampChroma([L, C, (H + offset + 360) % 360])))
      : [0.25, 0.4, 0.55, 0.7, 0.85].map((lightness) => toHex(clampChroma([lightness, C, H])));
    $("#out").innerHTML = colors.map((hex, i) => `<tr><td><span class="swatch" style="background:${hex}"></span></td><td class="mono" id="p${i}">${escapeHtml(hex)}</td><td><button type="button" class="link" data-copy="p${i}">скопіювати</button></td></tr>`).join("");
    $("#css").value = `:root {\n${colors.map((hex, i) => `  --color-${i + 1}: ${hex};`).join("\n")}\n}`;
  }

  $("#base").addEventListener("input", update);
  $("#harmony").addEventListener("change", update);
  $("#picker").addEventListener("input", () => {
    $("#base").value = $("#picker").value;
    update();
  });
  update();
}
