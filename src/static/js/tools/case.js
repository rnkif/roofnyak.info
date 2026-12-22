import { render, escapeHtml, stored, store } from "/js/ui.js";

const lower = (text) => text.toLocaleLowerCase("uk");
const upper = (text) => text.toLocaleUpperCase("uk");
const capitalize = (word) => upper(word.charAt(0)) + lower(word.slice(1));

function words(line) {
  return line
    .replace(/(\p{Ll}|\d)(\p{Lu})/gu, "$1 $2")
    .split(/[^\p{L}\p{N}]+/u)
    .filter(Boolean);
}

const perLine = (fn) => (text) => text.split("\n").map(fn).join("\n");

const modes = [
  ["upper", "ВЕЛИКІ ЛІТЕРИ", upper],
  ["lower", "малі літери", lower],
  ["sentence", "Як у реченні", (text) => lower(text).replace(/(^|[.!?…]\s+|\n\s*)(\p{L})/gu, (_, before, letter) => before + upper(letter))],
  ["title", "Кожне Слово З Великої", (text) => lower(text).replace(/(^|[^\p{L}'’])(\p{L})/gu, (_, before, letter) => before + upper(letter))],
  ["camel", "camelCase", perLine((line) => words(line).map((word, i) => (i ? capitalize(word) : lower(word))).join(""))],
  ["pascal", "PascalCase", perLine((line) => words(line).map(capitalize).join(""))],
  ["snake", "snake_case", perLine((line) => words(line).map(lower).join("_"))],
  ["kebab", "kebab-case", perLine((line) => words(line).map(lower).join("-"))],
  ["constant", "CONSTANT_CASE", perLine((line) => words(line).map(upper).join("_"))],
  ["invert", "іНВЕРСІЯ рЕГІСТРУ", (text) => [...text].map((char) => (char === lower(char) ? upper(char) : lower(char))).join("")],
  ["alternate", "ЧеРгУвАнНя", (text) => {
    let index = 0;
    return [...text].map((char) => (/\p{L}/u.test(char) ? (index++ % 2 ? lower(char) : upper(char)) : char)).join("");
  }],
];

export default function (root) {
  const saved = stored("case.mode", "upper");
  const $ = render(root, `
    <div class="field">
      <label for="input">Текст</label>
      <textarea id="input" rows="8"></textarea>
    </div>
    <fieldset>
      <legend>Перетворити на</legend>
      <div class="options">
        ${modes.map(([id, label]) => `<label class="check"><input type="radio" name="mode" value="${id}"${id === saved ? " checked" : ""}> ${escapeHtml(label)}</label>`).join("")}
      </div>
    </fieldset>
    <div class="field">
      <label for="output">Результат</label>
      <textarea id="output" rows="8" readonly></textarea>
    </div>
    <div class="actions">
      <button type="button" class="primary" data-copy="output">Скопіювати</button>
    </div>
  `);

  const input = $("#input");
  const output = $("#output");

  function update() {
    const mode = root.querySelector("input[name=mode]:checked").value;
    store("case.mode", mode);
    output.value = modes.find(([id]) => id === mode)[2](input.value);
  }

  input.addEventListener("input", update);
  root.addEventListener("change", update);
  input.focus();
}
