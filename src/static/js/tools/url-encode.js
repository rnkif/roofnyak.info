import { render, say } from "/js/ui.js";

export default function (root) {
  const $ = render(root, `
    <div class="field">
      <label for="input">Текст</label>
      <textarea id="input" rows="6" spellcheck="false"></textarea>
    </div>
    <fieldset>
      <legend>Дія</legend>
      <div class="options">
        <label class="check"><input type="radio" name="mode" value="encode" checked> Закодувати</label>
        <label class="check"><input type="radio" name="mode" value="decode"> Розкодувати</label>
      </div>
    </fieldset>
    <fieldset id="encode-options">
      <legend>Що кодувати</legend>
      <div class="options">
        <label class="check"><input type="radio" name="scope" value="component" checked> Частину посилання: параметр, шлях</label>
        <label class="check"><input type="radio" name="scope" value="url"> Ціле посилання, без : / ? # &amp;</label>
      </div>
    </fieldset>
    <div class="options" id="decode-options" hidden>
      <label class="check"><input type="checkbox" id="plus" checked> Плюс означає пробіл</label>
    </div>
    <div class="field">
      <label for="output">Результат</label>
      <textarea id="output" rows="6" readonly></textarea>
    </div>
    <p id="status" class="status" role="status"></p>
    <div class="actions">
      <button type="button" class="primary" data-copy="output">Скопіювати</button>
    </div>
  `);

  const input = $("#input");
  const output = $("#output");
  const status = $("#status");

  function update() {
    const decode = root.querySelector("input[name=mode]:checked").value === "decode";
    $("#encode-options").hidden = decode;
    $("#decode-options").hidden = !decode;
    say(status, "");
    if (!decode) {
      const whole = root.querySelector("input[name=scope]:checked").value === "url";
      output.value = whole ? encodeURI(input.value) : encodeURIComponent(input.value);
      return;
    }
    try {
      const text = $("#plus").checked ? input.value.replace(/\+/g, " ") : input.value;
      output.value = decodeURIComponent(text);
    } catch {
      output.value = "";
      say(status, "У тексті є неповна або неправильна %-послідовність, наприклад %D0 без другого байта.", "error");
    }
  }

  input.addEventListener("input", update);
  root.addEventListener("change", update);
  input.focus();
}
