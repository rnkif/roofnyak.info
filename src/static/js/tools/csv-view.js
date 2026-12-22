import { render, say, download, copyText, debounce, escapeHtml, fmtNumber, stored, store } from "/js/ui.js";
import { parseCsv, detectDelimiter, delimiters } from "/js/lib/csv.js";
import { toMarkdown, toHtml } from "/js/lib/table.js";
import { plural } from "/js/lib/plural.js";
import { baseName } from "/js/lib/image.js";

const shownLimit = 1000;
const numeric = /^-?\d[\d\s]*([.,]\d+)?$/;

export default function (root) {
  const saved = stored("csv-view.options", { delimiter: "auto", header: true });
  const $ = render(root, `
    <file-drop accept=".csv,.tsv,.txt,text/csv,text/plain"></file-drop>
    <div class="field">
      <label for="input">Або встав текст CSV</label>
      <textarea id="input" rows="5" class="mono" spellcheck="false"></textarea>
    </div>
    <div class="row">
      <div class="field">
        <label for="delimiter">Роздільник</label>
        <select id="delimiter">
          <option value="auto">Визначити автоматично</option>
          ${delimiters.map(([value, label]) => `<option value="${value === "\t" ? "tab" : value}">${label}</option>`).join("")}
        </select>
      </div>
      <div class="field">
        <label for="filter">Пошук у таблиці</label>
        <input id="filter" type="search" autocomplete="off">
      </div>
    </div>
    <label class="check"><input type="checkbox" id="header"${saved.header ? " checked" : ""}> У першому рядку назви стовпців</label>
    <p class="big" id="headline"></p>
    <p id="status" class="status" role="status"></p>
    <div class="table-scroll"><table class="data" id="table"></table></div>
    <div class="actions" id="export" hidden>
      <button type="button" class="primary" id="copy-md">Скопіювати Markdown</button>
      <button type="button" id="save-md">Завантажити Markdown</button>
      <button type="button" id="save-html">Завантажити HTML</button>
    </div>
  `);

  const status = $("#status");
  const table = $("#table");
  let name = "table";
  let header = [];
  let rows = [];
  let sort = null;
  $("#delimiter").value = saved.delimiter;

  function visible() {
    const words = $("#filter").value.toLowerCase().trim().split(/\s+/).filter(Boolean);
    const filtered = rows.filter((row) => {
      const text = row.join(" ").toLowerCase();
      return words.every((word) => text.includes(word));
    });
    if (!sort) return filtered;
    const collator = new Intl.Collator("uk", { numeric: true, sensitivity: "base" });
    return [...filtered].sort((a, b) => collator.compare(a[sort.column] ?? "", b[sort.column] ?? "") * sort.direction);
  }

  function draw() {
    const list = visible();
    const numericColumns = header.map((_, i) => {
      const values = rows.map((row) => row[i]).filter((value) => value);
      return values.length > 0 && values.every((value) => numeric.test(value));
    });
    const cellClass = (i) => (numericColumns[i] ? ' class="num"' : "");
    const arrow = (i) => (sort?.column === i ? (sort.direction > 0 ? " ↑" : " ↓") : "");
    table.innerHTML = `
      <thead><tr>${header.map((title, i) => `<th${cellClass(i)}><button type="button" class="link" data-sort="${i}">${escapeHtml(title || `Стовпець ${i + 1}`)}${arrow(i)}</button></th>`).join("")}</tr></thead>
      <tbody>${list.slice(0, shownLimit).map((row) => `<tr>${header.map((_, i) => `<td${cellClass(i)}>${escapeHtml(row[i] ?? "")}</td>`).join("")}</tr>`).join("")}</tbody>`;
    const counts = `${fmtNumber(rows.length)} ${plural(rows.length, "рядок", "рядки", "рядків")}, ${header.length} ${plural(header.length, "стовпець", "стовпці", "стовпців")}`;
    const filtered = list.length !== rows.length ? ` Знайдено: ${fmtNumber(list.length)}.` : "";
    const limited = list.length > shownLimit ? ` Показано перші ${fmtNumber(shownLimit)}.` : "";
    say($("#headline"), counts);
    say(status, `${filtered}${limited}`.trim());
  }

  function load() {
    const text = $("#input").value;
    const options = { delimiter: $("#delimiter").value, header: $("#header").checked };
    store("csv-view.options", options);
    sort = null;
    if (!text.trim()) {
      header = [];
      rows = [];
      table.innerHTML = "";
      say(status, "");
      say($("#headline"), "");
      $("#export").hidden = true;
      return;
    }
    const delimiter = options.delimiter === "auto" ? detectDelimiter(text) : options.delimiter === "tab" ? "\t" : options.delimiter;
    const parsed = parseCsv(text, delimiter);
    const width = parsed.reduce((max, row) => Math.max(max, row.length), 0);
    header = options.header ? Array.from({ length: width }, (_, i) => parsed[0][i] ?? "") : Array.from({ length: width }, (_, i) => `Стовпець ${i + 1}`);
    rows = options.header ? parsed.slice(1) : parsed;
    $("#export").hidden = false;
    draw();
  }

  $("file-drop").addEventListener("files", async (event) => {
    const [file] = event.detail;
    name = baseName(file.name);
    $("#input").value = await file.text();
    load();
  });

  $("#input").addEventListener("input", debounce(load));
  $("#delimiter").addEventListener("change", load);
  $("#header").addEventListener("change", load);
  $("#filter").addEventListener("input", debounce(draw, 150));

  table.addEventListener("click", (event) => {
    const button = event.target.closest("[data-sort]");
    if (!button) return;
    const column = Number(button.dataset.sort);
    sort = sort?.column === column ? (sort.direction > 0 ? { column, direction: -1 } : null) : { column, direction: 1 };
    draw();
    table.querySelector(`[data-sort="${column}"]`).focus();
  });

  $("#copy-md").addEventListener("click", (event) => copyText(toMarkdown(header, visible()), event.currentTarget));
  $("#save-md").addEventListener("click", () => download(toMarkdown(header, visible()), `${name}.md`, "text/markdown;charset=utf-8"));
  $("#save-html").addEventListener("click", () => download(toHtml(header, visible()), `${name}.html`, "text/html;charset=utf-8"));
}
