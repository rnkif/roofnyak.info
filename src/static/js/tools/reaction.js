import { render, fmtNumber, stored, store } from "/js/ui.js";

const rounds = 5;

export default function (root) {
  const $ = render(root, `
    <div class="pad" id="pad" tabindex="0">Натисни, щоб почати</div>
    <dl class="kv">
      <dt>Спроби</dt><dd id="attempts">-</dd>
      <dt>Середнє</dt><dd id="average">-</dd>
      <dt>Найкраще середнє</dt><dd id="best">-</dd>
    </dl>
    <p class="note">Натискати можна мишкою, пальцем або пробілом. Час реакції більшості людей від 200 до 300 мс.</p>
  `);

  const pad = $("#pad");
  let state = "idle";
  let timer;
  let shownAt = 0;
  let results = [];

  function setPad(text, kind = "") {
    pad.textContent = text;
    pad.classList.toggle("go", kind === "go");
    pad.classList.toggle("early", kind === "early");
  }

  function showBest() {
    const best = stored("reaction.best", null);
    $("#best").textContent = best ? `${fmtNumber(best, 0)} мс` : "-";
  }

  function wait() {
    state = "waiting";
    setPad("Чекай, поки поле стане зеленим");
    timer = setTimeout(() => {
      state = "go";
      setPad("Тисни", "go");
      requestAnimationFrame(() => (shownAt = performance.now()));
    }, 1500 + Math.random() * 2500);
  }

  function press(event) {
    event.preventDefault();
    const now = event.timeStamp || performance.now();
    if (state === "waiting") {
      clearTimeout(timer);
      state = "early";
      setPad("Зарано. Натисни, щоб спробувати ще раз.", "early");
      return;
    }
    if (state === "go") {
      const time = Math.max(0, now - shownAt);
      results.push(time);
      $("#attempts").textContent = results.map((result) => fmtNumber(result, 0)).join(", ") + " мс";
      if (results.length < rounds) {
        state = "result";
        setPad(`${fmtNumber(time, 0)} мс. Натисни для наступної спроби (${results.length} з ${rounds}).`);
        return;
      }
      const average = results.reduce((sum, result) => sum + result, 0) / results.length;
      $("#average").textContent = `${fmtNumber(average, 0)} мс`;
      if (average < stored("reaction.best", Infinity)) store("reaction.best", average);
      showBest();
      state = "done";
      setPad(`Середнє: ${fmtNumber(average, 0)} мс. Натисни, щоб пройти ще раз.`);
      return;
    }
    if (state === "done" || state === "idle") {
      results = [];
      $("#attempts").textContent = "-";
      $("#average").textContent = "-";
    }
    wait();
  }

  pad.addEventListener("pointerdown", press);
  pad.addEventListener("keydown", (event) => {
    if (event.key === " " && !event.repeat) press(event);
  });
  pad.addEventListener("contextmenu", (event) => event.preventDefault());
  showBest();
}
