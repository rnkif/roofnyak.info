import { render, fmtNumber, stored, store } from "/js/ui.js";
import { parseSI } from "/js/lib/si.js";
import { plural } from "/js/lib/plural.js";

const devices = [
  ["router", "Роутер", 10, true],
  ["laptop", "Ноутбук", 60, false],
  ["phone", "Заряджання телефона", 15, false],
  ["lamp", "Світлодіодна лампа", 8, false],
  ["tv", "Телевізор", 80, false],
  ["fridge", "Холодильник, у середньому", 60, false],
];

const connections = [
  [85, "Через інвертор, у розетку 230 В"],
  [90, "Напряму, через USB або 12 В"],
];

function duration(hours) {
  const minutes = Math.round(hours * 60);
  if (minutes < 1) return "менше хвилини";
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  const parts = [];
  if (h) parts.push(`${fmtNumber(h, 0)} ${plural(h, "година", "години", "годин")}`);
  if (m) parts.push(`${m} ${plural(m, "хвилина", "хвилини", "хвилин")}`);
  return parts.join(" ");
}

export default function (root) {
  const $ = render(root, `
    <fieldset>
      <legend>Ємність вказана в</legend>
      <div class="options">
        <label class="check"><input type="radio" name="unit" value="mah" checked> мА·год (павербанки)</label>
        <label class="check"><input type="radio" name="unit" value="wh"> Вт·год (зарядні станції)</label>
      </div>
    </fieldset>
    <div class="row">
      <div class="field">
        <label for="capacity" id="capacity-label">Ємність, мА·год</label>
        <input id="capacity" type="text" inputmode="decimal" placeholder="20000" autocomplete="off">
      </div>
      <div class="field" id="voltage-field">
        <label for="voltage">Напруга елементів, В</label>
        <input id="voltage" type="text" inputmode="decimal" value="3,7" autocomplete="off">
      </div>
    </div>

    <h2>Що живиться</h2>
    <div class="table-scroll">
      <table class="data">
        <thead><tr><th>Прилад</th><th class="num">Потужність, Вт</th></tr></thead>
        <tbody>
          ${devices.map(([id, name, watts, on]) => `
            <tr>
              <td><label class="check"><input type="checkbox" id="${id}-on"${on ? " checked" : ""}> ${name}</label></td>
              <td class="num"><input id="${id}-watts" type="text" inputmode="decimal" value="${watts}" aria-label="${name}, Вт" class="watts"></td>
            </tr>`).join("")}
          <tr>
            <td><label for="other">Інше навантаження</label></td>
            <td class="num"><input id="other" type="text" inputmode="decimal" placeholder="0" class="watts"></td>
          </tr>
        </tbody>
      </table>
    </div>
    <p id="load"></p>

    <div class="row">
      <div class="field">
        <label for="connection">Як підключено</label>
        <select id="connection">
          ${connections.map(([efficiency, name]) => `<option value="${efficiency}">${name}</option>`).join("")}
        </select>
      </div>
      <div class="field narrow">
        <label for="efficiency">ККД, %</label>
        <input id="efficiency" type="text" inputmode="decimal" value="85" autocomplete="off">
      </div>
      <div class="field narrow">
        <label for="depth">Доступно ємності, %</label>
        <input id="depth" type="text" inputmode="decimal" value="100" autocomplete="off">
      </div>
    </div>
    <p class="hint">Свинцеві акумулятори краще не розряджати більше ніж наполовину, для них став 50%.</p>

    <p class="big" id="runtime"></p>
    <p id="energy"></p>
  `);

  const inputs = [...root.querySelectorAll("input[id], select")];

  function save() {
    const state = Object.fromEntries(inputs.map((input) => [input.id, input.type === "checkbox" ? input.checked : input.value]));
    state.unit = root.querySelector("input[name=unit]:checked").value;
    store("battery.state", state);
  }

  function restore() {
    const state = stored("battery.state", null);
    if (!state) return;
    for (const input of inputs) {
      if (!(input.id in state)) continue;
      if (input.type === "checkbox") input.checked = state[input.id];
      else input.value = state[input.id];
    }
    root.querySelector(`input[name=unit][value=${state.unit}]`).checked = true;
  }

  function update() {
    const unit = root.querySelector("input[name=unit]:checked").value;
    $("#capacity-label").textContent = unit === "mah" ? "Ємність, мА·год" : "Ємність, Вт·год";
    $("#capacity").placeholder = unit === "mah" ? "20000" : "1024";
    $("#voltage-field").hidden = unit !== "mah";

    const load =
      devices.reduce((sum, [id]) => sum + ($(`#${id}-on`).checked ? parseSI($(`#${id}-watts`).value) || 0 : 0), 0) +
      (parseSI($("#other").value) || 0);
    $("#load").textContent = `Разом: ${fmtNumber(load, 1)} Вт`;

    const capacity = parseSI($("#capacity").value);
    const wattHours = unit === "mah" ? (capacity * parseSI($("#voltage").value)) / 1000 : capacity;
    const usable = wattHours * (parseSI($("#efficiency").value) / 100) * (parseSI($("#depth").value) / 100);
    $("#runtime").textContent = "";
    $("#energy").textContent = "";
    save();
    if (!(usable > 0 && load > 0)) return;
    $("#runtime").textContent = `Вистачить на ${duration(usable / load)}`;
    $("#energy").textContent = `Повна енергія ${fmtNumber(wattHours, 1)} Вт·год, до приладів дійде ${fmtNumber(usable, 1)} Вт·год.`;
  }

  $("#connection").addEventListener("change", () => {
    $("#efficiency").value = $("#connection").value;
  });
  root.addEventListener("input", update);
  root.addEventListener("change", update);
  restore();
  update();
}
