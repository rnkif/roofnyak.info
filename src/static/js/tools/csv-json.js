import { plural } from "/js/lib/plural.js";
import { render, say, download, debounce, stored, store } from "/js/ui.js";
import { parseCsv, detectDelimiter, toCsv, delimiters } from "/js/lib/csv.js";
import { baseName } from "/js/lib/image.js";
import { jsonErrorText } from "/js/lib/json-error.js";

const numberPattern = /^-?(0|[1-9]\d*)(\.\d+)?([eE][+-]?\d+)?$/;

function typed(value) {
  if (numberPattern.test(value)) return Number(value);
  if (value === "true" || value === "false") return value === "true";
  return value;
}

function csvToJson(text, delimiter, header, types) {
  const rows = parseCsv(text, delimiter);
  const convert = types ? typed : (value) => value;
  if (!header) return rows.map((row) => row.map(convert));
  const keys = [];
  for (const [i, name] of (rows[0] ?? []).entries()) {
    let key = name.trim() || `column_${i + 1}`;
    for (let n = 2; keys.includes(key); n++) key = `${name.trim() || `column_${i + 1}`}_${n}`;
    keys.push(key);
  }
  return rows.slice(1).map((row) => {
    const object = {};
    row.forEach((value, i) => {
      object[keys[i] ?? `column_${i + 1}`] = convert(value);
    });
    for (const key of keys) if (!(key in object)) object[key] = "";
    return object;
  });
}

function jsonToCsv(text, delimiter) {
  const data = JSON.parse(text);
  const list = Array.isArray(data) ? data : [data];
  const cell = (value) => (value !== null && typeof value === "object" ? JSON.stringify(value) : value);
  if (list.every(Array.isArray)) return toCsv(list.map((row) => row.map(cell)), delimiter);
  if (!list.every((item) => item !== null && typeof item === "object")) throw new Error("Потрібен масив об'єктів або масив масивів.");
  const keys = [...new Set(list.flatMap((item) => Object.keys(item)))];
  return toCsv([keys, ...list.map((item) => keys.map((key) => cell(item[key])))], delimiter);
}

export default function (root) {
  const saved = stored("csv-json.options", { mode: "csv", delimiter: "auto", header: true, types: true });
  const $ = render(root, `
    <fieldset>
      <legend>Напрямок</legend>
      <div class="options">
        <label class="check"><input type="radio" name="mode" value="csv"${saved.mode === "csv" ? " checked" : ""}> CSV у JSON</label>
        <label class="check"><input type="radio" name="mode" value="json"${saved.mode === "json" ? " checked" : ""}> JSON у CSV</label>
      </div>
    </fieldset>
    <file-drop accept=".csv,.tsv,.txt,.json,text/csv,text/plain,application/json"></file-drop>
    <div class="field">
      <label for="input" id="input-label"></label>
      <textarea id="input" rows="10" class="mono" spellcheck="false"></textarea>
    </div>
    <div class="row">
      <div class="field">
        <label for="delimiter">Роздільник</label>
        <select id="delimiter">
          <option value="auto">Визначити автоматично</option>
          ${delimiters.map(([value, label]) => `<option value="${value === "\t" ? "tab" : value}">${label}</option>`).join("")}
        </select>
      </div>
    </div>
    <div class="options" id="csv-options">
      <label class="check"><input type="checkbox" id="header"${saved.header ? " checked" : ""}> У першому рядку назви стовпців</label>
      <label class="check"><input type="checkbox" id="types"${saved.types ? " checked" : ""}> Числа і true/false без лапок</label>
    </div>
    <p class="big" id="headline"></p>
    <p id="status" class="status" role="status"></p>
    <div class="field">
      <label for="output" id="output-label"></label>
      <textarea id="output" rows="10" class="mono" readonly></textarea>
    </div>
    <div class="actions">
      <button type="button" class="primary" data-copy="output">Скопіювати</button>
      <button type="button" id="save">Завантажити</button>
    </div>
  `);

  const input = $("#input");
  const output = $("#output");
  const status = $("#status");
  let name = "data";
  $("#delimiter").value = saved.delimiter;

  function mode() {
    return root.querySelector("input[name=mode]:checked").value;
  }

  function update() {
    const options = { mode: mode(), delimiter: $("#delimiter").value, header: $("#header").checked, types: $("#types").checked };
    store("csv-json.options", options);
    $("#input-label").textContent = options.mode === "csv" ? "CSV" : "JSON";
    $("#output-label").textContent = options.mode === "csv" ? "JSON" : "CSV";
    $("#csv-options").hidden = options.mode !== "csv";
    output.value = "";
    say(status, "");
    say($("#headline"), "");
    if (!input.value.trim()) return;

    const chosen = options.delimiter === "tab" ? "\t" : options.delimiter;
    try {
      if (options.mode === "csv") {
        const delimiter = chosen === "auto" ? detectDelimiter(input.value) : chosen;
        if (chosen === "auto") say(status, `Роздільник: ${delimiters.find(([value]) => value === delimiter)[1].toLowerCase()}.`);
        const records = csvToJson(input.value, delimiter, options.header, options.types);
        output.value = JSON.stringify(records, null, 2);
        say($("#headline"), `${records.length} ${plural(records.length, "запис", "записи", "записів")}${records[0] && typeof records[0] === "object" ? ` · ${Object.keys(records[0]).length} ${plural(Object.keys(records[0]).length, "поле", "поля", "полів")}` : ""}`);
      } else {
        output.value = jsonToCsv(input.value, chosen === "auto" ? "," : chosen);
        const lines = output.value.split("\n").filter(Boolean).length;
        say($("#headline"), `${lines} ${plural(lines, "рядок", "рядки", "рядків")} CSV`);
      }
    } catch (error) {
      say(status, error instanceof SyntaxError ? jsonErrorText(error, input.value) : error.message, "error");
    }
  }

  $("file-drop").addEventListener("files", async (event) => {
    const [file] = event.detail;
    name = baseName(file.name);
    input.value = await file.text();
    update();
  });

  input.addEventListener("input", debounce(update));
  root.addEventListener("change", update);
  $("#save").addEventListener("click", () => {
    const json = mode() === "csv";
    download(output.value, `${name}.${json ? "json" : "csv"}`, json ? "application/json" : "text/csv;charset=utf-8");
  });
  update();
}
