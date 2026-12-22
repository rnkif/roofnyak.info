import { render, download, debounce, stored, store } from "/js/ui.js";

const previewStyle = `
  :root { color-scheme: light dark; }
  body { margin: 16px; font: 16px/1.55 system-ui, -apple-system, "Segoe UI", Roboto, "Noto Sans", sans-serif; }
  img { max-width: 100%; }
  pre { overflow-x: auto; }
  code, pre { font-family: ui-monospace, "Cascadia Mono", "DejaVu Sans Mono", Menlo, Consolas, monospace; font-size: 0.93em; }
  table { border-collapse: collapse; }
  th, td { border: 1px solid #8c8c8c; padding: 4px 8px; }
  blockquote { margin-left: 0; padding-left: 16px; border-left: 3px solid #8c8c8c; }
`;

export default async function (root) {
  const { marked } = await import("/vendor/marked.js");
  const $ = render(root, `
    <div class="cols">
      <div class="field">
        <label for="input">Markdown</label>
        <textarea id="input" rows="18" class="mono" spellcheck="false"></textarea>
      </div>
      <div class="field">
        <span class="label" id="preview-label">Перегляд</span>
        <iframe id="preview" class="preview frame" sandbox="allow-popups allow-popups-to-escape-sandbox" title="Перегляд"></iframe>
      </div>
    </div>
    <div class="field">
      <label for="output">HTML</label>
      <textarea id="output" rows="8" class="mono" readonly></textarea>
    </div>
    <div class="actions">
      <button type="button" class="primary" data-copy="output">Скопіювати HTML</button>
      <button type="button" id="save">Завантажити HTML</button>
    </div>
  `);

  const input = $("#input");

  function update() {
    const html = marked.parse(input.value, { gfm: true });
    $("#output").value = html;
    $("#preview").srcdoc = `<!DOCTYPE html><html lang="uk"><head><meta charset="utf-8"><base target="_blank"><style>${previewStyle}</style></head><body>${html}</body></html>`;
    store("markdown.text", input.value);
  }

  input.value = stored("markdown.text", "");
  input.addEventListener("input", debounce(update, 200));
  $("#save").addEventListener("click", () => {
    const page = `<!DOCTYPE html>\n<html lang="uk">\n<head>\n<meta charset="utf-8">\n<title>Документ</title>\n</head>\n<body>\n${$("#output").value}</body>\n</html>\n`;
    download(page, "document.html", "text/html;charset=utf-8");
  });
  update();
  input.focus();
}
