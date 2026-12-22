import { render, say, download, facts, fmtBytes } from "/js/ui.js";
import { loadImage, canvasBlob, encodeIco } from "/js/lib/image.js";
import { resample } from "/js/lib/canvas.js";

const files = [
  ["favicon-16x16.png", 16],
  ["favicon-32x32.png", 32],
  ["apple-touch-icon.png", 180],
  ["icon-192.png", 192],
  ["icon-512.png", 512],
];

const snippet = `<link rel="icon" href="/favicon.ico" sizes="48x48">
<link rel="icon" type="image/png" sizes="32x32" href="/favicon-32x32.png">
<link rel="icon" type="image/png" sizes="16x16" href="/favicon-16x16.png">
<link rel="apple-touch-icon" href="/apple-touch-icon.png">
<link rel="manifest" href="/site.webmanifest">`;

const manifest = JSON.stringify(
  {
    icons: [
      { src: "/icon-192.png", sizes: "192x192", type: "image/png" },
      { src: "/icon-512.png", sizes: "512x512", type: "image/png" },
    ],
  },
  null,
  2,
);

export default function (root) {
  const $ = render(root, `
    <file-drop accept="image/*" paste></file-drop>
    <div id="editor" hidden>
      <fieldset>
        <legend>Якщо картинка не квадратна</legend>
        <div class="options">
          <label class="check"><input type="radio" name="fit" value="crop" checked> Обрізати по центру</label>
          <label class="check"><input type="radio" name="fit" value="contain"> Вписати з прозорими полями</label>
        </div>
      </fieldset>
      <div class="row">
        <div class="field narrow">
          <label for="background">Фон для iPhone</label>
          <input id="background" type="color" value="#ffffff">
        </div>
      </div>
      <p class="hint">iPhone не показує прозорість, тому apple-touch-icon отримує суцільний фон.</p>
      <p class="big" id="headline"></p>
      <div class="actions" id="icons"></div>
      <dl class="kv" id="facts"></dl>
      <div class="actions">
        <button type="button" class="primary" id="zip">Завантажити все в ZIP</button>
        <button type="button" id="ico">Завантажити favicon.ico</button>
      </div>
      <div class="field">
        <label for="snippet">Код для &lt;head&gt;</label>
        <textarea id="snippet" rows="5" class="mono" readonly>${snippet.replace(/</g, "&lt;")}</textarea>
      </div>
      <div class="actions">
        <button type="button" data-copy="snippet">Скопіювати</button>
      </div>
    </div>
    <p id="status" class="status" role="status"></p>
  `);

  let image;
  let token;

  function square() {
    const width = image.naturalWidth;
    const height = image.naturalHeight;
    const crop = root.querySelector("input[name=fit]:checked").value === "crop";
    const side = crop ? Math.min(width, height) : Math.max(width, height);
    const canvas = document.createElement("canvas");
    canvas.width = canvas.height = side;
    const context = canvas.getContext("2d");
    if (crop) context.drawImage(image, (width - side) / 2, (height - side) / 2, side, side, 0, 0, side, side);
    else context.drawImage(image, (side - width) / 2, (side - height) / 2);
    return canvas;
  }

  function icon(source, size, background) {
    const scaled = resample(source, size, size);
    if (!background) return scaled;
    const canvas = document.createElement("canvas");
    canvas.width = canvas.height = size;
    const context = canvas.getContext("2d");
    context.fillStyle = background;
    context.fillRect(0, 0, size, size);
    context.drawImage(scaled, 0, 0);
    return canvas;
  }

  function build() {
    const source = square();
    const pngs = files.map(([name, size]) => [name, icon(source, size, name.startsWith("apple") ? $("#background").value : null)]);
    const ico = [16, 32, 48].map((size) => icon(source, size));
    return { pngs, ico };
  }

  function update() {
    const { pngs } = build();
    $("#icons").replaceChildren(
      ...pngs.map(([name, canvas]) => {
        const item = document.createElement("div");
        const caption = document.createElement("p");
        caption.className = "hint";
        caption.textContent = name;
        canvas.className = "preview";
        canvas.style.width = `${Math.min(96, canvas.width)}px`;
        item.append(canvas, caption);
        return item;
      }),
    );
    const current = (token = {});
    $("#headline").textContent = `${pngs.length + 2} файлів для сайту`;
    facts($("#facts"), [["оригінал", `${image.naturalWidth} × ${image.naturalHeight}`], ["рахую розміри", "…"]]);
    (async () => {
      const rows = [["оригінал", `${image.naturalWidth} × ${image.naturalHeight}${image.naturalWidth !== image.naturalHeight ? `,${root.querySelector("input[name=fit]:checked").value === "crop" ? "обрізано" : "вписано"} в квадрат` : ""}`]];
      rows.push(["favicon.ico", `16,32,48 px в одному файлі,${fmtBytes((await encodeIco(build().ico)).size)}`]);
      for (const [name, canvas] of pngs) rows.push([name, `${canvas.width} × ${canvas.height},${fmtBytes((await canvasBlob(canvas)).size)}`]);
      rows.push(["site.webmanifest", "для андроїда і «додати на головний екран»"]);
      if (current === token) facts($("#facts"), rows);
    })();
  }

  root.addEventListener("input", (event) => {
    if (image && event.target.matches("input[name=fit], #background")) update();
  });

  $("#ico").addEventListener("click", async () => download(await encodeIco(build().ico), "favicon.ico"));

  $("#zip").addEventListener("click", async () => {
    const { zipSync, strToU8 } = await import("/vendor/fflate.js");
    const { pngs, ico } = build();
    const entries = {
      "favicon.ico": new Uint8Array(await (await encodeIco(ico)).arrayBuffer()),
      "site.webmanifest": strToU8(manifest),
    };
    for (const [name, canvas] of pngs) entries[name] = new Uint8Array(await (await canvasBlob(canvas)).arrayBuffer());
    download(new Blob([zipSync(entries)], { type: "application/zip" }), "favicon.zip");
  });

  $("file-drop").addEventListener("files", async (event) => {
    try {
      image = await loadImage(event.detail[0]);
    } catch (error) {
      say($("#status"), error.message, "error");
      return;
    }
    say($("#status"), "");
    $("#editor").hidden = false;
    update();
  });
}
