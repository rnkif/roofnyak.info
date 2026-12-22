import { render, say, download, fmtBytes, escapeHtml } from "/js/ui.js";
import { bytesToBase64, base64ToBytes } from "/js/lib/base64.js";

const extensions = {
  "image/png": "png",
  "image/jpeg": "jpg",
  "image/gif": "gif",
  "image/webp": "webp",
  "image/svg+xml": "svg",
  "image/x-icon": "ico",
  "application/pdf": "pdf",
  "application/zip": "zip",
  "application/json": "json",
  "audio/mpeg": "mp3",
  "audio/wav": "wav",
  "video/mp4": "mp4",
  "font/woff2": "woff2",
  "text/plain": "txt",
  "text/html": "html",
  "text/css": "css",
};

const signatures = [
  ["image/png", [0x89, 0x50, 0x4e, 0x47]],
  ["image/jpeg", [0xff, 0xd8, 0xff]],
  ["image/gif", [0x47, 0x49, 0x46, 0x38]],
  ["application/pdf", [0x25, 0x50, 0x44, 0x46]],
  ["application/zip", [0x50, 0x4b, 0x03, 0x04]],
  ["audio/mpeg", [0x49, 0x44, 0x33]],
  ["audio/ogg", [0x4f, 0x67, 0x67, 0x53]],
  ["video/webm", [0x1a, 0x45, 0xdf, 0xa3]],
];

function sniff(bytes) {
  const tag = String.fromCharCode(...bytes.slice(8, 12));
  if (String.fromCharCode(...bytes.slice(0, 4)) === "RIFF") return tag === "WEBP" ? "image/webp" : tag === "WAVE" ? "audio/wav" : "";
  if (String.fromCharCode(...bytes.slice(4, 8)) === "ftyp") return "video/mp4";
  return signatures.find(([, magic]) => magic.every((byte, i) => bytes[i] === byte))?.[0] ?? "";
}

export default function (root) {
  const $ = render(root, `
    <file-drop></file-drop>
    <fieldset>
      <legend>Формат</legend>
      <div class="options">
        <label class="check"><input type="radio" name="format" value="uri" checked> Data URI</label>
        <label class="check"><input type="radio" name="format" value="plain"> Тільки Base64</label>
      </div>
    </fieldset>
    <div class="field">
      <label for="encoded">Base64</label>
      <textarea id="encoded" rows="7" readonly class="mono"></textarea>
      <p class="big" id="encoded-info"></p>
    </div>
    <div class="actions">
      <button type="button" class="primary" data-copy="encoded">Скопіювати</button>
      <button type="button" id="save-text" disabled>Зберегти як .txt</button>
    </div>

    <h2>Base64 назад у файл</h2>
    <div class="field">
      <label for="source">Base64 або data URI</label>
      <textarea id="source" rows="7" class="mono" spellcheck="false" placeholder="data:image/png;base64,iVBORw0KGgo…"></textarea>
    </div>
    <div class="row">
      <div class="field">
        <label for="filename">Назва файлу</label>
        <input id="filename" type="text" value="file" spellcheck="false">
      </div>
      <div class="field narrow">
        <button type="button" class="primary" id="save-file">Завантажити файл</button>
      </div>
    </div>
    <p class="big" id="decoded"></p>
    <p id="status" class="status" role="status"></p>
    <div id="preview"></div>
  `);

  const status = $("#status");
  let file = null;
  let base64 = "";

  function showEncoded() {
    if (!file) return;
    const uri = root.querySelector("input[name=format]:checked").value === "uri";
    $("#encoded").value = uri ? `data:${file.type || "application/octet-stream"};base64,${base64}` : base64;
    $("#encoded-info").textContent = `${file.name}: ${fmtBytes(file.size)} → ${fmtBytes($("#encoded").value.length)} тексту`;
  }

  $("file-drop").addEventListener("files", async (event) => {
    [file] = event.detail;
    base64 = bytesToBase64(new Uint8Array(await file.arrayBuffer()));
    $("#save-text").disabled = false;
    showEncoded();
  });

  root.addEventListener("change", (event) => {
    if (event.target.name === "format") showEncoded();
  });

  $("#save-text").addEventListener("click", () => download($("#encoded").value, `${file.name}.txt`));

  function parseSource() {
    const text = $("#source").value.trim();
    const uri = text.match(/^data:([^;,]*)(;[^,]*)?,(.*)$/s);
    if (!uri) {
      const bytes = base64ToBytes(text);
      return { type: sniff(bytes), bytes };
    }
    const isBase64 = (uri[2] || "").includes(";base64");
    const bytes = isBase64 ? base64ToBytes(uri[3]) : new TextEncoder().encode(decodeURIComponent(uri[3]));
    return { type: uri[1], bytes };
  }

  $("#source").addEventListener("input", () => {
    say(status, "");
    say($("#decoded"), "");
    $("#preview").innerHTML = "";
    try {
      const { type, bytes } = parseSource();
      if (!bytes.length) return;
      if (type && extensions[type]) $("#filename").value = $("#filename").value.replace(/(\.[^.]+)?$/, `.${extensions[type]}`);
      say($("#decoded"), `${type ? `${type}, ` : ""}${fmtBytes(bytes.length)}`);
      if (type.startsWith("image/")) {
        const url = URL.createObjectURL(new Blob([bytes], { type }));
        $("#preview").innerHTML = `<img class="preview" src="${escapeHtml(url)}" alt="Картинка з Base64">`;
      }
    } catch (error) {
      say(status, error.message, "error");
    }
  });

  $("#save-file").addEventListener("click", () => {
    try {
      const { type, bytes } = parseSource();
      if (!bytes.length) {
        say(status, "Встав Base64 в поле вище.", "error");
        return;
      }
      download(new Blob([bytes], { type: type || "application/octet-stream" }), $("#filename").value.trim() || "file");
    } catch (error) {
      say(status, error.message, "error");
    }
  });
}
