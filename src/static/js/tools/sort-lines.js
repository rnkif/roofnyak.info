import { render, stored, store } from "/js/ui.js";

const collator = new Intl.Collator("uk", { numeric: true, sensitivity: "base" });
const caseCollator = new Intl.Collator("uk", { numeric: true, sensitivity: "variant", caseFirst: "upper" });

function firstNumber(line) {
  const match = line.replace(",", ".").match(/-?\d+(?:\.\d+)?/);
  return match ? Number(match[0]) : Infinity;
}

function shuffle(lines) {
  const result = [...lines];
  for (let i = result.length - 1; i > 0; i--) {
    const j = crypto.getRandomValues(new Uint32Array(1))[0] % (i + 1);
    [result[i], result[j]] = [result[j], result[i]];
  }
  return result;
}

export default function (root) {
  const $ = render(root, `
    <div class="field">
      <label for="input">Рядки</label>
      <textarea id="input" rows="10"></textarea>
    </div>
    <div class="row">
      <div class="field">
        <label for="mode">Сортувати</label>
        <select id="mode">
          <option value="alpha">за алфавітом</option>
          <option value="length">за довжиною</option>
          <option value="number">за числом у рядку</option>
          <option value="random">випадково</option>
        </select>
      </div>
    </div>
    <div class="options">
      <label class="check"><input type="checkbox" id="reverse"> У зворотному порядку</label>
      <label class="check"><input type="checkbox" id="case"> Великі літери окремо від малих</label>
      <label class="check"><input type="checkbox" id="empty" checked> Прибрати порожні рядки</label>
    </div>
    <div class="field">
      <label for="output">Результат</label>
      <textarea id="output" rows="10" readonly></textarea>
    </div>
    <div class="actions">
      <button type="button" class="primary" data-copy="output">Скопіювати</button>
      <button type="button" id="again" hidden>Перемішати ще раз</button>
    </div>
  `);

  const input = $("#input");
  $("#mode").value = stored("sort-lines.mode", "alpha");

  function update() {
    const mode = $("#mode").value;
    store("sort-lines.mode", mode);
    const compare = $("#case").checked ? caseCollator.compare : collator.compare;
    let lines = input.value.split("\n");
    if ($("#empty").checked) lines = lines.filter((line) => line.trim());
    if (mode === "alpha") lines.sort(compare);
    if (mode === "length") lines.sort((a, b) => [...a].length - [...b].length || compare(a, b));
    if (mode === "number") lines.sort((a, b) => firstNumber(a) - firstNumber(b) || compare(a, b));
    if (mode === "random") lines = shuffle(lines);
    if ($("#reverse").checked) lines.reverse();
    $("#output").value = lines.join("\n");
    $("#again").hidden = mode !== "random";
    $("#reverse").disabled = mode === "random";
  }

  input.addEventListener("input", update);
  root.addEventListener("change", update);
  $("#again").addEventListener("click", update);
  input.focus();
}
