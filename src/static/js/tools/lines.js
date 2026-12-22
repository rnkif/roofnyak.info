import { render } from "/js/ui.js";

export default function (root) {
  const $ = render(root, `
    <div class="field">
      <label for="input">Рядки</label>
      <textarea id="input" rows="8"></textarea>
    </div>
    <div class="row">
      <div class="field">
        <label for="prefix">На початку кожного рядка</label>
        <input id="prefix" type="text" placeholder="- ">
      </div>
      <div class="field">
        <label for="suffix">У кінці кожного рядка</label>
        <input id="suffix" type="text" placeholder=";">
      </div>
    </div>
    <div class="options">
      <label class="check"><input type="checkbox" id="number"> Пронумерувати</label>
      <label class="check"><input type="checkbox" id="skip" checked> Не чіпати порожні рядки</label>
    </div>
    <div class="row" id="number-options" hidden>
      <div class="field narrow">
        <label for="start">Почати з</label>
        <input id="start" type="number" value="1">
      </div>
      <div class="field narrow">
        <label for="after">Після номера</label>
        <input id="after" type="text" value=". ">
      </div>
    </div>
    <div class="field">
      <label for="output">Результат</label>
      <textarea id="output" rows="8" readonly></textarea>
    </div>
    <div class="actions">
      <button type="button" class="primary" data-copy="output">Скопіювати</button>
    </div>
  `);

  function update() {
    const numbered = $("#number").checked;
    const skip = $("#skip").checked;
    $("#number-options").hidden = !numbered;
    let n = Number($("#start").value) || 0;
    $("#output").value = $("#input")
      .value.split("\n")
      .map((line) => {
        if (skip && !line.trim()) return line;
        const number = numbered ? `${n++}${$("#after").value}` : "";
        return `${$("#prefix").value}${number}${line}${$("#suffix").value}`;
      })
      .join("\n");
  }

  root.addEventListener("input", update);
  root.addEventListener("change", update);
  $("#input").focus();
}
