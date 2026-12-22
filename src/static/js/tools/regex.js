import { render, say, debounce, escapeHtml, fmtNumber, stored, store } from "/js/ui.js";

const flags = [
  ["g", "Усі збіги"],
  ["i", "Без різниці регістру"],
  ["m", "^ і $ для кожного рядка"],
  ["s", "Крапка ловить перенос рядка"],
  ["u", "Unicode"],
];
const limit = 1000;

export default function (root) {
  const saved = stored("regex.flags", "gu");
  const $ = render(root, `
    <div class="field">
      <label for="pattern">Регулярний вираз</label>
      <input id="pattern" type="text" class="mono" placeholder="\\d{3}-\\d{2}-\\d{2}" autocomplete="off" spellcheck="false">
    </div>
    <fieldset>
      <legend>Прапорці</legend>
      <div class="options">
        ${flags.map(([flag, label]) => `<label class="check"><input type="checkbox" value="${flag}"${saved.includes(flag) ? " checked" : ""}> ${flag}: ${label}</label>`).join("")}
      </div>
    </fieldset>
    <div class="field">
      <label for="text">Текст</label>
      <textarea id="text" rows="8" spellcheck="false"></textarea>
    </div>
    <p id="status" class="status big" role="status"></p>
    <div id="highlight-field" class="field" hidden>
      <span class="label">Збіги в тексті</span>
      <pre id="highlight" class="mono"></pre>
    </div>
    <div class="table-scroll" id="matches"></div>
    <div class="field">
      <label for="replacement">Заміна</label>
      <input id="replacement" type="text" class="mono" placeholder="$1" autocomplete="off" spellcheck="false">
    </div>
    <div class="field" id="replaced-field" hidden>
      <label for="replaced">Після заміни</label>
      <textarea id="replaced" rows="6" readonly></textarea>
    </div>
  `);

  const status = $("#status");

  function update() {
    const chosen = [...root.querySelectorAll("fieldset input:checked")].map((box) => box.value).join("");
    store("regex.flags", chosen);
    $("#matches").innerHTML = "";
    $("#highlight-field").hidden = true;
    $("#replaced-field").hidden = true;
    say(status, "");
    const pattern = $("#pattern").value;
    const text = $("#text").value;
    if (!pattern) return;

    let regex;
    try {
      regex = new RegExp(pattern, chosen.includes("g") ? chosen : `${chosen}g`);
    } catch (error) {
      say(status, `Помилка у виразі: ${error.message.replace(/^Invalid regular expression: /, "")}`, "error");
      return;
    }

    const matches = [];
    for (const match of text.matchAll(regex)) {
      matches.push(match);
      if (!chosen.includes("g") || matches.length >= limit) break;
    }
    say(status, matches.length ? `Збігів: ${fmtNumber(matches.length)}${matches.length >= limit ? " (показано перші 1000)" : ""}.` : "Збігів нема.");
    if (!matches.length) return;

    let position = 0;
    let marked = "";
    for (const match of matches) {
      marked += escapeHtml(text.slice(position, match.index)) + `<mark>${escapeHtml(match[0])}</mark>`;
      position = match.index + match[0].length;
    }
    $("#highlight").innerHTML = marked + escapeHtml(text.slice(position));
    $("#highlight-field").hidden = false;

    const groupCount = matches[0].length - 1;
    const names = Object.keys(matches[0].groups ?? {});
    const groupHeaders = Array.from({ length: groupCount }, (_, i) => `<th>Група ${i + 1}${names[i] && regex.source.includes(`(?<${names[i]}>`) ? "" : ""}</th>`).join("");
    $("#matches").innerHTML = `
      <table class="data">
        <thead><tr><th class="num">№</th><th class="num">Позиція</th><th>Збіг</th>${groupHeaders}${names.map((name) => `<th>${escapeHtml(name)}</th>`).join("")}</tr></thead>
        <tbody>
          ${matches.map((match, i) => `<tr><td class="num">${i + 1}</td><td class="num">${match.index}</td><td class="mono">${escapeHtml(match[0])}</td>${match.slice(1).map((group) => `<td class="mono">${group === undefined ? "-" : escapeHtml(group)}</td>`).join("")}${names.map((name) => `<td class="mono">${escapeHtml(match.groups[name] ?? "-")}</td>`).join("")}</tr>`).join("")}
        </tbody>
      </table>`;

    if ($("#replacement").value) {
      $("#replaced").value = text.replace(chosen.includes("g") ? regex : new RegExp(pattern, chosen), $("#replacement").value);
      $("#replaced-field").hidden = false;
    }
  }

  const delayed = debounce(update, 200);
  root.addEventListener("input", delayed);
  root.addEventListener("change", update);
  $("#pattern").focus();
}
