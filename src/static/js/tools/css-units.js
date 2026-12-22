import { render, fmtNumber, stored, store } from "/js/ui.js";

const units = ["px", "rem", "em", "pt", "%", "vw", "vh"];

export default function (root) {
  const $ = render(root, `
    <div class="row">
      <div class="field">
        <label for="value">значення</label>
        <input id="value" type="text" inputmode="decimal" value="24" autocomplete="off">
      </div>
      <div class="field narrow">
        <label for="unit">одиниця</label>
        <select id="unit">${units.map((unit) => `<option>${unit}</option>`).join("")}</select>
      </div>
      <div class="field narrow">
        <label for="base">базовий шрифт, px</label>
        <input id="base" type="text" inputmode="decimal" value="${stored("css-units.base", 16)}">
      </div>
      <div class="field narrow">
        <label for="viewport">ширина екрана, px</label>
        <input id="viewport" type="text" inputmode="decimal" value="${stored("css-units.viewport", 1440)}">
      </div>
    </div>
    <div class="table-scroll"><table class="data"><tbody id="out"></tbody></table></div>
  `);

  const number = (id) => Number($(id).value.replace(",", "."));

  function update() {
    const value = number("#value");
    const base = number("#base");
    const width = number("#viewport");
    store("css-units.base", base);
    store("css-units.viewport", width);
    if (![value, base, width].every(Number.isFinite) || base <= 0 || width <= 0) {
      $("#out").innerHTML = "";
      return;
    }
    const height = width * 0.5625;
    const toPx = { px: 1, rem: base, em: base, pt: 4 / 3, "%": base / 100, vw: width / 100, vh: height / 100 };
    const px = value * toPx[$("#unit").value];
    $("#out").innerHTML = units
      .map((unit, i) => `<tr><th>${unit}</th><td class="num mono" id="u${i}">${fmtNumber(px / toPx[unit], 4).replace(",", ".")}${unit}</td><td><button type="button" class="link" data-copy="u${i}">скопіювати</button></td></tr>`)
      .join("");
  }

  root.addEventListener("input", update);
  update();
}
