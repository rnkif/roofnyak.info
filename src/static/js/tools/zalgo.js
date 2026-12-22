import { render } from "/js/ui.js";

const range = (from, to) => Array.from({ length: to - from + 1 }, (_, i) => String.fromCharCode(from + i));
const marks = {
  up: [...range(0x300, 0x315), ...range(0x33d, 0x344), "\u0346", ...range(0x34a, 0x34c), ...range(0x350, 0x352), "\u0357", "\u035b", ...range(0x363, 0x36f)],
  middle: [...range(0x334, 0x338), "\u031b", "\u0340", "\u0341"],
  down: [...range(0x316, 0x319), ...range(0x31c, 0x333), ...range(0x339, 0x33c), "\u0345", ...range(0x347, 0x349), "\u034d", "\u034e", ...range(0x353, 0x356), "\u0359", "\u035a"],
};

const pick = (list) => list[Math.floor(Math.random() * list.length)];

function zalgo(text, intensity, directions) {
  return [...text]
    .map((char) => {
      if (/\s/.test(char)) return char;
      let result = char;
      for (const direction of directions) {
        const count = Math.ceil(Math.random() * intensity * (direction === "middle" ? 0.3 : 1));
        for (let i = 0; i < count; i++) result += pick(marks[direction]);
      }
      return result;
    })
    .join("");
}

export default function (root) {
  const $ = render(root, `
    <div class="field">
      <label for="input">Текст</label>
      <textarea id="input" rows="4">roofnyak.info</textarea>
    </div>
    <div class="field">
      <label for="intensity">Сила: <span id="intensity-value"></span></label>
      <input id="intensity" type="range" min="1" max="20" value="6">
    </div>
    <fieldset>
      <legend>Куди лізти</legend>
      <div class="options">
        <label class="check"><input type="checkbox" value="up" checked> Вгору</label>
        <label class="check"><input type="checkbox" value="middle" checked> Через літери</label>
        <label class="check"><input type="checkbox" value="down" checked> Вниз</label>
      </div>
    </fieldset>
    <div class="field">
      <label for="output">Результат</label>
      <textarea id="output" rows="6" readonly></textarea>
    </div>
    <div class="actions">
      <button type="button" class="primary" data-copy="output">Скопіювати</button>
      <button type="button" id="again">Згенерувати ще раз</button>
    </div>
  `);

  function update() {
    const directions = [...root.querySelectorAll("fieldset input:checked")].map((box) => box.value);
    $("#intensity-value").textContent = $("#intensity").value;
    $("#output").value = zalgo($("#input").value, Number($("#intensity").value), directions);
  }

  root.addEventListener("input", update);
  root.addEventListener("change", update);
  $("#again").addEventListener("click", update);
  update();
}
