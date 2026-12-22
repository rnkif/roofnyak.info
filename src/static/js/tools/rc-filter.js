import { render } from "/js/ui.js";
import { parseSI, formatSI } from "/js/lib/si.js";

const quantities = [
  ["r", "Опір, Ом", "Ом", "10k"],
  ["c", "Ємність, Ф", "Ф", "100n"],
  ["f", "Частота зрізу, Гц", "Гц", "159"],
];

const formulas = {
  "c,r": ({ r, c }) => ({ f: 1 / (2 * Math.PI * r * c) }),
  "f,r": ({ r, f }) => ({ c: 1 / (2 * Math.PI * r * f) }),
  "c,f": ({ c, f }) => ({ r: 1 / (2 * Math.PI * c * f) }),
};

export default function (root) {
  const $ = render(root, `
    <p>Введи будь-які два значення, третє порахується. Можна писати з префіксами: 10k, 100n, 1,5k.</p>
    <div class="row">
      ${quantities.map(([id, label, , example]) => `
        <div class="field">
          <label for="${id}">${label}</label>
          <input id="${id}" type="text" inputmode="decimal" placeholder="${example}" autocomplete="off">
          <p class="hint" id="${id}-hint"></p>
        </div>`).join("")}
    </div>
    <dl class="kv">
      <dt>Постійна часу τ = RC</dt><dd id="tau">-</dd>
    </dl>
    <p class="note">fc = 1 / (2π · R · C). На частоті зрізу сигнал слабшає на 3 дБ, далі на 6 дБ за кожне подвоєння частоти. Формула однакова для фільтра нижніх і верхніх частот.</p>
  `);

  let sources = [];

  function update() {
    for (const [id] of quantities) $(`#${id}-hint`).textContent = "";
    $("#tau").textContent = "-";
    const known = sources.filter((id) => parseSI($(`#${id}`).value) > 0);
    if (known.length < 2) return;
    const values = Object.fromEntries(known.map((id) => [id, parseSI($(`#${id}`).value)]));
    const result = { ...values, ...formulas[[...known].sort().join(",")](values) };
    for (const [id, , unit] of quantities) {
      if (known.includes(id)) continue;
      $(`#${id}`).value = String(Number(result[id].toPrecision(6))).replace(".", ",");
      $(`#${id}-hint`).textContent = `= ${formatSI(result[id], unit)}`;
    }
    $("#tau").textContent = formatSI(result.r * result.c, "с");
  }

  for (const [id] of quantities) {
    $(`#${id}`).addEventListener("input", () => {
      sources = [id, ...sources.filter((other) => other !== id)].slice(0, 2);
      update();
    });
  }
}
