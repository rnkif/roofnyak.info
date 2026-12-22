import { render, say, stored, store } from "/js/ui.js";
import { parseSI, formatSI } from "/js/lib/si.js";

const kinds = {
  r: { name: "Резистори", unit: "Ом", example: "4k7\n10k\n2,2k", sumInSeries: true },
  c: { name: "Конденсатори", unit: "Ф", example: "100n\n47n", sumInSeries: false },
  l: { name: "Котушки", unit: "Гн", example: "10u\n22u", sumInSeries: true },
};

const sum = (values) => values.reduce((total, value) => total + value, 0);
const reciprocal = (values) => 1 / sum(values.map((value) => 1 / value));

export default function (root) {
  const saved = stored("series-parallel.kind", "r");
  const $ = render(root, `
    <fieldset>
      <legend>Що з'єднуємо</legend>
      <div class="options">
        ${Object.entries(kinds).map(([id, kind]) => `<label class="check"><input type="radio" name="kind" value="${id}"${id === saved ? " checked" : ""}> ${kind.name}</label>`).join("")}
      </div>
    </fieldset>
    <div class="field">
      <label for="values" id="values-label"></label>
      <textarea id="values" rows="6" spellcheck="false"></textarea>
      <p class="hint">Кожне значення з нового рядка або через пробіл, з префіксами: 4k7, 100n, 22u.</p>
    </div>
    <p id="status" class="status" role="status"></p>
    <dl class="kv">
      <dt>Послідовно</dt><dd id="series"></dd>
      <dt>Паралельно</dt><dd id="parallel"></dd>
    </dl>
  `);

  function kind() {
    return kinds[root.querySelector("input[name=kind]:checked").value];
  }

  function update() {
    const { unit, sumInSeries } = kind();
    const tokens = $("#values").value.split(/;|,\s+|\s+/).filter(Boolean);
    const values = tokens.map(parseSI);
    const wrong = tokens.filter((_, i) => !(values[i] > 0));
    $("#series").textContent = "-";
    $("#parallel").textContent = "-";
    if (wrong.length) {
      say($("#status"), `Не зрозумів: ${wrong.map((token) => `«${token}»`).join(", ")}. Пиши числа з префіксами, наприклад 4k7 або 2,2u.`, "error");
      return;
    }
    say($("#status"), values.length ? `Елементів: ${values.length}` : "");
    if (!values.length) return;
    $("#series").textContent = formatSI(sumInSeries ? sum(values) : reciprocal(values), unit);
    $("#parallel").textContent = formatSI(sumInSeries ? reciprocal(values) : sum(values), unit);
  }

  function changeKind() {
    const current = kind();
    store("series-parallel.kind", root.querySelector("input[name=kind]:checked").value);
    $("#values-label").textContent = `Значення, ${current.unit}`;
    $("#values").placeholder = current.example;
    update();
  }

  root.addEventListener("change", (event) => {
    if (event.target.name === "kind") changeKind();
  });
  $("#values").addEventListener("input", update);
  changeKind();
}
