import { render, escapeHtml } from "/js/ui.js";

const letters = (upper, lower, digits, holes = {}) => (char) => {
  if (holes[char]) return holes[char];
  const code = char.charCodeAt(0);
  if (upper && char >= "A" && char <= "Z") return String.fromCodePoint(upper + code - 65);
  if (lower && char >= "a" && char <= "z") return String.fromCodePoint(lower + code - 97);
  if (digits && char >= "0" && char <= "9") return String.fromCodePoint(digits + code - 48);
  return char;
};

const fromMap = (map) => (char) => map[char] ?? char;
const combine = (mark) => (char) => (/\s/.test(char) ? char : char + mark);

const smallCaps = Object.fromEntries([..."abcdefghijklmnopqrstuvwxyz"].map((char, i) => [char, "ᴀʙᴄᴅᴇꜰɢʜɪᴊᴋʟᴍɴᴏᴘǫʀꜱᴛᴜᴠᴡxʏᴢ"[i]]));
const circledDigits = Object.fromEntries([..."0123456789"].map((char, i) => [char, i ? String.fromCodePoint(0x245f + i) : "⓪"]));
const circled = letters(0x24b6, 0x24d0);

const styles = [
  ["Жирний", letters(0x1d400, 0x1d41a, 0x1d7ce)],
  ["Курсив", letters(0x1d434, 0x1d44e, 0, { h: "ℎ" })],
  ["Жирний курсив", letters(0x1d468, 0x1d482)],
  ["Рукописний", letters(0x1d49c, 0x1d4b6, 0, { B: "ℬ", E: "ℰ", F: "ℱ", H: "ℋ", I: "ℐ", L: "ℒ", M: "ℳ", R: "ℛ", e: "ℯ", g: "ℊ", o: "ℴ" })],
  ["Рукописний жирний", letters(0x1d4d0, 0x1d4ea)],
  ["Готичний", letters(0x1d504, 0x1d51e, 0, { C: "ℭ", H: "ℌ", I: "ℑ", R: "ℜ", Z: "ℨ" })],
  ["Готичний жирний", letters(0x1d56c, 0x1d586)],
  ["Подвійний", letters(0x1d538, 0x1d552, 0x1d7d8, { C: "ℂ", H: "ℍ", N: "ℕ", P: "ℙ", Q: "ℚ", R: "ℝ", Z: "ℤ" })],
  ["Без засічок", letters(0x1d5a0, 0x1d5ba, 0x1d7e2)],
  ["Без засічок жирний", letters(0x1d5d4, 0x1d5ee, 0x1d7ec)],
  ["Без засічок курсив", letters(0x1d608, 0x1d622)],
  ["Без засічок жирний курсив", letters(0x1d63c, 0x1d656)],
  ["Моноширинний", letters(0x1d670, 0x1d68a, 0x1d7f6)],
  ["У колах", (char) => circledDigits[char] ?? circled(char)],
  ["У квадратах", letters(0x1f130, 0x1f130)],
  ["Широкий", (char) => (char === " " ? "　" : char >= "!" && char <= "~" ? String.fromCodePoint(0xff01 + char.charCodeAt(0) - 33) : char)],
  ["Малі великі", fromMap(smallCaps)],
  ["Закреслений", combine("\u0336")],
  ["Підкреслений", combine("\u0332")],
];

export default function (root) {
  const $ = render(root, `
    <div class="field">
      <label for="input">Текст</label>
      <input id="input" type="text" value="roofnyak" autocomplete="off">
      <p class="hint">У Unicode такі стилі є тільки для латиниці й цифр, кирилиця залишиться звичайною. Закреслений і підкреслений працюють з будь-якими літерами.</p>
    </div>
    ${styles
      .map(
        ([name], i) => `
      <div class="row">
        <div class="field">
          <label for="style-${i}">${escapeHtml(name)}</label>
          <input id="style-${i}" type="text" readonly>
        </div>
        <div class="field narrow">
          <button type="button" data-copy="style-${i}">Скопіювати</button>
        </div>
      </div>`,
      )
      .join("")}
  `);

  function update() {
    const chars = [...$("#input").value];
    styles.forEach(([, convert], i) => {
      $(`#style-${i}`).value = chars.map(convert).join("");
    });
  }

  $("#input").addEventListener("input", update);
  update();
}
