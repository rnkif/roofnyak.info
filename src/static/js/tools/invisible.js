import { render, copyText, escapeHtml, fmtNumber } from "/js/ui.js";

const blanks = [
  [0x3164, "Hangul Filler"],
  [0x2800, "Braille Pattern Blank"],
  [0x115f, "Hangul Choseong Filler"],
  [0xffa0, "Halfwidth Hangul Filler"],
  [0x200b, "Zero Width Space"],
  [0x200c, "Zero Width Non-Joiner"],
  [0x200d, "Zero Width Joiner"],
  [0x2060, "Word Joiner"],
  [0x00a0, "No-Break Space"],
  [0x2003, "Em Space"],
  [0x3000, "Ideographic Space"],
];

const hidden = new Map([
  [0x00ad, "Soft Hyphen"],
  [0x034f, "Combining Grapheme Joiner"],
  [0x061c, "Arabic Letter Mark"],
  [0x115f, "Hangul Choseong Filler"],
  [0x1160, "Hangul Jungseong Filler"],
  [0x180e, "Mongolian Vowel Separator"],
  [0x200b, "Zero Width Space"],
  [0x200c, "Zero Width Non-Joiner"],
  [0x200d, "Zero Width Joiner"],
  [0x200e, "Left-to-Right Mark"],
  [0x200f, "Right-to-Left Mark"],
  [0x202a, "Left-to-Right Embedding"],
  [0x202b, "Right-to-Left Embedding"],
  [0x202c, "Pop Directional Formatting"],
  [0x202d, "Left-to-Right Override"],
  [0x202e, "Right-to-Left Override"],
  [0x2060, "Word Joiner"],
  [0x2061, "Function Application"],
  [0x2062, "Invisible Times"],
  [0x2063, "Invisible Separator"],
  [0x2064, "Invisible Plus"],
  [0x2066, "Left-to-Right Isolate"],
  [0x2067, "Right-to-Left Isolate"],
  [0x2068, "First Strong Isolate"],
  [0x2069, "Pop Directional Isolate"],
  [0x2800, "Braille Pattern Blank"],
  [0x3164, "Hangul Filler"],
  [0xfeff, "Zero Width No-Break Space"],
  [0xffa0, "Halfwidth Hangul Filler"],
]);

const spaces = new Map([
  [0x00a0, "No-Break Space"],
  [0x2000, "En Quad"],
  [0x2001, "Em Quad"],
  [0x2002, "En Space"],
  [0x2003, "Em Space"],
  [0x2004, "Three-Per-Em Space"],
  [0x2005, "Four-Per-Em Space"],
  [0x2006, "Six-Per-Em Space"],
  [0x2007, "Figure Space"],
  [0x2008, "Punctuation Space"],
  [0x2009, "Thin Space"],
  [0x200a, "Hair Space"],
  [0x202f, "Narrow No-Break Space"],
  [0x205f, "Medium Mathematical Space"],
  [0x3000, "Ideographic Space"],
]);

const emojiBefore = /[\p{Extended_Pictographic}\u{FE0F}\u{1F3FB}-\u{1F3FF}]/u;
const emojiAfter = /\p{Extended_Pictographic}/u;

const code = (point) => `U+${point.toString(16).toUpperCase().padStart(4, "0")}`;
const isTag = (point) => point >= 0xe0000 && point <= 0xe007f;

function nameAt(chars, i) {
  const point = chars[i].codePointAt(0);
  if (point === 0x200d && emojiBefore.test(chars[i - 1] ?? "") && emojiAfter.test(chars[i + 1] ?? "")) return null;
  if (isTag(point)) return "Tag (прихований символ)";
  return hidden.get(point) ?? spaces.get(point);
}

export default function (root) {
  const $ = render(root, `
    <h2>Порожні символи</h2>
    <p>Для порожнього ніка в Telegram, Discord чи іграх найчастіше підходять Hangul Filler або Braille Pattern Blank. Якщо один не пройшов, пробуй інший.</p>
    <div class="table-scroll">
      <table class="data">
        <thead><tr><th>Символ</th><th>Код</th><th></th></tr></thead>
        <tbody>
          ${blanks.map(([point, name]) => `<tr><td>${name}</td><td class="mono">${code(point)}</td><td><button type="button" class="link" data-char="${point}">Скопіювати</button></td></tr>`).join("")}
        </tbody>
      </table>
    </div>

    <h2>Пошук невидимих символів</h2>
    <div class="field">
      <label for="input">Текст</label>
      <textarea id="input" rows="6"></textarea>
    </div>
    <p id="summary" class="status" role="status"></p>
    <div class="table-scroll" id="found"></div>
    <div id="clean" hidden>
      <div class="options">
        <label class="check"><input type="checkbox" id="fix-spaces" checked> Незвичайні пробіли замінити звичайними</label>
      </div>
      <div class="field">
        <label for="output">Текст без невидимих символів</label>
        <textarea id="output" rows="6" readonly></textarea>
      </div>
      <div class="actions">
        <button type="button" class="primary" data-copy="output">Скопіювати</button>
      </div>
    </div>
  `);

  root.querySelector("table").addEventListener("click", (event) => {
    const button = event.target.closest("[data-char]");
    if (button) copyText(String.fromCodePoint(Number(button.dataset.char)), button);
  });

  function update() {
    const text = $("#input").value;
    const chars = [...text];
    const names = chars.map((_, i) => nameAt(chars, i));
    const counts = new Map();
    chars.forEach((char, i) => {
      if (names[i]) counts.set(char.codePointAt(0), { name: names[i], count: (counts.get(char.codePointAt(0))?.count ?? 0) + 1 });
    });
    const total = [...counts.values()].reduce((sum, { count }) => sum + count, 0);
    $("#summary").textContent = text ? (total ? `Знайдено невидимих і незвичайних символів: ${fmtNumber(total, 0)}.` : "Невидимих символів нема.") : "";
    $("#found").innerHTML = total
      ? `<table class="data">
          <thead><tr><th>Символ</th><th>Код</th><th class="num">Разів</th></tr></thead>
          <tbody>${[...counts].map(([point, { name, count }]) => `<tr><td>${escapeHtml(name)}</td><td class="mono">${code(point)}</td><td class="num">${fmtNumber(count, 0)}</td></tr>`).join("")}</tbody>
        </table>`
      : "";
    $("#clean").hidden = !total;
    $("#output").value = chars
      .map((char, i) => {
        if (!names[i]) return char;
        if (spaces.has(char.codePointAt(0))) return $("#fix-spaces").checked ? " " : char;
        return "";
      })
      .join("");
  }

  $("#input").addEventListener("input", update);
  $("#fix-spaces").addEventListener("change", update);
}
