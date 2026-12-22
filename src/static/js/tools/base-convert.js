import { render, escapeHtml } from "/js/ui.js";

const digits = "0123456789abcdefghijklmnopqrstuvwxyz";
const named = [
  [2, "двійкова"],
  [8, "вісімкова"],
  [10, "десяткова"],
  [16, "шістнадцяткова"],
];

function parse(text, base) {
  let clean = text.trim().toLowerCase().replace(/[\s_]/g, "");
  const negative = clean.startsWith("-");
  if (negative) clean = clean.slice(1);
  if ((base === 16 && clean.startsWith("0x")) || (base === 2 && clean.startsWith("0b")) || (base === 8 && clean.startsWith("0o"))) clean = clean.slice(2);
  if (!clean) return null;
  let value = 0n;
  for (const char of clean) {
    const digit = digits.indexOf(char);
    if (digit < 0 || digit >= base) throw new Error(`«${char}» не буває в системі з основою ${base}`);
    value = value * BigInt(base) + BigInt(digit);
  }
  return negative ? -value : value;
}

function format(value, base) {
  const negative = value < 0n;
  let rest = negative ? -value : value;
  let out = "";
  do {
    out = digits[Number(rest % BigInt(base))] + out;
    rest /= BigInt(base);
  } while (rest > 0n);
  return (negative ? "-" : "") + out;
}

export default function (root) {
  const $ = render(root, `
    <div class="row">
      <div class="field">
        <label for="input">число</label>
        <input id="input" type="text" class="mono" placeholder="255" autocomplete="off" spellcheck="false">
      </div>
      <div class="field narrow">
        <label for="from">основа</label>
        <input id="from" type="number" min="2" max="36" value="10">
      </div>
      <div class="field narrow">
        <label for="custom">ще в основу</label>
        <input id="custom" type="number" min="2" max="36" value="36">
      </div>
    </div>
    <p id="status" class="status error" role="status"></p>
    <div class="table-scroll"><table class="data" id="out"></table></div>
  `);

  function update() {
    $("#status").textContent = "";
    $("#out").innerHTML = "";
    const from = Number($("#from").value);
    const custom = Number($("#custom").value);
    if (!(from >= 2 && from <= 36 && custom >= 2 && custom <= 36)) {
      $("#status").textContent = "основа буває від 2 до 36";
      return;
    }
    let value;
    try {
      value = parse($("#input").value, from);
    } catch (error) {
      $("#status").textContent = error.message;
      return;
    }
    if (value === null) return;
    const rows = [...named, [custom, `основа ${custom}`]];
    $("#out").innerHTML = rows
      .map(([base, label], i) => `<tr><th>${label}</th><td class="mono" id="out-${i}">${escapeHtml(format(value, base))}</td><td><button type="button" class="link" data-copy="out-${i}">скопіювати</button></td></tr>`)
      .join("");
  }

  root.addEventListener("input", update);
  $("#input").focus();
}
