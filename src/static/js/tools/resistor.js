import { render, say, escapeHtml, fmtNumber, stored, store } from "/js/ui.js";
import { parseSI, formatSI } from "/js/lib/si.js";

const colors = [
  { id: "black", name: "чорний", hex: "#111111", digit: 0, power: 0, tempco: 250 },
  { id: "brown", name: "коричневий", hex: "#7b4a22", digit: 1, power: 1, tolerance: 1, tempco: 100 },
  { id: "red", name: "червоний", hex: "#d42020", digit: 2, power: 2, tolerance: 2, tempco: 50 },
  { id: "orange", name: "оранжевий", hex: "#f07d12", digit: 3, power: 3, tolerance: 0.05, tempco: 15 },
  { id: "yellow", name: "жовтий", hex: "#f2d21b", digit: 4, power: 4, tolerance: 0.02, tempco: 25 },
  { id: "green", name: "зелений", hex: "#22914a", digit: 5, power: 5, tolerance: 0.5, tempco: 20 },
  { id: "blue", name: "синій", hex: "#2256c9", digit: 6, power: 6, tolerance: 0.25, tempco: 10 },
  { id: "violet", name: "фіолетовий", hex: "#8a3fc9", digit: 7, power: 7, tolerance: 0.1, tempco: 5 },
  { id: "grey", name: "сірий", hex: "#8c8c8c", digit: 8, power: 8, tolerance: 0.05, tempco: 1 },
  { id: "white", name: "білий", hex: "#f7f7f7", digit: 9, power: 9 },
  { id: "gold", name: "золотий", hex: "#c8a23a", power: -1, tolerance: 5 },
  { id: "silver", name: "срібний", hex: "#c4c4c4", power: -2, tolerance: 10 },
  { id: "none", name: "без смужки", hex: null, tolerance: 20 },
];

const byId = Object.fromEntries(colors.map((color) => [color.id, color]));
const percent = (value) => `±${String(value).replace(".", ",")}%`;

const roles = {
  digit: { label: "Цифра", options: colors.filter((c) => c.digit !== undefined), text: (c) => String(c.digit) },
  multiplier: { label: "Множник", options: colors.filter((c) => c.power !== undefined), text: (c) => `×${fmtNumber(10 ** c.power)}` },
  tolerance: { label: "Допуск", options: colors.filter((c) => c.tolerance !== undefined), text: (c) => percent(c.tolerance) },
  tempco: { label: "ТКО", options: colors.filter((c) => c.tempco !== undefined), text: (c) => `${c.tempco} ppm/K` },
};

const layouts = {
  4: ["digit", "digit", "multiplier", "tolerance"],
  5: ["digit", "digit", "digit", "multiplier", "tolerance"],
  6: ["digit", "digit", "digit", "multiplier", "tolerance", "tempco"],
};

const defaults = {
  4: ["yellow", "violet", "red", "gold"],
  5: ["yellow", "violet", "black", "brown", "brown"],
  6: ["yellow", "violet", "black", "brown", "brown", "red"],
};

function resistorSvg(bandColors) {
  const step = 26;
  const start = 160 - ((bandColors.length - 1) * step) / 2 - (bandColors.length > 4 ? 8 : 0);
  const bands = bandColors
    .map((color, i) => {
      const x = start + i * step + (i === bandColors.length - 1 && bandColors.length > 3 ? 16 : 0);
      return color.hex ? `<rect x="${x - 6}" y="14" width="12" height="52" fill="${color.hex}" stroke="#00000033"/>` : "";
    })
    .join("");
  return `<svg class="preview" viewBox="0 0 320 80" width="320" role="img" aria-label="Резистор зі смужками: ${bandColors.map((c) => c.name).join(", ")}">
    <line x1="0" y1="40" x2="320" y2="40" stroke="#8c8c8c" stroke-width="5"/>
    <rect x="60" y="14" width="200" height="52" rx="16" fill="#dcc495" stroke="#a88f5c"/>
    ${bands}
  </svg>`;
}

function bandSelect(id, role, value, number) {
  const { label, options, text } = roles[role];
  return `
    <div class="field">
      <label for="${id}">${label}${role === "digit" ? ` ${number}` : ""}</label>
      <div class="band">
        <span class="swatch" id="${id}-swatch"></span>
        <select id="${id}">
          ${options.map((c) => `<option value="${c.id}"${c.id === value ? " selected" : ""}>${c.name} (${escapeHtml(text(c))})</option>`).join("")}
        </select>
      </div>
    </div>`;
}

function bandsFor(value, count, tolerance) {
  const digits = count === 4 ? 2 : 3;
  let power = Math.floor(Math.log10(value)) - (digits - 1);
  let mantissa = Math.round(value / 10 ** power);
  if (mantissa >= 10 ** digits) {
    mantissa /= 10;
    power += 1;
  }
  if (Math.abs(mantissa * 10 ** power - value) / value > 1e-6) {
    return { error: `Для ${count} смужок номінал має мати не більше ${digits === 2 ? "двох значущих цифр" : "трьох значущих цифр"}.${count === 4 ? " Спробуй 5 смужок." : ""}` };
  }
  if (power < -2 || power > 9) return { error: "Такий номінал не позначити смужками: множник буває від ×0,01 до ×1 000 000 000." };
  const digitColors = String(mantissa).padStart(digits, "0").split("").map((d) => colors[Number(d)]);
  const multiplier = colors.find((c) => c.power === power);
  return { bands: [...digitColors, multiplier, byId[tolerance]] };
}

export default function (root) {
  const savedCount = stored("resistor.bands", 4);

  const $ = render(root, `
    <h2>Номінал за смужками</h2>
    <fieldset>
      <legend>Кількість смужок</legend>
      <div class="options">
        ${[4, 5, 6].map((n) => `<label class="check"><input type="radio" name="count" value="${n}"${n === savedCount ? " checked" : ""}> ${n}</label>`).join("")}
      </div>
    </fieldset>
    <div id="picture"></div>
    <div class="row" id="bands"></div>
    <p class="big" id="value"></p>
    <p id="range"></p>

    <h2>Смужки за номіналом</h2>
    <div class="row">
      <div class="field">
        <label for="target">Опір, Ом</label>
        <input id="target" type="text" inputmode="decimal" placeholder="4k7" autocomplete="off">
      </div>
      <div class="field">
        <label for="target-tolerance">Допуск</label>
        <select id="target-tolerance">
          ${roles.tolerance.options.map((c) => `<option value="${c.id}"${c.id === "gold" ? " selected" : ""}>${percent(c.tolerance)} (${c.name})</option>`).join("")}
        </select>
      </div>
      <div class="field narrow">
        <label for="target-count">Смужок</label>
        <select id="target-count"><option>4</option><option>5</option></select>
      </div>
    </div>
    <p id="status" class="status" role="status"></p>
    <div id="target-picture"></div>
    <p id="target-bands"></p>
  `);

  function count() {
    return Number(root.querySelector("input[name=count]:checked").value);
  }

  function drawBands() {
    const n = count();
    store("resistor.bands", n);
    $("#bands").innerHTML = layouts[n].map((role, i) => bandSelect(`band${i}`, role, defaults[n][i], i + 1)).join("");
    update();
  }

  function update() {
    const n = count();
    const chosen = layouts[n].map((_, i) => byId[$(`#band${i}`).value]);
    chosen.forEach((color, i) => {
      $(`#band${i}-swatch`).style.background = color.hex ?? "transparent";
    });
    $("#picture").innerHTML = resistorSvg(chosen);
    const digits = chosen.slice(0, n === 4 ? 2 : 3).map((c) => c.digit).join("");
    const multiplier = chosen[n === 4 ? 2 : 3];
    const tolerance = chosen[n === 4 ? 3 : 4].tolerance;
    const value = Number(digits) * 10 ** multiplier.power;
    const tempco = n === 6 ? `, ${chosen[5].tempco} ppm/K` : "";
    $("#value").textContent = `${formatSI(value, "Ом")} ${percent(tolerance)}${tempco}`;
    $("#range").textContent = `Реальний опір від ${formatSI(value * (1 - tolerance / 100), "Ом")} до ${formatSI(value * (1 + tolerance / 100), "Ом")}.`;
  }

  function updateTarget() {
    $("#target-picture").innerHTML = "";
    $("#target-bands").textContent = "";
    const text = $("#target").value;
    if (!text.trim()) {
      say($("#status"), "");
      return;
    }
    const value = parseSI(text);
    if (!(value > 0)) {
      say($("#status"), "Введи опір числом, наприклад 470, 4k7 або 2,2M.", "error");
      return;
    }
    const result = bandsFor(value, Number($("#target-count").value), $("#target-tolerance").value);
    if (result.error) {
      say($("#status"), result.error, "error");
      return;
    }
    say($("#status"), "");
    $("#target-picture").innerHTML = resistorSvg(result.bands);
    $("#target-bands").textContent = result.bands.map((c) => c.name).join(", ");
  }

  root.addEventListener("change", (event) => {
    if (event.target.name === "count") drawBands();
    else if (event.target.id.startsWith("band")) update();
    else updateTarget();
  });
  $("#target").addEventListener("input", updateTarget);

  drawBands();
}
