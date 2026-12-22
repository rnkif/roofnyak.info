import { render, fmtNumber, stored, store } from "/js/ui.js";
import { parseSI } from "/js/lib/si.js";
import { plural } from "/js/lib/plural.js";

export default function (root) {
  const $ = render(root, `
    <div class="row">
      <div class="field">
        <label for="power">Потужність приладу, Вт</label>
        <input id="power" type="text" inputmode="decimal" placeholder="100" autocomplete="off">
      </div>
      <div class="field">
        <label for="hours">Годин роботи на день</label>
        <input id="hours" type="text" inputmode="decimal" value="24" autocomplete="off">
      </div>
      <div class="field">
        <label for="tariff">Тариф, грн за кВт·год</label>
        <input id="tariff" type="text" inputmode="decimal" autocomplete="off">
      </div>
      <div class="field">
        <label for="days">Свій період, днів</label>
        <input id="days" type="text" inputmode="numeric" placeholder="14" autocomplete="off">
      </div>
    </div>
    <p class="big" id="headline"></p>
    <div class="table-scroll" id="result"></div>
  `);

  function update() {
    const power = parseSI($("#power").value);
    const hours = parseSI($("#hours").value);
    const tariff = parseSI($("#tariff").value);
    const days = parseSI($("#days").value);
    store("energy.tariff", $("#tariff").value);
    $("#result").innerHTML = "";
    $("#headline").textContent = "";
    if (!(power > 0 && hours > 0 && hours <= 24)) return;
    const perDay = (power * hours) / 1000;
    $("#headline").textContent = tariff >= 0 ? `${fmtNumber(perDay * 30 * tariff, 2)} грн на місяць` : `${fmtNumber(perDay * 30, 2)} кВт·год на місяць`;
    const periods = [
      ["За день", 1],
      ["За місяць, 30 днів", 30],
      ["За рік", 365],
    ];
    if (days > 0) periods.push([`За ${fmtNumber(days, 1)} ${plural(days, "день", "дні", "днів")}`, days]);
    const cost = (kwh) => (tariff >= 0 ? `${fmtNumber(kwh * tariff, 2)} грн` : "-");
    $("#result").innerHTML = `
      <table class="data">
        <thead><tr><th>Період</th><th class="num">кВт·год</th><th class="num">Вартість</th></tr></thead>
        <tbody>
          ${periods.map(([name, n]) => `<tr><td>${name}</td><td class="num">${fmtNumber(perDay * n, 2)}</td><td class="num">${cost(perDay * n)}</td></tr>`).join("")}
        </tbody>
      </table>`;
  }

  $("#tariff").value = stored("energy.tariff", "4,32");
  root.addEventListener("input", update);
  update();
}
