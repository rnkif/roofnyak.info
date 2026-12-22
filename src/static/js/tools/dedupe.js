import { render, fmtNumber } from "/js/ui.js";

export default function (root) {
  const $ = render(root, `
    <div class="field">
      <label for="input">Рядки</label>
      <textarea id="input" rows="10"></textarea>
    </div>
    <fieldset>
      <legend>Залишити</legend>
      <div class="options">
        <label class="check"><input type="radio" name="keep" value="unique" checked> Кожен рядок по одному разу</label>
        <label class="check"><input type="radio" name="keep" value="repeated"> Тільки ті, що повторюються</label>
        <label class="check"><input type="radio" name="keep" value="single"> Тільки ті, що без повторів</label>
      </div>
    </fieldset>
    <div class="options">
      <label class="check"><input type="checkbox" id="case"> Не зважати на регістр</label>
      <label class="check"><input type="checkbox" id="trim" checked> Не зважати на пробіли по краях</label>
      <label class="check"><input type="checkbox" id="empty" checked> Прибрати порожні рядки</label>
    </div>
    <div class="field">
      <label for="output">Результат</label>
      <textarea id="output" rows="10" readonly></textarea>
      <p class="big" id="summary"></p>
    </div>
    <div class="actions">
      <button type="button" class="primary" data-copy="output">Скопіювати</button>
    </div>
  `);

  const input = $("#input");

  function update() {
    const keep = root.querySelector("input[name=keep]:checked").value;
    const key = (line) => {
      let value = $("#trim").checked ? line.trim() : line;
      if ($("#case").checked) value = value.toLocaleLowerCase("uk");
      return value;
    };
    let lines = input.value.split("\n");
    if ($("#empty").checked) lines = lines.filter((line) => line.trim());
    const counts = new Map();
    for (const line of lines) counts.set(key(line), (counts.get(key(line)) ?? 0) + 1);
    const seen = new Set();
    const result = lines.filter((line) => {
      const k = key(line);
      if (seen.has(k)) return false;
      seen.add(k);
      if (keep === "repeated") return counts.get(k) > 1;
      if (keep === "single") return counts.get(k) === 1;
      return true;
    });
    $("#output").value = result.join("\n");
    $("#summary").textContent = input.value ? `Було рядків: ${fmtNumber(lines.length, 0)}, залишилось: ${fmtNumber(result.length, 0)}.` : "";
  }

  input.addEventListener("input", update);
  root.addEventListener("change", update);
  input.focus();
}
