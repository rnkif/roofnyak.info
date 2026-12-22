import { render, fmtNumber, escapeHtml, debounce } from "/js/ui.js";

const stopWords = new Set(
  `і й та в у на з із зі до що це не а але як за по від для же ж би б чи о об про при ще вже так то той та те ті ця цей ці це він вона воно вони ми ви я ти його її їх їм йому їй мене мені тебе тобі нас нам вас вам себе собі бо якщо коли де там тут також або лише тільки був була було були є бути буде має все всі весь вся свій своя своє свої який яка яке які хто що щоб аби ну от ось чого чому через під над між після перед без
  the a an and or of to in on for is are was were be been it its that this these those with as at by from i you he she we they me him her us them my your his our their not no but if then so do does did have has had will would can could should there here what which who when where why how all any some more most just than too very also into out up down about over`.split(/\s+/),
);

export default function (root) {
  const $ = render(root, `
    <div class="field">
      <label for="input">Текст</label>
      <textarea id="input" rows="10"></textarea>
    </div>
    <div class="row">
      <div class="field narrow">
        <label for="min">Мінімум літер</label>
        <input id="min" type="number" min="1" value="3">
      </div>
    </div>
    <div class="options">
      <label class="check"><input type="checkbox" id="stop" checked> Пропускати службові слова (і, на, що, the, and…)</label>
    </div>
    <p id="summary" class="status big" role="status"></p>
    <div class="table-scroll" id="result"></div>
  `);

  function update() {
    const min = Number($("#min").value) || 1;
    const words = ($("#input").value.toLocaleLowerCase("uk").match(/[\p{L}\p{N}]+(?:['’ʼ-][\p{L}\p{N}]+)*/gu) ?? []).map((word) => word.replace(/[’ʼ]/g, "'"));
    const counts = new Map();
    for (const word of words) {
      if ([...word].length < min || ($("#stop").checked && stopWords.has(word))) continue;
      counts.set(word, (counts.get(word) ?? 0) + 1);
    }
    const top = [...counts].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], "uk")).slice(0, 100);
    $("#summary").textContent = words.length ? `Слів усього: ${fmtNumber(words.length, 0)}, різних: ${fmtNumber(counts.size, 0)}.` : "";
    $("#result").innerHTML = top.length
      ? `<table class="data">
          <thead><tr><th>Слово</th><th class="num">Разів</th><th class="num">Частка</th></tr></thead>
          <tbody>${top.map(([word, count]) => `<tr><td>${escapeHtml(word)}</td><td class="num">${fmtNumber(count, 0)}</td><td class="num">${fmtNumber((count / words.length) * 100, 1)}%</td></tr>`).join("")}</tbody>
        </table>`
      : "";
  }

  root.addEventListener("input", debounce(update, 200));
  root.addEventListener("change", update);
  $("#input").focus();
}
