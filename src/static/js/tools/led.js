import { render, say, fmtNumber, stored, store } from "/js/ui.js";
import { parseSI, formatSI } from "/js/lib/si.js";
import { nearest } from "/js/lib/eseries.js";

const presets = [
  ["Червоний", 2],
  ["Оранжевий", 2.1],
  ["Жовтий", 2.1],
  ["Зелений (звичайний)", 2.2],
  ["Зелений яскравий", 3.2],
  ["Синій", 3.2],
  ["Білий", 3.2],
  ["Ультрафіолетовий", 3.4],
  ["Інфрачервоний", 1.3],
];

const powerRatings = [0.125, 0.25, 0.5, 1, 2, 3, 5, 10];

export default function (root) {
  const $ = render(root, `
    <div class="row">
      <div class="field">
        <label for="supply">Напруга живлення, В</label>
        <input id="supply" type="text" inputmode="decimal" placeholder="5" autocomplete="off">
      </div>
      <div class="field">
        <label for="color">Світлодіод</label>
        <select id="color">
          ${presets.map(([name, volts]) => `<option value="${volts}">${name}, ${fmtNumber(volts)} В</option>`).join("")}
        </select>
      </div>
      <div class="field">
        <label for="forward">Пряма напруга, В</label>
        <input id="forward" type="text" inputmode="decimal" value="2" autocomplete="off">
      </div>
      <div class="field">
        <label for="current">Струм, мА</label>
        <input id="current" type="text" inputmode="decimal" value="20" autocomplete="off">
      </div>
      <div class="field narrow">
        <label for="count">Послідовно, шт.</label>
        <input id="count" type="number" min="1" step="1" value="1">
      </div>
    </div>
    <p id="status" class="status" role="status"></p>
    <p class="big" id="exact"></p>
    <div class="table-scroll" id="choices"></div>
    <p class="note">Пряма напруга залежить від конкретного світлодіода. Якщо є даташит, бери цифру звідти.</p>
  `);

  function update() {
    const supply = parseSI($("#supply").value);
    const forward = parseSI($("#forward").value);
    const current = parseSI($("#current").value) / 1000;
    const count = Number($("#count").value);
    store("led.supply", $("#supply").value);
    $("#exact").textContent = "";
    $("#choices").innerHTML = "";
    if (!(supply > 0 && forward > 0 && current > 0 && count >= 1)) {
      say($("#status"), "");
      return;
    }
    const drop = supply - forward * count;
    if (drop <= 0) {
      say($("#status"), `Напруги живлення не вистачить: світлодіодам треба більше ${formatSI(forward * count, "В")}.`, "error");
      return;
    }
    say($("#status"), "");
    const exact = drop / current;
    $("#exact").textContent = `R = ${formatSI(exact, "Ом")}`;
    const rows = ["E12", "E24"].map((name) => {
      const resistor = nearest(exact, name).above;
      const actual = drop / resistor;
      const power = actual * actual * resistor;
      const rating = powerRatings.find((watts) => watts >= power * 2) ?? powerRatings.at(-1);
      return `<tr><td>${name}</td><td>${formatSI(resistor, "Ом")}</td><td class="num">${formatSI(actual, "А")}</td><td class="num">${formatSI(power, "Вт")}</td><td class="num">${String(rating).replace(".", ",")} Вт</td></tr>`;
    });
    $("#choices").innerHTML = `
      <table class="data">
        <thead><tr><th>Ряд</th><th>Резистор</th><th class="num">Струм</th><th class="num">Гріється на</th><th class="num">Брати на</th></tr></thead>
        <tbody>${rows.join("")}</tbody>
      </table>`;
  }

  $("#color").addEventListener("change", () => {
    $("#forward").value = $("#color").value.replace(".", ",");
    update();
  });
  root.addEventListener("input", update);
  $("#supply").value = stored("led.supply", "5");
  update();
}
