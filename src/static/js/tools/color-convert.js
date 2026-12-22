import { render, escapeHtml } from "/js/ui.js";
import { parseColor, toHex, rgbToHsl, rgbToOklch } from "/js/lib/color.js";

const round = (value, digits = 0) => Number(value.toFixed(digits));

export default function (root) {
  const $ = render(root, `
    <div class="row">
      <div class="field">
        <label for="input">колір</label>
        <input id="input" type="text" class="mono" value="#8a00ff" placeholder="#8a00ff, rgb(138 0 255), hsl(272 100% 50%), purple" autocomplete="off" spellcheck="false">
      </div>
      <div class="field narrow">
        <label for="picker">вибрати</label>
        <input id="picker" type="color" value="#8a00ff">
      </div>
    </div>
    <p id="status" class="status error" role="status"></p>
    <span class="swatch" id="swatch"></span>
    <div class="table-scroll"><table class="data"><tbody id="out"></tbody></table></div>
  `);

  function update() {
    const rgb = parseColor($("#input").value);
    if (!rgb) {
      $("#status").textContent = $("#input").value.trim() ? "такого кольору браузер не знає" : "";
      $("#out").innerHTML = "";
      return;
    }
    $("#status").textContent = "";
    const [h, s, l] = rgbToHsl(rgb);
    const [L, C, H] = rgbToOklch(rgb);
    const hex = toHex(rgb);
    $("#picker").value = hex;
    $("#swatch").style.background = hex;
    const rows = [
      ["HEX", hex],
      ["RGB", `rgb(${rgb.join(" ")})`],
      ["HSL", `hsl(${round(h)} ${round(s)}% ${round(l)}%)`],
      ["OKLCH", `oklch(${round(L * 100, 1)}% ${round(C, 3)} ${round(H, 1)})`],
    ];
    $("#out").innerHTML = rows.map(([label, text], i) => `<tr><th>${label}</th><td class="mono" id="c${i}">${escapeHtml(text)}</td><td><button type="button" class="link" data-copy="c${i}">скопіювати</button></td></tr>`).join("");
  }

  $("#input").addEventListener("input", update);
  $("#picker").addEventListener("input", () => {
    $("#input").value = $("#picker").value;
    update();
  });
  update();
}
