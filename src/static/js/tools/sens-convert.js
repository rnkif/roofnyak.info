import { render, fmtNumber, stored, store } from "/js/ui.js";

const games = {
  cs2: ["CS2 / CS:GO", 0.022],
  apex: ["Apex Legends", 0.022],
  source: ["TF2,Half-Life і інші на Source", 0.022],
  valorant: ["Valorant", 0.07],
  overwatch: ["Overwatch 2", 0.0066],
  minecraft: ["Minecraft Java (повзунок у %)", null],
};

function degrees(game, sens) {
  if (games[game][1] !== null) return sens * games[game][1];
  const f = 0.6 * (sens / 200) + 0.2;
  return 1.2 * f ** 3;
}

function sensFor(game, perCount) {
  if (games[game][1] !== null) return perCount / games[game][1];
  const s = (Math.cbrt(perCount / 1.2) - 0.2) / 0.6;
  return s * 200;
}

export default function (root) {
  const saved = stored("sens-convert.settings", { from: "cs2", to: "valorant", sens: "1", dpiFrom: "800", dpiTo: "800" });
  const options = (selected) => Object.entries(games).map(([id, [label]]) => `<option value="${id}"${id === selected ? " selected" : ""}>${label}</option>`).join("");
  const $ = render(root, `
    <div class="row">
      <div class="field"><label for="from">з гри</label><select id="from">${options(saved.from)}</select></div>
      <div class="field narrow"><label for="sens">сенса</label><input id="sens" type="text" inputmode="decimal" value="${saved.sens}"></div>
      <div class="field narrow"><label for="dpi-from">DPI</label><input id="dpi-from" type="text" inputmode="numeric" value="${saved.dpiFrom}"></div>
    </div>
    <div class="row">
      <div class="field"><label for="to">в гру</label><select id="to">${options(saved.to)}</select></div>
      <div class="field narrow"><label for="dpi-to">DPI там</label><input id="dpi-to" type="text" inputmode="numeric" value="${saved.dpiTo}"></div>
    </div>
    <p class="big" id="result"></p>
    <dl class="kv"><dt>см на 360°</dt><dd id="cm"></dd><dt>дюймів на 360°</dt><dd id="inch"></dd><dt>eDPI</dt><dd id="edpi"></dd></dl>
    <p id="status" class="status error" role="status"></p>
    <p class="hint">рахує тільки поворот від стегна,зум і прицілювання в кожній грі свої</p>
  `);

  function update() {
    const number = (id) => Number($(id).value.replace(",", "."));
    const sens = number("#sens");
    const dpiFrom = number("#dpi-from");
    const dpiTo = number("#dpi-to");
    const from = $("#from").value;
    const to = $("#to").value;
    store("sens-convert.settings", { from, to, sens: $("#sens").value, dpiFrom: $("#dpi-from").value, dpiTo: $("#dpi-to").value });
    $("#status").textContent = "";
    if (!(sens > 0 && dpiFrom > 0 && dpiTo > 0)) {
      $("#result").textContent = "";
      return;
    }
    const perInch = degrees(from, sens) * dpiFrom;
    const cm = (360 / perInch) * 2.54;
    const target = sensFor(to, perInch / dpiTo);
    $("#cm").textContent = fmtNumber(cm, 2);
    $("#inch").textContent = fmtNumber(cm / 2.54, 2);
    $("#edpi").textContent = games[from][1] !== null ? fmtNumber(sens * dpiFrom, 0) : "-";
    if (to === "minecraft" && (target < 0 || target > 200)) {
      $("#result").textContent = "";
      $("#status").textContent = target < 0 ? "в майнкрафті так повільно не вийде,зменш DPI" : "в майнкрафті так швидко не вийде,збільш DPI";
      return;
    }
    $("#result").textContent = `${games[to][0]}: ${fmtNumber(target, to === "minecraft" ? 0 : 3)}${to === "minecraft" ? "%" : ""}`;
  }

  root.addEventListener("input", update);
  root.addEventListener("change", update);
  update();
}
