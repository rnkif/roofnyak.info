import { render, say } from "/js/ui.js";
import { encrypt, decrypt } from "/js/lib/encryption.js";
import { bytesToBase64, base64ToBytes } from "/js/lib/base64.js";

export default function (root) {
  const $ = render(root, `
    <form id="form">
      <fieldset>
        <legend>Дія</legend>
        <div class="options">
          <label class="check"><input type="radio" name="mode" value="encrypt" checked> Зашифрувати</label>
          <label class="check"><input type="radio" name="mode" value="decrypt"> Розшифрувати</label>
        </div>
      </fieldset>
      <div class="field">
        <label for="input" id="input-label">Текст</label>
        <textarea id="input" rows="7" required></textarea>
      </div>
      <div class="field">
        <label for="password">Пароль</label>
        <input id="password" type="password" autocomplete="off" required>
        <label class="check"><input type="checkbox" id="show"> Показати пароль</label>
      </div>
      <div class="actions">
        <button class="primary" id="submit">Зашифрувати</button>
      </div>
    </form>
    <p id="status" class="status" role="status"></p>
    <div class="field">
      <label for="output" id="output-label">Зашифрований текст</label>
      <textarea id="output" rows="7" readonly class="mono"></textarea>
    </div>
    <div class="actions">
      <button type="button" data-copy="output">Скопіювати</button>
    </div>
    <p class="note">Без пароля текст не розшифрувати ніяк, навіть мені. Загубиш пароль, загубиш текст.</p>
  `);

  const status = $("#status");
  const mode = () => root.querySelector("input[name=mode]:checked").value;

  root.addEventListener("change", (event) => {
    if (event.target.name !== "mode") return;
    const encrypting = mode() === "encrypt";
    $("#input-label").textContent = encrypting ? "Текст" : "Зашифрований текст";
    $("#output-label").textContent = encrypting ? "Зашифрований текст" : "Текст";
    $("#submit").textContent = encrypting ? "Зашифрувати" : "Розшифрувати";
    $("#input").classList.toggle("mono", !encrypting);
    $("#output").classList.toggle("mono", encrypting);
    $("#output").value = "";
    say(status, "");
  });

  $("#show").addEventListener("change", () => ($("#password").type = $("#show").checked ? "text" : "password"));

  $("#form").addEventListener("submit", async (event) => {
    event.preventDefault();
    const password = $("#password").value;
    $("#output").value = "";
    say(status, mode() === "encrypt" ? "Шифрую…" : "Розшифровую…");
    try {
      if (mode() === "encrypt") {
        $("#output").value = bytesToBase64(await encrypt(new TextEncoder().encode($("#input").value), password));
      } else {
        $("#output").value = new TextDecoder().decode(await decrypt(base64ToBytes($("#input").value), password));
      }
      say(status, "");
    } catch (error) {
      say(status, error.message, "error");
    }
  });
}
