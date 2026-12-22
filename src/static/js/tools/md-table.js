import { render, escapeHtml, stored, store } from "/js/ui.js";
import { parseCsv } from "/js/lib/csv.js";
import { toMarkdown } from "/js/lib/table.js";

const alignments = [
  ["left", "Зліва"],
  ["center", "По центру"],
  ["right", "Справа"],
];

export default function (root) {
  const state = stored("md-table.state", {
    header: ["", "", ""],
    rows: [
      ["", "", ""],
      ["", "", ""],
    ],
    aligns: ["left", "left", "left"],
  });

  const $ = render(root, `
    <div class="table-scroll"><table class="data grid" id="grid"></table></div>
    <p class="hint">Таблицю з Excel чи Google Таблиць можна вставити прямо в клітинку.</p>
    <div class="actions">
      <button type="button" id="add-row">Додати рядок</button>
      <button type="button" id="add-column">Додати стовпець</button>
      <button type="button" id="remove-row">Прибрати останній рядок</button>
      <button type="button" id="remove-column">Прибрати останній стовпець</button>
      <button type="button" id="clear">Очистити</button>
    </div>
    <div class="field">
      <label for="output">Markdown</label>
      <textarea id="output" rows="8" class="mono" readonly></textarea>
    </div>
    <div class="actions">
      <button type="button" class="primary" data-copy="output">Скопіювати</button>
    </div>
  `);

  const grid = $("#grid");

  function update() {
    $("#output").value = toMarkdown(state.header, state.rows, state.aligns);
    store("md-table.state", state);
  }

  function cell(value, row, column, label) {
    return `<input type="text" value="${escapeHtml(value)}" data-row="${row}" data-column="${column}" aria-label="${label}">`;
  }

  function draw() {
    grid.innerHTML = `
      <thead>
        <tr>${state.aligns.map((align, column) => `<th><select data-align="${column}" aria-label="Вирівнювання стовпця ${column + 1}">${alignments.map(([value, label]) => `<option value="${value}"${value === align ? " selected" : ""}>${label}</option>`).join("")}</select></th>`).join("")}</tr>
        <tr>${state.header.map((value, column) => `<th>${cell(value, -1, column, `Заголовок стовпця ${column + 1}`)}</th>`).join("")}</tr>
      </thead>
      <tbody>
        ${state.rows.map((row, r) => `<tr>${row.map((value, column) => `<td>${cell(value, r, column, `Рядок ${r + 1}, стовпець ${column + 1}`)}</td>`).join("")}</tr>`).join("")}
      </tbody>`;
    $("#remove-row").disabled = state.rows.length <= 1;
    $("#remove-column").disabled = state.header.length <= 1;
    update();
  }

  function setCell(row, column, value) {
    if (row < 0) state.header[column] = value;
    else state.rows[row][column] = value;
  }

  function resize(rows, columns) {
    while (state.header.length < columns) {
      state.header.push("");
      state.aligns.push("left");
      state.rows.forEach((row) => row.push(""));
    }
    while (state.rows.length < rows) state.rows.push(state.header.map(() => ""));
  }

  grid.addEventListener("input", (event) => {
    const { row, column, align } = event.target.dataset;
    if (align !== undefined) state.aligns[Number(align)] = event.target.value;
    else setCell(Number(row), Number(column), event.target.value);
    update();
  });

  grid.addEventListener("paste", (event) => {
    const text = event.clipboardData.getData("text/plain");
    if (!event.target.matches("input") || !/[\t\n]/.test(text.trim())) return;
    event.preventDefault();
    const pasted = parseCsv(text.replace(/\r?\n$/, ""), "\t");
    const startRow = Number(event.target.dataset.row);
    const startColumn = Number(event.target.dataset.column);
    resize(startRow + pasted.length, startColumn + Math.max(...pasted.map((line) => line.length)));
    pasted.forEach((line, r) => line.forEach((value, c) => setCell(startRow + r, startColumn + c, value)));
    draw();
  });

  $("#add-row").addEventListener("click", () => {
    state.rows.push(state.header.map(() => ""));
    draw();
  });
  $("#add-column").addEventListener("click", () => {
    resize(state.rows.length, state.header.length + 1);
    draw();
  });
  $("#remove-row").addEventListener("click", () => {
    state.rows.pop();
    draw();
  });
  $("#remove-column").addEventListener("click", () => {
    state.header.pop();
    state.aligns.pop();
    state.rows.forEach((row) => row.pop());
    draw();
  });
  $("#clear").addEventListener("click", () => {
    state.header = state.header.map(() => "");
    state.rows = state.rows.map((row) => row.map(() => ""));
    draw();
  });

  draw();
}
