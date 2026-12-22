import { render, say, download, escapeHtml } from "/js/ui.js";
import { canvasBlob } from "/js/lib/image.js";

const code128 = "212222 222122 222221 121223 121322 131222 122213 122312 132212 221213 221312 231212 112232 122132 122231 113222 123122 123221 223211 221132 221231 213212 223112 312131 311222 321122 321221 312212 322112 322211 212123 212321 232121 111323 131123 131321 112313 132113 132311 211313 231113 231311 112133 112331 132131 113123 113321 133121 313121 211331 231131 213113 213311 213131 311123 311321 331121 312113 312311 332111 314111 221411 431111 111224 111422 121124 121421 141122 141221 112214 112412 122114 122411 142112 142211 241211 221114 413111 241112 134111 111242 121142 121241 114212 124112 124211 411212 421112 421211 212141 214121 412121 111143 111341 131141 114113 114311 411113 411311 113141 114131 311141 411131 211412 211214 211232 2331112".split(" ");
const eanLeft = ["0001101", "0011001", "0010011", "0111101", "0100011", "0110001", "0101111", "0111011", "0110111", "0001011"];
const eanRight = eanLeft.map((code) => [...code].map((bit) => (bit === "1" ? "0" : "1")).join(""));
const eanEven = eanRight.map((code) => [...code].reverse().join(""));
const parity = ["LLLLLL", "LLGLGG", "LLGGLG", "LLGGGL", "LGLLGG", "LGGLLG", "LGGGLL", "LGLGLG", "LGLGGL", "LGGLGL"];

function widthsToBits(widths) {
  return [...widths].map((w, i) => (i % 2 ? "0" : "1").repeat(Number(w))).join("");
}

function encode128(text) {
  if (!/^[\x20-\x7e]+$/.test(text)) throw new Error("Code 128 вміє тільки латиницю,цифри і звичайні знаки");
  const values = [];
  let set = null;
  let i = 0;
  while (i < text.length) {
    const digits = text.slice(i).match(/^\d+/)?.[0].length ?? 0;
    if (digits >= 4 || (digits >= 2 && set === "C")) {
      if (set !== "C") values.push(set ? 99 : 105);
      set = "C";
      const even = digits - (digits % 2);
      for (let j = 0; j < even; j += 2) values.push(Number(text.slice(i + j, i + j + 2)));
      i += even;
    } else {
      if (set !== "B") values.push(set ? 100 : 104);
      set = "B";
      values.push(text.charCodeAt(i) - 32);
      i++;
    }
  }
  const checksum = values.reduce((sum, value, index) => sum + value * (index || 1), 0) % 103;
  return [...values, checksum, 106].map((value) => widthsToBits(code128[value])).join("");
}

function encodeEan(text) {
  const digits = text.replace(/\s/g, "");
  if (!/^\d{12,13}$/.test(digits)) throw new Error("EAN-13 це 12 цифр (останню порахую сам) чі всі 13");
  const check = (10 - ([...digits.slice(0, 12)].reduce((sum, d, i) => sum + Number(d) * (i % 2 ? 3 : 1), 0) % 10)) % 10;
  if (digits.length === 13 && Number(digits[12]) !== check) throw new Error(`контрольна цифра має бути ${check},а не ${digits[12]}`);
  const full = digits.slice(0, 12) + check;
  const pattern = parity[Number(full[0])];
  const left = [...full.slice(1, 7)].map((d, i) => (pattern[i] === "L" ? eanLeft : eanEven)[Number(d)]).join("");
  const right = [...full.slice(7)].map((d) => eanRight[Number(d)]).join("");
  return { bits: `101${left}01010${right}101`, text: full };
}

export default function (root) {
  const $ = render(root, `
    <div class="row">
      <div class="field narrow"><label for="type">тип</label><select id="type"><option value="128">Code 128</option><option value="ean">EAN-13</option></select></div>
      <div class="field"><label for="value">шо закодувати</label><input id="value" type="text" class="mono" value="ROOFNYAK-200" autocomplete="off"></div>
    </div>
    <div class="row">
      <div class="field narrow"><label for="height">висота,px</label><input id="height" type="number" min="20" max="600" value="120"></div>
      <div class="field narrow"><label for="module">ширина смужки,px</label><input id="module" type="number" min="1" max="10" value="3"></div>
    </div>
    <p id="status" class="status" role="status"></p>
    <canvas id="preview" class="preview"></canvas>
    <div class="actions"><button type="button" class="primary" id="png">завантажити PNG</button><button type="button" id="svg">завантажити SVG</button></div>
  `);

  let current = null;

  function build() {
    const value = $("#value").value;
    if ($("#type").value === "ean") return encodeEan(value);
    return { bits: encode128(value), text: value };
  }

  function draw(canvas) {
    const module = Number($("#module").value);
    const height = Number($("#height").value);
    const quiet = 10 * module;
    canvas.width = current.bits.length * module + quiet * 2;
    canvas.height = height + 28;
    const context = canvas.getContext("2d");
    context.fillStyle = "#fff";
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.fillStyle = "#000";
    [...current.bits].forEach((bit, i) => bit === "1" && context.fillRect(quiet + i * module, 0, module, height));
    context.font = "18px ui-monospace, monospace";
    context.textAlign = "center";
    context.fillText(current.text, canvas.width / 2, height + 21);
  }

  function update() {
    say($("#status"), "");
    try {
      current = build();
      draw($("#preview"));
    } catch (error) {
      current = null;
      say($("#status"), error.message, "error");
    }
  }

  $("#png").addEventListener("click", async () => {
    if (!current) return;
    const canvas = document.createElement("canvas");
    draw(canvas);
    download(await canvasBlob(canvas), "barcode.png");
  });

  $("#svg").addEventListener("click", () => {
    if (!current) return;
    const module = Number($("#module").value);
    const height = Number($("#height").value);
    const quiet = 10 * module;
    const width = current.bits.length * module + quiet * 2;
    const bars = [...current.bits].map((bit, i) => (bit === "1" ? `<rect x="${quiet + i * module}" width="${module}" height="${height}"/>` : "")).join("");
    download(`<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height + 28}" viewBox="0 0 ${width} ${height + 28}"><rect width="100%" height="100%" fill="#fff"/><g fill="#000">${bars}</g><text x="${width / 2}" y="${height + 21}" font-family="monospace" font-size="18" text-anchor="middle">${escapeHtml(current.text)}</text></svg>`, "barcode.svg", "image/svg+xml");
  });

  root.addEventListener("input", update);
  update();
}
