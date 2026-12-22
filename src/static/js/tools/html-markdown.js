import { render, debounce, stored, store } from "/js/ui.js";

function tableRule(turndown) {
  turndown.addRule("table", {
    filter: "table",
    replacement(_, node) {
      const rows = [...node.querySelectorAll("tr")].map((row) =>
        [...row.children].map((cell) => cell.textContent.trim().replace(/\s+/g, " ").replace(/\|/g, "\\|")),
      );
      if (!rows.length) return "";
      const width = Math.max(...rows.map((row) => row.length));
      const line = (row) => `| ${Array.from({ length: width }, (_, i) => row[i] ?? "").join(" | ")} |`;
      return `\n\n${[line(rows[0]), line(Array(width).fill("---")), ...rows.slice(1).map(line)].join("\n")}\n\n`;
    },
  });
}

export default async function (root) {
  const { default: TurndownService } = await import("/vendor/turndown.js");
  const saved = stored("html-markdown.options", { headingStyle: "atx", bulletListMarker: "-", codeBlockStyle: "fenced" });
  const $ = render(root, `
    <div class="field">
      <label for="input">HTML</label>
      <textarea id="input" rows="10" class="mono" spellcheck="false"></textarea>
    </div>
    <div class="row">
      <div class="field">
        <label for="headingStyle">Заголовки</label>
        <select id="headingStyle">
          <option value="atx"># Заголовок</option>
          <option value="setext">Підкреслення === і ---</option>
        </select>
      </div>
      <div class="field">
        <label for="bulletListMarker">Маркер списку</label>
        <select id="bulletListMarker">
          <option value="-">-</option>
          <option value="*">*</option>
          <option value="+">+</option>
        </select>
      </div>
      <div class="field">
        <label for="codeBlockStyle">Блоки коду</label>
        <select id="codeBlockStyle">
          <option value="fenced">Між \`\`\`</option>
          <option value="indented">З відступом</option>
        </select>
      </div>
    </div>
    <div class="field">
      <label for="output">Markdown</label>
      <textarea id="output" rows="10" class="mono" readonly></textarea>
    </div>
    <div class="actions">
      <button type="button" class="primary" data-copy="output">Скопіювати</button>
    </div>
  `);

  const selects = ["headingStyle", "bulletListMarker", "codeBlockStyle"];
  for (const id of selects) $(`#${id}`).value = saved[id];

  function update() {
    const options = Object.fromEntries(selects.map((id) => [id, $(`#${id}`).value]));
    store("html-markdown.options", options);
    const turndown = new TurndownService(options);
    tableRule(turndown);
    $("#output").value = turndown.turndown($("#input").value);
  }

  $("#input").addEventListener("input", debounce(update, 200));
  root.addEventListener("change", update);
  update();
  $("#input").focus();
}
