import { render, fmtNumber, stored, store } from "/js/ui.js";

const categories = {
  length: ["довжина", [["м", 1], ["км", 1000], ["см", 0.01], ["мм", 0.001], ["миля", 1609.344], ["ярд", 0.9144], ["фут", 0.3048], ["дюйм", 0.0254], ["морська миля", 1852]]],
  mass: ["вага", [["кг", 1], ["г", 0.001], ["мг", 1e-6], ["т", 1000], ["фунт", 0.45359237], ["унція", 0.028349523125]]],
  temperature: ["температура", [["°C", null], ["°F", null], ["K", null]]],
  area: ["площа", [["м²", 1], ["км²", 1e6], ["га", 1e4], ["сотка", 100], ["см²", 1e-4], ["фут²", 0.09290304], ["акр", 4046.8564224], ["миля²", 2589988.110336]]],
  volume: ["об'єм", [["л", 1], ["мл", 0.001], ["м³", 1000], ["галон США", 3.785411784], ["кварта США", 0.946352946], ["пінта США", 0.473176473], ["рідка унція США", 0.0295735295625], ["чашка", 0.24]]],
  speed: ["швидкість", [["м/с", 1], ["км/год", 1 / 3.6], ["миль/год", 0.44704], ["вузол", 1852 / 3600]]],
  pressure: ["тиск", [["Па", 1], ["кПа", 1000], ["бар", 1e5], ["атм", 101325], ["psi", 6894.757293168], ["мм рт. ст.", 133.322387415]]],
  energy: ["енергія", [["Дж", 1], ["кДж", 1000], ["кал", 4.184], ["ккал", 4184], ["Вт·год", 3600], ["кВт·год", 3.6e6], ["еВ", 1.602176634e-19]]],
};

const toKelvin = { "°C": (v) => v + 273.15, "°F": (v) => ((v - 32) * 5) / 9 + 273.15, K: (v) => v };
const fromKelvin = { "°C": (k) => k - 273.15, "°F": (k) => ((k - 273.15) * 9) / 5 + 32, K: (k) => k };

export default function (root) {
  const saved = stored("units.category", "length");
  const $ = render(root, `
    <div class="field">
      <label for="category">шо переводимо</label>
      <select id="category">${Object.entries(categories).map(([id, [label]]) => `<option value="${id}"${id === saved ? " selected" : ""}>${label}</option>`).join("")}</select>
    </div>
    <div class="row" id="fields"></div>
  `);

  function draw() {
    const [, units] = categories[$("#category").value];
    store("units.category", $("#category").value);
    $("#fields").innerHTML = units.map(([unit], i) => `<div class="field"><label for="u${i}">${unit}</label><input id="u${i}" data-unit="${i}" type="text" inputmode="decimal" autocomplete="off"></div>`).join("");
  }

  $("#fields").addEventListener("input", (event) => {
    const [, units] = categories[$("#category").value];
    const index = Number(event.target.dataset.unit);
    const value = Number(event.target.value.replace(/\s/g, "").replace(",", "."));
    units.forEach(([unit, factor], i) => {
      if (i === index) return;
      const field = $(`#u${i}`);
      if (!event.target.value.trim() || !Number.isFinite(value)) {
        field.value = "";
        return;
      }
      const result = factor === null ? fromKelvin[unit](toKelvin[units[index][0]](value)) : (value * units[index][1]) / factor;
      field.value = fmtNumber(Number(result.toPrecision(10)), 10);
    });
  });

  $("#category").addEventListener("change", draw);
  draw();
}
