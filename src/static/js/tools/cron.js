import { render, escapeHtml } from "/js/ui.js";

const macros = { "@yearly": "0 0 1 1 *", "@annually": "0 0 1 1 *", "@monthly": "0 0 1 * *", "@weekly": "0 0 * * 0", "@daily": "0 0 * * *", "@midnight": "0 0 * * *", "@hourly": "0 * * * *" };
const monthNames = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"];
const dayNames = ["sun", "mon", "tue", "wed", "thu", "fri", "sat"];
const months = ["січень", "лютий", "березень", "квітень", "травень", "червень", "липень", "серпень", "вересень", "жовтень", "листопад", "грудень"];
const days = ["неділя", "понеділок", "вівторок", "середа", "четвер", "пʼятниця", "субота"];
const fields = [
  ["хвилина", 0, 59, null],
  ["година", 0, 23, null],
  ["день місяця", 1, 31, null],
  ["місяць", 1, 12, monthNames],
  ["день тижня", 0, 7, dayNames],
];
const runFormat = new Intl.DateTimeFormat("uk-UA", { weekday: "short", day: "numeric", month: "long", year: "numeric", hour: "2-digit", minute: "2-digit" });

function parseField(text, [label, min, max, names]) {
  const values = new Set();
  const number = (token) => {
    const index = names?.indexOf(token.toLowerCase()) ?? -1;
    const value = index >= 0 ? index + (min === 1 ? 1 : 0) : Number(token);
    if (!Number.isInteger(value) || value < min || value > max) throw new Error(`${label}: «${token}» поза межами ${min}-${max}`);
    return value;
  };
  for (const part of text.split(",")) {
    const [range, stepText] = part.split("/");
    const step = stepText === undefined ? 1 : Number(stepText);
    if (!Number.isInteger(step) || step < 1) throw new Error(`${label}: крок «${stepText}» має бути цілим числом від 1`);
    let [from, to] = [min, max];
    if (range !== "*") {
      const [a, b] = range.split("-");
      from = number(a);
      to = b === undefined ? (stepText === undefined ? from : max) : number(b);
    }
    if (from > to) throw new Error(`${label}: «${range}» йде задом наперед`);
    for (let value = from; value <= to; value += step) values.add(max === 7 && value === 7 ? 0 : value);
  }
  return { values, any: text === "*" };
}

function parse(expression) {
  const text = macros[expression.trim().toLowerCase()] ?? expression.trim();
  const parts = text.split(/\s+/);
  if (parts.length !== 5) throw new Error(`треба 5 полів через пробіл,а тут ${parts.length}`);
  return parts.map((part, i) => ({ ...parseField(part, fields[i]), text: part }));
}

const pad = (n) => String(n).padStart(2, "0");
const list = (values, name = (v) => v) => [...values].sort((a, b) => a - b).map(name).join(", ");

function describe([minute, hour, dom, month, dow]) {
  let time;
  const minutes = [...minute.values];
  const hours = [...hour.values].sort((a, b) => a - b);
  if (minute.any && hour.any) time = "щохвилини";
  else if (/^\*\/\d+$/.test(minute.text) && hour.any) time = `кожні ${minute.text.slice(2)} хв`;
  else if (minutes.length === 1 && hour.any) time = `щогодини в ${pad(minutes[0])} хв`;
  else if (minutes.length === 1 && /^\*\/\d+$/.test(hour.text)) time = `кожні ${hour.text.slice(2)} год в ${pad(minutes[0])} хв`;
  else if (minutes.length * hours.length <= 8 && !hour.any) time = `о ${hours.flatMap((h) => minutes.sort((a, b) => a - b).map((m) => `${pad(h)}:${pad(m)}`)).join(", ")}`;
  else time = `хвилини ${minute.any ? "всі" : list(minute.values)}, години ${hour.any ? "всі" : list(hour.values)}`;
  const parts = [time];
  if (!dom.any && !dow.any) parts.push(`${list(dom.values)} числа або в ${list(dow.values, (d) => days[d])}`);
  else if (!dom.any) parts.push(`${list(dom.values)} числа`);
  else if (!dow.any) parts.push(`в ${list(dow.values, (d) => days[d])}`);
  else if (!minute.any || !hour.any) parts.push("щодня");
  if (!month.any) parts.push(`місяці: ${list(month.values, (m) => months[m - 1])}`);
  return parts.join(", ");
}

function nextRuns([minute, hour, dom, month, dow], count) {
  const runs = [];
  const start = new Date();
  start.setSeconds(0, 0);
  start.setMinutes(start.getMinutes() + 1);
  const day = new Date(start);
  day.setHours(0, 0, 0, 0);
  const hours = [...hour.values].sort((a, b) => a - b);
  const minutes = [...minute.values].sort((a, b) => a - b);
  for (let i = 0; i < 366 * 8 && runs.length < count; i++, day.setDate(day.getDate() + 1)) {
    if (!month.values.has(day.getMonth() + 1)) continue;
    const domMatch = dom.values.has(day.getDate());
    const dowMatch = dow.values.has(day.getDay());
    if (!(dom.any || dow.any ? domMatch && dowMatch : domMatch || dowMatch)) continue;
    for (const h of hours) {
      for (const m of minutes) {
        const run = new Date(day);
        run.setHours(h, m);
        if (run >= start && runs.length < count) runs.push(run);
      }
    }
  }
  return runs;
}

export default function (root) {
  const $ = render(root, `
    <div class="field">
      <label for="expression">cron</label>
      <input id="expression" type="text" class="mono" value="30 8 * * 1-5" placeholder="*/15 * * * *" autocomplete="off" spellcheck="false">
      <p class="hint">хвилина година день місяць день-тижня,або @daily,@hourly і т.д.</p>
    </div>
    <p class="big" id="description"></p>
    <p id="status" class="status error" role="status"></p>
    <h2>наступні запуски</h2>
    <ol id="runs"></ol>
  `);

  function update() {
    $("#status").textContent = "";
    try {
      const parsed = parse($("#expression").value);
      $("#description").textContent = describe(parsed);
      $("#runs").innerHTML = nextRuns(parsed, 10).map((run) => `<li>${escapeHtml(runFormat.format(run))}</li>`).join("");
    } catch (error) {
      $("#description").textContent = "";
      $("#runs").innerHTML = "";
      $("#status").textContent = error.message;
    }
  }

  $("#expression").addEventListener("input", update);
  update();
}
