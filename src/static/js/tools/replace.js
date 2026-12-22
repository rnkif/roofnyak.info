import { render, say, fmtNumber } from "/js/ui.js";

function pattern(find, { regex, matchCase, wholeWords }) {
  let source = regex ? find : find.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  if (wholeWords) source = `(?<![\\p{L}\\p{N}_])(?:${source})(?![\\p{L}\\p{N}_])`;
  return new RegExp(source, `gu${matchCase ? "" : "i"}`);
}

export default function (root) {
  const $ = render(root, `
    <div class="field">
      <label for="input">Текст</label>
      <textarea id="input" rows="8"></textarea>
    </div>
    <div class="row">
      <div class="field">
        <label for="find">Знайти</label>
        <input id="find" type="text" autocomplete="off" spellcheck="false">
      </div>
      <div class="field">
        <label for="with">Замінити на</label>
        <input id="with" type="text" autocomplete="off" spellcheck="false">
      </div>
    </div>
    <div class="options">
      <label class="check"><input type="checkbox" id="regex"> Регулярний вираз</label>
      <label class="check"><input type="checkbox" id="case"> Враховувати регістр</label>
      <label class="check"><input type="checkbox" id="words"> Тільки цілі слова</label>
    </div>
    <p class="hint" id="regex-hint" hidden>У заміні можна посилатися на групи: $1, $2, $&lt;назва&gt;. \\n у заміні стане переносом рядка.</p>
    <p id="status" class="status" role="status"></p>
    <div class="field">
      <label for="output">Результат</label>
      <textarea id="output" rows="8" readonly></textarea>
    </div>
    <div class="actions">
      <button type="button" class="primary" data-copy="output">Скопіювати</button>
    </div>
  `);

  const status = $("#status");

  function update() {
    const text = $("#input").value;
    const find = $("#find").value;
    const regex = $("#regex").checked;
    $("#regex-hint").hidden = !regex;
    if (!find) {
      $("#output").value = text;
      say(status, "");
      return;
    }
    let expression;
    try {
      expression = pattern(find, { regex, matchCase: $("#case").checked, wholeWords: $("#words").checked });
    } catch (error) {
      say(status, `Помилка в регулярному виразі: ${error.message}`, "error");
      return;
    }
    const replacement = $("#with").value;
    const count = text.match(expression)?.length ?? 0;
    $("#output").value = regex
      ? text.replace(expression, replacement.replace(/\\n/g, "\n").replace(/\\t/g, "\t"))
      : text.replace(expression, () => replacement);
    say(status, count ? `Замін: ${fmtNumber(count, 0)}.` : "Нічого не знайдено.");
  }

  root.addEventListener("input", update);
  $("#input").focus();
}
