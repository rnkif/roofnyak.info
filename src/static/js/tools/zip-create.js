import { render, say, download, fmtBytes, escapeHtml, stored, store, fmtSeconds } from "/js/ui.js";
import { createResult } from "/js/lib/result.js";

const levels = [
  [6, "Звичайне"],
  [9, "Максимальне"],
  [0, "Без стиснення"],
];

export default function (root) {
  const savedLevel = stored("zip-create.level", 6);
  const $ = render(root, `
    <file-drop multiple></file-drop>
    <ul class="files" id="files"></ul>
    <div class="row">
      <div class="field">
        <label for="name">Назва архіву</label>
        <input id="name" type="text" value="archive.zip" autocomplete="off" spellcheck="false">
      </div>
      <div class="field">
        <label for="level">Стиснення</label>
        <select id="level">
          ${levels.map(([level, label]) => `<option value="${level}"${level === savedLevel ? " selected" : ""}>${label}</option>`).join("")}
        </select>
      </div>
    </div>
    <div class="actions">
      <button type="button" class="primary" id="create" disabled>Створити ZIP</button>
    </div>
    <p id="status" class="status" role="status"></p>
    <div id="result"></div>
  `);

  const list = $("#files");
  const status = $("#status");
  const card = createResult($("#result"));
  const files = [];

  function draw() {
    list.innerHTML = files
      .map((file, i) => `<li><span>${escapeHtml(file.name)}</span><span class="muted">${fmtBytes(file.size)}</span><button type="button" class="link" data-remove="${i}">Прибрати</button></li>`)
      .join("");
    $("#create").disabled = !files.length;
  }

  $("file-drop").addEventListener("files", (event) => {
    files.push(...event.detail);
    say(status, "");
    draw();
  });

  list.addEventListener("click", (event) => {
    const button = event.target.closest("[data-remove]");
    if (!button) return;
    files.splice(Number(button.dataset.remove), 1);
    draw();
  });

  $("#create").addEventListener("click", async () => {
    const level = Number($("#level").value);
    store("zip-create.level", level);
    $("#create").disabled = true;
    card.hide();
    const started = performance.now();
    say(status, "пакую…");
    const { zipSync } = await import("/vendor/fflate.js");
    const entries = {};
    for (const file of files) {
      let name = file.name;
      for (let n = 2; name in entries; n++) name = file.name.replace(/(\.[^.]+)?$/, `-${n}$1`);
      entries[name] = [new Uint8Array(await file.arrayBuffer()), { level, mtime: file.lastModified }];
    }
    const archive = zipSync(entries);
    const name = $("#name").value.trim() || "archive.zip";
    const blob = new Blob([archive], { type: "application/zip" });
    const fileName = name.toLowerCase().endsWith(".zip") ? name : `${name}.zip`;
    const total = files.reduce((sum, file) => sum + file.size, 0);
    say(status, "");
    card.show({
      blob,
      name: fileName,
      title: `${fmtBytes(total)} → ${fmtBytes(archive.length)}${total ? ` (${Math.round((archive.length / total) * 100)}%)` : ""}`,
      rows: [
        ["файлів", files.length],
        ["стиснення", level ? `рівень ${level}` : "без стиснення"],
        ["було", fmtBytes(total)],
        ["архів", fmtBytes(archive.length)],
        ["за", fmtSeconds((performance.now() - started) / 1000)],
      ],
    });
    download(blob, fileName);
    $("#create").disabled = false;
  });
}
