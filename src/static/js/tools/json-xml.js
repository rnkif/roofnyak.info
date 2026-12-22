import { render, say, debounce } from "/js/ui.js";
import { jsonErrorText } from "/js/lib/json-error.js";

const nameStart = /^[A-Za-z_\u00C0-\uFFFF][\w.\-\u00B7\u00C0-\uFFFF]*$/;

function escapeXml(text) {
  return String(text).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
}

function checkName(name) {
  if (!nameStart.test(name) || /^xml/i.test(name)) throw new Error(`«${name}» не може бути назвою XML-тегу.`);
  return name;
}

function toXml(name, value, depth) {
  const pad = "  ".repeat(depth);
  if (Array.isArray(value)) return value.map((item) => toXml(name, item, depth)).join("");
  checkName(name);
  if (value === null) return `${pad}<${name}/>\n`;
  if (typeof value !== "object") return `${pad}<${name}>${escapeXml(value)}</${name}>\n`;
  const keys = Object.keys(value);
  const attributes = keys
    .filter((key) => key.startsWith("@"))
    .map((key) => ` ${checkName(key.slice(1))}="${escapeXml(value[key])}"`)
    .join("");
  const children = keys.filter((key) => !key.startsWith("@") && key !== "#text");
  const text = "#text" in value ? escapeXml(value["#text"]) : "";
  if (!children.length) return text ? `${pad}<${name}${attributes}>${text}</${name}>\n` : `${pad}<${name}${attributes}/>\n`;
  const inner = children.map((key) => toXml(key, value[key], depth + 1)).join("");
  return `${pad}<${name}${attributes}>\n${text ? `${pad}  ${text}\n` : ""}${inner}${pad}</${name}>\n`;
}

function fromElement(element) {
  const result = {};
  for (const attribute of element.attributes) result[`@${attribute.name}`] = attribute.value;
  for (const child of element.children) {
    const value = fromElement(child);
    if (!(child.tagName in result)) result[child.tagName] = value;
    else if (Array.isArray(result[child.tagName])) result[child.tagName].push(value);
    else result[child.tagName] = [result[child.tagName], value];
  }
  const text = [...element.childNodes]
    .filter((node) => node.nodeType === Node.TEXT_NODE || node.nodeType === Node.CDATA_SECTION_NODE)
    .map((node) => node.nodeValue)
    .join("")
    .trim();
  if (!element.attributes.length && !element.children.length) return text;
  if (text) result["#text"] = text;
  return result;
}

export default function (root) {
  const $ = render(root, `
    <p class="hint">Атрибути стають ключами з @, текст поруч з атрибутами чи тегами стає ключем #text, однакові теги поруч стають масивом.</p>
    <div class="cols">
      <div class="field">
        <label for="json">JSON</label>
        <textarea id="json" rows="16" class="mono" spellcheck="false"></textarea>
        <p id="json-status" class="status" role="status"></p>
        <button type="button" data-copy="json">Скопіювати JSON</button>
      </div>
      <div class="field">
        <label for="xml">XML</label>
        <textarea id="xml" rows="16" class="mono" spellcheck="false"></textarea>
        <p id="xml-status" class="status" role="status"></p>
        <button type="button" data-copy="xml">Скопіювати XML</button>
      </div>
    </div>
  `);

  const json = $("#json");
  const xml = $("#xml");

  function clear() {
    say($("#json-status"), "");
    say($("#xml-status"), "");
  }

  function fromJson() {
    clear();
    if (!json.value.trim()) {
      xml.value = "";
      return;
    }
    let data;
    try {
      data = JSON.parse(json.value);
    } catch (error) {
      say($("#json-status"), jsonErrorText(error, json.value), "error");
      return;
    }
    try {
      const single = data !== null && typeof data === "object" && !Array.isArray(data) && Object.keys(data).length === 1 && !Array.isArray(Object.values(data)[0]);
      const body = single ? toXml(Object.keys(data)[0], Object.values(data)[0], 0) : toXml("root", Array.isArray(data) ? { item: data } : data, 0);
      xml.value = `<?xml version="1.0" encoding="UTF-8"?>\n${body}`;
    } catch (error) {
      say($("#json-status"), error.message, "error");
    }
  }

  function fromXml() {
    clear();
    if (!xml.value.trim()) {
      json.value = "";
      return;
    }
    const parsed = new DOMParser().parseFromString(xml.value, "application/xml");
    const problem = parsed.querySelector("parsererror");
    if (problem) {
      const where = problem.textContent.match(/line (?:number )?(\d+)[^\d]+(\d+)/i);
      say($("#xml-status"), where ? `У XML помилка: рядок ${where[1]}, позиція ${where[2]}.` : "У XML помилка. Перевір, чи всі теги закриті.", "error");
      return;
    }
    const rootElement = parsed.documentElement;
    json.value = JSON.stringify({ [rootElement.tagName]: fromElement(rootElement) }, null, 2);
  }

  json.addEventListener("input", debounce(fromJson));
  xml.addEventListener("input", debounce(fromXml));
  json.focus();
}
