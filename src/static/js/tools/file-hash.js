import { render, say, fmtBytes, fmtSeconds } from "/js/ui.js";
import { md5, crc32, sha, toHex } from "/js/lib/hash.js";

const algorithms = [
  ["sha256", "SHA-256", async (bytes) => toHex(await sha("SHA-256", bytes))],
  ["sha1", "SHA-1", async (bytes) => toHex(await sha("SHA-1", bytes))],
  ["sha512", "SHA-512", async (bytes) => toHex(await sha("SHA-512", bytes))],
  ["md5", "MD5", async (bytes) => toHex(md5(bytes))],
  ["crc32", "CRC32", async (bytes) => crc32(bytes).toString(16).padStart(8, "0")],
];

export default function (root) {
  const $ = render(root, `
    <file-drop></file-drop>
    <p id="status" class="status" role="status"></p>
    <p class="big" id="headline"></p>
    <dl class="kv" id="result" hidden>
      ${algorithms.map(([id, label]) => `<dt>${label}</dt><dd><span class="mono" id="${id}"></span> <button type="button" class="link" data-copy="${id}">Скопіювати</button></dd>`).join("")}
    </dl>
    <div class="field">
      <label for="expected">Очікувана сума</label>
      <input id="expected" type="text" class="mono" spellcheck="false" autocomplete="off" placeholder="e3b0c44298fc1c149afbf4c8996fb924…">
      <p class="big" id="match"></p>
    </div>
  `);

  const status = $("#status");
  const sums = new Map();

  function compare() {
    const match = $("#match");
    const expected = $("#expected").value.trim().split(/\s+/)[0].replace(/:/g, "").toLowerCase();
    match.className = "big";
    match.textContent = "";
    if (!expected || !sums.size) return;
    const found = algorithms.find(([id]) => sums.get(id) === expected);
    match.textContent = found ? `✓ збігається з ${found[1]},файл той самий` : "✗ не збігається,файл інший чі битий";
    match.classList.add(found ? "ok" : "error");
  }

  $("file-drop").addEventListener("files", async (event) => {
    const [file] = event.detail;
    sums.clear();
    $("#result").hidden = true;
    const started = performance.now();
    $("#headline").textContent = "";
    say(status, `рахую суми для ${file.name}…`);
    let bytes;
    try {
      bytes = new Uint8Array(await file.arrayBuffer());
    } catch {
      say(status, `Не вдалося прочитати ${file.name}. Можливо, він завеликий для браузера.`, "error");
      return;
    }
    for (const [id, , digest] of algorithms) {
      sums.set(id, await digest(bytes));
      $(`#${id}`).textContent = sums.get(id);
    }
    $("#result").hidden = false;
    say(status, `пораховано за ${fmtSeconds((performance.now() - started) / 1000)}`);
    $("#headline").textContent = `${file.name} · ${fmtBytes(file.size)}`;
    compare();
  });

  $("#expected").addEventListener("input", compare);
}
