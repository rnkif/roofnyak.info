import { render } from "/js/ui.js";
import { transliterate } from "/js/lib/translit.js";

export default function (root) {
  const $ = render(root, `
    <div class="cols">
      <div class="field">
        <label for="input">Кирилиця</label>
        <textarea id="input" rows="8" placeholder="Юрій Згурський, Київ"></textarea>
      </div>
      <div class="field">
        <label for="output">Латиниця</label>
        <textarea id="output" rows="8" readonly></textarea>
      </div>
    </div>
    <div class="actions">
      <button type="button" class="primary" data-copy="output">Скопіювати</button>
    </div>
    <p class="note">Правила з постанови Кабміну № 55 від 27 січня 2010 року. За ними пишуть імена в закордонних паспортах і назви на дорожніх знаках.</p>
  `);

  const input = $("#input");
  input.addEventListener("input", () => {
    $("#output").value = transliterate(input.value);
  });
  input.focus();
}
