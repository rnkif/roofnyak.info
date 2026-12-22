import { render, say, escapeHtml } from "/js/ui.js";
import { randomBelow } from "/js/lib/random.js";

const quick = ["d4", "d6", "d8", "d10", "d12", "d20", "d100"];

export default function (root) {
  const $ = render(root, `
    <div class="actions">
      ${quick.map((die) => `<button type="button" data-roll="1${die}">${die}</button>`).join("")}
      <button type="button" id="coin">монетка</button>
    </div>
    <div class="row">
      <div class="field">
        <label for="notation">свій кидок</label>
        <input id="notation" type="text" class="mono" value="2d6+1" placeholder="3d6, 1d20+5, 4d8-2" autocomplete="off">
      </div>
      <div class="field narrow"><button type="button" class="primary" id="roll">кинути</button></div>
    </div>
    <p class="big" id="result"></p>
    <p id="status" class="status" role="status"></p>
    <h2>історія</h2>
    <ol id="history" reversed></ol>
  `);

  function remember(text) {
    $("#history").insertAdjacentHTML("afterbegin", `<li>${escapeHtml(text)}</li>`);
    while ($("#history").children.length > 20) $("#history").lastElementChild.remove();
  }

  function roll(notation) {
    const match = notation.replace(/\s+/g, "").toLowerCase().match(/^(\d*)d(\d+)([+-]\d+)?$/);
    say($("#status"), "");
    if (!match) {
      say($("#status"), "формат такий: 2d6,1d20+5,4d8-2", "error");
      return;
    }
    const count = Number(match[1] || 1);
    const sides = Number(match[2]);
    const bonus = Number(match[3] || 0);
    if (count < 1 || count > 100 || sides < 2 || sides > 1000) {
      say($("#status"), "кубиків від 1 до 100,граней від 2 до 1000", "error");
      return;
    }
    const rolls = Array.from({ length: count }, () => 1 + randomBelow(sides));
    const total = rolls.reduce((a, b) => a + b, 0) + bonus;
    $("#result").textContent = total;
    remember(`${notation}: ${rolls.join(" + ")}${bonus ? ` ${bonus > 0 ? "+" : "-"} ${Math.abs(bonus)}` : ""} = ${total}`);
  }

  root.addEventListener("click", (event) => {
    const button = event.target.closest("[data-roll]");
    if (button) roll(button.dataset.roll);
  });
  $("#roll").addEventListener("click", () => roll($("#notation").value));
  $("#coin").addEventListener("click", () => {
    const side = randomBelow(2) ? "орел" : "решка";
    $("#result").textContent = side;
    remember(`монетка: ${side}`);
  });
}
