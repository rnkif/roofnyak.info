import { render, say } from "/js/ui.js";
import { bytesToBase64, base64ToBytes } from "/js/lib/base64.js";

export default function (root) {
  const $ = render(root, `
    <div class="field">
      <label for="input" id="input-label">Текст</label>
      <textarea id="input" rows="7" spellcheck="false"></textarea>
    </div>
    <fieldset>
      <legend>Дія</legend>
      <div class="options">
        <label class="check"><input type="radio" name="mode" value="encode" checked> Закодувати</label>
        <label class="check"><input type="radio" name="mode" value="decode"> Розкодувати</label>
        <label class="check" id="url-safe-option"><input type="checkbox" id="url-safe"> URL-safe: - і _ замість + і /, без =</label>
      </div>
    </fieldset>
    <div class="field">
      <label for="output" id="output-label">Base64</label>
      <textarea id="output" rows="7" readonly class="mono"></textarea>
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
    $("#input-label").textContent = decode ? "Base64" : "Текст";
    $("#output-label").textContent = decode ? "Текст" : "Base64";
    $("#url-safe-option").hidden = decode;
    input.classList.toggle("mono", decode);
    output.classList.toggle("mono", !decode);
    say(status, "");
    if (!decode) {
      output.value = bytesToBase64(new TextEncoder().encode(input.value), $("#url-safe").checked);
      return;
    }
    try {
      output.value = new TextDecoder("utf-8", { fatal: true }).decode(base64ToBytes(input.value));
    } catch (error) {
      output.value = "";
      say(status, error instanceof TypeError ? "Розкодувалось, але всередині не текст. Якщо там файл, відкрий інструмент «Файл у Base64»." : error.message, "error");
    }
  }

  input.addEventListener("input", update);
  root.addEventListener("change", update);
  input.focus();
}
