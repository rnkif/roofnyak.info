import { render, say, fmtNumber, stored, store } from "/js/ui.js";
import { parseSI, formatSI } from "/js/lib/si.js";
import { series, tolerances, nearest } from "/js/lib/eseries.js";

const units = ["Ом", "Ф", "Гн"];

export default function (root) {
  const $ = render(root, `
    <div class="row">
      <div class="field">
        <label for="value">Значення</label>
        <input id="value" type="text" inputmode="decimal" placeholder="4k5" autocomplete="off">
      </div>
      <div class="field narrow">
        <label for="unit">Одиниця</label>
        <select id="unit">${units.map((unit) => `<option>${unit}</option>`).join("")}</select>
      </div>
      <div class="field narrow">
        <label for="series">Ряд</label>
        <select id="series">
          ${Object.keys(series).map((name) => `<option value="${name}"${name === stored("e-series.series", "E24") ? " selected" : ""}>${name} (±${String(tolerances[name]).replace(".", ",")}%)</option>`).join("")}
        </select>
      </div>
    </div>
    <p id="status" class="status" role="status"></p>
    <p class="big" id="headline"></p>
    <div class="table-scroll" id="result"></div>
    <h2 id="table-title"></h2>
    <ul class="values" id="table"></ul>
  `);

  function update() {
    const name = $("#series").value;
    const unit = $("#unit").value;
    store("e-series.series", name);
    $("#table-title").textContent = `Ряд ${name}`;
    const digits = series[name].length > 24 ? 2 : 1;
    $("#table").innerHTML = series[name].map((m) => `<li>${m.toFixed(digits).replace(".", ",")}</li>`).join("");
    $("#result").innerHTML = "";
    $("#headline").textContent = "";
    if (!$("#value").value.trim()) {
      say($("#status"), "");
      return;
    }
    const value = parseSI($("#value").value);
    if (!(value > 0)) {
      say($("#status"), "Введи додатне число, можна з префіксом: 4k5, 220n.", "error");
      return;
    }
    say($("#status"), "");
    const { below, above, closest } = nearest(value, name);
    const row = (label, standard) => {
      const error = ((standard - value) / value) * 100;
      return `<tr><td>${label}</td><td>${formatSI(standard, unit)}</td><td class="num">${error > 0 ? "+" : ""}${fmtNumber(error, 2)}%</td></tr>`;
    };
    $("#headline").textContent = `${formatSI(closest, unit)} в ряду ${name}`;
    $("#result").innerHTML = `
      <table class="data">
        <thead><tr><th></th><th>Номінал</th><th class="num">Відхилення</th></tr></thead>
        <tbody>
          ${row("Найближчий", closest)}
          ${row("Менший", below)}
          ${row("Більший", above)}
        </tbody>
      </table>`;
  }

  root.addEventListener("input", update);
  update();
}
