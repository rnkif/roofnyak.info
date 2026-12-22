import { render, stored, store } from "/js/ui.js";
import { transliterate } from "/js/lib/translit.js";

function slugify(text, separator) {
  return transliterate(text)
    .normalize("NFKD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, separator)
    .replace(new RegExp(`^\\${separator}+|\\${separator}+$`, "g"), "");
}

export default function (root) {
  const $ = render(root, `
    <div class="field">
      <label for="input">Заголовок</label>
      <textarea id="input" rows="3" placeholder="Як я підняв поштовий сервер"></textarea>
      <p class="hint">Кожен рядок стане окремим slug.</p>
    </div>
    <div class="field">
      <label for="separator">Роздільник</label>
      <select id="separator">
        <option value="-">дефіс: moi-post</option>
        <option value="_">підкреслення: moi_post</option>
      </select>
    </div>
    <div class="field">
      <label for="output">Slug</label>
      <textarea id="output" rows="3" readonly class="mono"></textarea>
    </div>
    <div class="actions">
      <button type="button" class="primary" data-copy="output">Скопіювати</button>
    </div>
  `);

  const input = $("#input");
  const separator = $("#separator");
  separator.value = stored("slug.separator", "-");

  function update() {
    store("slug.separator", separator.value);
    $("#output").value = input.value
      .split("\n")
      .map((line) => slugify(line, separator.value))
      .join("\n");
  }

  input.addEventListener("input", update);
  separator.addEventListener("change", update);
  input.focus();
}
