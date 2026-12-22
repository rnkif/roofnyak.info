import { render, fmtNumber, stored, store } from "/js/ui.js";
import { randomString } from "/js/lib/random.js";

const sets = [
  ["upper", "Великі літери (A-Z)", "ABCDEFGHIJKLMNOPQRSTUVWXYZ"],
  ["lower", "Малі літери (a-z)", "abcdefghijklmnopqrstuvwxyz"],
  ["digits", "Цифри (0-9)", "0123456789"],
  ["symbols", "Символи (!@#…)", "!@#$%^&*()-_=+[]{};:,.?/~"],
];
const similar = /[Il1O0o]/g;

function generate(length, groups) {
  const alphabet = groups.join("");
  let password;
  do password = randomString(alphabet, length);
  while (length >= groups.length && !groups.every((group) => [...password].some((char) => group.includes(char))));
  return password;
}

export default function (root) {
  const saved = stored("password.settings", { length: 20, count: 5, sets: ["upper", "lower", "digits", "symbols"], avoidSimilar: false });
  const $ = render(root, `
    <p class="big mono" id="first"></p>
    <div class="actions">
      <button type="button" class="primary" data-copy="first">Скопіювати</button>
      <button type="button" id="again">Згенерувати ще</button>
    </div>
    <div class="row">
      <div class="field">
        <label for="length">Довжина: <span id="length-value"></span></label>
        <input id="length" type="range" min="4" max="64" value="${saved.length}">
      </div>
      <div class="field narrow">
        <label for="count">Скільки паролів</label>
        <input id="count" type="number" min="1" max="100" value="${saved.count}">
      </div>
    </div>
    <fieldset>
      <legend>Символи</legend>
      <div class="options">
        ${sets.map(([id, label]) => `<label class="check"><input type="checkbox" name="set" value="${id}"${saved.sets.includes(id) ? " checked" : ""}> ${label}</label>`).join("")}
        <label class="check"><input type="checkbox" id="similar"${saved.avoidSimilar ? " checked" : ""}> Без схожих: I l 1 O 0 o</label>
      </div>
    </fieldset>
    <p class="hint" id="entropy"></p>
    <div class="field" id="list-field">
      <label for="list">Усі паролі</label>
      <textarea id="list" rows="6" readonly class="mono"></textarea>
    </div>
    <div class="actions" id="list-actions">
      <button type="button" data-copy="list">Скопіювати всі</button>
    </div>
  `);

  function update() {
    const length = Number($("#length").value);
    const count = Math.min(100, Math.max(1, Number($("#count").value) || 1));
    const chosenIds = [...root.querySelectorAll("input[name=set]:checked")].map((box) => box.value);
    const avoidSimilar = $("#similar").checked;
    store("password.settings", { length, count, sets: chosenIds, avoidSimilar });
    $("#length-value").textContent = length;
    if (!chosenIds.length) {
      $("#first").textContent = "Вибери хоча б один набір символів.";
      $("#list").value = "";
      $("#entropy").textContent = "";
      return;
    }
    const groups = sets.filter(([id]) => chosenIds.includes(id)).map(([, , chars]) => (avoidSimilar ? chars.replace(similar, "") : chars));
    const passwords = Array.from({ length: count }, () => generate(length, groups));
    const poolSize = groups.join("").length;
    $("#first").textContent = passwords[0];
    $("#list").value = passwords.join("\n");
    $("#list-field").hidden = count === 1;
    $("#list-actions").hidden = count === 1;
    $("#entropy").textContent = `Приблизно ${fmtNumber(length * Math.log2(poolSize), 0)} біт ентропії.`;
  }

  root.addEventListener("input", (event) => {
    if (event.target.matches("#length, #count, input[type=checkbox]")) update();
  });
  $("#again").addEventListener("click", update);
  update();
}
