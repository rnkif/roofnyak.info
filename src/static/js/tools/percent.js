import { render, fmtNumber } from "/js/ui.js";

const cases = [
  ["of", "відсоток від числа", "відсоток", "число", (a, b) => (a / 100) * b, ""],
  ["share", "яка це частка", "число", "від числа", (a, b) => (a / b) * 100, "%"],
  ["change", "на скільки помінялось", "було", "стало", (a, b) => ((b - a) / Math.abs(a)) * 100, "%"],
  ["add", "додати відсоток", "число", "відсоток", (a, b) => a * (1 + b / 100), ""],
  ["sub", "відняти відсоток", "число", "відсоток", (a, b) => a * (1 - b / 100), ""],
];

const number = (input) => Number(input.value.replace(/\s/g, "").replace(",", "."));

export default function (root) {
  const $ = render(root, cases.map(([id, title, first, second]) => `
    <h3>${title}</h3>
    <div class="row">
      <div class="field narrow"><label for="${id}-a">${first}</label><input id="${id}-a" type="text" inputmode="decimal" autocomplete="off"></div>
      <div class="field narrow"><label for="${id}-b">${second}</label><input id="${id}-b" type="text" inputmode="decimal" autocomplete="off"></div>
      <div class="field"><span class="label">результат</span><p class="big" id="${id}-out">-</p></div>
    </div>`).join(""));

  root.addEventListener("input", () => {
    for (const [id, , , , fn, unit] of cases) {
      const value = fn(number($(`#${id}-a`)), number($(`#${id}-b`)));
      const filled = $(`#${id}-a`).value.trim() && $(`#${id}-b`).value.trim();
      $(`#${id}-out`).textContent = filled && Number.isFinite(value) ? `${fmtNumber(value, 4)}${unit}` : "-";
    }
  });
}
