import { render, stored, store } from "/js/ui.js";

const rules = [
  ["spaces", "Кілька пробілів підряд замінити одним", true, (text) => text.replace(/[ \t]{2,}/g, " ")],
  ["tabs", "Табуляцію замінити пробілом", true, (text) => text.replace(/\t/g, " ")],
  ["nbsp", "Нерозривні й інші незвичайні пробіли замінити звичайним", true, (text) => text.replace(/[\u00a0\u2000-\u200a\u202f\u205f\u3000]/g, " ")],
  ["trim", "Прибрати пробіли на початку й у кінці рядків", true, (text) => text.replace(/^[ \t]+|[ \t]+$/gm, "")],
  ["blank", "Кілька порожніх рядків замінити одним", true, (text) => text.replace(/\n[ \t]*\n(?:[ \t]*\n)+/g, "\n\n")],
  ["empty", "Прибрати всі порожні рядки", false, (text) => text.replace(/^[ \t]*\n/gm, "").replace(/\n[ \t]*$/, "")],
  ["join", "Злити все в один рядок", false, (text) => text.replace(/\s*\n\s*/g, " ")],
];

export default function (root) {
  const saved = stored("whitespace.rules", Object.fromEntries(rules.map(([id, , on]) => [id, on])));
  const $ = render(root, `
    <div class="field">
      <label for="input">Текст</label>
      <textarea id="input" rows="8"></textarea>
    </div>
    <fieldset>
      <legend>Що зробити</legend>
      ${rules.map(([id, label]) => `<div><label class="check"><input type="checkbox" id="${id}"${saved[id] ? " checked" : ""}> ${label}</label></div>`).join("")}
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

  function update() {
    const active = Object.fromEntries(rules.map(([id]) => [id, $(`#${id}`).checked]));
    store("whitespace.rules", active);
    $("#output").value = rules.reduce((text, [id, , , apply]) => (active[id] ? apply(text) : text), input.value.replace(/\r\n?/g, "\n"));
  }

  input.addEventListener("input", update);
  root.addEventListener("change", update);
  input.focus();
}
