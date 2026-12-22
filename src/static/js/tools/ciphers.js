import { render, stored, store } from "/js/ui.js";

const alphabets = ["abcdefghijklmnopqrstuvwxyz", "абвгґдеєжзиіїйклмнопрстуфхцчшщьюя"];

function mapLetters(text, fn) {
  let index = 0;
  return [...text]
    .map((char) => {
      const lower = char.toLocaleLowerCase("uk");
      const alphabet = alphabets.find((a) => a.includes(lower));
      if (!alphabet) return char;
      const out = alphabet[fn(alphabet.indexOf(lower), alphabet.length, index++)];
      return char === lower ? out : out.toLocaleUpperCase("uk");
    })
    .join("");
}

function vigenereShifts(key) {
  return [...key.toLocaleLowerCase("uk")].map((char) => alphabets.map((a) => a.indexOf(char)).find((i) => i >= 0)).filter((i) => i !== undefined);
}

const ciphers = {
  caesar: ["Цезар", (text, { shift }, sign) => mapLetters(text, (i, n) => (((i + sign * shift) % n) + n) % n)],
  rot13: ["ROT13", (text) => mapLetters(text, (i, n) => (n === 26 ? (i + 13) % 26 : i))],
  atbash: ["Атбаш", (text) => mapLetters(text, (i, n) => n - 1 - i)],
  vigenere: ["Віженер", (text, { key }, sign) => {
    const shifts = vigenereShifts(key);
    if (!shifts.length) return text;
    return mapLetters(text, (i, n, k) => (((i + sign * shifts[k % shifts.length]) % n) + n) % n);
  }],
};

export default function (root) {
  const saved = stored("ciphers.kind", "caesar");
  const $ = render(root, `
    <div class="row">
      <div class="field narrow"><label for="kind">шифр</label><select id="kind">${Object.entries(ciphers).map(([id, [label]]) => `<option value="${id}"${id === saved ? " selected" : ""}>${label}</option>`).join("")}</select></div>
      <div class="field narrow" id="shift-field"><label for="shift">зсув</label><input id="shift" type="number" value="3"></div>
      <div class="field" id="key-field"><label for="key">ключ</label><input id="key" type="text" value="roof" autocomplete="off"></div>
      <div class="field narrow"><label for="direction">шо робити</label><select id="direction"><option value="1">зашифрувати</option><option value="-1">розшифрувати</option></select></div>
    </div>
    <div class="cols">
      <div class="field"><label for="input">текст</label><textarea id="input" rows="8"></textarea></div>
      <div class="field"><label for="output">результат</label><textarea id="output" rows="8" readonly></textarea></div>
    </div>
    <p class="hint">шифрує латиницю і українські букви,решту символів не чіпає</p>
    <div class="actions"><button type="button" class="primary" data-copy="output">скопіювати</button></div>
  `);

  function update() {
    const kind = $("#kind").value;
    store("ciphers.kind", kind);
    $("#shift-field").hidden = kind !== "caesar";
    $("#key-field").hidden = kind !== "vigenere";
    $("#direction").disabled = kind === "rot13" || kind === "atbash";
    const sign = Number($("#direction").value);
    $("#output").value = ciphers[kind][1]($("#input").value, { shift: Math.trunc(Number($("#shift").value) || 0), key: $("#key").value }, sign);
  }

  root.addEventListener("input", update);
  update();
}
