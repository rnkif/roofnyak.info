import { render } from "/js/ui.js";
import { parseSI, formatSI } from "/js/lib/si.js";

const quantities = [
  ["u", "Напруга", "В", "12"],
  ["i", "Струм", "А", "20m"],
  ["r", "Опір", "Ом", "4k7"],
  ["p", "Потужність", "Вт", "0,5"],
];

const formulas = {
  "i,u": ({ u, i }) => ({ r: u / i, p: u * i }),
  "r,u": ({ u, r }) => ({ i: u / r, p: (u * u) / r }),
  "p,u": ({ u, p }) => ({ i: p / u, r: (u * u) / p }),
  "i,r": ({ i, r }) => ({ u: i * r, p: i * i * r }),
  "i,p": ({ i, p }) => ({ u: p / i, r: p / (i * i) }),
  "p,r": ({ r, p }) => ({ u: Math.sqrt(p * r), i: Math.sqrt(p / r) }),
};

export default function (root) {
  const $ = render(root, `
    <p>Введи будь-які два значення, решта порахується. Можна писати з префіксами: 4k7, 20m, 2,2M.</p>
    <div class="row">
      ${quantities.map(([id, label, unit, example]) => `
        <div class="field">
          <label for="${id}">${label}, ${unit}</label>
          <input id="${id}" type="text" inputmode="decimal" placeholder="${example}" autocomplete="off">
          <p class="hint" id="${id}-hint"></p>
        </div>`).join("")}
    </div>
    <p class="big" id="headline"></p>
    <div class="actions">
      <button type="button" id="clear">Очистити</button>
    </div>
  `);

  let sources = [];

  function update() {
    for (const [id] of quantities) $(`#${id}-hint`).textContent = "";
    $("#headline").textContent = "";
    const known = sources.filter((id) => Number.isFinite(parseSI($(`#${id}`).value)));
    if (known.length < 2) return;
    const values = Object.fromEntries(known.map((id) => [id, parseSI($(`#${id}`).value)]));
    const result = formulas[[...known].sort().join(",")](values);
    for (const [id, , unit] of quantities) {
      if (known.includes(id)) continue;
      $(`#${id}`).value = Number.isFinite(result[id]) ? String(Number(result[id].toPrecision(6))).replace(".", ",") : "";
      $(`#${id}-hint`).textContent = Number.isFinite(result[id]) ? `= ${formatSI(result[id], unit)}` : "Ділення на нуль";
    }
    const all = { ...values, ...result };
    if (quantities.every(([id]) => Number.isFinite(all[id]))) $("#headline").textContent = quantities.map(([id, , unit]) => formatSI(all[id], unit)).join(" · ");
  }

  for (const [id] of quantities) {
    $(`#${id}`).addEventListener("input", () => {
      sources = [id, ...sources.filter((other) => other !== id)].slice(0, 2);
      update();
    });
  }

  $("#clear").addEventListener("click", () => {
    sources = [];
    for (const [id] of quantities) {
      $(`#${id}`).value = "";
      $(`#${id}-hint`).textContent = "";
    }
  });
}
