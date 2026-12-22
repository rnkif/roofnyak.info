import { render, say, download, fmtBytes, escapeHtml, facts } from "/js/ui.js";
import { plural } from "/js/lib/plural.js";

export default function (root) {
  const $ = render(root, `
    <file-drop accept=".zip,application/zip,application/x-zip-compressed"></file-drop>
    <p id="status" class="status" role="status"></p>
    <p class="big" id="headline"></p>
    <dl class="kv" id="facts"></dl>
    <ul class="files" id="files"></ul>
  `);

  const list = $("#files");
  const status = $("#status");
  let entries = [];

  $("file-drop").addEventListener("files", async (event) => {
    const [file] = event.detail;
    list.innerHTML = "";
    $("#headline").textContent = "";
    $("#facts").innerHTML = "";
    say(status, "розпаковую…");
    const { unzipSync } = await import("/vendor/fflate.js");
    let files;
    try {
      files = unzipSync(new Uint8Array(await file.arrayBuffer()));
    } catch {
      say(status, `Не вдалося розпакувати ${file.name}. Архів пошкоджений, зашифрований паролем або це не ZIP.`, "error");
      return;
    }
    entries = Object.entries(files).filter(([name]) => !name.endsWith("/"));
    if (!entries.length) {
      say(status, "Архів порожній.");
      return;
    }
    const total = entries.reduce((sum, [, data]) => sum + data.length, 0);
    say(status, "");
    $("#headline").textContent = `${entries.length} ${plural(entries.length, "файл", "файли", "файлів")} · ${fmtBytes(total)}`;
    const folders = new Set(entries.map(([name]) => name.split("/").slice(0, -1).join("/")).filter(Boolean)).size;
    facts($("#facts"), [
      ["архів", `${file.name},${fmtBytes(file.size)}`],
      ["розпаковано", fmtBytes(total)],
      ["стиснення", total ? `${Math.round((file.size / total) * 100)}% від оригіналу` : ""],
      ["папок всередині", folders || "нема"],
    ]);
    list.innerHTML = entries
      .map(([name, data], i) => `<li><span>${escapeHtml(name)}</span><span class="muted">${fmtBytes(data.length)}</span><button type="button" class="link" data-save="${i}">Завантажити</button></li>`)
      .join("");
  });

  list.addEventListener("click", (event) => {
    const button = event.target.closest("[data-save]");
    if (!button) return;
    const [name, data] = entries[Number(button.dataset.save)];
    download(new Blob([data]), name.split("/").pop());
  });
}
