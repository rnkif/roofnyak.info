import { render, say, fmtBytes, fmtSeconds, stored, store } from "/js/ui.js";
import { createResult } from "/js/lib/result.js";
import { baseName } from "/js/lib/image.js";

const levels = [
  ["screen", "сильно,72 dpi,для екрану"],
  ["ebook", "нормально,150 dpi"],
  ["printer", "легко,300 dpi,для друку"],
];

function compress(bytes, args) {
  return new Promise((resolve, reject) => {
    const worker = new Worker("/js/lib/ghostscript-worker.js", { type: "module" });
    worker.onmessage = ({ data }) => {
      worker.terminate();
      if (data.error) reject(new Error(data.error));
      else resolve(data.output);
    };
    worker.onerror = (event) => {
      worker.terminate();
      reject(new Error(event.message || "воркер впав"));
    };
    worker.postMessage({ bytes, args }, [bytes.buffer]);
  });
}

export default function (root) {
  const saved = stored("pdf-compress.level", "ebook");
  const $ = render(root, `
    <file-drop accept="application/pdf,.pdf"></file-drop>
    <fieldset>
      <legend>як сильно жати</legend>
      <div class="options">${levels.map(([id, label]) => `<label class="check"><input type="radio" name="level" value="${id}"${id === saved ? " checked" : ""}> ${label}</label>`).join("")}</div>
    </fieldset>
    <label class="check"><input type="checkbox" id="gray"> зробити чорно-білим</label>
    <p id="status" class="status" role="status"></p>
    <div id="result"></div>
  `);

  const status = $("#status");
  const card = createResult($("#result"));
  let file;
  let generation = 0;

  async function run() {
    if (!file) return;
    const current = ++generation;
    const level = root.querySelector("input[name=level]:checked").value;
    store("pdf-compress.level", level);
    const args = ["-sDEVICE=pdfwrite", "-dCompatibilityLevel=1.5", `-dPDFSETTINGS=/${level}`, "-dNOPAUSE", "-dBATCH", "-dSAFER", "-dDetectDuplicateImages=true", "-dCompressFonts=true", "-dSubsetFonts=true"];
    if ($("#gray").checked) args.push("-sColorConversionStrategy=Gray", "-dProcessColorModel=/DeviceGray");
    card.hide();
    const started = performance.now();
    say(status, "жму… великі файли можуть думати хвилину");
    try {
      const result = await compress(new Uint8Array(await file.arrayBuffer()), args);
      if (current !== generation) return;
      say(status, "");
      const blob = new Blob([result], { type: "application/pdf" });
      const percent = Math.round((1 - result.length / file.size) * 100);
      card.show({
        blob,
        name: `${baseName(file.name)}-small.pdf`,
        title: `${fmtBytes(file.size)} → ${fmtBytes(result.length)}${percent > 0 ? ` (−${percent}%)` : ""}`,
        rows: [
          ["файл", file.name],
          ["рівень", levels.find(([id]) => id === level)[1]],
          ["кольори", $("#gray").checked ? "чорно-білі" : "як були"],
          ["зекономлено", percent > 0 ? fmtBytes(file.size - result.length) : "нічого,цей PDF і так стиснутий"],
          ["стиснуто за", fmtSeconds((performance.now() - started) / 1000)],
        ],
      });
    } catch (error) {
      if (current !== generation) return;
      say(status, /password|encrypt/i.test(error.message) ? "PDF під паролем,спочатку зніми пароль" : `не вийшло: ${error.message}`, "error");
    }
  }

  $("file-drop").addEventListener("files", (event) => {
    [file] = event.detail;
    run();
  });
  root.addEventListener("change", (event) => {
    if (event.target.matches("input[name=level], #gray")) run();
  });
}
