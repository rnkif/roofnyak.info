import { render, say, download, escapeHtml, fmtBytes } from "/js/ui.js";
import { openPdf, pagesLabel } from "/js/lib/pdf.js";
import { baseName } from "/js/lib/image.js";

const fields = [
  ["Title", "title", "Назва", "getTitle"],
  ["Author", "author", "Автор", "getAuthor"],
  ["Subject", "subject", "Тема", "getSubject"],
  ["Keywords", "keywords", "Ключові слова", "getKeywords"],
  ["Creator", "creator", "Програма, в якій створено", "getCreator"],
  ["Producer", "producer", "Програма, яка зробила PDF", "getProducer"],
];

const dateFormat = new Intl.DateTimeFormat("uk-UA", { dateStyle: "long", timeStyle: "short" });

export default function (root) {
  const $ = render(root, `
    <file-drop accept="application/pdf,.pdf"></file-drop>
    <div id="editor" hidden>
      <p class="big" id="info"></p>
      ${fields.map(([, id, label]) => `
        <div class="field">
          <label for="${id}">${label}</label>
          <input id="${id}" type="text" autocomplete="off">
        </div>`).join("")}
      <dl class="kv" id="dates"></dl>
      <label class="check"><input type="checkbox" id="keep-dates" checked> Залишити дати</label>
      <p class="hint" id="xmp" hidden>У файлі є ще блок XMP-метаданих. При збереженні він прибирається, бо там дублюються ті самі дані.</p>
      <div class="actions">
        <button type="button" class="primary" id="save">Зберегти копію</button>
        <button type="button" id="clear">Прибрати все і завантажити</button>
      </div>
    </div>
    <p id="status" class="status" role="status"></p>
  `);

  const status = $("#status");
  let file = null;

  async function save(clearAll) {
    const { PDFName, PDFHexString } = await import("/vendor/pdf-lib.js");
    const pdf = await openPdf(file);
    const info = pdf.getInfoDict();
    for (const [key, id] of fields) {
      const value = $(`#${id}`).value.trim();
      if (clearAll || !value) info.delete(PDFName.of(key));
      else info.set(PDFName.of(key), PDFHexString.fromText(value));
    }
    if (clearAll || !$("#keep-dates").checked) {
      info.delete(PDFName.of("CreationDate"));
      info.delete(PDFName.of("ModDate"));
    }
    pdf.catalog.delete(PDFName.of("Metadata"));
    download(new Blob([await pdf.save()], { type: "application/pdf" }), `${baseName(file.name)}-clean.pdf`);
    say(status, "Готово.", "ok");
  }

  $("file-drop").addEventListener("files", async (event) => {
    [file] = event.detail;
    say(status, "");
    let pdf;
    try {
      pdf = await openPdf(file);
    } catch (error) {
      $("#editor").hidden = true;
      say(status, error.message, "error");
      return;
    }
    const { PDFName } = await import("/vendor/pdf-lib.js");
    $("#info").textContent = `${file.name}: ${pagesLabel(pdf.getPageCount())}.`;
    for (const [, id, , getter] of fields) $(`#${id}`).value = pdf[getter]() ?? "";
    const dates = [
      ["Створено", pdf.getCreationDate()],
      ["Змінено", pdf.getModificationDate()],
    ];
    $("#dates").innerHTML = dates.map(([label, date]) => `<dt>${label}</dt><dd>${date ? escapeHtml(dateFormat.format(date)) : "-"}</dd>`).join("");
    const { width, height } = pdf.getPage(0).getSize();
    const mm = (points) => Math.round((points / 72) * 25.4);
    const paper = [["A4", 210, 297], ["A5", 148, 210], ["A3", 297, 420], ["Letter", 216, 279]].find(([, w, h]) => [mm(width), mm(height)].sort((a, b) => a - b).every((side, i) => Math.abs(side - [w, h][i]) <= 2));
    const version = new TextDecoder().decode(new Uint8Array(await file.slice(0, 16).arrayBuffer())).match(/%PDF-(\d\.\d)/)?.[1];
    $("#dates").insertAdjacentHTML("beforeend", [
      ["розмір файлу", fmtBytes(file.size)],
      ["сторінка", `${mm(width)} × ${mm(height)} мм${paper ? `,${paper[0]}` : ""}`],
      ["версія PDF", version ?? "-"],
    ].map(([label, value]) => `<dt>${label}</dt><dd>${escapeHtml(value)}</dd>`).join(""));
    $("#xmp").hidden = !pdf.catalog.has(PDFName.of("Metadata"));
    $("#editor").hidden = false;
  });

  $("#save").addEventListener("click", () => save(false));
  $("#clear").addEventListener("click", () => save(true));
}
