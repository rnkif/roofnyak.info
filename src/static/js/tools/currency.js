import { render, say, fmtNumber, stored, store, escapeHtml } from "/js/ui.js";

const popular = ["USD", "EUR", "PLN", "GBP", "CHF", "CZK", "CAD", "JPY", "CNY", "TRY"];

export default function (root) {
  const pair = stored("currency.pair", { from: "USD", to: "UAH" });
  const $ = render(root, `
    <div class="row">
      <div class="field"><label for="amount">сума</label><input id="amount" type="text" inputmode="decimal" value="100" autocomplete="off"></div>
      <div class="field narrow"><label for="from">з</label><select id="from"></select></div>
      <div class="field narrow"><label for="to">в</label><select id="to"></select></div>
      <div class="field narrow"><label for="date">на дату</label><input id="date" type="date"></div>
    </div>
    <p class="big" id="result"></p>
    <p id="status" class="status" role="status"></p>
    <div class="table-scroll"><table class="data"><thead><tr><th>валюта</th><th class="num">гривень за 1</th></tr></thead><tbody id="table"></tbody></table></div>
  `);

  let rates = new Map();

  function options(select, selected) {
    const codes = [...rates.keys()].sort((a, b) => (popular.indexOf(a) + 1 || 99) - (popular.indexOf(b) + 1 || 99) || a.localeCompare(b));
    select.innerHTML = codes.map((code) => `<option value="${code}"${code === selected ? " selected" : ""}>${code} - ${escapeHtml(rates.get(code).name)}</option>`).join("");
  }

  function convert() {
    const amount = Number($("#amount").value.replace(/\s/g, "").replace(",", "."));
    const from = rates.get($("#from").value);
    const to = rates.get($("#to").value);
    if (!from || !to || !Number.isFinite(amount)) {
      $("#result").textContent = "";
      return;
    }
    store("currency.pair", { from: $("#from").value, to: $("#to").value });
    $("#result").textContent = `${fmtNumber(amount, 2)} ${$("#from").value} = ${fmtNumber((amount * from.rate) / to.rate, 2)} ${$("#to").value}`;
  }

  async function load() {
    say($("#status"), "тягну курс…");
    const date = $("#date").value.replaceAll("-", "");
    let list;
    try {
      const response = await fetch(`https://bank.gov.ua/NBUStatService/v1/statdirectory/exchange?json${date ? `&date=${date}` : ""}`);
      list = await response.json();
    } catch {
      say($("#status"), "нема звязку з нацбанком,перевір інет", "error");
      return;
    }
    if (!list.length) {
      say($("#status"), "на цю дату курсу нема,вибери іншу", "error");
      return;
    }
    rates = new Map([["UAH", { name: "гривня", rate: 1 }], ...list.map((item) => [item.cc, { name: item.txt, rate: item.rate }])]);
    options($("#from"), $("#from").value || pair.from);
    options($("#to"), $("#to").value || pair.to);
    $("#table").innerHTML = [...rates].filter(([code]) => code !== "UAH").sort(([a], [b]) => (popular.indexOf(a) + 1 || 99) - (popular.indexOf(b) + 1 || 99)).map(([code, { name, rate }]) => `<tr><td>${code} - ${escapeHtml(name)}</td><td class="num">${fmtNumber(rate, 4)}</td></tr>`).join("");
    say($("#status"), `курс НБУ на ${list[0].exchangedate}`);
    convert();
  }

  $("#date").addEventListener("change", load);
  root.addEventListener("input", (event) => {
    if (event.target.id !== "date") convert();
  });
  load();
}
