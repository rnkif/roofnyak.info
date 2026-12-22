import { render, fmtNumber } from "/js/ui.js";

const day = 86400000;
const fullDate = new Intl.DateTimeFormat("uk-UA", { dateStyle: "full", timeZone: "UTC" });

function plural(n, one, few, many) {
  const abs = Math.abs(n);
  if (abs % 10 === 1 && abs % 100 !== 11) return `${fmtNumber(n, 0)} ${one}`;
  if (abs % 10 >= 2 && abs % 10 <= 4 && (abs % 100 < 12 || abs % 100 > 14)) return `${fmtNumber(n, 0)} ${few}`;
  return `${fmtNumber(n, 0)} ${many}`;
}

const days = (n) => plural(n, "день", "дні", "днів");

function parse(value) {
  if (!value) return null;
  const [y, m, d] = value.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d));
}

function iso(date) {
  return date.toISOString().slice(0, 10);
}

function calendarDiff(from, to) {
  let years = to.getUTCFullYear() - from.getUTCFullYear();
  let months = to.getUTCMonth() - from.getUTCMonth();
  let rest = to.getUTCDate() - from.getUTCDate();
  if (rest < 0) {
    months--;
    rest += new Date(Date.UTC(to.getUTCFullYear(), to.getUTCMonth(), 0)).getUTCDate();
  }
  if (months < 0) {
    years--;
    months += 12;
  }
  return [years && plural(years, "рік", "роки", "років"), months && plural(months, "місяць", "місяці", "місяців"), rest && days(rest)].filter(Boolean).join(", ") || "0 днів";
}

function workdays(from, to) {
  let count = 0;
  for (let time = from.getTime(); time < to.getTime(); time += day) {
    const weekday = new Date(time).getUTCDay();
    if (weekday !== 0 && weekday !== 6) count++;
  }
  return count;
}

export default function (root) {
  const now = new Date();
  const today = new Date(Date.UTC(now.getFullYear(), now.getMonth(), now.getDate()));
  const newYear = new Date(Date.UTC(today.getUTCFullYear() + 1, 0, 1));

  const $ = render(root, `
    <h2>Між двома датами</h2>
    <div class="row">
      <div class="field">
        <label for="from">Від</label>
        <input id="from" type="date" value="${iso(today)}">
      </div>
      <div class="field">
        <label for="to">До</label>
        <input id="to" type="date" value="${iso(newYear)}">
      </div>
    </div>
    <div class="options">
      <label class="check"><input type="checkbox" id="inclusive"> Рахувати й останній день</label>
    </div>
    <dl class="kv" id="between"></dl>

    <h2>Вік</h2>
    <div class="row">
      <div class="field">
        <label for="birth">Дата народження</label>
        <input id="birth" type="date">
      </div>
    </div>
    <dl class="kv" id="age"></dl>

    <h2>Дата через N днів</h2>
    <div class="row">
      <div class="field">
        <label for="start">Від дати</label>
        <input id="start" type="date" value="${iso(today)}">
      </div>
      <div class="field">
        <label for="offset">Днів</label>
        <input id="offset" type="number" value="30">
        <p class="hint">Від'ємне число рахує назад.</p>
      </div>
    </div>
    <dl class="kv" id="shifted"></dl>
  `);

  function updateBetween() {
    const from = parse($("#from").value);
    const to = parse($("#to").value);
    if (!from || !to) return ($("#between").innerHTML = "");
    const sign = to < from ? -1 : 1;
    const [start, end] = sign > 0 ? [from, to] : [to, from];
    const last = $("#inclusive").checked ? new Date(end.getTime() + day) : end;
    const total = Math.round((last - start) / day);
    $("#between").innerHTML = `
      <dt>Днів</dt><dd>${fmtNumber(total, 0)}${sign < 0 ? " (друга дата раніша)" : ""}</dd>
      <dt>Тижнів</dt><dd>${plural(Math.floor(total / 7), "тиждень", "тижні", "тижнів")}${total % 7 ? ` і ${days(total % 7)}` : ""}</dd>
      <dt>Календарно</dt><dd>${calendarDiff(start, last)}</dd>
      <dt>Робочих днів</dt><dd>${fmtNumber(workdays(start, last), 0)} (пн-пт, без свят)</dd>
      <dt>Годин</dt><dd>${fmtNumber(total * 24, 0)}</dd>`;
  }

  function updateAge() {
    const birth = parse($("#birth").value);
    if (!birth || birth > today) return ($("#age").innerHTML = "");
    let next = new Date(Date.UTC(today.getUTCFullYear(), birth.getUTCMonth(), birth.getUTCDate()));
    if (next < today) next = new Date(Date.UTC(today.getUTCFullYear() + 1, birth.getUTCMonth(), birth.getUTCDate()));
    const until = Math.round((next - today) / day);
    $("#age").innerHTML = `
      <dt>Вік</dt><dd>${calendarDiff(birth, today)}</dd>
      <dt>Прожито днів</dt><dd>${fmtNumber(Math.round((today - birth) / day), 0)}</dd>
      <dt>День народження</dt><dd>${until ? `через ${days(until)}, ${fullDate.format(next)}` : "сьогодні"}</dd>`;
  }

  function updateShifted() {
    const start = parse($("#start").value);
    const offset = Math.trunc(Number($("#offset").value));
    if (!start || !Number.isFinite(offset)) return ($("#shifted").innerHTML = "");
    $("#shifted").innerHTML = `<dt>Буде</dt><dd>${fullDate.format(new Date(start.getTime() + offset * day))}</dd>`;
  }

  root.addEventListener("input", () => {
    updateBetween();
    updateAge();
    updateShifted();
  });
  updateBetween();
  updateShifted();
}
