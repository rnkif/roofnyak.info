import { render, say, stored, store } from "/js/ui.js";
import { randomBelow, shuffle } from "/js/lib/random.js";

export default function (root) {
  const settings = stored("random-number.settings", { from: 1, to: 100, count: 1, unique: true, sort: false });
  const $ = render(root, `
    <div class="row">
      <div class="field narrow"><label for="from">від</label><input id="from" type="number" value="${settings.from}"></div>
      <div class="field narrow"><label for="to">до</label><input id="to" type="number" value="${settings.to}"></div>
      <div class="field narrow"><label for="count">скільки чисел</label><input id="count" type="number" min="1" max="10000" value="${settings.count}"></div>
    </div>
    <div class="options">
      <label class="check"><input type="checkbox" id="unique"${settings.unique ? " checked" : ""}> без повторів</label>
      <label class="check"><input type="checkbox" id="sort"${settings.sort ? " checked" : ""}> по порядку</label>
    </div>
    <div class="actions"><button type="button" class="primary" id="go">кинути</button><button type="button" data-copy="result">скопіювати</button></div>
    <p class="big" id="result"></p>
    <p id="status" class="status" role="status"></p>
  `);

  function roll() {
    const from = Math.ceil(Number($("#from").value));
    const to = Math.floor(Number($("#to").value));
    const count = Math.floor(Number($("#count").value));
    const unique = $("#unique").checked;
    say($("#status"), "");
    if (![from, to, count].every(Number.isFinite) || to < from || count < 1) {
      say($("#status"), "«до» має бути не менше ніж «від»,а чисел хоч одне", "error");
      return;
    }
    const size = to - from + 1;
    if (unique && count > size) {
      say($("#status"), `без повторів між ${from} і ${to} влазить тільки ${size} чисел`, "error");
      return;
    }
    store("random-number.settings", { from, to, count, unique, sort: $("#sort").checked });
    let numbers;
    if (unique && count > size / 2) numbers = shuffle(Array.from({ length: size }, (_, i) => from + i)).slice(0, count);
    else if (unique) {
      const picked = new Set();
      while (picked.size < count) picked.add(from + randomBelow(size));
      numbers = [...picked];
    } else numbers = Array.from({ length: count }, () => from + randomBelow(size));
    if ($("#sort").checked) numbers.sort((a, b) => a - b);
    $("#result").textContent = numbers.join(", ");
  }

  $("#go").addEventListener("click", roll);
}
