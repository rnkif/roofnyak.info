import { render, escapeHtml, fmtNumber } from "/js/ui.js";
import { plural } from "/js/lib/plural.js";

const common = `123456 password 123456789 12345678 12345 qwerty 1234567 111111 123123 qwerty123 1q2w3e4r 000000 1234567890
abc123 password1 iloveyou 1234 dragon monkey letmein football admin welcome login master sunshine princess starwars
shadow superman michael 654321 666666 121212 7777777 qwertyuiop asdfghjkl zxcvbnm 1qaz2wsx q1w2e3r4 zaq12wsx passw0rd
trustno1 hello freedom whatever qazwsx ninja mustang access batman flower charlie donald baseball hockey killer soccer
jordan hunter ranger buster harley thomas robert tigger andrew pepper daniel ginger joshua maggie cheese computer
internet samsung google minecraft roblox pokemon naruto fortnite matrix secret love lovely test test123 guest root toor
changeme default 1111 0000 123321 112233 147258369 987654321 123qwe qwe123 йцукен пароль ytrewq ghbdtn privet kiev kyiv
ukraine ukraina slavaukraini kharkiv odessa lviv natasha sasha andrey maxim dima vova nastya katya olga marina svetlana
anna masha zxcvbn asdasd qweqwe zzzzzz aaaaaa abcdef abcd1234 1q2w3e 1q2w3e4r5t q1w2e3 password123 admin123 123456a
a123456 qwerty1 iloveu spiderman barcelona chelsea arsenal liverpool realmadrid juventus dynamo shakhtar metallica
nirvana eminem summer winter autumn spring monday friday family forever money purple orange yellow silver golden
diamond angel devil heaven hello123 qwerty12 gfhjkm parol parol123 kotik zaika solnce lubov lyubov sobaka koshka
pass pass123 user user123 server linux windows apple iphone android steam valorant dota counter`.split(/\s+/);

const rank = new Map(common.map((word, i) => [word, i + 1]));
const words = common.filter((word) => word.length >= 4 && /^\p{L}+$/u.test(word)).sort((a, b) => b.length - a.length);
const leet = { "@": "a", 4: "a", 3: "e", 1: "i", "!": "i", 0: "o", $: "s", 5: "s", 7: "t", "+": "t" };
const sequences = [
  "abcdefghijklmnopqrstuvwxyz",
  "01234567890",
  "qwertyuiop",
  "asdfghjkl",
  "zxcvbnm",
  "1qaz2wsx3edc4rfv5tgb6yhn7ujm8ik9ol0p",
  "абвгґдеєжзиіїйклмнопрстуфхцчшщьюя",
  "йцукенгшщзхї",
  "фівапролджє",
  "ячсмитьбю",
];

const attacks = [
  ["Підбір через сайт, 10 спроб за секунду", 10],
  ["Злитий повільний хеш (bcrypt), 10 тисяч спроб за секунду", 1e4],
  ["Злитий швидкий хеш (MD5) на відеокартах, 100 мільярдів спроб за секунду", 1e11],
];

const verdicts = [
  [28, "Дуже слабкий", "error"],
  [40, "Слабкий", "error"],
  [60, "Середній", ""],
  [80, "Надійний", "ok"],
  [Infinity, "Дуже надійний", "ok"],
];

const units = [
  [3155760000, "століття", "століття", "століть"],
  [31557600, "рік", "роки", "років"],
  [2629800, "місяць", "місяці", "місяців"],
  [86400, "день", "дні", "днів"],
  [3600, "година", "години", "годин"],
  [60, "хвилина", "хвилини", "хвилин"],
  [1, "секунда", "секунди", "секунд"],
];

const compact = new Intl.NumberFormat("uk-UA", { notation: "compact", maximumFractionDigits: 1 });

function duration(seconds) {
  if (seconds < 1) return "менше секунди";
  const [size, one, few, many] = units.find(([unit]) => seconds >= unit);
  const value = seconds / size;
  if (value >= 1e9) return "понад мільярд століть";
  if (value >= 1000) return `${compact.format(value)} ${many}`;
  const rounded = Math.round(value);
  return `${rounded} ${plural(rounded, one, few, many)}`;
}

function poolSize(password) {
  let size = 0;
  if (/[a-z]/.test(password)) size += 26;
  if (/[A-Z]/.test(password)) size += 26;
  if (/\d/.test(password)) size += 10;
  if (/[а-яіїєґ]/.test(password)) size += 33;
  if (/[А-ЯІЇЄҐ]/.test(password)) size += 33;
  if (/[^a-zA-Z\dа-яА-ЯіїєґІЇЄҐ]/.test(password)) size += 33;
  return size;
}

function findSequences(text) {
  const found = [];
  for (const sequence of sequences) {
    for (const direction of [1, -1]) {
      let start = 0;
      for (let i = 1; i <= text.length; i++) {
        const previous = sequence.indexOf(text[i - 1]);
        const continues = i < text.length && previous !== -1 && sequence.indexOf(text[i]) === previous + direction;
        if (continues) continue;
        if (i - start >= 3) found.push({ start, end: i, bits: 6, problem: `Послідовність «${text.slice(start, i)}».` });
        start = i;
      }
    }
  }
  return found;
}

function analyze(password) {
  const chars = [...password];
  const lower = password.toLocaleLowerCase("uk");
  const normal = [...lower].map((char) => leet[char] ?? char).join("");
  const bitsPerChar = Math.log2(Math.max(poolSize(password), 10));
  const problems = [];

  const known = rank.get(lower) ?? rank.get(normal);
  if (known) {
    return { bits: Math.log2(known + 1), problems: ["Цей пароль є серед найпоширеніших, його пробують першим."] };
  }

  const matches = [];
  for (const word of words) {
    for (let at = normal.indexOf(word); at !== -1; at = normal.indexOf(word, at + 1)) {
      matches.push({ start: at, end: at + word.length, bits: 11, problem: `Містить поширене слово «${password.slice(at, at + word.length)}».` });
    }
  }
  matches.push(...findSequences(lower));
  for (const match of lower.matchAll(/(.+?)\1{2,}|(.{2,}?)\2+/gu)) {
    const unit = match[1] ?? match[2];
    matches.push({ start: match.index, end: match.index + match[0].length, bits: unit.length * bitsPerChar + Math.log2(match[0].length / unit.length), problem: `Повтор «${match[0]}».` });
  }
  for (const match of password.matchAll(/(0?[1-9]|[12]\d|3[01])[.\-/]?(0?[1-9]|1[0-2])[.\-/]?((19|20)\d{2})|(19|20)\d{2}/g)) {
    matches.push({ start: match.index, end: match.index + match[0].length, bits: match[0].length > 4 ? 15 : 7, problem: `Схоже на дату або рік: «${match[0]}».` });
  }

  const covered = new Array(password.length).fill(false);
  let bits = 0;
  matches
    .map((match) => ({ ...match, saving: (match.end - match.start) * bitsPerChar - match.bits }))
    .filter((match) => match.saving > 0)
    .sort((a, b) => b.saving - a.saving)
    .forEach((match) => {
      if (covered.slice(match.start, match.end).some(Boolean)) return;
      covered.fill(true, match.start, match.end);
      bits += match.bits;
      if (!problems.includes(match.problem)) problems.push(match.problem);
    });
  bits += covered.filter((done) => !done).length * bitsPerChar;

  if (chars.length < 8) problems.unshift("Дуже короткий: менше 8 символів.");
  else if (chars.length < 12) problems.unshift("Коротший за 12 символів.");
  if (/^\d+$/.test(password)) problems.push("Тільки цифри.");
  else if (/^\p{L}+$/u.test(password) && chars.length < 16) problems.push("Тільки літери, без цифр і символів.");
  return { bits, problems };
}

export default function (root) {
  const $ = render(root, `
    <div class="field">
      <label for="password">Пароль</label>
      <input id="password" type="password" autocomplete="off" spellcheck="false">
      <label class="check"><input type="checkbox" id="show"> Показати пароль</label>
    </div>
    <div id="result" hidden>
      <p class="big" id="verdict"></p>
      <p id="bits"></p>
      <h2>Скільки часу на підбір</h2>
      <table class="data">
        <tbody id="times"></tbody>
      </table>
      <h2>Що не так</h2>
      <ul id="problems"></ul>
    </div>
  `);

  const input = $("#password");

  function update() {
    const password = input.value;
    $("#result").hidden = !password;
    if (!password) return;
    const { bits, problems } = analyze(password);
    const [, verdict, kind] = verdicts.find(([limit]) => bits < limit);
    $("#verdict").textContent = verdict;
    $("#verdict").className = `big ${kind}`;
    $("#bits").textContent = `Приблизно ${fmtNumber(bits, 0)} біт ентропії.`;
    $("#times").innerHTML = attacks
      .map(([label, speed]) => `<tr><td>${label}</td><td class="num">${duration(2 ** (bits - 1) / speed)}</td></tr>`)
      .join("");
    $("#problems").innerHTML = (problems.length ? problems : ["Явних слабких місць не видно."]).map((problem) => `<li>${escapeHtml(problem)}</li>`).join("");
  }

  input.addEventListener("input", update);
  $("#show").addEventListener("change", () => (input.type = $("#show").checked ? "text" : "password"));
  input.focus();
}
