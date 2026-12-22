import { render, say, stored, store } from "/js/ui.js";
import { md5, sha } from "/js/lib/hash.js";
import { bytesToBase64 } from "/js/lib/base64.js";
import { randomString } from "/js/lib/random.js";

const itoa64 = "./0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz";

function concat(...parts) {
  const out = new Uint8Array(parts.reduce((sum, part) => sum + part.length, 0));
  let offset = 0;
  for (const part of parts) {
    out.set(part, offset);
    offset += part.length;
  }
  return out;
}

function apr1(password, salt) {
  const encoder = new TextEncoder();
  const pw = encoder.encode(password);
  const saltBytes = encoder.encode(salt);
  let alternate = md5(concat(pw, saltBytes, pw));
  const parts = [pw, encoder.encode("$apr1$"), saltBytes];
  for (let left = pw.length; left > 0; left -= 16) parts.push(alternate.subarray(0, Math.min(left, 16)));
  for (let i = pw.length; i; i >>= 1) parts.push(i & 1 ? new Uint8Array(1) : pw.subarray(0, 1));
  let digest = md5(concat(...parts));
  for (let i = 0; i < 1000; i++) {
    const round = [i & 1 ? pw : digest];
    if (i % 3) round.push(saltBytes);
    if (i % 7) round.push(pw);
    round.push(i & 1 ? digest : pw);
    digest = md5(concat(...round));
  }
  let encoded = "";
  const put = (value, count) => {
    for (let n = 0; n < count; n++, value >>= 6) encoded += itoa64[value & 63];
  };
  for (const [a, b, c] of [[0, 6, 12], [1, 7, 13], [2, 8, 14], [3, 9, 15], [4, 10, 5]]) put((digest[a] << 16) | (digest[b] << 8) | digest[c], 4);
  put(digest[11], 2);
  return `$apr1$${salt}$${encoded}`;
}

const methods = {
  bcrypt: async (password) => {
    const bcrypt = await import("/vendor/bcrypt.js");
    return (await bcrypt.hash(password, 10)).replace(/^\$2b\$/, "$2y$");
  },
  apr1: async (password) => apr1(password, randomString(itoa64, 8)),
  sha: async (password) => `{SHA}${bytesToBase64(await sha("SHA-1", new TextEncoder().encode(password)))}`,
};

export default function (root) {
  const $ = render(root, `
    <form id="form">
      <div class="row">
        <div class="field">
          <label for="user">Логін</label>
          <input id="user" type="text" spellcheck="false" autocomplete="off" required>
        </div>
        <div class="field">
          <label for="password">Пароль</label>
          <input id="password" type="text" spellcheck="false" autocomplete="off" required>
        </div>
      </div>
      <fieldset>
        <legend>Алгоритм</legend>
        <div class="options">
          <label class="check"><input type="radio" name="method" value="bcrypt"> bcrypt</label>
          <label class="check"><input type="radio" name="method" value="apr1"> apr1 (MD5)</label>
          <label class="check"><input type="radio" name="method" value="sha"> SHA-1</label>
        </div>
      </fieldset>
      <p class="hint">Apache розуміє всі три. nginx точно розуміє apr1 і SHA-1, а bcrypt тільки якщо його підтримує crypt() системи. SHA-1 без солі, його краще не брати.</p>
      <div class="actions">
        <button class="primary">Згенерувати рядок</button>
      </div>
    </form>
    <div class="field">
      <label for="line">Рядок для .htpasswd</label>
      <input id="line" type="text" readonly class="mono">
    </div>
    <p id="status" class="status" role="status"></p>
    <div class="actions">
      <button type="button" data-copy="line">Скопіювати</button>
    </div>
  `);

  const status = $("#status");
  root.querySelector(`input[name=method][value=${stored("htpasswd.method", "apr1")}]`).checked = true;

  $("#form").addEventListener("submit", async (event) => {
    event.preventDefault();
    const user = $("#user").value.trim();
    if (user.includes(":")) {
      say(status, "У логіні не може бути двокрапки.", "error");
      return;
    }
    const method = root.querySelector("input[name=method]:checked").value;
    store("htpasswd.method", method);
    say(status, "Рахую…");
    $("#line").value = `${user}:${await methods[method]($("#password").value)}`;
    say(status, "");
  });
}
