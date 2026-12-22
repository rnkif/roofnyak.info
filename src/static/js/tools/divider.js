import { render, say, fmtNumber, stored, store } from "/js/ui.js";
import { parseSI, formatSI } from "/js/lib/si.js";
import { nearest } from "/js/lib/eseries.js";

const read = (input) => parseSI(input.value);

export default function (root) {
  const $ = render(root, `
    <h2>Вихідна напруга</h2>
    <div class="row">
      <div class="field">
        <label for="vin">Вхідна напруга, В</label>
        <input id="vin" type="text" inputmode="decimal" placeholder="12" autocomplete="off">
      </div>
      <div class="field">
        <label for="r1">R1 (верхній), Ом</label>
        <input id="r1" type="text" inputmode="decimal" placeholder="10k" autocomplete="off">
      </div>
      <div class="field">
        <label for="r2">R2 (нижній), Ом</label>
        <input id="r2" type="text" inputmode="decimal" placeholder="4k7" autocomplete="off">
      </div>
    </div>
    <p class="big" id="vout"></p>
    <dl class="kv" id="details"></dl>

    <h2>Підібрати R2</h2>
    <div class="row">
      <div class="field">
        <label for="target-vin">Вхідна напруга, В</label>
        <input id="target-vin" type="text" inputmode="decimal" placeholder="12" autocomplete="off">
      </div>
      <div class="field">
        <label for="target-vout">Потрібна напруга, В</label>
        <input id="target-vout" type="text" inputmode="decimal" placeholder="3,3" autocomplete="off">
      </div>
      <div class="field">
        <label for="target-r1">R1, Ом</label>
        <input id="target-r1" type="text" inputmode="decimal" placeholder="10k" autocomplete="off">
      </div>
      <div class="field narrow">
        <label for="series">Ряд</label>
        <select id="series">
          ${["E12", "E24", "E96"].map((name) => `<option${name === stored("divider.series", "E24") ? " selected" : ""}>${name}</option>`).join("")}
        </select>
      </div>
    </div>
    <p id="status" class="status" role="status"></p>
    <div class="table-scroll" id="choices"></div>
  `);

  function update() {
    const vin = read($("#vin"));
    const r1 = read($("#r1"));
    const r2 = read($("#r2"));
    $("#vout").textContent = "";
    $("#details").innerHTML = "";
    if (!(vin > 0 && r1 >= 0 && r2 > 0)) return;
    const current = vin / (r1 + r2);
    $("#vout").textContent = `Uвих = ${formatSI((vin * r2) / (r1 + r2), "В")}`;
    $("#details").innerHTML = [
      ["Струм через дільник", formatSI(current, "А")],
      ["Потужність на R1", formatSI(current * current * r1, "Вт")],
      ["Потужність на R2", formatSI(current * current * r2, "Вт")],
      ["Коефіцієнт ділення", fmtNumber(r2 / (r1 + r2), 4)],
    ]
      .map(([name, value]) => `<dt>${name}</dt><dd>${value}</dd>`)
      .join("");
  }

  function updateTarget() {
    const vin = read($("#target-vin"));
    const vout = read($("#target-vout"));
    const r1 = read($("#target-r1"));
    const name = $("#series").value;
    store("divider.series", name);
    $("#choices").innerHTML = "";
    if (!(vin > 0 && vout > 0 && r1 > 0)) {
      say($("#status"), "");
      return;
    }
    if (vout >= vin) {
      say($("#status"), "Дільник може тільки зменшити напругу: потрібна напруга має бути меншою за вхідну.", "error");
      return;
    }
    const exact = (r1 * vout) / (vin - vout);
    say($("#status"), `Точно R2 = ${formatSI(exact, "Ом")}.`);
    const { below, above } = nearest(exact, name);
    const rows = [...new Set([below, above])].map((r2) => {
      const result = (vin * r2) / (r1 + r2);
      const error = ((result - vout) / vout) * 100;
      return `<tr><td>${formatSI(r2, "Ом")}</td><td class="num">${formatSI(result, "В")}</td><td class="num">${error > 0 ? "+" : ""}${fmtNumber(error, 2)}%</td></tr>`;
    });
    $("#choices").innerHTML = `
      <table class="data">
        <thead><tr><th>R2 з ряду ${name}</th><th class="num">Uвих</th><th class="num">Похибка</th></tr></thead>
        <tbody>${rows.join("")}</tbody>
      </table>`;
  }

  for (const id of ["vin", "r1", "r2"]) $(`#${id}`).addEventListener("input", update);
  for (const id of ["target-vin", "target-vout", "target-r1", "series"]) $(`#${id}`).addEventListener("input", updateTarget);
}
