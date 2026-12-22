import { render, escapeHtml, stored, store } from "/js/ui.js";

const quotes = { none: "", single: "'", double: '"' };

export default function (root) {
  const saved = stored("columns.settings", { delimiter: ", ", quote: "none" });
  const $ = render(root, `
    <fieldset>
      <legend>Що зробити</legend>
      <div class="options">
        <label class="check"><input type="radio" name="mode" value="join" checked> Стовпець у рядок</label>
        <label class="check"><input type="radio" name="mode" value="split"> Рядок у стовпець</label>
      </div>
    </fieldset>
    <div class="field">
      <label for="input">Текст</label>
      <textarea id="input" rows="8"></textarea>
    </div>
    <div class="row">
      <div class="field">
        <label for="delimiter">Роздільник</label>
        <input id="delimiter" type="text" value="${escapeHtml(saved.delimiter)}">
        <p class="hint">Можна писати \\t для табуляції і \\n для переносу рядка.</p>
      </div>
      <div class="field" id="quote-field">
        <label for="quote">Брати в лапки</label>
        <select id="quote">
          <option value="none">ні</option>
          <option value="single">'одинарні'</option>
          <option value="double">"подвійні"</option>
        </select>
      </div>
    </div>
    <div class="options">
      <label class="check"><input type="checkbox" id="trim" checked> Прибрати пробіли по краях</label>
      <label class="check"><input type="checkbox" id="empty" checked> Пропустити порожні</label>
    </div>
    <div class="field">
      <label for="output">Результат</label>
      <textarea id="output" rows="8" readonly></textarea>
    </div>
    <div class="actions">
      <button type="button" class="primary" data-copy="output">Скопіювати</button>
    </div>
  `);

  $("#quote").value = saved.quote;

  function update() {
    const mode = root.querySelector("input[name=mode]:checked").value;
    const delimiter = $("#delimiter").value.replace(/\\t/g, "\t").replace(/\\n/g, "\n");
    const quote = quotes[$("#quote").value];
    store("columns.settings", { delimiter: $("#delimiter").value, quote: $("#quote").value });
    $("#quote-field").hidden = mode === "split";

    let items = mode === "join" ? $("#input").value.split("\n") : delimiter ? $("#input").value.split(delimiter.trim() || delimiter) : [$("#input").value];
    if ($("#trim").checked) items = items.map((item) => item.trim());
    if ($("#empty").checked) items = items.filter((item) => item.trim());
    $("#output").value = mode === "join" ? items.map((item) => quote + item + quote).join(delimiter) : items.join("\n");
  }

  root.addEventListener("input", update);
  root.addEventListener("change", update);
  $("#input").focus();
}
