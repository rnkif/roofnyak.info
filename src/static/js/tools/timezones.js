import { render, escapeHtml } from "/js/ui.js";

const cities = [
  ["Київ", "Europe/Kyiv"],
  ["Лондон", "Europe/London"],
  ["Лісабон", "Europe/Lisbon"],
  ["Варшава", "Europe/Warsaw"],
  ["Берлін", "Europe/Berlin"],
  ["Стамбул", "Europe/Istanbul"],
  ["Дубай", "Asia/Dubai"],
  ["Делі", "Asia/Kolkata"],
  ["Бангкок", "Asia/Bangkok"],
  ["Пекін", "Asia/Shanghai"],
  ["Токіо", "Asia/Tokyo"],
  ["Сідней", "Australia/Sydney"],
  ["Окленд", "Pacific/Auckland"],
  ["Сан-Паулу", "America/Sao_Paulo"],
  ["Нью-Йорк", "America/New_York"],
  ["Торонто", "America/Toronto"],
  ["Чикаго", "America/Chicago"],
  ["Денвер", "America/Denver"],
  ["Лос-Анджелес", "America/Los_Angeles"],
  ["UTC", "UTC"],
];

const local = Intl.DateTimeFormat().resolvedOptions().timeZone;
const timeFormat = (zone) => new Intl.DateTimeFormat("uk-UA", { timeZone: zone, hour: "2-digit", minute: "2-digit" });
const dateFormat = (zone) => new Intl.DateTimeFormat("uk-UA", { timeZone: zone, weekday: "short", day: "numeric", month: "long" });
const fullFormat = (zone) => new Intl.DateTimeFormat("uk-UA", { timeZone: zone, dateStyle: "full", timeStyle: "short" });

function offsetMinutes(zone, date) {
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat("en-US", { timeZone: zone, hourCycle: "h23", year: "numeric", month: "numeric", day: "numeric", hour: "numeric", minute: "numeric" })
      .formatToParts(date)
      .map(({ type, value }) => [type, Number(value)]),
  );
  const asUtc = Date.UTC(parts.year, parts.month - 1, parts.day, parts.hour, parts.minute);
  return Math.round((asUtc - date.getTime()) / 60000);
}

function formatOffset(minutes) {
  const sign = minutes < 0 ? "−" : "+";
  const abs = Math.abs(minutes);
  return `UTC${sign}${Math.floor(abs / 60)}${abs % 60 ? `:${String(abs % 60).padStart(2, "0")}` : ""}`;
}

function relative(minutes) {
  if (!minutes) return "як у тебе";
  const abs = Math.abs(minutes);
  const hours = `${Math.floor(abs / 60)}${abs % 60 ? `:${String(abs % 60).padStart(2, "0")}` : ""} год`;
  return minutes > 0 ? `на ${hours} більше` : `на ${hours} менше`;
}

function fromZoned(value, zone) {
  const [date, time] = value.split("T");
  const [y, m, d] = date.split("-").map(Number);
  const [h, min] = time.split(":").map(Number);
  const guess = Date.UTC(y, m - 1, d, h, min);
  const first = guess - offsetMinutes(zone, new Date(guess)) * 60000;
  return new Date(guess - offsetMinutes(zone, new Date(first)) * 60000);
}

function zoneOptions(selected) {
  const named = cities.map(([name, zone]) => `<option value="${zone}"${zone === selected ? " selected" : ""}>${name}</option>`).join("");
  const all = Intl.supportedValuesOf("timeZone")
    .map((zone) => `<option value="${escapeHtml(zone)}"${zone === selected ? " selected" : ""}>${escapeHtml(zone.replace(/_/g, " "))}</option>`)
    .join("");
  return `<option value="${escapeHtml(local)}">Мій пояс (${escapeHtml(local.replace(/_/g, " "))})</option><optgroup label="Міста">${named}</optgroup><optgroup label="Усі пояси">${all}</optgroup>`;
}

export default function (root) {
  const now = new Date();
  const localValue = new Date(now.getTime() - now.getTimezoneOffset() * 60000).toISOString().slice(0, 16);

  const $ = render(root, `
    <h2>Зараз</h2>
    <div class="table-scroll">
      <table class="data">
        <thead><tr><th>Місто</th><th class="num">Час</th><th>Дата</th><th>Пояс</th><th>Різниця з тобою</th></tr></thead>
        <tbody id="clocks"></tbody>
      </table>
    </div>

    <h2>Перерахувати час</h2>
    <div class="row">
      <div class="field">
        <label for="when">Дата і час</label>
        <input id="when" type="datetime-local" value="${localValue}">
      </div>
      <div class="field">
        <label for="from">У поясі</label>
        <select id="from">${zoneOptions(local)}</select>
      </div>
      <div class="field">
        <label for="to">Перевести в</label>
        <select id="to">${zoneOptions(local === "Europe/Kyiv" || local === "Europe/Kiev" ? "America/New_York" : "Europe/Kyiv")}</select>
      </div>
    </div>
    <p class="big" id="converted"></p>
    <p class="hint" id="converted-detail"></p>
  `);

  $("#from").value = local;

  function drawClocks() {
    const date = new Date();
    const mine = offsetMinutes(local, date);
    const myDay = dateFormat(local).format(date);
    $("#clocks").innerHTML = cities
      .map(([name, zone]) => {
        const offset = offsetMinutes(zone, date);
        const theirDay = dateFormat(zone).format(date);
        return `<tr><td>${name}</td><td class="num">${timeFormat(zone).format(date)}</td><td>${theirDay === myDay ? "" : theirDay}</td><td>${formatOffset(offset)}</td><td>${relative(offset - mine)}</td></tr>`;
      })
      .join("");
  }

  function convert() {
    const value = $("#when").value;
    if (!value) {
      $("#converted").textContent = "";
      $("#converted-detail").textContent = "";
      return;
    }
    const instant = fromZoned(value, $("#from").value);
    const to = $("#to").value;
    $("#converted").textContent = timeFormat(to).format(instant);
    $("#converted-detail").textContent = `${fullFormat(to).format(instant)}, ${formatOffset(offsetMinutes(to, instant))}`;
  }

  root.addEventListener("input", convert);
  root.addEventListener("change", convert);
  drawClocks();
  convert();
  setInterval(drawClocks, 10000);
}
