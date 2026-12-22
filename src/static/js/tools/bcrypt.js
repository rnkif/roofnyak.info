import { render, say } from "/js/ui.js";

export default function (root) {
  const $ = render(root, `
    <form id="hash-form">
      <div class="row">
        <div class="field">
          <label for="password">Пароль</label>
          <input id="password" type="text" spellcheck="false" autocomplete="off" required>
        </div>
        <div class="field narrow">
          <label for="cost">Складність</label>
          <select id="cost">
            ${[8, 9, 10, 11, 12, 13, 14].map((cost) => `<option${cost === 10 ? " selected" : ""}>${cost}</option>`).join("")}
          </select>
        </div>
        <div class="field narrow">
          <button class="primary">Згенерувати хеш</button>
        </div>
      </div>
    </form>
    <p class="hint">Кожна одиниця складності вдвічі сповільнює і хешування, і підбір. Для сайтів зазвичай ставлять 10-12.</p>
    <div class="field">
      <label for="hash">Хеш</label>
      <input id="hash" type="text" readonly class="mono">
    </div>
    <p id="hash-status" class="status" role="status"></p>
    <div class="actions">
      <button type="button" data-copy="hash">Скопіювати</button>
    </div>

    <h2>Перевірити пароль</h2>
    <form id="check-form">
      <div class="field">
        <label for="check-password">Пароль</label>
        <input id="check-password" type="text" spellcheck="false" autocomplete="off" required>
      </div>
      <div class="field">
        <label for="check-hash">Хеш bcrypt</label>
        <input id="check-hash" type="text" class="mono" spellcheck="false" autocomplete="off" placeholder="$2b$10$…" required>
      </div>
      <div class="actions">
        <button class="primary">Перевірити</button>
      </div>
    </form>
    <p id="check-status" class="status" role="status"></p>
  `);

  const library = import("/vendor/bcrypt.js");

  $("#hash-form").addEventListener("submit", async (event) => {
    event.preventDefault();
    const bcrypt = await library;
    say($("#hash-status"), "Рахую…");
    $("#hash").value = await bcrypt.hash($("#password").value, Number($("#cost").value));
    say($("#hash-status"), "");
  });

  $("#check-form").addEventListener("submit", async (event) => {
    event.preventDefault();
    const bcrypt = await library;
    const status = $("#check-status");
    const hash = $("#check-hash").value.trim();
    if (!/^\$2[abxy]\$\d{2}\$[./A-Za-z0-9]{53}$/.test(hash)) {
      say(status, "Це не схоже на хеш bcrypt: він починається з $2a$, $2b$ або $2y$ і має 60 символів.", "error");
      return;
    }
    say(status, "Перевіряю…");
    const ok = await bcrypt.compare($("#check-password").value, hash.replace(/^\$2y\$/, "$2b$"));
    say(status, ok ? "Пароль підходить до хешу." : "Пароль не підходить.", ok ? "ok" : "error");
  });
}
