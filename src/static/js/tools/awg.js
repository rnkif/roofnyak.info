import { render, say, fmtNumber } from "/js/ui.js";
import { parseSI } from "/js/lib/si.js";

const copper = 0.01724;
const zeros = { "0000": -3, "4/0": -3, "000": -2, "3/0": -2, "00": -1, "2/0": -1, "0": 0, "1/0": 0 };

const diameter = (gauge) => 0.127 * 92 ** ((36 - gauge) / 39);
const gaugeFrom = (mm) => 36 - (39 * Math.log(mm / 0.127)) / Math.log(92);
const area = (mm) => (Math.PI * mm * mm) / 4;
const label = (gauge) => (gauge > 0 ? String(gauge) : `${1 - gauge}/0`);
const toField = (value) => String(Number(value.toPrecision(4))).replace(".", ",");

export default function (root) {
  const $ = render(root, `
    <div class="row">
      <div class="field">
        <label for="gauge">AWG</label>
        <input id="gauge" type="text" placeholder="14" autocomplete="off">
      </div>
      <div class="field">
        <label for="diameter">Діаметр, мм</label>
        <input id="diameter" type="text" inputmode="decimal" placeholder="1,628" autocomplete="off">
      </div>
      <div class="field">
        <label for="area">Переріз, мм²</label>
        <input id="area" type="text" inputmode="decimal" placeholder="2,08" autocomplete="off">
      </div>
    </div>
    <p id="status" class="status" role="status"></p>
    <dl class="kv" id="result"></dl>

    <h2>Стандартні перерізи</h2>
    <div class="table-scroll">
      <table class="data">
        <thead><tr><th class="num">мм²</th><th class="num">Найближчий AWG</th><th class="num">Ом на 100 м</th></tr></thead>
        <tbody>
          ${[0.5, 0.75, 1, 1.5, 2.5, 4, 6, 10, 16, 25].map((mm2) => {
            const gauge = gaugeFrom(Math.sqrt((4 * mm2) / Math.PI));
            return `<tr><td class="num">${fmtNumber(mm2)}</td><td class="num">${label(Math.round(gauge))}</td><td class="num">${fmtNumber((copper / mm2) * 100, 3)}</td></tr>`;
          }).join("")}
        </tbody>
      </table>
    </div>

    <h2>Таблиця AWG</h2>
    <div class="table-scroll">
      <table class="data">
        <thead><tr><th class="num">AWG</th><th class="num">Діаметр, мм</th><th class="num">Переріз, мм²</th><th class="num">Ом на 100 м</th></tr></thead>
        <tbody>
          ${Array.from({ length: 44 }, (_, i) => i - 3).map((gauge) => {
            const d = diameter(gauge);
            return `<tr><td class="num">${label(gauge)}</td><td class="num">${fmtNumber(d, 3)}</td><td class="num">${fmtNumber(area(d), 3)}</td><td class="num">${fmtNumber((copper / area(d)) * 100, 3)}</td></tr>`;
          }).join("")}
        </tbody>
      </table>
    </div>
    <p class="note">Опір для міді при 20 °C.</p>
  `);

  function show(mm, source) {
    const gauge = gaugeFrom(mm);
    if (source !== "gauge") $("#gauge").value = label(Math.round(gauge));
    if (source !== "diameter") $("#diameter").value = toField(mm);
    if (source !== "area") $("#area").value = toField(area(mm));
    const ohms = copper / area(mm);
    $("#result").innerHTML = `
      <dt>Точний AWG</dt><dd>${gauge > 0.5 ? fmtNumber(gauge, 1) : label(Math.round(gauge))}</dd>
      <dt>Опір</dt><dd>${fmtNumber(ohms * 1000, 3)} мОм на метр, ${fmtNumber(ohms * 100, 3)} Ом на 100 м</dd>`;
  }

  function update(source) {
    const text = $(`#${source}`).value.trim();
    if (!text) {
      say($("#status"), "");
      return;
    }
    let mm;
    if (source === "gauge") {
      const gauge = text in zeros ? zeros[text] : /^\d+$/.test(text) ? Number(text) : NaN;
      if (!(gauge >= -3 && gauge <= 40)) {
        say($("#status"), "AWG буває від 4/0 до 40. Нулі пиши як 0, 00, 000 або 4/0.", "error");
        return;
      }
      mm = diameter(gauge);
    } else {
      const value = parseSI(text);
      if (!(value > 0)) {
        say($("#status"), "Введи додатне число, наприклад 1,5.", "error");
        return;
      }
      mm = source === "diameter" ? value : Math.sqrt((4 * value) / Math.PI);
    }
    say($("#status"), "");
    show(mm, source);
  }

  for (const source of ["gauge", "diameter", "area"]) $(`#${source}`).addEventListener("input", () => update(source));
}
