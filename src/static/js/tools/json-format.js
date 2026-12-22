import { render, say, download, debounce, escapeHtml, stored, store } from "/js/ui.js";
import { jsonErrorPosition, jsonErrorText } from "/js/lib/json-error.js";

const indents = [
  ["2", "2 пробіли"],
  ["4", "4 пробіли"],
  ["tab", "Табуляція"],
  ["0", "В один рядок"],
];

function sortKeys(value) {
  if (Array.isArray(value)) return value.map(sortKeys);
  if (value === null || typeof value !== "object") return value;
  return Object.fromEntries(Object.keys(value).sort().map((key) => [key, sortKeys(value[key])]));
}

export default function (root) {
  const saved = stored("json-format.options", { indent: "2", sort: false });
  const $ = render(root, `
    <div class="field">
      <label for="input">JSON</label>
      <textarea id="input" rows="12" class="mono" spellcheck="false"></textarea>
    </div>
    <div class="row">
      <div class="field">
        <label for="indent">Відступ</label>
        <select id="indent">
          ${indents.map(([value, label]) => `<option value="${value}"${value === saved.indent ? " selected" : ""}>${label}</option>`).join("")}
        </select>
      </div>
      <div class="field">
        <label class="check"><input type="checkbox" id="sort"${saved.sort ? " checked" : ""}> Сортувати ключі</label>
      </div>
    </div>
    <p id="status" class="status big" role="status"></p>
    <pre id="excerpt" class="mono" hidden></pre>
    <div class="field">
      <label for="output">Результат</label>
      <textarea id="output" rows="12" class="mono" readonly></textarea>
    </div>
    <div class="actions">
      <button type="button" class="primary" data-copy="output">Скопіювати</button>
      <button type="button" id="save">Завантажити</button>
    </div>
  `);

  const input = $("#input");
  const output = $("#output");
  const status = $("#status");
  const excerpt = $("#excerpt");

  function update() {
    const options = { indent: $("#indent").value, sort: $("#sort").checked };
    store("json-format.options", options);
    output.value = "";
    excerpt.hidden = true;
    say(status, "");
    if (!input.value.trim()) return;
    let data;
    try {
      data = JSON.parse(input.value);
    } catch (error) {
      say(status, jsonErrorText(error, input.value), "error");
      const where = jsonErrorPosition(error, input.value);
      if (where) {
        const line = input.value.split("\n")[where.line - 1] ?? "";
        excerpt.innerHTML = `${escapeHtml(line)}\n${" ".repeat(Math.max(0, where.column - 1))}^`;
        excerpt.hidden = false;
      }
      return;
    }
    const indent = options.indent === "tab" ? "\t" : Number(options.indent);
    output.value = JSON.stringify(options.sort ? sortKeys(data) : data, null, indent);
    say(status, "JSON правильний.", "ok");
  }

  input.addEventListener("input", debounce(update));
  root.addEventListener("change", update);
  $("#save").addEventListener("click", () => download(output.value, "data.json", "application/json"));
  input.focus();
}
