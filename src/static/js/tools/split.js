import { render, fmtNumber, stored, store, debounce } from "/js/ui.js";

function cut(text, limit, keepWords) {
  const chars = [...text];
  const parts = [];
  let start = 0;
  while (start < chars.length) {
    let end = Math.min(start + limit, chars.length);
    if (keepWords && end < chars.length) {
      const piece = chars.slice(start, end).join("");
      const breaks = [/\n\s*\n(?=[^\n]*$)/, /\n(?=[^\n]*$)/, /[.!?…]\s(?=[^.!?…]*$)/, /\s(?=\S*$)/];
      for (const pattern of breaks) {
        const match = piece.match(pattern);
        if (match && match.index > limit / 3) {
          end = start + [...piece.slice(0, match.index + match[0].length)].length;
          break;
        }
      }
    }
    parts.push(chars.slice(start, end).join("").trim());
    start = end;
  }
  return parts.filter(Boolean);
}

export default function (root) {
  const $ = render(root, `
    <div class="field">
      <label for="input">Текст</label>
      <textarea id="input" rows="10"></textarea>
    </div>
    <div class="row">
      <div class="field narrow">
        <label for="limit">Символів у частині</label>
        <input id="limit" type="number" min="10" value="${stored("split.limit", 4096)}">
      </div>
    </div>
    <div class="options">
      <label class="check"><input type="checkbox" id="keep" checked> Різати по абзацах, реченнях чи словах</label>
    </div>
    <p id="summary" class="status" role="status"></p>
    <div id="parts"></div>
  `);

  function update() {
    const limit = Math.max(10, Number($("#limit").value) || 4096);
    store("split.limit", limit);
    const parts = cut($("#input").value, limit, $("#keep").checked);
    $("#summary").textContent = parts.length ? `Частин: ${fmtNumber(parts.length, 0)}.` : "";
    $("#parts").innerHTML = parts
      .map(
        (part, i) => `
        <div class="field">
          <label for="part-${i}">Частина ${i + 1} · ${fmtNumber([...part].length, 0)} символів</label>
          <textarea id="part-${i}" rows="5" readonly></textarea>
        </div>
        <div class="actions"><button type="button" data-copy="part-${i}">Скопіювати частину ${i + 1}</button></div>`,
      )
      .join("");
    parts.forEach((part, i) => ($(`#part-${i}`).value = part));
  }

  root.addEventListener("input", debounce(update, 200));
  root.addEventListener("change", update);
  $("#input").focus();
}
