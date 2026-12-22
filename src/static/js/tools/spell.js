import { render, say, debounce, stored, store, escapeHtml } from "/js/ui.js";

const wordPattern = /[\p{L}\u0301'’ʼ]+(?:-[\p{L}\u0301'’ʼ]+)*/gu;
const cyrillic = /[\u0400-\u04ff]/;
let checker;

function load() {
  checker ??= (async () => {
    const { createHunspellFromStrings } = await import("/vendor/hunspell-wasm-0.3.0/dist/Hunspell.js");
    const [aff, dic] = await Promise.all(["index.aff", "index.dic"].map(async (name) => {
      const response = await fetch(`/models/dictionary-uk/4.0.0/${name}`);
      if (!response.ok) throw new Error(`словник не завантажився (${response.status})`);
      return response.text();
    }));
    return createHunspellFromStrings(aff, dic);
  })();
  return checker;
}

const normal = (word) => word.replaceAll("\u0301", "").replace(/[’ʼ]/g, "'");

function correct(hunspell, word) {
  const clean = normal(word);
  if (hunspell.testSpelling(clean)) return true;
  return clean.includes("-") && clean.split("-").every((part) => !part || hunspell.testSpelling(part));
}

function matchCase(source, target) {
  if (source === source.toLocaleUpperCase("uk") && source.length > 1) return target.toLocaleUpperCase("uk");
  if (source[0] === source[0].toLocaleUpperCase("uk")) return target[0].toLocaleUpperCase("uk") + target.slice(1);
  return target;
}

export default function (root) {
  const ignored = new Set(stored("spell.ignored", []));
  const $ = render(root, `
    <div class="field"><label for="input">текст</label><textarea id="input" rows="10" placeholder="Сьоводні я зробиф сайт"></textarea></div>
    <p id="status" class="status" role="status"></p>
    <div class="spell-preview" id="preview" aria-live="polite"></div>
    <ul class="spell-errors" id="errors"></ul>
  `);

  const status = $("#status");
  let typos = new Map();

  const update = debounce(async () => {
    const text = $("#input").value;
    if (!text.trim()) {
      $("#preview").textContent = "";
      $("#errors").innerHTML = "";
      say(status, "");
      return;
    }
    let hunspell;
    try {
      if (!checker) say(status, "качаю словник…");
      hunspell = await load();
    } catch (error) {
      checker = null;
      say(status, `не вийшло: ${error.message}`, "error");
      return;
    }
    typos = new Map();
    let html = "";
    let last = 0;
    for (const match of text.matchAll(wordPattern)) {
      const word = match[0];
      if (!cyrillic.test(word) || ignored.has(normal(word).toLocaleLowerCase("uk")) || correct(hunspell, word)) continue;
      if (!typos.has(word)) typos.set(word, hunspell.getSpellingSuggestions(normal(word)).slice(0, 5));
      html += escapeHtml(text.slice(last, match.index)) + `<mark>${escapeHtml(word)}</mark>`;
      last = match.index + word.length;
    }
    $("#preview").innerHTML = html + escapeHtml(text.slice(last));
    $("#errors").innerHTML = [...typos].map(([word, suggestions], i) => `<li><b>${escapeHtml(word)}</b>${suggestions.length ? suggestions.map((s) => `<button type="button" class="link" data-fix="${i}" data-to="${escapeHtml(s)}">${escapeHtml(s)}</button>`).join("") : '<span class="muted">варіантів нема</span>'}<button type="button" class="link" data-skip="${i}">пропустити</button></li>`).join("");
    say(status, typos.size ? `${typos.size} підозрілих слів` : "помилок не знайшов", typos.size ? "" : "ok");
  }, 300);

  $("#errors").addEventListener("click", (event) => {
    const button = event.target.closest("button");
    if (!button) return;
    const word = [...typos.keys()][Number(button.dataset.fix ?? button.dataset.skip)];
    if (button.dataset.skip !== undefined) {
      ignored.add(normal(word).toLocaleLowerCase("uk"));
      store("spell.ignored", [...ignored]);
    } else {
      const escaped = word.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
      $("#input").value = $("#input").value.replace(new RegExp(`(?<![\\p{L}'’ʼ])${escaped}(?![\\p{L}'’ʼ])`, "gu"), (found) => matchCase(found, button.dataset.to));
    }
    update();
  });

  $("#input").addEventListener("input", update);
}
