import { render, say, debounce, stored, store } from "/js/ui.js";
import { jsonErrorText } from "/js/lib/json-error.js";

export default async function (root) {
  const yaml = await import("/vendor/js-yaml.js");
  const $ = render(root, `
    <div class="cols">
      <div class="field">
        <label for="json">JSON</label>
        <textarea id="json" rows="16" class="mono" spellcheck="false"></textarea>
        <p id="json-status" class="status" role="status"></p>
        <button type="button" data-copy="json">Скопіювати JSON</button>
      </div>
      <div class="field">
        <label for="yaml">YAML</label>
        <textarea id="yaml" rows="16" class="mono" spellcheck="false"></textarea>
        <p id="yaml-status" class="status" role="status"></p>
        <button type="button" data-copy="yaml">Скопіювати YAML</button>
      </div>
    </div>
    <div class="field narrow">
      <label for="indent">Відступ</label>
      <select id="indent">
        <option value="2">2 пробіли</option>
        <option value="4">4 пробіли</option>
      </select>
    </div>
  `);

  const json = $("#json");
  const text = $("#yaml");
  $("#indent").value = String(stored("json-yaml.indent", 2));

  function indent() {
    return Number($("#indent").value);
  }

  function fromJson() {
    say($("#json-status"), "");
    say($("#yaml-status"), "");
    if (!json.value.trim()) {
      text.value = "";
      return;
    }
    try {
      text.value = yaml.dump(JSON.parse(json.value), { indent: indent(), lineWidth: -1, noRefs: true });
    } catch (error) {
      say($("#json-status"), jsonErrorText(error, json.value), "error");
    }
  }

  function fromYaml() {
    say($("#json-status"), "");
    say($("#yaml-status"), "");
    if (!text.value.trim()) {
      json.value = "";
      return;
    }
    try {
      json.value = JSON.stringify(yaml.load(text.value), null, indent());
    } catch (error) {
      const where = error.mark ? ` Рядок ${error.mark.line + 1}, позиція ${error.mark.column + 1}.` : "";
      say($("#yaml-status"), `У YAML помилка.${where}`, "error");
    }
  }

  json.addEventListener("input", debounce(fromJson));
  text.addEventListener("input", debounce(fromYaml));
  $("#indent").addEventListener("change", () => {
    store("json-yaml.indent", indent());
    if (json.value.trim()) fromJson();
  });
  json.focus();
}
