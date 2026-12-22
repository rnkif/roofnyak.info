import { render } from "/js/ui.js";

const formats = {
  js: ["\\u0444 (JavaScript, JSON, Java)", (code) => (code > 0xffff ? String.fromCodePoint(code).split("").map((unit) => `\\u${hex(unit.charCodeAt(0), 4)}`).join("") : `\\u${hex(code, 4)}`)],
  es6: ["\\u{444} (JavaScript ES6, Rust, Swift)", (code) => `\\u{${code.toString(16).toUpperCase()}}`],
  python: ["\\u0444 і \\U0001F600 (Python, C)", (code) => (code > 0xffff ? `\\U${hex(code, 8)}` : `\\u${hex(code, 4)}`)],
  css: ["\\444 (CSS)", (code) => `\\${code.toString(16).toUpperCase()} `],
  html: ["&#x444; (HTML)", (code) => `&#x${code.toString(16).toUpperCase()};`],
};

function hex(code, width) {
  return code.toString(16).toUpperCase().padStart(width, "0");
}

function encode(text, format, onlyNonAscii) {
  const write = formats[format][1];
  return Array.from(text, (char) => {
    const code = char.codePointAt(0);
    return onlyNonAscii && code < 128 ? char : write(code);
  }).join("");
}

function decode(text) {
  return text.replace(
    /\\u\{([0-9a-f]{1,6})\}|\\U([0-9a-f]{8})|\\u([0-9a-f]{4})|\\x([0-9a-f]{2})|&#x([0-9a-f]+);|&#(\d+);/gi,
    (match, braced, long, short, byte, htmlHex, htmlDec) => {
      const code = parseInt(braced ?? long ?? short ?? byte ?? htmlHex ?? htmlDec, htmlDec ? 10 : 16);
      return code <= 0x10ffff ? String.fromCodePoint(code) : match;
    },
  );
}

export default function (root) {
  const $ = render(root, `
    <div class="field">
      <label for="input">Текст</label>
      <textarea id="input" rows="6" spellcheck="false"></textarea>
    </div>
    <fieldset>
      <legend>Дія</legend>
      <div class="options">
        <label class="check"><input type="radio" name="mode" value="encode" checked> Екранувати</label>
        <label class="check"><input type="radio" name="mode" value="decode"> Повернути символи</label>
      </div>
    </fieldset>
    <div class="row" id="encode-options">
      <div class="field">
        <label for="format">Формат</label>
        <select id="format">
          ${Object.entries(formats).map(([id, [label]]) => `<option value="${id}">${label}</option>`).join("")}
        </select>
      </div>
      <div class="field">
        <label class="check"><input type="checkbox" id="non-ascii" checked> Тільки символи поза ASCII</label>
      </div>
    </div>
    <div class="field">
      <label for="output">Результат</label>
      <textarea id="output" rows="6" readonly class="mono"></textarea>
    </div>
    <div class="actions">
      <button type="button" class="primary" data-copy="output">Скопіювати</button>
    </div>
  `);

  const input = $("#input");

  function update() {
    const decoding = root.querySelector("input[name=mode]:checked").value === "decode";
    $("#encode-options").hidden = decoding;
    $("#output").value = decoding ? decode(input.value) : encode(input.value, $("#format").value, $("#non-ascii").checked);
  }

  input.addEventListener("input", update);
  root.addEventListener("change", update);
  input.focus();
}
