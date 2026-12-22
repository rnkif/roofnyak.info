import { render, say, download, fmtBytes, fmtSeconds } from "/js/ui.js";
import { createResult } from "/js/lib/result.js";
import { openPdf, pagesLabel } from "/js/lib/pdf.js";
import { orderedFiles } from "/js/lib/file-order.js";

export default function (root) {
  const $ = render(root, `
    <file-drop accept="application/pdf,.pdf" multiple></file-drop>
    <ul class="files" id="files"></ul>
    <div class="actions">
      <button type="button" class="primary" id="merge" disabled>Об'єднати і завантажити</button>
    </div>
    <p id="status" class="status" role="status"></p>
    <div id="result"></div>
  `);

  const status = $("#status");
  const card = createResult($("#result"));
  const files = orderedFiles($("#files"), (item) => `${pagesLabel(item.pdf.getPageCount())}, ${fmtBytes(item.file.size)}`, (items) => {
    $("#merge").disabled = items.length < 2;
  });

  $("file-drop").addEventListener("files", async (event) => {
    say(status, "");
    const added = [];
    for (const file of event.detail) {
      try {
        added.push({ file, pdf: await openPdf(file) });
      } catch (error) {
        say(status, error.message, "error");
      }
    }
    files.add(added);
  });

  $("#merge").addEventListener("click", async () => {
    $("#merge").disabled = true;
    card.hide();
    const started = performance.now();
    say(status, "об'єдную…");
    const { PDFDocument } = await import("/vendor/pdf-lib.js");
    const merged = await PDFDocument.create({ updateMetadata: false });
    for (const { pdf } of files.items) {
      const pages = await merged.copyPages(pdf, pdf.getPageIndices());
      pages.forEach((page) => merged.addPage(page));
    }
    const blob = new Blob([await merged.save()], { type: "application/pdf" });
    const before = files.items.reduce((sum, item) => sum + item.file.size, 0);
    say(status, "");
    card.show({
      blob,
      name: "merged.pdf",
      title: `готово: ${pagesLabel(merged.getPageCount())} в одному PDF`,
      rows: [
        ["файлів об'єднано", files.items.length],
        ["сторінок", merged.getPageCount()],
        ["було разом", fmtBytes(before)],
        ["вийшло", fmtBytes(blob.size)],
        ["за", fmtSeconds((performance.now() - started) / 1000)],
      ],
    });
    download(blob, "merged.pdf");
    $("#merge").disabled = false;
  });
}
