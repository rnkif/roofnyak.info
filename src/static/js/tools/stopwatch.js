import { render } from "/js/ui.js";
import { formatClock } from "/js/lib/clock.js";

export default function (root) {
  const $ = render(root, `
    <p class="big mono" id="display">00:00,00</p>
    <div class="actions">
      <button type="button" class="primary" id="start">Старт</button>
      <button type="button" id="lap" disabled>Коло</button>
      <button type="button" id="reset" disabled>Скинути</button>
    </div>
    <div class="table-scroll" id="laps"></div>
  `);

  let elapsed = 0;
  let startedAt = null;
  let frame = null;
  let laps = [];

  const now = () => (startedAt === null ? elapsed : elapsed + performance.now() - startedAt);

  function draw() {
    $("#display").textContent = formatClock(now(), true);
    if (startedAt !== null) frame = requestAnimationFrame(draw);
  }

  function drawLaps() {
    $("#laps").innerHTML = laps.length
      ? `<table class="data">
          <thead><tr><th>Коло</th><th class="num">Час кола</th><th class="num">Загалом</th></tr></thead>
          <tbody>${laps
            .map((total, i) => `<tr><td>${i + 1}</td><td class="num mono">${formatClock(total - (laps[i - 1] ?? 0), true)}</td><td class="num mono">${formatClock(total, true)}</td></tr>`)
            .reverse()
            .join("")}</tbody>
        </table>`
      : "";
  }

  $("#start").addEventListener("click", () => {
    if (startedAt === null) {
      startedAt = performance.now();
      $("#start").textContent = "Пауза";
      $("#lap").disabled = false;
      $("#reset").disabled = false;
      draw();
    } else {
      elapsed = now();
      startedAt = null;
      cancelAnimationFrame(frame);
      $("#start").textContent = "Продовжити";
      $("#lap").disabled = true;
      draw();
    }
  });

  $("#lap").addEventListener("click", () => {
    laps.push(now());
    drawLaps();
  });

  $("#reset").addEventListener("click", () => {
    cancelAnimationFrame(frame);
    elapsed = 0;
    startedAt = null;
    laps = [];
    $("#start").textContent = "Старт";
    $("#lap").disabled = true;
    $("#reset").disabled = true;
    drawLaps();
    draw();
  });
}
