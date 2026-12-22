import { render, say, fmtNumber } from "/js/ui.js";
import { sha, toHex } from "/js/lib/hash.js";
import { plural } from "/js/lib/plural.js";

export default function (root) {
  const $ = render(root, `
    <form id="form">
      <div class="field">
        <label for="password">Пароль</label>
        <input id="password" type="password" autocomplete="off" spellcheck="false" required>
        <label class="check"><input type="checkbox" id="show"> Показати пароль</label>
      </div>
      <div class="actions">
        <button class="primary">Перевірити</button>
      </div>
    </form>
    <p id="status" class="status big" role="status"></p>
    <p id="advice" hidden>Не користуйся ним ніде: такі паролі підбирають першими. Якщо він десь стоїть, зміни його.</p>
  `);

  const status = $("#status");
  const input = $("#password");

  $("#form").addEventListener("submit", async (event) => {
    event.preventDefault();
    $("#advice").hidden = true;
    say(status, "Перевіряю…");
    const hash = toHex(await sha("SHA-1", new TextEncoder().encode(input.value))).toUpperCase();
    let body;
    try {
      const response = await fetch(`https://api.pwnedpasswords.com/range/${hash.slice(0, 5)}`, { headers: { "Add-Padding": "true" } });
      if (!response.ok) throw new Error(`Сервіс відповів кодом ${response.status}. Спробуй пізніше.`);
      body = await response.text();
    } catch (error) {
      say(status, error instanceof TypeError ? "Не вдалося зв'язатися з Have I Been Pwned. Перевір інтернет." : error.message, "error");
      return;
    }
    const line = body.split("\n").find((row) => row.startsWith(`${hash.slice(5)}:`));
    const count = line ? Number(line.split(":")[1]) : 0;
    if (count > 0) {
      say(status, `Знайдено у витоках ${fmtNumber(count, 0)} ${plural(count, "раз", "рази", "разів")}.`, "error");
      $("#advice").hidden = false;
    } else {
      say(status, "У відомих витоках цього пароля нема.", "ok");
    }
  });

  input.addEventListener("input", () => {
    say(status, "");
    $("#advice").hidden = true;
  });
  $("#show").addEventListener("change", () => (input.type = $("#show").checked ? "text" : "password"));
  input.focus();
}
