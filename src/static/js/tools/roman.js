import { render } from "/js/ui.js";

const table = [[1000, "M"], [900, "CM"], [500, "D"], [400, "CD"], [100, "C"], [90, "XC"], [50, "L"], [40, "XL"], [10, "X"], [9, "IX"], [5, "V"], [4, "IV"], [1, "I"]];

function toRoman(number) {
  let rest = number;
  let out = "";
  for (const [value, symbol] of table) {
    while (rest >= value) {
      out += symbol;
      rest -= value;
    }
  }
  return out;
}

function fromRoman(text) {
  const upper = text.trim().toUpperCase();
  if (!/^[MDCLXVI]+$/.test(upper)) return null;
  const values = { M: 1000, D: 500, C: 100, L: 50, X: 10, V: 5, I: 1 };
  let total = 0;
  for (let i = 0; i < upper.length; i++) {
    const value = values[upper[i]];
    total += value < (values[upper[i + 1]] ?? 0) ? -value : value;
  }
  return toRoman(total) === upper ? total : null;
}

export default function (root) {
  const $ = render(root, `
    <div class="row">
      <div class="field"><label for="arabic">звичайне число</label><input id="arabic" type="text" inputmode="numeric" value="2026" autocomplete="off"></div>
      <div class="field"><label for="roman">римське</label><input id="roman" type="text" class="mono" autocomplete="off" spellcheck="false"></div>
    </div>
    <p id="status" class="status error" role="status"></p>
  `);

  $("#arabic").addEventListener("input", () => {
    const number = Number($("#arabic").value.trim());
    $("#status").textContent = "";
    if (!$("#arabic").value.trim()) return ($("#roman").value = "");
    if (!Number.isInteger(number) || number < 1 || number > 3999) {
      $("#status").textContent = "римськими пишуть числа від 1 до 3999";
      return;
    }
    $("#roman").value = toRoman(number);
  });

  $("#roman").addEventListener("input", () => {
    $("#status").textContent = "";
    if (!$("#roman").value.trim()) return ($("#arabic").value = "");
    const number = fromRoman($("#roman").value);
    if (number === null) {
      $("#status").textContent = "це не правильне римське число";
      return;
    }
    $("#arabic").value = number;
  });

  $("#arabic").dispatchEvent(new Event("input"));
}
