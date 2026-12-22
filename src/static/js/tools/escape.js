import { render, say, stored, store } from "/js/ui.js";

const jsEscapes = { "\\": "\\\\", "'": "\\'", '"': '\\"', "\n": "\\n", "\r": "\\r", "\t": "\\t", "\b": "\\b", "\f": "\\f", "\v": "\\v", "\0": "\\0", "\u2028": "\\u2028", "\u2029": "\\u2029" };
const jsUnescapes = { n: "\n", r: "\r", t: "\t", b: "\b", f: "\f", v: "\v", 0: "\0" };

function unescapeHtml(text) {
  const area = document.createElement("textarea");
  area.innerHTML = text;
  return area.value;
}

function unquoteShell(text) {
  let out = "";
  let quote = "";
  for (let i = 0; i < text.length; i++) {
    const char = text[i];
    if (quote === "'") {
      if (char === "'") quote = "";
      else out += char;
    } else if (quote === '"') {
      if (char === '"') quote = "";
      else if (char === "\\" && '\\"$`\n'.includes(text[i + 1])) out += text[++i];
      else out += char;
    } else if (char === "'" || char === '"') {
      quote = char;
    } else if (char === "\\") {
      out += text[++i] ?? "";
    } else {
      out += char;
    }
  }
  if (quote) throw new Error("Лапки відкриті, але не закриті.");
  return out;
}

const targets = {
  json: {
    label: "JSON",
    escape: (text) => JSON.stringify(text).slice(1, -1),
    unescape: (text) => {
      try {
        return JSON.parse(`"${text.replace(/\n/g, "\\n")}"`);
      } catch {
        throw new Error("У рядку є неправильна \\-послідовність або неекранована лапка.");
      }
    },
  },
  js: {
    label: "JavaScript",
    escape: (text) => text.replace(/[\\'"\n\r\t\b\f\v\0\u2028\u2029]/g, (char) => jsEscapes[char]).replace(/[\x01-\x1f\x7f]/g, (char) => `\\x${char.charCodeAt(0).toString(16).padStart(2, "0")}`),
    unescape: (text) =>
      text.replace(/\\(?:u\{([0-9a-f]+)\}|u([0-9a-f]{4})|x([0-9a-f]{2})|\r?\n|(.))/gis, (match, braced, unit, byte, other) => {
        if (braced || unit || byte) return String.fromCodePoint(parseInt(braced ?? unit ?? byte, 16));
        if (other === undefined) return "";
        return jsUnescapes[other] ?? other;
      }),
  },
  html: {
    label: "HTML",
    escape: (text) => text.replace(/[&<>"']/g, (char) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[char]),
    unescape: unescapeHtml,
  },
  sql: {
    label: "SQL",
    escape: (text) => text.replace(/'/g, "''"),
    unescape: (text) => text.replace(/''/g, "'"),
  },
  regex: {
    label: "Регулярний вираз",
    escape: (text) => text.replace(/[.*+?^${}()|[\]\\/-]/g, "\\$&"),
    unescape: (text) => text.replace(/\\([.*+?^${}()|[\]\\/-])/g, "$1"),
  },
  shell: {
    label: "Shell (bash)",
    escape: (text) => `'${text.replace(/'/g, "'\\''")}'`,
    unescape: unquoteShell,
  },
  csv: {
    label: "Поле CSV",
    escape: (text) => (/[",;\n\r]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text),
    unescape: (text) => (/^".*"$/s.test(text) ? text.slice(1, -1).replace(/""/g, '"') : text),
  },
};

export default function (root) {
  const saved = stored("escape.target", "json");
  const $ = render(root, `
    <div class="field">
      <label for="input">Текст</label>
      <textarea id="input" rows="6" spellcheck="false" class="mono"></textarea>
    </div>
    <div class="row">
      <div class="field">
        <label for="target">Для чого</label>
        <select id="target">
          ${Object.entries(targets).map(([id, { label }]) => `<option value="${id}"${id === saved ? " selected" : ""}>${label}</option>`).join("")}
        </select>
      </div>
      <fieldset class="field">
        <legend>Дія</legend>
        <div class="options">
          <label class="check"><input type="radio" name="mode" value="escape" checked> Екранувати</label>
          <label class="check"><input type="radio" name="mode" value="unescape"> Прибрати екранування</label>
        </div>
      </fieldset>
    </div>
    <div class="field">
      <label for="output">Результат</label>
      <textarea id="output" rows="6" readonly class="mono"></textarea>
    </div>
    <p id="status" class="status" role="status"></p>
    <div class="actions">
      <button type="button" class="primary" data-copy="output">Скопіювати</button>
    </div>
  `);

  const input = $("#input");
  const status = $("#status");

  function update() {
    const target = targets[$("#target").value];
    const mode = root.querySelector("input[name=mode]:checked").value;
    store("escape.target", $("#target").value);
    say(status, "");
    try {
      $("#output").value = target[mode](input.value);
    } catch (error) {
      $("#output").value = "";
      say(status, error.message, "error");
    }
  }

  input.addEventListener("input", update);
  root.addEventListener("change", update);
  input.focus();
}
