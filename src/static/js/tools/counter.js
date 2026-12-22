import { render, fmtNumber } from "/js/ui.js";

const graphemes = new Intl.Segmenter("uk", { granularity: "grapheme" });
const words = new Intl.Segmenter("uk", { granularity: "word" });
const sentences = new Intl.Segmenter("uk", { granularity: "sentence" });
const encoder = new TextEncoder();

function minutes(wordCount, perMinute) {
  const value = wordCount / perMinute;
  if (!wordCount) return "-";
  if (value < 1) return "менше хвилини";
  return `${fmtNumber(Math.round(value), 0)} хв`;
}

export default function (root) {
  const $ = render(root, `
    <div class="field">
      <label for="input">Текст</label>
      <textarea id="input" rows="10"></textarea>
    </div>
    <dl class="kv">
      <dt>Символи</dt><dd id="chars">0</dd>
      <dt>Без пробілів</dt><dd id="no-spaces">0</dd>
      <dt>Слова</dt><dd id="words">0</dd>
      <dt>Речення</dt><dd id="sentences">0</dd>
      <dt>Абзаци</dt><dd id="paragraphs">0</dd>
      <dt>Рядки</dt><dd id="lines">0</dd>
      <dt>Байти в UTF-8</dt><dd id="bytes">0</dd>
      <dt>Читати</dt><dd id="reading">-</dd>
      <dt>Говорити вголос</dt><dd id="speaking">-</dd>
    </dl>
  `);

  const input = $("#input");

  input.addEventListener("input", () => {
    const text = input.value;
    const chars = [...graphemes.segment(text)];
    const wordCount = [...words.segment(text)].filter((segment) => segment.isWordLike).length;
    const set = (id, value) => ($(`#${id}`).textContent = fmtNumber(value, 0));
    set("chars", chars.length);
    set("no-spaces", chars.filter(({ segment }) => !/\s/.test(segment)).length);
    set("words", wordCount);
    set("sentences", [...sentences.segment(text)].filter(({ segment }) => /[\p{L}\p{N}]/u.test(segment)).length);
    set("paragraphs", text.split(/\n\s*\n/).filter((part) => part.trim()).length);
    set("lines", text ? text.split("\n").length : 0);
    set("bytes", encoder.encode(text).length);
    $("#reading").textContent = minutes(wordCount, 200);
    $("#speaking").textContent = minutes(wordCount, 130);
  });

  input.focus();
}
