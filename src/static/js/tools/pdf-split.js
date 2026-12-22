import { render, say, download, stored, store } from "/js/ui.js";
import { createResult } from "/js/lib/result.js";
import { openPdf, pagesLabel, parseRanges } from "/js/lib/pdf.js";
import { baseName } from "/js/lib/image.js";
import { plural } from "/js/lib/plural.js";

const modes = [
  ["extract", "Один PDF з вибраних сторінок"],
  ["ranges", "Кожен діапазон окремим файлом"],
  ["pages", "Кожну сторінку окремим файлом"],
];

export default function (root) {
  const saved = stored("pdf-split.mode", "extract");
  const $ = render(root, `
    <file-drop accept="application/pdf,.pdf"></file-drop>
    <p id="info"></p>
    <div class="field">
      <label for="ranges">Сторінки</label>
      <input id="ranges" type="text" placeholder="1-3, 5, 8-" autocomplete="off">
      <p class="hint" id="ranges-hint"></p>
    </div>
    <fieldset>
      <legend>Що зробити</legend>
      <div class="options">
        ${modes.map(([id, label]) => `<label class="check"><input type="radio" name="mode" value="${id}"${id === saved ? " checked" : ""}> ${label}</label>`).join("")}
      </div>
    </fieldset>
    <div class="actions">
      <button type="button" class="primary" id="split" disabled>Розділити і завантажити</button>
    </div>
    <p id="status" class="status" role="status"></p>
    <div id="result"></div>
  `);

  const status = $("#status");
  const card = createResult($("#result"));
  let source = null;

  function mode() {
    return root.querySelector("input[name=mode]:checked").value;
  }

  function updateHint() {
    $("#ranges-hint").textContent = mode() === "pages" ? "Якщо залишити порожнім, кожна сторінка піде окремим файлом." : "";
    store("pdf-split.mode", mode());
  }

  $("file-drop").addEventListener("files", async (event) => {
    const [file] = event.detail;
    say(status, "");
    try {
      source = { file, pdf: await openPdf(file) };
      $("#info").textContent = `${file.name}: ${pagesLabel(source.pdf.getPageCount())}.`;
      $("#split").disabled = false;
    } catch (error) {
      source = null;
      $("#info").textContent = "";
      $("#split").disabled = true;
      say(status, error.message, "error");
    }
  });

  root.addEventListener("change", (event) => {
    if (event.target.name === "mode") updateHint();
  });

  $("#split").addEventListener("click", async () => {
    const count = source.pdf.getPageCount();
    const text = $("#ranges").value;
    let groups;
    try {
      groups = mode() === "pages" && !text.trim() ? [Array.from({ length: count }, (_, i) => i)] : parseRanges(text, count);
    } catch (error) {
      say(status, error.message, "error");
      return;
    }

    const { PDFDocument } = await import("/vendor/pdf-lib.js");
    const build = async (indices) => {
      const part = await PDFDocument.create({ updateMetadata: false });
      const pages = await part.copyPages(source.pdf, indices);
      pages.forEach((page) => part.addPage(page));
      return part.save();
    };
    const name = baseName(source.file.name);
    const label = (indices) => (indices.length === 1 ? `${indices[0] + 1}` : `${indices[0] + 1}-${indices[indices.length - 1] + 1}`);

    say(status, "Розділяю…");
    if (mode() === "extract") {
      const indices = groups.flat();
      const blob = new Blob([await build(indices)], { type: "application/pdf" });
      say(status, "");
      card.show({ blob, name: `${name}-pages.pdf`, title: `витягнуто ${pagesLabel(indices.length)}`, rows: [["з файлу", source.file.name], ["сторінки", indices.map((index) => index + 1).join(", ")], ["розмір", fmtBytes(blob.size)]] });
      download(blob, `${name}-pages.pdf`);
      return;
    }

    const parts = mode() === "pages" ? groups.flat().map((index) => [index]) : groups;
    const { zipSync } = await import("/vendor/fflate.js");
    const entries = {};
    for (const indices of parts) {
      let entry = `${name}-${label(indices)}.pdf`;
      for (let n = 2; entry in entries; n++) entry = `${name}-${label(indices)}-${n}.pdf`;
      entries[entry] = [await build(indices), { level: 0 }];
    }
    const blob = new Blob([zipSync(entries)], { type: "application/zip" });
    say(status, "");
    card.show({ blob, name: `${name}.zip`, title: `розділено на ${parts.length} ${plural(parts.length, "файл", "файли", "файлів")}`, rows: [["з файлу", source.file.name], ["файли", Object.keys(entries).slice(0, 8).join(", ") + (parts.length > 8 ? ` і ще ${parts.length - 8}` : "")], ["архів", fmtBytes(blob.size)]] });
    download(blob, `${name}.zip`);
  });

  updateHint();
}
