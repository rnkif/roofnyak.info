import { render, say, fmtNumber, stored, store } from "/js/ui.js";
import { parseSI, formatSI } from "/js/lib/si.js";
import { nearest } from "/js/lib/eseries.js";

const field = (id, label, placeholder) => `
  <div class="field">
    <label for="${id}">${label}</label>
    <input id="${id}" type="text" inputmode="decimal" placeholder="${placeholder}" autocomplete="off">
  </div>`;

const list = (rows) => rows.map(([name, value]) => `<dt>${name}</dt><dd>${value}</dd>`).join("");

export default function (root) {
  const saved = stored("timer555.mode", "astable");
  const $ = render(root, `
    <fieldset>
      <legend>Режим</legend>
      <div class="options">
        <label class="check"><input type="radio" name="mode" value="astable"${saved === "astable" ? " checked" : ""}> Астабільний (генератор)</label>
        <label class="check"><input type="radio" name="mode" value="monostable"${saved === "monostable" ? " checked" : ""}> Моностабільний (одновібратор)</label>
      </div>
    </fieldset>

    <section id="astable">
      <div class="row">
        ${field("r1", "R1, Ом", "1k")}
        ${field("r2", "R2, Ом", "10k")}
        ${field("c", "C, Ф", "10u")}
      </div>
      <dl class="kv" id="astable-result"></dl>
      <p class="note">f = 1,44 / ((R1 + 2·R2) · C), t<sub>в</sub> = 0,693 · (R1 + R2) · C, t<sub>н</sub> = 0,693 · R2 · C</p>

      <h2>Підібрати R1 і R2</h2>
      <div class="row">
        ${field("target-f", "Частота, Гц", "1k")}
        ${field("target-duty", "Коефіцієнт заповнення, %", "60")}
        ${field("target-c", "C, Ф", "10n")}
      </div>
      <p id="status" class="status" role="status"></p>
      <dl class="kv" id="pick-result"></dl>
    </section>

    <section id="monostable">
      <div class="row">
        ${field("mr", "R, Ом", "100k")}
        ${field("mc", "C, Ф", "10u")}
      </div>
      <dl class="kv" id="monostable-result"></dl>
      <p class="note">t = 1,1 · R · C</p>
    </section>
  `);

  const read = (id) => parseSI($(`#${id}`).value);

  function astable() {
    const [r1, r2, c] = ["r1", "r2", "c"].map(read);
    $("#astable-result").innerHTML = "";
    if (!(r1 >= 0 && r2 > 0 && c > 0)) return;
    const high = 0.693 * (r1 + r2) * c;
    const low = 0.693 * r2 * c;
    $("#astable-result").innerHTML = list([
      ["Частота", formatSI(1.44 / ((r1 + 2 * r2) * c), "Гц")],
      ["Період", formatSI(high + low, "с")],
      ["Високий рівень", formatSI(high, "с")],
      ["Низький рівень", formatSI(low, "с")],
      ["Коефіцієнт заповнення", `${fmtNumber((high / (high + low)) * 100, 1)}%`],
      ["Шпаруватість", fmtNumber((high + low) / high, 3)],
    ]);
  }

  function pick() {
    const [f, duty, c] = ["target-f", "target-duty", "target-c"].map(read);
    $("#pick-result").innerHTML = "";
    if (!(f > 0 && duty > 0 && c > 0)) {
      say($("#status"), "");
      return;
    }
    if (duty <= 50 || duty >= 100) {
      say($("#status"), "У звичайній схемі коефіцієнт заповнення буває тільки більше 50% і менше 100%.", "error");
      return;
    }
    say($("#status"), "");
    const period = 1 / f;
    const r2 = ((1 - duty / 100) * period) / (0.693 * c);
    const r1 = ((duty / 100) * period) / (0.693 * c) - r2;
    const [s1, s2] = [r1, r2].map((r) => nearest(r, "E24").closest);
    $("#pick-result").innerHTML = list([
      ["R1", `${formatSI(r1, "Ом")}, з ряду E24 ${formatSI(s1, "Ом")}`],
      ["R2", `${formatSI(r2, "Ом")}, з ряду E24 ${formatSI(s2, "Ом")}`],
      ["Частота з E24", formatSI(1.44 / ((s1 + 2 * s2) * c), "Гц")],
      ["Заповнення з E24", `${fmtNumber(((s1 + s2) / (s1 + 2 * s2)) * 100, 1)}%`],
    ]);
  }

  function monostable() {
    const [r, c] = ["mr", "mc"].map(read);
    $("#monostable-result").innerHTML = r > 0 && c > 0 ? list([["Тривалість імпульсу", formatSI(1.1 * r * c, "с")]]) : "";
  }

  function update() {
    const mode = root.querySelector("input[name=mode]:checked").value;
    store("timer555.mode", mode);
    $("#astable").hidden = mode !== "astable";
    $("#monostable").hidden = mode !== "monostable";
    astable();
    pick();
    monostable();
  }

  root.addEventListener("input", update);
  update();
}
