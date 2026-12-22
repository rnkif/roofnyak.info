import { render, escapeHtml, fmtNumber, debounce } from "/js/ui.js";

const categories = [
  ["Lu", "Велика літера"],
  ["Ll", "Мала літера"],
  ["Lt", "Літера-титл"],
  ["Lm", "Літера-модифікатор"],
  ["Lo", "Інша літера"],
  ["Mn", "Діакритичний знак"],
  ["Mc", "Діакритичний знак"],
  ["Me", "Обрамлювальний знак"],
  ["Nd", "Цифра"],
  ["Nl", "Літерне число"],
  ["No", "Інше число"],
  ["Pc", "З'єднувальна пунктуація"],
  ["Pd", "Тире чи дефіс"],
  ["Ps", "Відкривна дужка"],
  ["Pe", "Закривна дужка"],
  ["Pi", "Відкривні лапки"],
  ["Pf", "Закривні лапки"],
  ["Po", "Пунктуація"],
  ["Sm", "Математичний символ"],
  ["Sc", "Символ валюти"],
  ["Sk", "Символ-модифікатор"],
  ["So", "Інший символ"],
  ["Zs", "Пробіл"],
  ["Zl", "Роздільник рядків"],
  ["Zp", "Роздільник абзаців"],
  ["Cc", "Керівний символ"],
  ["Cf", "Форматувальний символ"],
  ["Co", "Приватна область"],
  ["Cn", "Не призначений"],
].map(([id, name]) => [new RegExp(`^\\p{gc=${id}}$`, "u"), name]);

const encoder = new TextEncoder();
const limit = 500;

function category(char) {
  return categories.find(([pattern]) => pattern.test(char))?.[1] ?? "-";
}

function visible(char) {
  return /[\p{C}\p{Z}\p{M}]/u.test(char) ? "" : char;
}

export default function (root) {
  const $ = render(root, `
    <div class="field">
      <label for="input">Текст або символ</label>
      <textarea id="input" rows="3">Ї€👍</textarea>
    </div>
    <p id="summary" class="status big" role="status"></p>
    <div class="table-scroll" id="result"></div>
  `);

  function update() {
    const chars = [...$("#input").value];
    $("#summary").textContent =
      chars.length > limit ? `Показано перші ${fmtNumber(limit, 0)} з ${fmtNumber(chars.length, 0)} символів.` : "";
    $("#result").innerHTML = chars.length
      ? `<table class="data">
          <thead><tr><th>Символ</th><th>Код</th><th>Тип</th><th>UTF-8</th><th>HTML</th><th>JavaScript</th></tr></thead>
          <tbody>${chars
            .slice(0, limit)
            .map((char) => {
              const point = char.codePointAt(0);
              const hex = point.toString(16).toUpperCase();
              const bytes = [...encoder.encode(char)].map((byte) => byte.toString(16).toUpperCase().padStart(2, "0")).join(" ");
              const js = point > 0xffff ? `\\u{${hex}}` : `\\u${hex.padStart(4, "0")}`;
              return `<tr><td>${escapeHtml(visible(char))}</td><td class="mono">U+${hex.padStart(4, "0")}</td><td>${category(char)}</td><td class="mono">${bytes}</td><td class="mono">&amp;#x${hex};</td><td class="mono">${escapeHtml(js)}</td></tr>`;
            })
            .join("")}</tbody>
        </table>`
      : "";
  }

  $("#input").addEventListener("input", debounce(update, 150));
  update();
}
