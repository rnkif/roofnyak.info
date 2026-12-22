import { render, fmtNumber } from "/js/ui.js";

const units = [
  ["біт", 1 / 8],
  ["Б", 1],
  ["КБ", 1e3],
  ["МБ", 1e6],
  ["ГБ", 1e9],
  ["ТБ", 1e12],
  ["КіБ", 1024],
  ["МіБ", 1024 ** 2],
  ["ГіБ", 1024 ** 3],
  ["ТіБ", 1024 ** 4],
  ["Кбіт", 1e3 / 8],
  ["Мбіт", 1e6 / 8],
  ["Гбіт", 1e9 / 8],
];
const speeds = [
  ["Мбіт/с", 1e6 / 8],
  ["Гбіт/с", 1e9 / 8],
  ["МБ/с", 1e6],
  ["КБ/с", 1e3],
];

function duration(seconds) {
  if (seconds < 1) return `${fmtNumber(seconds * 1000, 0)} мс`;
  const parts = [];
  const days = Math.floor(seconds / 86400);
  const hours = Math.floor((seconds % 86400) / 3600);
  const minutes = Math.floor((seconds % 3600) / 60);
  const rest = Math.round(seconds % 60);
  if (days) parts.push(`${days} д`);
  if (hours) parts.push(`${hours} год`);
  if (minutes) parts.push(`${minutes} хв`);
  if (rest || !parts.length) parts.push(`${rest} с`);
  return parts.join(" ");
}

export default function (root) {
  const $ = render(root, `
    <div class="row">
      <div class="field"><label for="size">розмір</label><input id="size" type="text" inputmode="decimal" value="4,7" autocomplete="off"></div>
      <div class="field narrow"><label for="unit">одиниця</label><select id="unit">${units.map(([unit], i) => `<option value="${i}"${unit === "ГБ" ? " selected" : ""}>${unit}</option>`).join("")}</select></div>
    </div>
    <div class="table-scroll"><table class="data"><tbody id="table"></tbody></table></div>
    <h2>скільки качатиметься</h2>
    <div class="row">
      <div class="field"><label for="speed">швидкість</label><input id="speed" type="text" inputmode="decimal" value="100" autocomplete="off"></div>
      <div class="field narrow"><label for="speed-unit">одиниця</label><select id="speed-unit">${speeds.map(([unit], i) => `<option value="${i}">${unit}</option>`).join("")}</select></div>
    </div>
    <p class="big" id="time"></p>
  `);

  const read = (id) => Number($(id).value.replace(/\s/g, "").replace(",", "."));

  function update() {
    const bytes = read("#size") * units[Number($("#unit").value)][1];
    if (!Number.isFinite(bytes) || bytes < 0) {
      $("#table").innerHTML = "";
      $("#time").textContent = "";
      return;
    }
    $("#table").innerHTML = units.map(([unit, factor]) => `<tr><th>${unit}</th><td class="num">${fmtNumber(bytes / factor, 4)}</td></tr>`).join("");
    const speed = read("#speed") * speeds[Number($("#speed-unit").value)][1];
    $("#time").textContent = speed > 0 ? duration(bytes / speed) : "";
  }

  root.addEventListener("input", update);
  update();
}
