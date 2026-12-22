import { render } from "/js/ui.js";

const basic = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" };

function encode(text, all) {
  return Array.from(text, (char) => {
    if (basic[char]) return basic[char];
    const code = char.codePointAt(0);
    return all && code > 126 ? `&#${code};` : char;
  }).join("");
}

function decode(text) {
  const area = document.createElement("textarea");
  area.innerHTML = text;
  return area.value;
}

export default function (root) {
  const $ = render(root, `
    <div class="field">
      <label for="input">Текст</label>
      <textarea id="input" rows="7" spellcheck="false"></textarea>
    </div>
    <fieldset>
      <legend>Дія</legend>
      <div class="options">
        <label class="check"><input type="radio" name="mode" value="encode" checked> Закодувати</label>
        <label class="check"><input type="radio" name="mode" value="decode"> Розкодувати</label>
        <label class="check" id="all-option"><input type="checkbox" id="all"> Також усі символи поза ASCII</label>
      </div>
    </fieldset>
    <div class="field">
      <label for="output">Результат</label>
      <textarea id="output" rows="7" readonly></textarea>
    </div>
    <div class="actions">
      <button type="button" class="primary" data-copy="output">Скопіювати</button>
    </div>
  `);

  const input = $("#input");

  function update() {
    const decoding = root.querySelector("input[name=mode]:checked").value === "decode";
    $("#all-option").hidden = decoding;
    $("#output").value = decoding ? decode(input.value) : encode(input.value, $("#all").checked);
  }

  input.addEventListener("input", update);
  root.addEventListener("change", update);
  input.focus();
}
