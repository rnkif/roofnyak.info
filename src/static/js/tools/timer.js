import { render, say, stored, store } from "/js/ui.js";
import { formatClock, beep } from "/js/lib/clock.js";

const presets = [1, 3, 5, 10, 15, 30, 60];

export default function (root) {
  const saved = stored("timer.duration", { h: 0, m: 5, s: 0 });
  const $ = render(root, `
    <div class="row">
      <div class="field narrow">
        <label for="h">Години</label>
        <input id="h" type="number" min="0" max="99" value="${saved.h}">
      </div>
      <div class="field narrow">
        <label for="m">Хвилини</label>
        <input id="m" type="number" min="0" max="59" value="${saved.m}">
      </div>
      <div class="field narrow">
        <label for="s">Секунди</label>
        <input id="s" type="number" min="0" max="59" value="${saved.s}">
      </div>
    </div>
    <div class="actions" id="presets">
      ${presets.map((minutes) => `<button type="button" data-minutes="${minutes}">${minutes < 60 ? `${minutes} хв` : "1 год"}</button>`).join("")}
    </div>
    <p class="big mono" id="display" aria-live="off"></p>
    <p id="status" class="status" role="status"></p>
    <div class="actions">
      <button type="button" class="primary" id="start">Старт</button>
      <button type="button" id="reset">Скинути</button>
    </div>
  `);

  const pageTitle = document.title;
  const status = $("#status");
  let remaining = 0;
  let endAt = null;
  let ticker = null;
  let audio = null;

  function duration() {
    const value = (id) => Math.max(0, Number($(`#${id}`).value) || 0);
    return ((value("h") * 60 + value("m")) * 60 + value("s")) * 1000;
  }

  function draw() {
    const left = endAt ? endAt - Date.now() : remaining || duration();
    const text = formatClock(Math.ceil(left / 1000) * 1000);
    $("#display").textContent = text;
    if (endAt) document.title = `${text} · ${pageTitle}`;
  }

  function stopTicker() {
    clearInterval(ticker);
    ticker = null;
    endAt = null;
    $("#start").textContent = "Старт";
  }

  function tick() {
    if (Date.now() >= endAt) {
      stopTicker();
      remaining = 0;
      $("#display").textContent = formatClock(0);
      document.title = `Час вийшов · ${pageTitle}`;
      say(status, "Час вийшов.", "ok");
      beep(audio, 6);
      return;
    }
    draw();
  }

  function start() {
    if (!remaining) remaining = duration();
    if (!remaining) return;
    store("timer.duration", { h: Number($("#h").value) || 0, m: Number($("#m").value) || 0, s: Number($("#s").value) || 0 });
    audio ??= new AudioContext();
    audio.resume();
    say(status, "");
    endAt = Date.now() + remaining;
    ticker = setInterval(tick, 200);
    $("#start").textContent = "Пауза";
    draw();
  }

  $("#start").addEventListener("click", () => {
    if (endAt) {
      remaining = endAt - Date.now();
      stopTicker();
      draw();
      document.title = `Пауза · ${pageTitle}`;
    } else {
      start();
    }
  });

  $("#reset").addEventListener("click", () => {
    stopTicker();
    remaining = 0;
    document.title = pageTitle;
    say(status, "");
    draw();
  });

  $("#presets").addEventListener("click", (event) => {
    const button = event.target.closest("[data-minutes]");
    if (!button) return;
    const minutes = Number(button.dataset.minutes);
    stopTicker();
    $("#h").value = Math.floor(minutes / 60);
    $("#m").value = minutes % 60;
    $("#s").value = 0;
    remaining = 0;
    start();
  });

  root.addEventListener("input", (event) => {
    if (!event.target.matches("#h, #m, #s") || endAt) return;
    remaining = 0;
    say(status, "");
    draw();
  });

  draw();
}
