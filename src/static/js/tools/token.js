import { render, fmtNumber, stored, store } from "/js/ui.js";
import { randomString } from "/js/lib/random.js";
import { bytesToBase64 } from "/js/lib/base64.js";
import { toHex } from "/js/lib/hash.js";

const formats = {
  hex: { label: "Hex", unit: "bytes" },
  base64: { label: "Base64", unit: "bytes" },
  base64url: { label: "Base64url", unit: "bytes" },
  alnum: { label: "Літери й цифри", unit: "chars", alphabet: "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789" },
  lower: { label: "Малі літери й цифри", unit: "chars", alphabet: "abcdefghijklmnopqrstuvwxyz0123456789" },
  digits: { label: "Тільки цифри", unit: "chars", alphabet: "0123456789" },
};

function token(format, size) {
  const { alphabet } = formats[format];
  if (alphabet) return randomString(alphabet, size);
  const bytes = crypto.getRandomValues(new Uint8Array(size));
  if (format === "hex") return toHex(bytes);
  return bytesToBase64(bytes, format === "base64url");
}

export default function (root) {
  const saved = stored("token.settings", { format: "hex", size: 32, count: 1 });
  const $ = render(root, `
    <div class="row">
      <div class="field">
        <label for="format">Формат</label>
        <select id="format">
          ${Object.entries(formats).map(([id, { label }]) => `<option value="${id}"${id === saved.format ? " selected" : ""}>${label}</option>`).join("")}
        </select>
      </div>
      <div class="field narrow">
        <label for="size" id="size-label">Байтів</label>
        <input id="size" type="number" min="1" max="1024" value="${saved.size}">
      </div>
      <div class="field narrow">
        <label for="count">Скільки</label>
        <input id="count" type="number" min="1" max="100" value="${saved.count}">
      </div>
    </div>
    <div class="field">
      <label for="output">Ключ</label>
      <textarea id="output" rows="4" readonly class="mono"></textarea>
      <p class="big" id="entropy"></p>
      <p class="hint" id="crack"></p>
    </div>
    <div class="actions">
      <button type="button" class="primary" data-copy="output">Скопіювати</button>
      <button type="button" id="again">Згенерувати ще</button>
    </div>
  `);

  function update() {
    const format = $("#format").value;
    const size = Math.min(1024, Math.max(1, Number($("#size").value) || 1));
    const count = Math.min(100, Math.max(1, Number($("#count").value) || 1));
    const { unit, alphabet } = formats[format];
    store("token.settings", { format, size, count });
    $("#size-label").textContent = unit === "bytes" ? "Байтів" : "Символів";
    $("#output").value = Array.from({ length: count }, () => token(format, size)).join("\n");
    const bits = unit === "bytes" ? size * 8 : size * Math.log2(alphabet.length);
    $("#entropy").textContent = `${fmtNumber(bits, 0)} біт випадковості в кожному.`;
    const seconds = 2 ** (bits - 1) / 1e12;
    const spans = [[31_557_600 * 1e10, "довше ніж існує всесвіт"], [31_557_600, "років", 31_557_600], [86_400, "днів", 86_400], [3600, "годин", 3600], [60, "хвилин", 60], [0, "секунд", 1]];
    const [, label, span] = spans.find(([from]) => seconds >= from);
    $("#crack").textContent = `перебором на трильйоні спроб за секунду: ${span ? `${fmtNumber(Math.max(seconds / span, 0.1), seconds / span < 10 ? 1 : 0)} ${label}` : label} в середньому`;
  }

  root.addEventListener("input", (event) => {
    if (event.target.matches("select, input")) update();
  });
  $("#again").addEventListener("click", update);
  update();
}
