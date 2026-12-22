import { render, escapeHtml } from "/js/ui.js";

const full = new Intl.DateTimeFormat("uk-UA", { dateStyle: "full", timeStyle: "medium" });
const relative = new Intl.RelativeTimeFormat("uk-UA", { numeric: "auto" });

function ago(ms) {
  const seconds = Math.round((ms - Date.now()) / 1000);
  for (const [unit, size] of [["year", 31536000], ["month", 2592000], ["day", 86400], ["hour", 3600], ["minute", 60]]) {
    if (Math.abs(seconds) >= size) return relative.format(Math.round(seconds / size), unit);
  }
  return relative.format(seconds, "second");
}

function localInput(date) {
  const shifted = new Date(date.getTime() - date.getTimezoneOffset() * 60000);
  return shifted.toISOString().slice(0, 19);
}

export default function (root) {
  const $ = render(root, `
    <p class="big mono" id="now"></p>
    <div class="actions"><button type="button" data-copy="now">скопіювати</button></div>
    <div class="field">
      <label for="stamp">timestamp</label>
      <input id="stamp" type="text" inputmode="numeric" class="mono" placeholder="1766400000" autocomplete="off">
      <p class="hint" id="stamp-unit"></p>
    </div>
    <dl class="kv" id="date-out"></dl>
    <div class="field">
      <label for="date">дата і час</label>
      <input id="date" type="datetime-local" step="1">
    </div>
    <dl class="kv" id="stamp-out"></dl>
  `);

  const tick = () => ($("#now").textContent = Math.floor(Date.now() / 1000));
  tick();
  setInterval(tick, 1000);

  function fromStamp() {
    const value = $("#stamp").value.trim();
    if (!/^-?\d+$/.test(value)) {
      $("#date-out").innerHTML = "";
      $("#stamp-unit").textContent = "";
      return;
    }
    const number = Number(value);
    const ms = Math.abs(number) > 1e11 ? number : number * 1000;
    $("#stamp-unit").textContent = Math.abs(number) > 1e11 ? "мілісекунди" : "секунди";
    const date = new Date(ms);
    $("#date-out").innerHTML = [
      ["місцевий час", full.format(date)],
      ["UTC", date.toISOString().replace("T", " ").replace(".000Z", " Z")],
      ["ISO 8601", date.toISOString()],
      ["відносно зараз", ago(ms)],
    ].map(([label, text]) => `<dt>${label}</dt><dd>${escapeHtml(text)}</dd>`).join("");
  }

  function fromDate() {
    const date = new Date($("#date").value);
    if (Number.isNaN(date.getTime())) {
      $("#stamp-out").innerHTML = "";
      return;
    }
    $("#stamp-out").innerHTML = [
      ["секунди", Math.floor(date.getTime() / 1000)],
      ["мілісекунди", date.getTime()],
    ].map(([label, text]) => `<dt>${label}</dt><dd class="mono">${text}</dd>`).join("");
  }

  $("#stamp").addEventListener("input", fromStamp);
  $("#date").addEventListener("input", fromDate);
  $("#date").value = localInput(new Date());
  fromDate();
}
