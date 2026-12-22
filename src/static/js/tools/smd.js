import { render, say } from "/js/ui.js";
import { parseSI, formatSI } from "/js/lib/si.js";
import { series } from "/js/lib/eseries.js";

const eiaMultipliers = { Z: 0.001, Y: 0.01, R: 0.01, X: 0.1, S: 0.1, A: 1, B: 10, H: 10, C: 100, D: 1000, E: 10000, F: 100000 };
const eiaLetters = { "-3": "Z", "-2": "Y", "-1": "X", 0: "A", 1: "B", 2: "C", 3: "D", 4: "E", 5: "F" };

function decode(text) {
  const code = text.trim().toUpperCase().replace(",", ".");
  if (/^0+$/.test(code)) return { value: 0, how: "Перемичка, нульовий опір." };
  if (/^\d*R\d*$/.test(code) && code !== "R") {
    const eia = code.match(/^(\d{2})R$/);
    const index = eia ? Number(eia[1]) : 0;
    const alternative = index >= 1 && index <= 96 ? ` Якщо це код EIA-96, то ${formatSI(series.E96[index - 1], "Ом")}.` : "";
    return { value: Number(code.replace("R", ".")), how: `R стоїть на місці коми.${alternative}` };
  }
  if (/^\d*M\d*$/.test(code) && code !== "M") {
    return { value: Number(code.replace("M", ".")) / 1000, how: "M стоїть на місці коми, значення в міліомах." };
  }
  if (/^\d{3}$/.test(code)) {
    return { value: Number(code.slice(0, 2)) * 10 ** Number(code[2]), how: `${code.slice(0, 2)} × 10${superscript(code[2])}` };
  }
  if (/^\d{4}$/.test(code)) {
    return { value: Number(code.slice(0, 3)) * 10 ** Number(code[3]), how: `${code.slice(0, 3)} × 10${superscript(code[3])}` };
  }
  const eia = code.match(/^(\d{2})([ZYRXSABHCDEF])$/);
  if (eia) {
    const index = Number(eia[1]);
    if (index < 1 || index > 96) return { error: "У коді EIA-96 число має бути від 01 до 96." };
    const base = Math.round(series.E96[index - 1] * 100);
    return { value: base * eiaMultipliers[eia[2]], how: `EIA-96: ${eia[1]} = ${base}, ${eia[2]} = ×${String(eiaMultipliers[eia[2]]).replace(".", ",")}` };
  }
  return { error: "Не знаю такого коду. Бувають коди з трьох чи чотирьох цифр (103, 1002), з R замість коми (4R7) і EIA-96 (01C)." };
}

function superscript(digit) {
  return "⁰¹²³⁴⁵⁶⁷⁸⁹"[Number(digit)];
}

function significant(value, digits) {
  const power = Math.floor(Math.log10(value)) - (digits - 1);
  const mantissa = Math.round(value / 10 ** power);
  if (Math.abs(mantissa * 10 ** power - value) / value > 1e-6) return null;
  return mantissa >= 10 ** digits ? { mantissa: mantissa / 10, power: power + 1 } : { mantissa, power };
}

function rNotation(value, digits) {
  return value.toPrecision(digits).replace(".", "R").replace(/^0R/, "R");
}

function encode(value) {
  const codes = [];
  const two = significant(value, 2);
  if (two && two.power >= 0 && two.power <= 9) codes.push(["3 цифри (±5%)", `${two.mantissa}`.padStart(2, "0") + two.power]);
  else if (two && value < 10) codes.push(["3 цифри (±5%)", rNotation(value, 2)]);
  const three = significant(value, 3);
  if (three && three.power >= 0 && three.power <= 9) codes.push(["4 цифри (±1%)", `${three.mantissa}`.padStart(3, "0") + three.power]);
  else if (three && value < 100) codes.push(["4 цифри (±1%)", rNotation(value, 3)]);
  if (three) {
    const index = series.E96.findIndex((m) => Math.round(m * 100) === three.mantissa);
    const letter = eiaLetters[three.power];
    if (index > -1 && letter) codes.push(["EIA-96 (±1%)", `${String(index + 1).padStart(2, "0")}${letter}`]);
  }
  return codes;
}

export default function (root) {
  const $ = render(root, `
    <div class="row">
      <div class="field">
        <label for="code">Код на резисторі</label>
        <input id="code" type="text" placeholder="103" autocomplete="off" spellcheck="false" class="mono">
      </div>
    </div>
    <p class="big" id="value"></p>
    <p id="how"></p>
    <p id="status" class="status" role="status"></p>

    <h2>Код за номіналом</h2>
    <div class="row">
      <div class="field">
        <label for="target">Опір, Ом</label>
        <input id="target" type="text" inputmode="decimal" placeholder="4k7" autocomplete="off">
      </div>
    </div>
    <p id="target-status" class="status" role="status"></p>
    <dl class="kv" id="codes"></dl>
  `);

  function update() {
    $("#value").textContent = "";
    $("#how").textContent = "";
    if (!$("#code").value.trim()) {
      say($("#status"), "");
      return;
    }
    const result = decode($("#code").value);
    if (result.error) {
      say($("#status"), result.error, "error");
      return;
    }
    say($("#status"), "");
    $("#value").textContent = formatSI(result.value, "Ом");
    $("#how").textContent = result.how;
  }

  function updateTarget() {
    $("#codes").innerHTML = "";
    if (!$("#target").value.trim()) {
      say($("#target-status"), "");
      return;
    }
    const value = parseSI($("#target").value);
    if (!(value > 0)) {
      say($("#target-status"), "Введи опір числом, наприклад 470, 4k7 або 2,2M.", "error");
      return;
    }
    const codes = encode(value);
    if (!codes.length) {
      say($("#target-status"), "Для цього номіналу стандартного коду нема: забагато значущих цифр.", "error");
      return;
    }
    say($("#target-status"), "");
    $("#codes").innerHTML = codes.map(([name, code]) => `<dt>${name}</dt><dd class="mono">${code}</dd>`).join("");
  }

  $("#code").addEventListener("input", update);
  $("#target").addEventListener("input", updateTarget);
  $("#code").focus();
}
