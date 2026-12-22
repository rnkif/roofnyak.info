import { render } from "/js/ui.js";

const english = "`qwertyuiop[]asdfghjkl;'zxcvbnm,./\\~QWERTYUIOP{}ASDFGHJKL:\"ZXCVBNM<>?|@#$^&";
const ukrainian = "'йцукенгшщзхїфівапролджєячсмитьбю.ґ₴ЙЦУКЕНГШЩЗХЇФІВАПРОЛДЖЄЯЧСМИТЬБЮ,Ґ\"№;:?";

const toUkrainian = new Map([...english].map((char, i) => [char, ukrainian[i]]));
const toEnglish = new Map([...ukrainian].map((char, i) => [char, english[i]]));

function detect(text) {
  const latin = (text.match(/[a-z]/gi) || []).length;
  const cyrillic = (text.match(/\p{Script=Cyrillic}/gu) || []).length;
  return latin > cyrillic ? "uk" : "en";
}

export default function (root) {
  const $ = render(root, `
    <div class="field">
      <label for="input">Текст</label>
      <textarea id="input" rows="6" placeholder="ghbdsn? zr cghfdb"></textarea>
    </div>
    <fieldset>
      <legend>Напрямок</legend>
      <div class="options">
        <label class="check"><input type="radio" name="direction" value="auto" checked> Визначити самому</label>
        <label class="check"><input type="radio" name="direction" value="uk"> З англійської в українську</label>
        <label class="check"><input type="radio" name="direction" value="en"> З української в англійську</label>
      </div>
    </fieldset>
    <div class="field">
      <label for="output">Виправлено</label>
      <textarea id="output" rows="6" readonly></textarea>
      <p class="hint" id="detected"></p>
    </div>
    <div class="actions">
      <button type="button" class="primary" data-copy="output">Скопіювати</button>
    </div>
  `);

  const input = $("#input");

  function update() {
    const choice = root.querySelector("input[name=direction]:checked").value;
    const direction = choice === "auto" ? detect(input.value) : choice;
    const map = direction === "uk" ? toUkrainian : toEnglish;
    $("#output").value = [...input.value].map((char) => map.get(char) ?? char).join("");
    $("#detected").textContent =
      choice === "auto" && input.value.trim()
        ? `Набрано в ${direction === "uk" ? "англійській" : "українській"} розкладці.`
        : "";
  }

  input.addEventListener("input", update);
  root.addEventListener("change", update);
  input.focus();
}
