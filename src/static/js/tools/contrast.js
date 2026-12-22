import { render, fmtNumber } from "/js/ui.js";
import { parseColor, toHex, contrastRatio } from "/js/lib/color.js";

const checks = [
  ["AA, звичайний текст", 4.5],
  ["AA, великий текст", 3],
  ["AAA, звичайний текст", 7],
  ["AAA, великий текст", 4.5],
];

export default function (root) {
  const $ = render(root, `
    <div class="row">
      <div class="field">
        <label for="text">колір тексту</label>
        <input id="text" type="text" class="mono" value="#1d1d1f" autocomplete="off">
      </div>
      <div class="field narrow">
        <label for="text-picker">вибрати</label>
        <input id="text-picker" type="color" value="#1d1d1f">
      </div>
      <div class="field">
        <label for="background">колір фону</label>
        <input id="background" type="text" class="mono" value="#ffffff" autocomplete="off">
      </div>
      <div class="field narrow">
        <label for="background-picker">вибрати</label>
        <input id="background-picker" type="color" value="#ffffff">
      </div>
    </div>
    <p class="big" id="ratio"></p>
    <div id="sample" class="contrast-sample">
      <p>звичайний текст,який читають абзацами</p>
      <p class="large">великий текст</p>
    </div>
    <table class="data"><tbody id="out"></tbody></table>
  `);

  function update() {
    const text = parseColor($("#text").value);
    const background = parseColor($("#background").value);
    if (!text || !background) {
      $("#ratio").textContent = "такого кольору браузер не знає";
      $("#out").innerHTML = "";
      return;
    }
    const ratio = contrastRatio(text, background);
    $("#text-picker").value = toHex(text);
    $("#background-picker").value = toHex(background);
    $("#sample").style.color = toHex(text);
    $("#sample").style.background = toHex(background);
    $("#ratio").textContent = `${fmtNumber(ratio, 2)} : 1`;
    $("#out").innerHTML = checks.map(([label, need]) => `<tr><th>${label}</th><td>${ratio >= need ? "читається" : "не дотягує"}</td><td class="num">від ${fmtNumber(need, 1)}</td></tr>`).join("");
  }

  for (const id of ["text", "background"]) {
    $(`#${id}`).addEventListener("input", update);
    $(`#${id}-picker`).addEventListener("input", () => {
      $(`#${id}`).value = $(`#${id}-picker`).value;
      update();
    });
  }
  update();
}
