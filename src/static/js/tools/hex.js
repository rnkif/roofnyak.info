import { render, say } from "/js/ui.js";

const formats = {
  hex: { label: "Hex", radix: 16, width: 2, pattern: /^[0-9a-f]+$/i },
  binary: { label: "Двійковий", radix: 2, width: 8, pattern: /^[01]+$/ },
  decimal: { label: "Десятковий", radix: 10, width: 0, pattern: /^\d+$/ },
};

function toBytes(text, format) {
  const { radix, width, pattern } = formats[format];
  const clean = text.replace(/0x/gi, " ").trim();
  if (!clean) return new Uint8Array();
  let groups = clean.split(/[\s,;:]+/);
  if (width && groups.length === 1) {
    if (groups[0].length % width) throw new Error(`Без пробілів кожен байт має займати рівно ${width} ${width === 2 ? "цифри" : "цифр"}.`);
    groups = groups[0].match(new RegExp(`.{${width}}`, "g"));
  }
  if (!groups.every((group) => pattern.test(group))) throw new Error(`Тут є символи, яких не буває в записі «${formats[format].label}».`);
  const bytes = groups.map((group) => parseInt(group, radix));
  if (bytes.some((byte) => byte > 255) || (width && groups.some((group) => group.length > width))) {
    throw new Error("Кожен байт має бути від 0 до 255. Розділи байти пробілами.");
  }
  return new Uint8Array(bytes);
}

function fromBytes(bytes, format, compact) {
  const { radix, width } = formats[format];
  const parts = Array.from(bytes, (byte) => byte.toString(radix).padStart(width, "0"));
  return parts.join(compact && width ? "" : " ");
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
        <label class="check"><input type="radio" name="mode" value="encode" checked> Текст у байти</label>
        <label class="check"><input type="radio" name="mode" value="decode"> Байти в текст</label>
      </div>
    </fieldset>
    <div class="row">
      <div class="field narrow">
        <label for="format">Запис байтів</label>
        <select id="format">
          ${Object.entries(formats).map(([id, { label }]) => `<option value="${id}">${label}</option>`).join("")}
        </select>
      </div>
      <div class="field">
        <label class="check" id="compact-option"><input type="checkbox" id="compact"> Без пробілів</label>
      </div>
    </div>
    <div class="field">
      <label for="output" id="output-label">Байти</label>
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
    const format = $("#format").value;
    $("#input-label").textContent = decode ? "Байти" : "Текст";
    $("#output-label").textContent = decode ? "Текст" : "Байти";
    $("#compact-option").hidden = decode || format === "decimal";
    input.classList.toggle("mono", decode);
    output.classList.toggle("mono", !decode);
    say(status, "");
    try {
      output.value = decode
        ? new TextDecoder("utf-8", { fatal: true }).decode(toBytes(input.value, format))
        : fromBytes(new TextEncoder().encode(input.value), format, $("#compact").checked);
    } catch (error) {
      output.value = "";
      say(status, error instanceof TypeError ? "Ці байти не складаються в текст UTF-8." : error.message, "error");
    }
  }

  input.addEventListener("input", update);
  root.addEventListener("change", update);
  input.focus();
}
