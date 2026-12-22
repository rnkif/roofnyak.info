import { render, debounce } from "/js/ui.js";

const pascal = (text) => text.replace(/(^|[^a-zA-Z0-9]+)([a-zA-Z0-9])/g, (_, __, letter) => letter.toUpperCase()).replace(/^\d/, "_$&") || "Item";
const singular = (name) => (name.endsWith("ies") ? `${name.slice(0, -3)}y` : name.endsWith("s") && name.length > 3 ? name.slice(0, -1) : `${name}Item`);
const safeKey = (key) => (/^[a-zA-Z_$][\w$]*$/.test(key) ? key : JSON.stringify(key));

function generate(value, rootName) {
  const interfaces = new Map();

  function typeOf(value, name) {
    if (value === null) return "null";
    if (Array.isArray(value)) return arrayType(value, name);
    if (typeof value === "object") return objectType([value], name);
    return typeof value;
  }

  function arrayType(items, name) {
    if (!items.length) return "unknown[]";
    const objects = items.filter((item) => item && typeof item === "object" && !Array.isArray(item));
    const others = items.filter((item) => !objects.includes(item)).map((item) => typeOf(item, singular(name)));
    const types = [...new Set([...(objects.length ? [objectType(objects, singular(name))] : []), ...others])];
    return types.length === 1 ? `${types[0]}[]` : `(${types.join(" | ")})[]`;
  }

  function objectType(objects, name) {
    let interfaceName = pascal(name);
    for (let n = 2; interfaces.has(interfaceName); n++) interfaceName = `${pascal(name)}${n}`;
    interfaces.set(interfaceName, "");
    const keys = [...new Set(objects.flatMap((object) => Object.keys(object)))];
    const lines = keys.map((key) => {
      const present = objects.filter((object) => key in object);
      const types = [...new Set(present.map((object) => typeOf(object[key], key)))];
      const optional = present.length < objects.length ? "?" : "";
      return `  ${safeKey(key)}${optional}: ${types.join(" | ")};`;
    });
    interfaces.set(interfaceName, `export interface ${interfaceName} {\n${lines.join("\n")}\n}`);
    return interfaceName;
  }

  const top = typeOf(value, rootName);
  const blocks = [...interfaces.values()].reverse();
  if (!interfaces.has(top)) blocks.push(`export type ${pascal(rootName)} = ${top};`);
  return blocks.join("\n\n");
}

export default function (root) {
  const $ = render(root, `
    <div class="cols">
      <div class="field">
        <label for="input">JSON</label>
        <textarea id="input" rows="14" class="mono" spellcheck="false" placeholder='{"id": 1, "name": "roof", "tags": ["a"]}'></textarea>
      </div>
      <div class="field">
        <label for="output">TypeScript</label>
        <textarea id="output" rows="14" class="mono" readonly></textarea>
      </div>
    </div>
    <div class="row">
      <div class="field">
        <label for="name">назва головного типу</label>
        <input id="name" type="text" value="Root" autocomplete="off">
      </div>
    </div>
    <p id="status" class="status error" role="status"></p>
    <div class="actions"><button type="button" class="primary" data-copy="output">скопіювати</button></div>
  `);

  function update() {
    $("#status").textContent = "";
    if (!$("#input").value.trim()) {
      $("#output").value = "";
      return;
    }
    try {
      $("#output").value = generate(JSON.parse($("#input").value), $("#name").value.trim() || "Root");
    } catch (error) {
      $("#status").textContent = `це не JSON: ${error.message}`;
    }
  }

  root.addEventListener("input", debounce(update, 200));
}
