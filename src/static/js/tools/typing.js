import { render, escapeHtml, fmtNumber, stored, store } from "/js/ui.js";

const words = {
  uk: "і в на що як так але це був вона він вони ми ти я мене тебе його її їх бути мати знати могти хотіти казати робити йти бачити дати взяти жити думати сказати день рік час раз люди життя рука око слово справа місто країна земля вода хата вікно двері стіл книга школа робота дорога ніч ранок вечір сонце небо зима літо весна осінь новий старий великий малий добрий гарний перший останній інший кожен весь сам дуже тепер тоді тут там завжди ніколи вже ще теж тільки навіть може треба можна чому коли де куди звідки скільки"
    .split(" "),
  en: "the be to of and a in that have it for not on with he as you do at this but his by from they we say her she or an will my one all would there their what so up out if about who get which go me when make can like time no just him know take people into year your good some could them see other than then now look only come its over think also back after use two how our work first well way even new want because any these give day most us"
    .split(" "),
};

export default function (root) {
  const best = stored("typing.best", {});
  const $ = render(root, `
    <div class="row">
      <div class="field narrow"><label for="language">мова</label><select id="language"><option value="uk">українська</option><option value="en">english</option></select></div>
      <div class="field narrow"><label for="length">слів</label><select id="length"><option>15</option><option selected>30</option><option>60</option></select></div>
    </div>
    <div class="typing-text" id="text" aria-hidden="true"></div>
    <div class="field"><label for="input">друкуй тут</label><input id="input" type="text" autocomplete="off" autocorrect="off" autocapitalize="off" spellcheck="false"></div>
    <dl class="kv"><dt>знаків за хвилину</dt><dd id="cpm">-</dd><dt>слів за хвилину</dt><dd id="wpm">-</dd><dt>точність</dt><dd id="accuracy">-</dd><dt>рекорд</dt><dd id="best">-</dd></dl>
    <div class="actions"><button type="button" class="primary" id="restart">заново</button></div>
  `);

  let target = "";
  let started = 0;
  let typed = 0;
  let mistakes = 0;

  function showBest() {
    const record = best[$("#language").value];
    $("#best").textContent = record ? `${record} слів/хв` : "-";
  }

  function paint() {
    const value = $("#input").value;
    $("#text").innerHTML = [...target].map((char, i) => {
      const cls = i < value.length ? (value[i] === char ? "done" : "wrong") : i === value.length ? "cursor" : "";
      return cls ? `<span class="${cls}">${escapeHtml(char)}</span>` : escapeHtml(char);
    }).join("");
  }

  function restart() {
    const pool = words[$("#language").value];
    const random = crypto.getRandomValues(new Uint32Array(Number($("#length").value)));
    target = [...random].map((n) => pool[n % pool.length]).join(" ");
    started = 0;
    typed = 0;
    mistakes = 0;
    $("#input").value = "";
    $("#input").disabled = false;
    for (const id of ["#cpm", "#wpm", "#accuracy"]) $(id).textContent = "-";
    showBest();
    paint();
    $("#input").focus();
  }

  $("#input").addEventListener("input", (event) => {
    const value = $("#input").value;
    if (!started) started = performance.now();
    if (event.inputType?.startsWith("insert")) {
      typed++;
      if (value.at(-1) !== target[value.length - 1]) mistakes++;
    }
    paint();
    const minutes = (performance.now() - started) / 60000;
    const correct = [...value].filter((char, i) => char === target[i]).length;
    if (minutes > 0.02) {
      $("#cpm").textContent = fmtNumber(correct / minutes, 0);
      $("#wpm").textContent = fmtNumber(correct / 5 / minutes, 0);
    }
    $("#accuracy").textContent = typed ? `${fmtNumber(((typed - mistakes) / typed) * 100, 0)}%` : "-";
    if (value.length >= target.length) {
      $("#input").disabled = true;
      const wpm = Math.round(correct / 5 / minutes);
      const language = $("#language").value;
      if (wpm > (best[language] ?? 0)) {
        best[language] = wpm;
        store("typing.best", best);
      }
      showBest();
    }
  });

  $("#restart").addEventListener("click", restart);
  $("#language").addEventListener("change", restart);
  $("#length").addEventListener("change", restart);
  restart();
}
