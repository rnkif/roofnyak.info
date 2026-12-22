import { render, stored, store } from "/js/ui.js";

const shared = {
  0: "-----", 1: ".----", 2: "..---", 3: "...--", 4: "....-", 5: ".....", 6: "-....", 7: "--...", 8: "---..", 9: "----.",
  ".": ".-.-.-", ",": "--..--", "?": "..--..", "!": "-.-.--", "/": "-..-.", "-": "-....-", "(": "-.--.", ")": "-.--.-",
  ":": "---...", ";": "-.-.-.", "=": "-...-", "+": ".-.-.", "@": ".--.-.", '"': ".-..-.", "'": ".----.",
};

const latin = {
  a: ".-", b: "-...", c: "-.-.", d: "-..", e: ".", f: "..-.", g: "--.", h: "....", i: "..", j: ".---", k: "-.-", l: ".-..", m: "--",
  n: "-.", o: "---", p: ".--.", q: "--.-", r: ".-.", s: "...", t: "-", u: "..-", v: "...-", w: ".--", x: "-..-", y: "-.--", z: "--..",
};

const cyrillic = {
  а: ".-", б: "-...", в: ".--", г: "--.", ґ: "--.", д: "-..", е: ".", є: "..-..", ж: "...-", з: "--..", и: "-.--", і: "..", ї: ".---.",
  й: ".---", к: "-.-", л: ".-..", м: "--", н: "-.", о: "---", п: ".--.", р: ".-.", с: "...", т: "-", у: "..-", ф: "..-.", х: "....",
  ц: "-.-.", ч: "---.", ш: "----", щ: "--.-", ь: "-..-", ю: "..--", я: ".-.-",
};

const encodeTable = { ...shared, ...latin, ...cyrillic };
const invert = (table) => Object.fromEntries(Object.entries(table).reverse().map(([char, code]) => [code, char]));
const decodeTables = { latin: invert({ ...shared, ...latin }), cyrillic: invert({ ...shared, ...cyrillic }) };

function encode(text) {
  return text
    .toLocaleLowerCase("uk")
    .trim()
    .split(/\s+/)
    .map((word) => [...word].map((char) => encodeTable[char]).filter(Boolean).join(" "))
    .filter(Boolean)
    .join(" / ");
}

function decode(code, alphabet) {
  return code
    .replace(/[·•∙]/g, ".")
    .replace(/[−–—_]/g, "-")
    .trim()
    .split(/\s*[/|]\s*|\s{3,}/)
    .map((word) => word.split(/\s+/).map((letter) => decodeTables[alphabet][letter] ?? (letter ? "?" : "")).join(""))
    .join(" ");
}

export default function (root) {
  const $ = render(root, `
    <div class="cols">
      <div class="field">
        <label for="text">Текст</label>
        <textarea id="text" rows="6">SOS</textarea>
      </div>
      <div class="field">
        <label for="code">Морзе</label>
        <textarea id="code" rows="6" class="mono" spellcheck="false"></textarea>
        <p class="hint">Літери через пробіл, слова через /.</p>
      </div>
    </div>
    <div class="row">
      <div class="field">
        <label for="alphabet">Розшифровувати як</label>
        <select id="alphabet">
          <option value="cyrillic">кирилицю</option>
          <option value="latin">латиницю</option>
        </select>
      </div>
      <div class="field narrow">
        <label for="wpm">Слів за хвилину</label>
        <input id="wpm" type="number" min="5" max="40" value="${stored("morse.wpm", 15)}">
      </div>
    </div>
    <div class="actions">
      <button type="button" class="primary" id="play">Відтворити</button>
      <button type="button" data-copy="code">Скопіювати Морзе</button>
      <button type="button" data-copy="text">Скопіювати текст</button>
    </div>
  `);

  const text = $("#text");
  const code = $("#code");
  const alphabet = $("#alphabet");
  alphabet.value = stored("morse.alphabet", "cyrillic");
  let audio = null;
  let playing = null;

  text.addEventListener("input", () => (code.value = encode(text.value)));
  code.addEventListener("input", () => (text.value = decode(code.value, alphabet.value)));
  alphabet.addEventListener("change", () => {
    store("morse.alphabet", alphabet.value);
    text.value = decode(code.value, alphabet.value);
  });

  function stop() {
    playing?.disconnect();
    playing = null;
    $("#play").textContent = "Відтворити";
  }

  $("#play").addEventListener("click", () => {
    if (playing) return stop();
    const wpm = Math.min(40, Math.max(5, Number($("#wpm").value) || 15));
    store("morse.wpm", wpm);
    audio ??= new AudioContext();
    const unit = 1.2 / wpm;
    const oscillator = audio.createOscillator();
    const gain = audio.createGain();
    oscillator.frequency.value = 650;
    gain.gain.value = 0;
    oscillator.connect(gain).connect(audio.destination);
    let time = audio.currentTime + 0.05;
    for (const symbol of code.value.replace(/\s*\/\s*/g, "/")) {
      if (symbol === "." || symbol === "-") {
        const length = symbol === "." ? unit : unit * 3;
        gain.gain.setTargetAtTime(0.25, time, 0.004);
        gain.gain.setTargetAtTime(0, time + length, 0.004);
        time += length + unit;
      } else if (symbol === " ") {
        time += unit * 2;
      } else if (symbol === "/") {
        time += unit * 6;
      }
    }
    oscillator.start();
    oscillator.stop(time);
    oscillator.onended = () => playing === gain && stop();
    playing = gain;
    $("#play").textContent = "Зупинити";
  });

  code.value = encode(text.value);
}
