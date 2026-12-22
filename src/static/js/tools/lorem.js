import { render, stored, store } from "/js/ui.js";

const latinWords = `lorem ipsum dolor sit amet consectetur adipiscing elit sed do eiusmod tempor incididunt ut labore et dolore magna aliqua enim ad minim veniam quis nostrud exercitation ullamco laboris nisi aliquip ex ea commodo consequat duis aute irure in reprehenderit voluptate velit esse cillum fugiat nulla pariatur excepteur sint occaecat cupidatat non proident sunt culpa qui officia deserunt mollit anim id est laborum`.split(" ");

const ukrainianSentences = [
  "Ранок почався з кави і довгого списку справ.",
  "За вікном третій день поспіль іде дрібний дощ.",
  "Потяг прибуває на другу колію о пів на дев'яту.",
  "У старому парку знову відкрили літню сцену.",
  "Бібліотека працює щодня, крім понеділка.",
  "На полиці стоять книжки, які ніхто не відкривав уже кілька років.",
  "Вечорами місто стає тихішим і повільнішим.",
  "Сусід знову щось лагодить у гаражі до пізньої ночі.",
  "Нова кав'ярня на розі пахне свіжим хлібом.",
  "Діти будують у дворі фортецю зі старих коробок.",
  "Річка навесні піднялася майже до самої дороги.",
  "Інструкція до пральної машини займає сорок сторінок.",
  "На ринку сьогодні дешева полуниця і дорога черешня.",
  "Автобус запізнився на десять хвилин, як завжди.",
  "Хтось залишив на лавці парасольку і пакет яблук.",
  "Учора ввечері над містом пролетіла зграя гусей.",
  "У майстерні пахне деревом, лаком і гарячим металом.",
  "Вітер розкидав по подвір'ю сухе листя.",
  "Телефон розрядився саме тоді, коли був найбільше потрібен.",
  "Старий годинник на вокзалі відстає на дві хвилини.",
  "На горищі знайшлася коробка зі старими листівками.",
  "Кіт годинами сидить на підвіконні й дивиться на птахів.",
  "Хліб із печі ще теплий, тому його краще поки не різати.",
  "Дорога до села йде через поле соняшників.",
  "Магазин зачиняється о дев'ятій, але світло там гасне раніше.",
  "На зупинці стоїть чоловік із великою синьою валізою.",
  "Зранку туман такий густий, що не видно сусіднього будинку.",
  "Хтось у під'їзді вчиться грати на скрипці.",
  "Сніг випав уночі й до обіду майже розтанув.",
  "Листоноша приносить газети раз на тиждень.",
  "Біля річки хтось розпалив невелике багаття.",
  "У шухляді лежать ключі, яких уже ніхто не впізнає.",
];

const ukrainianWords = [...new Set(ukrainianSentences.join(" ").toLocaleLowerCase("uk").match(/[\p{L}'’]+/gu))];

const random = (n) => Math.floor(Math.random() * n);
const pick = (list) => list[random(list.length)];
const capitalize = (text) => text.charAt(0).toLocaleUpperCase("uk") + text.slice(1);

function latinSentence() {
  const words = Array.from({ length: 6 + random(10) }, () => pick(latinWords));
  if (words.length > 8) words[random(words.length - 2) + 1] += ",";
  return `${capitalize(words.join(" "))}.`;
}

function sentences(language, count, offset) {
  if (language === "latin") return Array.from({ length: count }, latinSentence);
  return Array.from({ length: count }, (_, i) => ukrainianSentences[(offset + i) % ukrainianSentences.length]);
}

function generate({ language, unit, amount, classic }) {
  const opening = "Lorem ipsum dolor sit amet, consectetur adipiscing elit.";
  const start = random(ukrainianSentences.length);
  if (unit === "words") {
    const pool = language === "latin" ? latinWords : ukrainianWords;
    const words = Array.from({ length: amount }, () => pick(pool));
    if (language === "latin" && classic) words.splice(0, 5, ..."lorem ipsum dolor sit amet".split(" ").slice(0, amount));
    return `${capitalize(words.slice(0, amount).join(" "))}.`;
  }
  if (unit === "sentences") {
    const list = sentences(language, amount, start);
    if (language === "latin" && classic) list[0] = opening;
    return list.join(" ");
  }
  return Array.from({ length: amount }, (_, i) => {
    const list = sentences(language, 4 + random(3), start + i * 5);
    if (language === "latin" && classic && i === 0) list[0] = opening;
    return list.join(" ");
  }).join("\n\n");
}

export default function (root) {
  const saved = stored("lorem.settings", { language: "latin", unit: "paragraphs", amount: 3, classic: true });
  const $ = render(root, `
    <div class="row">
      <div class="field">
        <label for="language">Мова</label>
        <select id="language">
          <option value="latin">Lorem ipsum</option>
          <option value="ukrainian">Українська</option>
        </select>
      </div>
      <div class="field narrow">
        <label for="amount">Скільки</label>
        <input id="amount" type="number" min="1" max="500" value="${saved.amount}">
      </div>
      <div class="field">
        <label for="unit">Чого</label>
        <select id="unit">
          <option value="paragraphs">абзаців</option>
          <option value="sentences">речень</option>
          <option value="words">слів</option>
        </select>
      </div>
    </div>
    <div class="options" id="classic-option">
      <label class="check"><input type="checkbox" id="classic"${saved.classic ? " checked" : ""}> Починати з «Lorem ipsum dolor sit amet»</label>
    </div>
    <div class="field">
      <label for="output">Текст</label>
      <textarea id="output" rows="12" readonly></textarea>
    </div>
    <div class="actions">
      <button type="button" class="primary" data-copy="output">Скопіювати</button>
      <button type="button" id="again">Згенерувати ще</button>
    </div>
  `);

  $("#language").value = saved.language;
  $("#unit").value = saved.unit;

  function update() {
    const settings = {
      language: $("#language").value,
      unit: $("#unit").value,
      amount: Math.min(500, Math.max(1, Number($("#amount").value) || 1)),
      classic: $("#classic").checked,
    };
    store("lorem.settings", settings);
    $("#classic-option").hidden = settings.language !== "latin";
    $("#output").value = generate(settings);
  }

  root.addEventListener("change", update);
  $("#amount").addEventListener("input", update);
  $("#again").addEventListener("click", update);
  update();
}
