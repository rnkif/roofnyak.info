import { render, fmtNumber, stored, store } from "/js/ui.js";
import { formatClock, beep } from "/js/lib/clock.js";

const phases = {
  work: "Робота",
  short: "Перерва",
  long: "Довга перерва",
};

export default function (root) {
  const saved = stored("pomodoro.settings", { work: 25, short: 5, long: 15, every: 4, auto: true });
  const $ = render(root, `
    <p class="label" id="phase"></p>
    <p class="big mono" id="display"></p>
    <div class="actions">
      <button type="button" class="primary" id="start">Старт</button>
      <button type="button" id="skip">Пропустити</button>
      <button type="button" id="reset">Скинути</button>
    </div>
    <p id="done" class="status" role="status"></p>
    <h2>Налаштування</h2>
    <div class="row">
      <div class="field narrow">
        <label for="work">Робота, хв</label>
        <input id="work" type="number" min="1" max="180" value="${saved.work}">
      </div>
      <div class="field narrow">
        <label for="short">Перерва, хв</label>
        <input id="short" type="number" min="1" max="60" value="${saved.short}">
      </div>
      <div class="field narrow">
        <label for="long">Довга перерва, хв</label>
        <input id="long" type="number" min="1" max="120" value="${saved.long}">
      </div>
      <div class="field narrow">
        <label for="every">Довга після</label>
        <input id="every" type="number" min="2" max="12" value="${saved.every}">
      </div>
    </div>
    <div class="options">
      <label class="check"><input type="checkbox" id="auto"${saved.auto ? " checked" : ""}> Одразу починати наступний етап</label>
    </div>
  `);

  const pageTitle = document.title;
  let phase = "work";
  let round = 1;
  let finished = 0;
  let remaining = null;
  let endAt = null;
  let ticker = null;
  let audio = null;

  function settings() {
    const value = (id, fallback) => Math.max(1, Number($(`#${id}`).value) || fallback);
    return { work: value("work", 25), short: value("short", 5), long: value("long", 15), every: value("every", 4), auto: $("#auto").checked };
  }

  const phaseLength = () => settings()[phase] * 60000;

  function draw() {
    const left = endAt ? endAt - Date.now() : remaining ?? phaseLength();
    const text = formatClock(Math.ceil(left / 1000) * 1000);
    $("#display").textContent = text;
    $("#phase").textContent = phase === "work" ? `${phases.work} · помідор ${round} з ${settings().every}` : phases[phase];
    $("#done").textContent = finished ? `Готово помідорів: ${fmtNumber(finished, 0)}.` : "";
    document.title = endAt ? `${text} ${phases[phase].toLowerCase()} · ${pageTitle}` : pageTitle;
  }

  function pause() {
    clearInterval(ticker);
    ticker = null;
    endAt = null;
    $("#start").textContent = remaining === null ? "Старт" : "Продовжити";
  }

  function start() {
    audio ??= new AudioContext();
    audio.resume();
    endAt = Date.now() + (remaining ?? phaseLength());
    ticker = setInterval(tick, 250);
    $("#start").textContent = "Пауза";
    draw();
  }

  function next(autoStart) {
    const { every } = settings();
    if (phase === "work") {
      finished++;
      phase = round >= every ? "long" : "short";
    } else {
      round = phase === "long" ? 1 : round + 1;
      phase = "work";
    }
    remaining = null;
    pause();
    if (autoStart) start();
    else draw();
  }

  function tick() {
    if (Date.now() < endAt) return draw();
    beep(audio, phase === "work" ? 3 : 2);
    next(settings().auto);
  }

  $("#start").addEventListener("click", () => {
    if (endAt) {
      remaining = endAt - Date.now();
      pause();
      draw();
    } else {
      start();
    }
  });

  $("#skip").addEventListener("click", () => next(Boolean(endAt)));

  $("#reset").addEventListener("click", () => {
    phase = "work";
    round = 1;
    finished = 0;
    remaining = null;
    pause();
    draw();
  });

  root.addEventListener("input", () => {
    store("pomodoro.settings", settings());
    if (!endAt && remaining === null) draw();
  });
  root.addEventListener("change", () => store("pomodoro.settings", settings()));

  draw();
}
