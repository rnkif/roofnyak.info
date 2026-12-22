import { render, say, debounce, stored, store, escapeHtml } from "/js/ui.js";
import { transformers, fetchModel } from "/js/lib/ml.js";

const config = { word_buckets: 65536, ngram_buckets: 65536, max_word_chars: 32, max_seq_words: 256, max_ngrams_per_word: 48 };
const marks = [
  ["acute", "знак наголосу: за́мок"],
  ["plus-after", "плюс після: за+мок"],
  ["plus-before", "плюс перед: з+амок"],
  ["upper", "великою буквою: зАмок"],
];
let session;
let tokenizer;

async function load(onPercent) {
  if (!session) {
    await import("/vendor/lilstressor-uk/tokenizer.js");
    tokenizer = globalThis.StressorTokenizer;
    const { ort } = await transformers();
    const bytes = await fetchModel("/models/skypro1111/lilstressor-uk/model.onnx", onPercent);
    session = await ort.InferenceSession.create(bytes, { executionProviders: ["wasm"] });
  }
  return session;
}

async function analyze(text, includeMono) {
  const { ort } = await transformers();
  const clean = tokenizer.stripStressMarks(text);
  const positions = [];
  const details = [];
  for (const chunk of tokenizer.chunkTokens(tokenizer.tokenizeText(clean), config.max_seq_words)) {
    const b = tokenizer.buildChunkTensors(chunk, config);
    const out = await session.run({
      char_ids: new ort.Tensor("int64", b.charIds, [1, b.W, b.C]),
      char_mask: new ort.Tensor("bool", b.charMask, [1, b.W, b.C]),
      vowel_mask: new ort.Tensor("bool", b.vowelMask, [1, b.W, b.C]),
      upper_mask: new ort.Tensor("bool", b.upperMask, [1, b.W, b.C]),
      word_mask: new ort.Tensor("bool", b.wordMask, [1, b.W]),
      uk_word_mask: new ort.Tensor("bool", b.ukWordMask, [1, b.W]),
      word_hash_ids: new ort.Tensor("int64", b.wordHashIds, [1, b.W]),
      ngram_ids: new ort.Tensor("int64", b.ngramIds, [1, b.W, b.G]),
    });
    const decoded = tokenizer.decodeChunkLogits(chunk, out.stress_logits.data, out.stress_logits.dims[2], includeMono);
    positions.push(...decoded.stressPositions);
    details.push(...decoded.details);
  }
  return { clean, positions, details };
}

function mark(clean, positions, style) {
  if (style === "upper") {
    const set = new Set(positions);
    return Array.from({ length: clean.length }, (_, i) => (set.has(i) ? clean[i].toLocaleUpperCase("uk") : clean[i])).join("");
  }
  if (style === "acute") return tokenizer.insertStressMarks(clean, positions, "\u0301", false);
  return tokenizer.insertStressMarks(clean, positions, "+", style === "plus-before");
}

export default function (root) {
  const settings = stored("stress.settings", { style: "acute", mono: false });
  const $ = render(root, `
    <div class="row">
      <div class="field"><label for="style">як позначати</label><select id="style">${marks.map(([id, label]) => `<option value="${id}"${id === settings.style ? " selected" : ""}>${label}</option>`).join("")}</select></div>
    </div>
    <label class="check"><input type="checkbox" id="mono"${settings.mono ? " checked" : ""}> ставити і на односкладові слова</label>
    <div class="cols">
      <div class="field"><label for="input">текст</label><textarea id="input" rows="10" placeholder="Вони підійшли до високих стін старого замку,а ключ від замку загубився."></textarea></div>
      <div class="field"><label for="output">з наголосами</label><textarea id="output" rows="10" readonly></textarea></div>
    </div>
    <p id="status" class="status" role="status"></p>
    <p class="hint" id="doubts"></p>
    <div class="actions"><button type="button" class="primary" data-copy="output">скопіювати</button></div>
  `);

  const status = $("#status");

  const update = debounce(async () => {
    const text = $("#input").value;
    store("stress.settings", { style: $("#style").value, mono: $("#mono").checked });
    if (!text.trim()) {
      $("#output").value = "";
      $("#doubts").textContent = "";
      return;
    }
    try {
      if (!session) say(status, "качаю модель…");
      await load((percent) => say(status, `качаю модель: ${percent}%`));
      const { clean, positions, details } = await analyze(text, $("#mono").checked);
      $("#output").value = mark(clean, positions, $("#style").value);
      const doubts = details.filter((word) => word.multisyllabic && word.confidence < 0.75 && word.top2[1]?.idx >= 0);
      $("#doubts").innerHTML = doubts.length
        ? `не впевнений в: ${doubts.slice(0, 12).map((word) => `<b>${escapeHtml(tokenizer.insertStressMarks(word.surface, [word.stressIdx], "\u0301", false))}</b> (чі ${escapeHtml(tokenizer.insertStressMarks(word.surface, [word.top2[1].idx], "\u0301", false))})`).join(",")}`
        : "";
      say(status, "");
    } catch (error) {
      say(status, `не вийшло: ${error.message}`, "error");
    }
  }, 250);

  root.addEventListener("input", update);
  root.addEventListener("change", update);
}
