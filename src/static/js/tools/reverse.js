import { render } from "/js/ui.js";

const graphemes = new Intl.Segmenter("uk", { granularity: "grapheme" });
const reverseChars = (text) => [...graphemes.segment(text)].map(({ segment }) => segment).reverse().join("");

const modes = {
  chars: reverseChars,
  words: (text) => text.split("\n").map((line) => line.split(/(\s+)/).reverse().join("")).join("\n"),
  each: (text) => text.replace(/[\p{L}\p{N}'’ʼ-]+/gu, reverseChars),
  lines: (text) => text.split("\n").reverse().join("\n"),
};

export default function (root) {
  const $ = render(root, `
    <div class="field">
      <label for="input">Текст</label>
      <textarea id="input" rows="6"></textarea>
    </div>
    <fieldset>
      <legend>Розвернути</legend>
      <div class="options">
        <label class="check"><input type="radio" name="mode" value="chars" checked> Весь текст по буквах</label>
        <label class="check"><input type="radio" name="mode" value="each"> Кожне слово на місці</label>
        <label class="check"><input type="radio" name="mode" value="words"> Порядок слів</label>
        <label class="check"><input type="radio" name="mode" value="lines"> Порядок рядків</label>
      </div>
    </fieldset>
    <div class="field">
      <label for="output">Результат</label>
      <textarea id="output" rows="6" readonly></textarea>
    </div>
    <div class="actions">
      <button type="button" class="primary" data-copy="output">Скопіювати</button>
    </div>
  `);

  function update() {
    const mode = root.querySelector("input[name=mode]:checked").value;
    $("#output").value = modes[mode]($("#input").value);
  }

  root.addEventListener("input", update);
  root.addEventListener("change", update);
  $("#input").focus();
}
