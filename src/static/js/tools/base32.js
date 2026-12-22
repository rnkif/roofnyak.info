import { render, say } from "/js/ui.js";

const alphabets = {
  base32: "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567",
  base32hex: "0123456789ABCDEFGHIJKLMNOPQRSTUV",
};

function encodeBase32(bytes, alphabet = alphabets.base32, padding = true) {
  let out = "";
  let buffer = 0;
  let bits = 0;
  for (const byte of bytes) {
    buffer = (buffer << 8) | byte;
    bits += 8;
    while (bits >= 5) {
      out += alphabet[(buffer >>> (bits - 5)) & 31];
      bits -= 5;
    }
  }
  if (bits > 0) out += alphabet[(buffer << (5 - bits)) & 31];
  return padding ? out.padEnd(Math.ceil(out.length / 8) * 8, "=") : out;
}

function decodeBase32(text, alphabet = alphabets.base32) {
  const clean = text.replace(/[\s-]+/g, "").replace(/=+$/, "").toUpperCase();
  const bytes = [];
  let buffer = 0;
  let bits = 0;
  for (const char of clean) {
    const value = alphabet.indexOf(char);
    if (value === -1) throw new Error(`Символу «${char}» нема в цьому варіанті Base32.`);
    buffer = ((buffer << 5) | value) & 0xfff;
    bits += 5;
    if (bits >= 8) {
      bytes.push((buffer >>> (bits - 8)) & 255);
      bits -= 8;
    }
  }
  return new Uint8Array(bytes);
}

export default function (root) {
  const $ = render(root, `
    <div class="field">
      <label for="input" id="input-label">Текст</label>
      <textarea id="input" rows="6" spellcheck="false"></textarea>
    </div>
    <fieldset>
      <legend>Дія</legend>
      <div class="options">
        <label class="check"><input type="radio" name="mode" value="encode" checked> Закодувати</label>
        <label class="check"><input type="radio" name="mode" value="decode"> Розкодувати</label>
      </div>
    </fieldset>
    <div class="row">
      <div class="field narrow">
        <label for="variant">Варіант</label>
        <select id="variant">
          <option value="base32">Base32</option>
          <option value="base32hex">Base32hex</option>
        </select>
      </div>
      <div class="field">
        <label class="check" id="padding-option"><input type="checkbox" id="padding" checked> Доповнювати знаком =</label>
      </div>
    </div>
    <div class="field">
      <label for="output" id="output-label">Base32</label>
      <textarea id="output" rows="6" readonly></textarea>
    </div>
    <p id="status" class="status" role="status"></p>
    <div class="actions">
      <button type="button" class="primary" data-copy="output">Скопіювати</button>
    </div>
  `);

  const input = $("#input");
  const output = $("#output");
  const status = $("#status");

  function update() {
    const decode = root.querySelector("input[name=mode]:checked").value === "decode";
    const alphabet = alphabets[$("#variant").value];
    $("#input-label").textContent = decode ? "Base32" : "Текст";
    $("#output-label").textContent = decode ? "Текст" : "Base32";
    $("#padding-option").hidden = decode;
    input.classList.toggle("mono", decode);
    output.classList.toggle("mono", !decode);
    say(status, "");
    try {
      output.value = decode
        ? new TextDecoder("utf-8", { fatal: true }).decode(decodeBase32(input.value, alphabet))
        : encodeBase32(new TextEncoder().encode(input.value), alphabet, $("#padding").checked);
    } catch (error) {
      output.value = "";
      say(status, error instanceof TypeError ? "Розкодувалось, але всередині не текст UTF-8." : error.message, "error");
    }
  }

  input.addEventListener("input", update);
  root.addEventListener("change", update);
  input.focus();
}
