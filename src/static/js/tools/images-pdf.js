import { render, say, download, fmtBytes, stored, store } from "/js/ui.js";
import { createResult } from "/js/lib/result.js";
import { loadImage, canvasBlob } from "/js/lib/image.js";
import { orderedFiles } from "/js/lib/file-order.js";
import { pagesLabel } from "/js/lib/pdf.js";

const sizes = [
  ["auto", "A4, за орієнтацією картинки"],
  ["portrait", "A4 книжкова"],
  ["landscape", "A4 альбомна"],
  ["image", "Як розмір картинки"],
];
const margins = [0, 10, 20];
const a4 = [595.28, 841.89];
const pointsPerMm = 72 / 25.4;

function jpegOrientation(bytes) {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  let offset = 2;
  while (offset + 4 < view.byteLength) {
    const marker = view.getUint16(offset);
    if (marker === 0xffe1 && view.getUint32(offset + 4) === 0x45786966) {
      const tiff = offset + 10;
      const little = view.getUint16(tiff) === 0x4949;
      const ifd = tiff + view.getUint32(tiff + 4, little);
      for (let i = 0; i < view.getUint16(ifd, little); i++) {
        const entry = ifd + 2 + i * 12;
        if (view.getUint16(entry, little) === 0x0112) return view.getUint16(entry + 8, little);
      }
      return 1;
    }
    if ((marker & 0xff00) !== 0xff00 || marker === 0xffda) return 1;
    offset += 2 + view.getUint16(offset + 2);
  }
  return 1;
}

async function embed(pdf, file) {
  const bytes = new Uint8Array(await file.arrayBuffer());
  if (file.type === "image/png") return pdf.embedPng(bytes);
  if (file.type === "image/jpeg" && jpegOrientation(bytes) === 1) return pdf.embedJpg(bytes);
  const image = await loadImage(file);
  const canvas = document.createElement("canvas");
  canvas.width = image.naturalWidth;
  canvas.height = image.naturalHeight;
  const context = canvas.getContext("2d");
  context.fillStyle = "#ffffff";
  context.fillRect(0, 0, canvas.width, canvas.height);
  context.drawImage(image, 0, 0);
  return pdf.embedJpg(await (await canvasBlob(canvas, "image/jpeg", 0.92)).arrayBuffer());
}

export default function (root) {
  const savedSize = stored("images-pdf.size", "auto");
  const savedMargin = stored("images-pdf.margin", 10);
  const $ = render(root, `
    <file-drop accept="image/*" multiple paste></file-drop>
    <ul class="files" id="files"></ul>
    <div class="row">
      <div class="field">
        <label for="size">Розмір сторінки</label>
        <select id="size">
          ${sizes.map(([id, label]) => `<option value="${id}"${id === savedSize ? " selected" : ""}>${label}</option>`).join("")}
        </select>
      </div>
      <div class="field">
        <label for="margin">Поля</label>
        <select id="margin">
          ${margins.map((mm) => `<option value="${mm}"${mm === savedMargin ? " selected" : ""}>${mm ? `${mm} мм` : "Без полів"}</option>`).join("")}
        </select>
      </div>
    </div>
    <div class="actions">
      <button type="button" class="primary" id="make" disabled>Зробити PDF</button>
    </div>
    <p id="status" class="status" role="status"></p>
    <div id="result"></div>
  `);

  const status = $("#status");
  const card = createResult($("#result"));
  const files = orderedFiles($("#files"), (item) => fmtBytes(item.file.size), (items) => {
    $("#make").disabled = !items.length;
  });

  $("file-drop").addEventListener("files", (event) => {
    say(status, "");
    files.add(event.detail.map((file) => ({ file })));
  });

  $("#make").addEventListener("click", async () => {
    const size = $("#size").value;
    const margin = Number($("#margin").value) * pointsPerMm;
    store("images-pdf.size", size);
    store("images-pdf.margin", Number($("#margin").value));
    $("#make").disabled = true;
    card.hide();
    say(status, "збираю PDF…");

    const { PDFDocument } = await import("/vendor/pdf-lib.js");
    const pdf = await PDFDocument.create({ updateMetadata: false });
    for (const { file } of files.items) {
      let image;
      try {
        image = await embed(pdf, file);
      } catch {
        say(status, `Не вдалося додати ${file.name}. Спробуй зберегти його як JPG або PNG.`, "error");
        $("#make").disabled = false;
        return;
      }
      const landscape = size === "landscape" || (size === "auto" && image.width > image.height);
      const [pageWidth, pageHeight] =
        size === "image" ? [image.width * 0.75 + margin * 2, image.height * 0.75 + margin * 2] : landscape ? [a4[1], a4[0]] : a4;
      const scale = Math.min((pageWidth - margin * 2) / image.width, (pageHeight - margin * 2) / image.height);
      const width = image.width * scale;
      const height = image.height * scale;
      const page = pdf.addPage([pageWidth, pageHeight]);
      page.drawImage(image, { x: (pageWidth - width) / 2, y: (pageHeight - height) / 2, width, height });
    }
    const blob = new Blob([await pdf.save()], { type: "application/pdf" });
    say(status, "");
    card.show({
      blob,
      name: "images.pdf",
      title: `готово: ${pagesLabel(pdf.getPageCount())}`,
      rows: [
        ["картинок", files.items.length],
        ["сторінка", $("#size").selectedOptions[0].textContent],
        ["поля", $("#margin").selectedOptions[0].textContent],
        ["було разом", fmtBytes(files.items.reduce((sum, item) => sum + item.file.size, 0))],
        ["PDF", fmtBytes(blob.size)],
      ],
    });
    download(blob, "images.pdf");
    $("#make").disabled = false;
  });
}
