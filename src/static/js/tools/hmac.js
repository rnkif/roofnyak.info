import { render, say, debounce } from "/js/ui.js";
import { toHex } from "/js/lib/hash.js";
import { bytesToBase64, base64ToBytes } from "/js/lib/base64.js";

function keyBytes(text, format) {
  if (format === "text") return new TextEncoder().encode(text);
  if (format === "base64") return base64ToBytes(text);
  const clean = text.replace(/\s+|0x/g, "");
  if (!/^([0-9a-f]{2})*$/i.test(clean)) throw new Error("Ключ у hex має складатися з пар цифр 0-9 і літер a-f.");
  return new Uint8Array(clean.match(/../g)?.map((pair) => parseInt(pair, 16)) ?? []);
}

export default function (root) {
  const $ = render(root, `
    <div class="field">
      <label for="message">Повідомлення</label>
      <textarea id="message" rows="5" spellcheck="false"></textarea>
    </div>
    <div class="row">
      <div class="field">
        <label for="key">Ключ</label>
        <input id="key" type="text" class="mono" spellcheck="false" autocomplete="off">
      </div>
      <div class="field narrow">
        <label for="key-format">Ключ записаний як</label>
        <select id="key-format">
          <option value="text">Текст</option>
          <option value="hex">Hex</option>
          <option value="base64">Base64</option>
        </select>
      </div>
      <div class="field narrow">
        <label for="algorithm">Алгоритм</label>
        <select id="algorithm">
          <option value="SHA-256">SHA-256</option>
          <option value="SHA-1">SHA-1</option>
          <option value="SHA-384">SHA-384</option>
          <option value="SHA-512">SHA-512</option>
        </select>
      </div>
    </div>
    <p id="status" class="status" role="status"></p>
    <dl class="kv">
      <dt>Hex</dt><dd><span class="mono" id="hex"></span> <button type="button" class="link" data-copy="hex">Скопіювати</button></dd>
      <dt>Base64</dt><dd><span class="mono" id="base64"></span> <button type="button" class="link" data-copy="base64">Скопіювати</button></dd>
    </dl>
  `);

  const status = $("#status");

  async function update() {
    say(status, "");
    $("#hex").textContent = "";
    $("#base64").textContent = "";
    let key;
    try {
      key = keyBytes($("#key").value, $("#key-format").value);
    } catch (error) {
      say(status, error.message, "error");
      return;
    }
    if (!key.length) {
      say(status, "Введи ключ.");
      return;
    }
    const cryptoKey = await crypto.subtle.importKey("raw", key, { name: "HMAC", hash: $("#algorithm").value }, false, ["sign"]);
    const signature = new Uint8Array(await crypto.subtle.sign("HMAC", cryptoKey, new TextEncoder().encode($("#message").value)));
    $("#hex").textContent = toHex(signature);
    $("#base64").textContent = bytesToBase64(signature);
  }

  root.addEventListener("input", debounce(update, 150));
  root.addEventListener("change", update);
  update();
}
