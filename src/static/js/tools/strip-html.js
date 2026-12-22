import { render, debounce } from "/js/ui.js";

const blocks = new Set(["ADDRESS", "ARTICLE", "ASIDE", "BLOCKQUOTE", "DD", "DIV", "DL", "DT", "FIGCAPTION", "FIGURE", "FOOTER", "FORM", "H1", "H2", "H3", "H4", "H5", "H6", "HEADER", "HR", "LI", "MAIN", "NAV", "OL", "P", "PRE", "SECTION", "TABLE", "TR", "UL"]);
const skipped = new Set(["SCRIPT", "STYLE", "NOSCRIPT", "TEMPLATE", "HEAD", "SVG"]);

function extract(html, { links }) {
  const doc = new DOMParser().parseFromString(html, "text/html");
  let text = "";
  const walk = (node) => {
    if (node.nodeType === Node.TEXT_NODE) {
      text += node.textContent.replace(/\s+/g, " ");
      return;
    }
    if (node.nodeType !== Node.ELEMENT_NODE || skipped.has(node.nodeName.toUpperCase())) return;
    const name = node.nodeName.toUpperCase();
    if (name === "BR") text += "\n";
    if (blocks.has(name)) text += "\n";
    if (name === "LI") text += "- ";
    if (name === "TD" || name === "TH") text += "\t";
    node.childNodes.forEach(walk);
    if (links && name === "A" && node.getAttribute("href") && !node.getAttribute("href").startsWith("#")) text += ` (${node.getAttribute("href")})`;
    if (blocks.has(name)) text += "\n";
  };
  walk(doc.body);
  return text
    .split("\n")
    .map((line) => line.replace(/^[ \t]+|[ ]+$/g, ""))
    .join("\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

export default function (root) {
  const $ = render(root, `
    <div class="field">
      <label for="input">HTML</label>
      <textarea id="input" rows="8" class="mono" spellcheck="false" placeholder="&lt;p&gt;Привіт, &lt;b&gt;світ&lt;/b&gt;&lt;/p&gt;"></textarea>
    </div>
    <div class="options">
      <label class="check"><input type="checkbox" id="links"> Дописувати адреси посилань у дужках</label>
    </div>
    <div class="field">
      <label for="output">Текст</label>
      <textarea id="output" rows="8" readonly></textarea>
    </div>
    <div class="actions">
      <button type="button" class="primary" data-copy="output">Скопіювати</button>
    </div>
  `);

  function update() {
    $("#output").value = extract($("#input").value, { links: $("#links").checked });
  }

  $("#input").addEventListener("input", debounce(update, 150));
  $("#links").addEventListener("change", update);
  $("#input").focus();
}
