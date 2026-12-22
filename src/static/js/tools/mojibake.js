import { render, escapeHtml, debounce } from "/js/ui.js";

const encodings = {
  "utf-8": "UTF-8",
  "windows-1251": "Windows-1251",
  "windows-1252": "Windows-1252 (Latin-1)",
  "koi8-u": "KOI8-U",
  ibm866: "CP866 (DOS)",
  "iso-8859-5": "ISO-8859-5",
};

const tables = new Map();

function table(encoding) {
  if (!tables.has(encoding)) {
    const decoder = new TextDecoder(encoding);
    const map = new Map();
    for (let byte = 0; byte < 256; byte++) {
      const char = decoder.decode(new Uint8Array([byte]));
      if (char !== "\ufffd" && !map.has(char)) map.set(char, byte);
    }
    tables.set(encoding, map);
  }
  return tables.get(encoding);
}

function encode(text, encoding) {
  if (encoding === "utf-8") return new TextEncoder().encode(text);
  const map = table(encoding);
  const bytes = new Uint8Array(text.length);
  for (let i = 0; i < text.length; i++) {
    const byte = map.get(text[i]);
    if (byte === undefined) return null;
    bytes[i] = byte;
  }
  return bytes;
}

function decode(bytes, encoding) {
  try {
    return new TextDecoder(encoding, { fatal: true }).decode(bytes);
  } catch {
    return null;
  }
}

function score(text) {
  const letters = text.match(/\p{L}/gu) ?? [];
  if (!letters.length) return 0;
  const cyrillic = letters.filter((char) => /[а-яіїєґё]/i.test(char)).length;
  const odd = (text.match(/[\u0080-\u00bf\u00c0-\u00ff\u2500-\u25ff\ufffd\u0000-\u0008\u000e-\u001f]/g) ?? []).length;
  return (cyrillic - odd * 2) / text.length;
}

function steps() {
  const names = Object.keys(encodings);
  return names.flatMap((actual) => names.filter((shown) => shown !== actual).map((shown) => ({ actual, shown })));
}

function apply(text, { actual, shown }) {
  const bytes = encode(text, shown);
  return bytes && decode(bytes, actual);
}

function applyChain(text, chain) {
  return chain.reduce((current, step) => current && apply(current, step), text);
}

function candidates(text) {
  const results = [];
  for (const first of steps()) {
    const once = apply(text, first);
    if (once === null || once === text) continue;
    results.push({ text: once, chain: [first] });
    for (const second of steps()) {
      const twice = apply(once, second);
      if (twice !== null && twice !== once && twice !== text) results.push({ text: twice, chain: [first, second] });
    }
  }
  const seen = new Set();
  return results
    .map((result) => ({ ...result, score: score(result.text) - result.chain.length * 0.01 }))
    .sort((a, b) => b.score - a.score)
    .filter((result) => !seen.has(result.text) && seen.add(result.text));
}

function describe(chain) {
  return chain.map(({ actual, shown }) => `${encodings[actual]}, прочитаний як ${encodings[shown]}`).join(", потім ");
}

export default function (root) {
  const $ = render(root, `
    <div class="field">
      <label for="input">Зіпсований текст</label>
      <textarea id="input" rows="5" spellcheck="false" placeholder="Ïðèâ³ò, ÿê ñïðàâè"></textarea>
    </div>
    <div id="results"></div>
  `);

  const input = $("#input");

  function update() {
    const text = input.value;
    if (!text.trim()) {
      $("#results").innerHTML = "";
      return;
    }
    const sample = text.slice(0, 2000);
    const original = score(sample);
    const best = candidates(sample)
      .filter((result) => result.score > original + 0.05)
      .map((result) => ({ ...result, text: applyChain(text, result.chain) }))
      .filter((result) => result.text)
      .slice(0, 3);
    if (!best.length) {
      $("#results").innerHTML = `<p>Кращого варіанту не знайшлось. Можливо, текст і так правильний, або частину байтів вже втрачено.</p>`;
      return;
    }
    $("#results").innerHTML = best
      .map((result, i) => `
        <div class="field">
          <label for="result-${i}">${i === 0 ? "Найімовірніше" : `Варіант ${i + 1}`}</label>
          <textarea id="result-${i}" rows="4" readonly>${escapeHtml(result.text)}</textarea>
          <p class="hint">${escapeHtml(describe(result.chain))}</p>
        </div>
        <div class="actions"><button type="button"${i === 0 ? ' class="primary"' : ""} data-copy="result-${i}">Скопіювати</button></div>`)
      .join("");
  }

  input.addEventListener("input", debounce(update, 200));
  input.focus();
}
