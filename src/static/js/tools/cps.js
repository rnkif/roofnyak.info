import { render, fmtNumber, stored, store } from "/js/ui.js";

const durations = [5, 10, 30];

export default function (root) {
  const $ = render(root, `
    <fieldset>
      <legend>Тривалість</legend>
      <div class="options">
        ${durations.map((seconds) => `<label class="check"><input type="radio" name="duration" value="${seconds}"> ${seconds} с</label>`).join("")}
      </div>
    </fieldset>
    <div class="pad" id="pad" tabindex="0">Клацай сюди. Відлік почнеться з першого кліку.</div>
    <dl class="kv">
      <dt>Залишилось</dt><dd id="left">-</dd>
      <dt>Кліків</dt><dd id="clicks">0</dd>
      <dt>Кліків за секунду</dt><dd id="rate">-</dd>
      <dt>Рекорд</dt><dd id="best">-</dd>
    </dl>
  `);

  const pad = $("#pad");
  let clicks = 0;
  let startedAt = 0;
  let timer;
  let lockedUntil = 0;

  root.querySelector(`input[value="${stored("cps.duration", 10)}"]`).checked = true;

  const duration = () => Number(root.querySelector("input[name=duration]:checked").value);

  function showBest() {
    const best = stored(`cps.best.${duration()}`, null);
    $("#best").textContent = best ? `${fmtNumber(best)} за ${duration()} с` : "-";
  }

  function finish() {
    clearInterval(timer);
    timer = null;
    const rate = clicks / duration();
    $("#left").textContent = "0 с";
    $("#rate").textContent = fmtNumber(rate);
    if (rate > stored(`cps.best.${duration()}`, 0)) store(`cps.best.${duration()}`, rate);
    showBest();
    pad.textContent = `Кліків за секунду: ${fmtNumber(rate)}. Клацни, щоб спробувати ще.`;
    lockedUntil = performance.now() + 1000;
  }

  function tick() {
    const elapsed = (performance.now() - startedAt) / 1000;
    if (elapsed >= duration()) {
      finish();
      return;
    }
    $("#left").textContent = `${fmtNumber(duration() - elapsed, 1)} с`;
    $("#rate").textContent = elapsed > 0.3 ? fmtNumber(clicks / elapsed) : "-";
  }

  function hit(event) {
    event.preventDefault();
    if (performance.now() < lockedUntil) return;
    if (!timer) {
      clicks = 0;
      startedAt = performance.now();
      timer = setInterval(tick, 50);
      pad.textContent = "Клацай";
    }
    clicks++;
    $("#clicks").textContent = clicks;
  }

  pad.addEventListener("pointerdown", hit);
  pad.addEventListener("keydown", (event) => {
    if (event.key === " " || event.key === "Enter") {
      if (!event.repeat) hit(event);
      else event.preventDefault();
    }
  });
  pad.addEventListener("contextmenu", (event) => event.preventDefault());

  root.addEventListener("change", () => {
    store("cps.duration", duration());
    clearInterval(timer);
    timer = null;
    clicks = 0;
    $("#clicks").textContent = "0";
    $("#left").textContent = "-";
    $("#rate").textContent = "-";
    pad.textContent = "Клацай сюди. Відлік почнеться з першого кліку.";
    showBest();
  });

  showBest();
}
