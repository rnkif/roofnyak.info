import { render, say, fmtNumber } from "/js/ui.js";
import { parseSI } from "/js/lib/si.js";

const tolerances = {
  B: "±0,1 пФ",
  C: "±0,25 пФ",
  D: "±0,5 пФ",
  F: "±1%",
  G: "±2%",
  J: "±5%",
  K: "±10%",
  M: "±20%",
  Z: "від −20% до +80%",
};

const rkmPrefixes = { P: 1, П: 1, N: 1e3, Н: 1e3, U: 1e6, Μ: 1e6, µ: 1e6, МК: 1e6 };

function decode(text) {
  let code = text.trim().toUpperCase().replace(",", ".").replace(/\s+/g, "");
  let tolerance = null;
  const letter = code.match(/^(.*\d)([BCDFGJKMZ])$/);
  if (letter) {
    code = letter[1];
    tolerance = tolerances[letter[2]];
  }
  if (/^\d{3}$/.test(code)) {
    const power = { 8: -2, 9: -1 }[code[2]] ?? Number(code[2]);
    if (code[2] === "7") return { error: "Третьої цифри 7 у кодах конденсаторів не буває." };
    return { picofarads: Number(code.slice(0, 2)) * 10 ** power, tolerance };
  }
  if (/^\d{1,2}$/.test(code)) return { picofarads: Number(code), tolerance };
  const rkm = code.match(/^(\d*)(МК|[PПNНUΜµ])(\d*)$/);
  if (rkm && (rkm[1] || rkm[3])) return { picofarads: Number(`${rkm[1] || 0}.${rkm[3] || 0}`) * rkmPrefixes[rkm[2]], tolerance };
  return { error: "Не знаю такого коду. Бувають коди з трьох цифр (104), з двох (47) і з літерою на місці коми (2n2, 4u7)." };
}

function encode(picofarads) {
  const power = Math.floor(Math.log10(picofarads)) - 1;
  let mantissa = Math.round(picofarads / 10 ** power);
  let shift = power;
  if (mantissa >= 100) {
    mantissa /= 10;
    shift += 1;
  }
  if (Math.abs(mantissa * 10 ** shift - picofarads) / picofarads > 1e-6) return null;
  const third = { "-2": "8", "-1": "9" }[shift] ?? (shift >= 0 && shift <= 6 ? String(shift) : null);
  const [prefix, scale] = picofarads >= 1e6 ? ["u", 1e6] : picofarads >= 1e3 ? ["n", 1e3] : ["p", 1];
  const rkm = String(Number((picofarads / scale).toPrecision(3))).replace(/^0\./, ".").replace(".", prefix);
  return { code: third ? `${mantissa}${third}` : null, rkm: rkm.includes(prefix) ? rkm : `${rkm}${prefix}` };
}

function values(picofarads) {
  return [
    ["Пікофаради", `${fmtNumber(picofarads, 3)} пФ`],
    ["Нанофаради", `${fmtNumber(picofarads / 1e3, 6)} нФ`],
    ["Мікрофаради", `${fmtNumber(picofarads / 1e6, 9)} мкФ`],
  ];
}

export default function (root) {
  const $ = render(root, `
    <div class="row">
      <div class="field">
        <label for="code">Код на конденсаторі</label>
        <input id="code" type="text" placeholder="104K" autocomplete="off" spellcheck="false" class="mono">
      </div>
    </div>
    <p id="status" class="status" role="status"></p>
    <dl class="kv" id="result"></dl>

    <h2>Код за ємністю</h2>
    <div class="row">
      <div class="field">
        <label for="target">Ємність, Ф</label>
        <input id="target" type="text" inputmode="decimal" placeholder="100n" autocomplete="off">
        <p class="hint">З префіксом: 22p, 4,7n, 0,1u.</p>
      </div>
    </div>
    <p id="target-status" class="status" role="status"></p>
    <dl class="kv" id="codes"></dl>
  `);

  function update() {
    $("#result").innerHTML = "";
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
    const rows = values(result.picofarads);
    if (result.tolerance) rows.push(["Допуск", result.tolerance]);
    $("#result").innerHTML = rows.map(([name, value]) => `<dt>${name}</dt><dd>${value}</dd>`).join("");
  }

  function updateTarget() {
    $("#codes").innerHTML = "";
    if (!$("#target").value.trim()) {
      say($("#target-status"), "");
      return;
    }
    const farads = parseSI($("#target").value);
    if (!(farads > 0)) {
      say($("#target-status"), "Введи ємність з префіксом, наприклад 100n або 4,7u.", "error");
      return;
    }
    const picofarads = Number((farads * 1e12).toPrecision(12));
    const result = encode(picofarads);
    if (!result) {
      say($("#target-status"), "Код з трьох цифр має дві значущі цифри, а в цієї ємності їх більше.", "error");
      return;
    }
    say($("#target-status"), "");
    const rows = values(picofarads);
    if (result.code) rows.push(["Код з трьох цифр", result.code]);
    rows.push(["Код з літерою", result.rkm]);
    $("#codes").innerHTML = rows.map(([name, value]) => `<dt>${name}</dt><dd>${value}</dd>`).join("");
  }

  $("#code").addEventListener("input", update);
  $("#target").addEventListener("input", updateTarget);
  $("#code").focus();
}
