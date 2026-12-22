import { render, say, debounce, stored, store } from "/js/ui.js";

const base = "/models/midudev/firefox-translations";
const registry = {
  uken: {
    model: { name: `${base}/uk-en/model.uken.intgemm.alphas.bin`, size: 17141051, expectedSha256Hash: "2e7b8bc9d2569d8b4ae244e964cdc343a0aa3735cc83ecb664be84a37cb45f48" },
    lex: { name: `${base}/uk-en/lex.50.50.uken.s2t.bin`, size: 3914120, expectedSha256Hash: "32b5e0df493671a223cb5cb32430181cbb7fe6b5562c91dbc3d35410d37e5ff6" },
    vocab: { name: `${base}/uk-en/vocab.uken.spm`, size: 886410, expectedSha256Hash: "8b51480dfc4ca2d7a08d2bfdaa9e57353ca97e6cf3d5f9aba4c0179d3665bfc0" },
    config: { "gemm-precision": "int8shiftAlphaAll" },
  },
  enuk: {
    model: { name: `${base}/en-uk/model.enuk.intgemm.alphas.bin`, size: 31561787, expectedSha256Hash: "ed8bb4a811e1c45a259e91052080d25e5c8b4e2df0e59cb1521c04a57855ef97" },
    lex: { name: `${base}/en-uk/lex.50.50.enuk.s2t.bin`, size: 3054364, expectedSha256Hash: "dbfd4f8dc95da9c575164f7fc95ef00a2fb5f7d9f51b656559f99eeebdb57c87" },
    vocab: { name: `${base}/en-uk/vocab.enuk.spm`, size: 922077, expectedSha256Hash: "4dd6a91feff71e745395dcc0d52f885848ca0d843d5f70628ca51b3be1b70b45" },
    config: { "gemm-precision": "int8shiftAlphaAll" },
  },
};
const directions = [
  ["auto", "сам визначу"],
  ["uk-en", "українська → англійська"],
  ["en-uk", "англійська → українська"],
];
let translator;

async function engine() {
  if (!translator) {
    const { LatencyOptimisedTranslator } = await import("/vendor/bergamot-translator-0.4.9/translator.js");
    const registryUrl = URL.createObjectURL(new Blob([JSON.stringify(registry)], { type: "application/json" }));
    translator = new LatencyOptimisedTranslator({ registryUrl, pivotLanguage: null, downloadTimeout: 0 });
  }
  return translator;
}

export default function (root) {
  const saved = stored("translate.direction", "auto");
  const $ = render(root, `
    <div class="row">
      <div class="field"><label for="direction">напрямок</label><select id="direction">${directions.map(([id, label]) => `<option value="${id}"${id === saved ? " selected" : ""}>${label}</option>`).join("")}</select></div>
      <div class="field narrow"><span class="label">&nbsp;</span><button type="button" id="swap">поміняти місцями</button></div>
    </div>
    <div class="cols">
      <div class="field"><label for="input">текст</label><textarea id="input" rows="10" placeholder="пиши або встав текст"></textarea></div>
      <div class="field"><label for="output">переклад</label><textarea id="output" rows="10" readonly></textarea></div>
    </div>
    <p id="status" class="status" role="status"></p>
    <div class="actions"><button type="button" class="primary" data-copy="output">скопіювати переклад</button></div>
    <p class="note">перекладає нейронка від Firefox прямо в браузері,перший раз качається 22-36 МБ на напрямок</p>
  `);

  const status = $("#status");
  let loaded = new Set();

  function pair(text) {
    const choice = $("#direction").value;
    if (choice !== "auto") return choice.split("-");
    const cyrillic = (text.match(/[\u0400-\u04ff]/g) ?? []).length;
    const latin = (text.match(/[a-z]/gi) ?? []).length;
    return cyrillic >= latin ? ["uk", "en"] : ["en", "uk"];
  }

  const update = debounce(async () => {
    const text = $("#input").value;
    if (!text.trim()) {
      $("#output").value = "";
      say(status, "");
      return;
    }
    const [from, to] = pair(text);
    const key = `${from}${to}`;
    say(status, loaded.has(key) ? "перекладаю…" : "качаю модель для цього напрямку…");
    try {
      const response = await (await engine()).translate({ from, to, text, html: false });
      loaded.add(key);
      $("#output").value = response.target.text;
      say(status, $("#direction").value === "auto" ? (from === "uk" ? "українська → англійська" : "англійська → українська") : "");
    } catch (error) {
      if (error?.constructor?.name === "SupersededError" || error?.constructor?.name === "CancelledError") return;
      say(status, `не вийшло: ${error.message}`, "error");
    }
  }, 300);

  $("#input").addEventListener("input", update);
  $("#direction").addEventListener("change", () => {
    store("translate.direction", $("#direction").value);
    update();
  });
  $("#swap").addEventListener("click", () => {
    const [from] = pair($("#input").value);
    $("#direction").value = from === "uk" ? "en-uk" : "uk-en";
    store("translate.direction", $("#direction").value);
    if ($("#output").value) $("#input").value = $("#output").value;
    update();
  });
}
