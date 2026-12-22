import { render, stored, store } from "/js/ui.js";

function v4() {
  return crypto.randomUUID();
}

function v7() {
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  const time = BigInt(Date.now());
  for (let i = 0; i < 6; i++) bytes[i] = Number((time >> BigInt(8 * (5 - i))) & 0xffn);
  bytes[6] = (bytes[6] & 0x0f) | 0x70;
  bytes[8] = (bytes[8] & 0x3f) | 0x80;
  const hex = Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}

export default function (root) {
  const settings = stored("uuid.settings", { version: "4", count: 1, upper: false, dashes: true });
  const $ = render(root, `
    <div class="row">
      <div class="field narrow">
        <label for="version">версія</label>
        <select id="version">
          <option value="4"${settings.version === "4" ? " selected" : ""}>4,рандомний</option>
          <option value="7"${settings.version === "7" ? " selected" : ""}>7,з часом</option>
        </select>
      </div>
      <div class="field narrow">
        <label for="count">скільки</label>
        <input id="count" type="number" min="1" max="1000" value="${settings.count}">
      </div>
    </div>
    <div class="options">
      <label class="check"><input type="checkbox" id="upper"${settings.upper ? " checked" : ""}> великими</label>
      <label class="check"><input type="checkbox" id="dashes"${settings.dashes ? " checked" : ""}> з дефісами</label>
    </div>
    <div class="field">
      <label for="output">UUID</label>
      <textarea id="output" rows="6" class="mono" readonly></textarea>
    </div>
    <div class="actions">
      <button type="button" class="primary" id="generate">згенерувати</button>
      <button type="button" data-copy="output">скопіювати</button>
    </div>
  `);

  function generate() {
    const current = { version: $("#version").value, count: Math.min(1000, Math.max(1, Number($("#count").value) || 1)), upper: $("#upper").checked, dashes: $("#dashes").checked };
    store("uuid.settings", current);
    $("#output").value = Array.from({ length: current.count }, () => {
      let id = current.version === "7" ? v7() : v4();
      if (!current.dashes) id = id.replaceAll("-", "");
      return current.upper ? id.toUpperCase() : id;
    }).join("\n");
  }

  $("#generate").addEventListener("click", generate);
  root.addEventListener("change", generate);
  generate();
}
