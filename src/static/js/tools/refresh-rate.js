import { render, fmtNumber } from "/js/ui.js";

const measureFor = 2000;

export default function (root) {
  const $ = render(root, `
    <p class="big" id="rate">Вимірюю…</p>
    <p id="interval"></p>
    <div class="actions">
      <button type="button" id="again" disabled>Виміряти ще раз</button>
    </div>
    <p class="note">Браузер малює кадри з частотою того екрана, де відкрите вікно. На ноутбуці від батареї чи в режимі енергозбереження частота буває нижчою.</p>
  `);

  function measure() {
    $("#again").disabled = true;
    $("#rate").textContent = "Вимірюю…";
    $("#interval").textContent = "";
    const frames = [];
    const step = (time) => {
      frames.push(time);
      if (time - frames[0] < measureFor) {
        requestAnimationFrame(step);
        return;
      }
      const gaps = frames.slice(1).map((frame, i) => frame - frames[i]).sort((a, b) => a - b);
      const median = gaps[Math.floor(gaps.length / 2)];
      const average = (frames[frames.length - 1] - frames[0]) / gaps.length;
      $("#rate").textContent = `${fmtNumber(1000 / median, 0)} Гц`;
      $("#interval").textContent = `Кадр кожні ${fmtNumber(median, 2)} мс, в середньому ${fmtNumber(1000 / average, 1)} кадрів за секунду.`;
      $("#again").disabled = false;
    };
    requestAnimationFrame(step);
  }

  $("#again").addEventListener("click", measure);
  measure();
}
