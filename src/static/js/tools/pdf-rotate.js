import { render, say, download, stored, store } from "/js/ui.js";
import { createResult } from "/js/lib/result.js";
import { openPdf, pagesLabel, parseRanges } from "/js/lib/pdf.js";
import { baseName } from "/js/lib/image.js";

const angles = [
  [90, "На 90° за годинниковою"],
  [180, "На 180°"],
  [270, "На 90° проти годинникової"],
];

export default function (root) {
  const saved = stored("pdf-rotate.angle", 90);
  const $ = render(root, `
    <file-drop accept="application/pdf,.pdf"></file-drop>
    <p id="info"></p>
    <div class="field">
      <label for="ranges">Сторінки</label>
      <input id="ranges" type="text" placeholder="1-3, 5, 8-" autocomplete="off">
      <p class="hint">Якщо залишити порожнім, повернуться всі сторінки.</p>
    </div>
    <fieldset>
      <legend>Поворот</legend>
      <div class="options">
        ${angles.map(([angle, label]) => `<label class="check"><input type="radio" name="angle" value="${angle}"${angle === saved ? " checked" : ""}> ${label}</label>`).join("")}
      </div>
    </fieldset>
    <div class="actions">
      <button type="button" class="primary" id="rotate" disabled>Повернути і завантажити</button>
    </div>
    <p id="status" class="status" role="status"></p>
    <div id="result"></div>
  `);

  const status = $("#status");
  const card = createResult($("#result"));
  let source = null;

  $("file-drop").addEventListener("files", async (event) => {
    const [file] = event.detail;
    say(status, "");
    try {
      source = { file, pdf: await openPdf(file) };
      $("#info").textContent = `${file.name}: ${pagesLabel(source.pdf.getPageCount())}.`;
      $("#rotate").disabled = false;
    } catch (error) {
      source = null;
      $("#info").textContent = "";
      $("#rotate").disabled = true;
      say(status, error.message, "error");
    }
  });

  $("#rotate").addEventListener("click", async () => {
    const { degrees } = await import("/vendor/pdf-lib.js");
    const count = source.pdf.getPageCount();
    const angle = Number(root.querySelector("input[name=angle]:checked").value);
    store("pdf-rotate.angle", angle);
    let indices;
    try {
      indices = $("#ranges").value.trim() ? [...new Set(parseRanges($("#ranges").value, count).flat())] : source.pdf.getPageIndices();
    } catch (error) {
      say(status, error.message, "error");
      return;
    }
    const pages = source.pdf.getPages();
    for (const index of indices) {
      const page = pages[index];
      page.setRotation(degrees((page.getRotation().angle + angle) % 360));
    }
    const blob = new Blob([await source.pdf.save()], { type: "application/pdf" });
    const name = `${baseName(source.file.name)}-rotated.pdf`;
    source.pdf = await openPdf(source.file);
    say(status, "");
    card.show({
      blob,
      name,
      title: `повернуто ${indices.length} з ${count} сторінок на ${angle}°`,
      rows: [
        ["файл", source.file.name],
        ["сторінки", indices.length === count ? "всі" : indices.map((index) => index + 1).join(", ")],
        ["кут", `${angle}° за годинниковою`],
        ["розмір", fmtBytes(blob.size)],
      ],
    });
    download(blob, name);
  });
}
