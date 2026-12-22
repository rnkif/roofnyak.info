import { render, debounce } from "/js/ui.js";
import { md5, crc32, sha, toHex } from "/js/lib/hash.js";

const algorithms = [
  ["md5", "MD5", async (bytes) => toHex(md5(bytes))],
  ["sha1", "SHA-1", async (bytes) => toHex(await sha("SHA-1", bytes))],
  ["sha256", "SHA-256", async (bytes) => toHex(await sha("SHA-256", bytes))],
  ["sha384", "SHA-384", async (bytes) => toHex(await sha("SHA-384", bytes))],
  ["sha512", "SHA-512", async (bytes) => toHex(await sha("SHA-512", bytes))],
  ["crc32", "CRC32", async (bytes) => crc32(bytes).toString(16).padStart(8, "0")],
];

export default function (root) {
  const $ = render(root, `
    <div class="field">
      <label for="input">Текст</label>
      <textarea id="input" rows="6" spellcheck="false"></textarea>
      <p class="hint">Текст хешується як UTF-8.</p>
    </div>
    <label class="check"><input type="checkbox" id="upper"> Великими літерами</label>
    <dl class="kv">
      ${algorithms.map(([id, label]) => `<dt>${label}</dt><dd><span class="mono" id="${id}"></span> <button type="button" class="link" data-copy="${id}">Скопіювати</button></dd>`).join("")}
    </dl>
  `);

  const input = $("#input");

  async function update() {
    const bytes = new TextEncoder().encode(input.value);
    const upper = $("#upper").checked;
    for (const [id, , digest] of algorithms) {
      const value = await digest(bytes);
      $(`#${id}`).textContent = upper ? value.toUpperCase() : value;
    }
  }

  input.addEventListener("input", debounce(update, 150));
  $("#upper").addEventListener("change", update);
  update();
  input.focus();
}
