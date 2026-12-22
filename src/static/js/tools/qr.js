import { render, download, escapeHtml, say, facts, fmtBytes } from "/js/ui.js";
import { canvasBlob } from "/js/lib/image.js";

let library;

const escapeWifi = (text) => text.replace(/([\\;,:"])/g, "\\$1");

export default async function (root) {
  const $ = render(root, `
    <fieldset>
      <legend>шо закодувати</legend>
      <div class="options">
        <label class="check"><input type="radio" name="kind" value="text" checked> текст чі посилання</label>
        <label class="check"><input type="radio" name="kind" value="wifi"> вайфай</label>
      </div>
    </fieldset>
    <div id="text-fields" class="field">
      <label for="text">текст</label>
      <textarea id="text" rows="3" placeholder="https://roofnyak.info"></textarea>
    </div>
    <div id="wifi-fields" hidden>
      <div class="row">
        <div class="field"><label for="ssid">назва мережі</label><input id="ssid" type="text" autocomplete="off"></div>
        <div class="field"><label for="password">пароль</label><input id="password" type="text" autocomplete="off"></div>
        <div class="field narrow"><label for="security">захист</label><select id="security"><option value="WPA">WPA/WPA2/WPA3</option><option value="WEP">WEP</option><option value="nopass">без пароля</option></select></div>
      </div>
      <label class="check"><input type="checkbox" id="hidden"> прихована мережа</label>
    </div>
    <div class="row">
      <div class="field narrow"><label for="level">захист від пошкоджень</label><select id="level"><option value="L">L,7%</option><option value="M" selected>M,15%</option><option value="Q">Q,25%</option><option value="H">H,30%</option></select></div>
      <div class="field narrow"><label for="size">розмір PNG,px</label><input id="size" type="number" min="64" max="4096" value="1024"></div>
      <div class="field narrow"><label for="dark">колір</label><input id="dark" type="color" value="#000000"></div>
      <div class="field narrow"><label for="light">фон</label><input id="light" type="color" value="#ffffff"></div>
    </div>
    <canvas id="preview" class="qr-preview"></canvas>
    <p id="status" class="status" role="status"></p>
    <dl class="kv" id="facts"></dl>
    <div class="actions"><button type="button" class="primary" id="png">завантажити PNG</button><button type="button" id="svg">завантажити SVG</button></div>
  `);

  library ??= await import("/vendor/qrcode.js");
  const qrcode = library.default;
  if (qrcode.stringToBytesFuncs?.["UTF-8"]) qrcode.stringToBytes = qrcode.stringToBytesFuncs["UTF-8"];
  let matrix = null;

  function payload() {
    if (root.querySelector("input[name=kind]:checked").value === "text") return $("#text").value;
    const ssid = $("#ssid").value;
    if (!ssid) return "";
    const security = $("#security").value;
    return `WIFI:T:${security};S:${escapeWifi(ssid)};${security === "nopass" ? "" : `P:${escapeWifi($("#password").value)};`}${$("#hidden").checked ? "H:true;" : ""};`;
  }

  function draw(canvas, scale) {
    const margin = 4;
    const count = matrix.length;
    canvas.width = canvas.height = (count + margin * 2) * scale;
    const context = canvas.getContext("2d");
    context.fillStyle = $("#light").value;
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.fillStyle = $("#dark").value;
    matrix.forEach((row, y) => row.forEach((dark, x) => dark && context.fillRect((x + margin) * scale, (y + margin) * scale, scale, scale)));
  }

  function update() {
    const isText = root.querySelector("input[name=kind]:checked").value === "text";
    $("#text-fields").hidden = !isText;
    $("#wifi-fields").hidden = isText;
    const data = payload();
    say($("#status"), "");
    facts($("#facts"), []);
    if (!data) {
      matrix = null;
      $("#preview").width = $("#preview").height = 0;
      return;
    }
    try {
      const qr = qrcode(0, $("#level").value);
      qr.addData(data, "Byte");
      qr.make();
      const count = qr.getModuleCount();
      matrix = Array.from({ length: count }, (_, y) => Array.from({ length: count }, (_, x) => qr.isDark(y, x)));
      draw($("#preview"), 8);
      facts($("#facts"), [
        ["версія QR", `${(count - 17) / 4},${count} × ${count} квадратиків`],
        ["даних", fmtBytes(new TextEncoder().encode(data).length)],
        ["захист від пошкоджень", $("#level").selectedOptions[0]?.textContent ?? ""],
        ["PNG", `${$("#size").value} px`],
      ]);
    } catch {
      matrix = null;
      say($("#status"), "забагато тексту для QR,скороти чі знизь захист від пошкоджень", "error");
    }
  }

  $("#png").addEventListener("click", async () => {
    if (!matrix) return;
    const canvas = document.createElement("canvas");
    draw(canvas, Math.max(1, Math.round(Number($("#size").value) / (matrix.length + 8))));
    download(await canvasBlob(canvas), "qr.png");
  });

  $("#svg").addEventListener("click", () => {
    if (!matrix) return;
    const count = matrix.length + 8;
    const path = matrix.flatMap((row, y) => row.map((dark, x) => (dark ? `M${x + 4} ${y + 4}h1v1h-1z` : ""))).join("");
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${count} ${count}" shape-rendering="crispEdges"><rect width="${count}" height="${count}" fill="${escapeHtml($("#light").value)}"/><path d="${path}" fill="${escapeHtml($("#dark").value)}"/></svg>`;
    download(svg, "qr.svg", "image/svg+xml");
  });

  root.addEventListener("input", update);
  update();
}
