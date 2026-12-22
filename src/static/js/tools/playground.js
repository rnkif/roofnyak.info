import { render, debounce, stored, store, escapeHtml } from "/js/ui.js";

const starter = {
  html: "<h1>привіт</h1>\n<button id=\"hello\">тиць</button>",
  css: "body {\n  font-family: system-ui, sans-serif;\n  padding: 16px;\n}",
  js: "document.getElementById(\"hello\").addEventListener(\"click\", () => console.log(\"тиць\"));",
};

const bridge = `<script>
for (const level of ["log", "info", "warn", "error"]) {
  const original = console[level];
  console[level] = (...args) => {
    parent.postMessage({ playground: true, level, text: args.map((a) => { try { return typeof a === "string" ? a : JSON.stringify(a); } catch { return String(a); } }).join(" ") }, "*");
    original.apply(console, args);
  };
}
addEventListener("error", (event) => parent.postMessage({ playground: true, level: "error", text: event.message }, "*"));
<\/script>`;

export default function (root) {
  const code = stored("playground.code", starter);
  const $ = render(root, `
    <div class="cols">
      <div class="field"><label for="html">HTML</label><textarea id="html" rows="8" class="mono" spellcheck="false"></textarea></div>
      <div class="field"><label for="css">CSS</label><textarea id="css" rows="8" class="mono" spellcheck="false"></textarea></div>
    </div>
    <div class="field"><label for="js">JavaScript</label><textarea id="js" rows="8" class="mono" spellcheck="false"></textarea></div>
    <iframe id="frame" class="playground-frame" sandbox="allow-scripts allow-modals" title="перегляд"></iframe>
    <pre id="console" class="playground-console mono"></pre>
    <div class="actions"><button type="button" id="reset">почати спочатку</button></div>
  `);

  for (const key of ["html", "css", "js"]) $(`#${key}`).value = code[key];

  function run() {
    const current = { html: $("#html").value, css: $("#css").value, js: $("#js").value };
    store("playground.code", current);
    $("#console").textContent = "";
    $("#frame").srcdoc = `<!DOCTYPE html><html><head><meta charset="utf-8">${bridge}<style>${current.css}</style></head><body>${current.html}<script>${current.js.replace(/<\/script/gi, "<\\/script")}<\/script></body></html>`;
  }

  addEventListener("message", (event) => {
    if (event.source !== $("#frame").contentWindow || !event.data?.playground) return;
    const line = document.createElement("div");
    line.className = event.data.level === "error" ? "error" : "";
    line.textContent = event.data.text;
    $("#console").append(line);
  });

  root.addEventListener("input", debounce(run, 400));
  $("#reset").addEventListener("click", () => {
    for (const key of ["html", "css", "js"]) $(`#${key}`).value = starter[key];
    run();
  });
  run();
}
