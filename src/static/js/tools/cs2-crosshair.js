import { render, say } from "/js/ui.js";

const alphabet = "ABCDEFGHJKLMNOPQRSTUVWXYZabcdefhijkmnopqrstuvwxyz23456789";
const base = BigInt(alphabet.length);
const styles = ["динамічний хрест", "динамічне коло", "динамічний хрест (старий)", "статичне коло", "статичний хрест", "статичний хрест з відгуком на постріл", "тільки точка", "динамічний квадрат", "статичний квадрат", "статичний квадрат 2"];
const outlines = ["без обводки", "повна обводка", "половинна обводка"];
const sample = "CSvbPubOq37zTGqtsPTP5QTrp5CB4xFXiKRLfzJsm49ZRe";
const clamp = (value, min, max) => Math.min(Math.max(value, min), max);
const checksum = (bytes) => bytes.slice(1).reduce((sum, byte) => sum + byte, 0) & 0xff;

function charsToBytes(chars, length) {
  let big = 0n;
  for (const char of [...chars].reverse()) big = big * base + BigInt(alphabet.indexOf(char));
  const hex = big.toString(16).padStart(length * 2, "0");
  return Array.from({ length }, (_, i) => parseInt(hex.slice(i * 2, i * 2 + 2), 16));
}

function bytesToChars(bytes, count) {
  let total = BigInt(`0x${bytes.map((byte) => byte.toString(16).padStart(2, "0")).join("")}`);
  let out = "";
  for (let i = 0; i < count; i++) {
    out += alphabet[Number(total % base)];
    total /= base;
  }
  return out;
}

function decode(code) {
  const text = code.trim();
  if (new RegExp(`^CS[${alphabet}]{44}$`).test(text)) {
    const bytes = charsToBytes(text.slice(2), 32);
    if (bytes[0] !== checksum(bytes) || bytes[1] !== 1) throw new Error("код битий,перевір шо скопіював весь");
    const screenHeight = bytes[2] | (bytes[3] << 8);
    if (!screenHeight) throw new Error("код битий,перевір шо скопіював весь");
    const bits = bytes[18] | (bytes[19] << 8) | (bytes[20] << 16) | (bytes[21] << 24);
    return {
      style: Math.min(bytes[4] & 0x1f, 9), followRecoil: (bytes[4] & 0x20) > 0, centerDotEnabled: (bytes[4] & 0x40) > 0, tStyleEnabled: (bytes[4] & 0x80) > 0,
      outlineMode: Math.min(bytes[13] >>> 6, 2), red: bytes[5], green: bytes[6], blue: bytes[7], alpha: bytes[8],
      outlineRed: bytes[9], outlineGreen: bytes[10], outlineBlue: bytes[11], outlineAlpha: bytes[12],
      gap: clamp(((bytes[14] | (bytes[15] << 8)) << 16) >> 16, -3840, 3840), length: bytes[16], thickness: Math.min(bytes[13] & 0x3f, 32),
      dynamicSpreadLimit: bytes[17], splitDistance: bits & 0x7f, innerSplitAlpha: Math.min((bits >> 7) & 0x7f, 100) / 100,
      outerSplitAlpha: (Math.min((bits >> 14) & 0x7f, 70) + 30) / 100, splitSizeRatio: Math.min((bits >> 21) & 0x7f, 100) / 100,
      screenHeight: Math.max(screenHeight, 240), scopeDotScale: Math.min((bytes[22] + 10) / 100, 2), scopeDotUseCrosshairColor: ((bits >>> 28) & 1) === 1,
    };
  }
  const legacy = text.replaceAll(/\s/g, "");
  if (!new RegExp(`^CSGO(-?[${alphabet}]{5}){5}$`).test(legacy)) throw new Error("це не схоже на код прицілу CS2 (CS...) чі старий CSGO-...");
  const bytes = charsToBytes(legacy.replace(/CSGO|-/g, ""), 18);
  if (bytes[0] !== checksum(bytes)) throw new Error("код битий,перевір шо скопіював весь");
  if (bytes[1] !== 3 && bytes[1] !== 4) throw new Error("це дуже старий код з CS:GO,його одиниці не переводяться в CS2 точно,налаштуй приціл тут з нуля");
  const bits = bytes[10] | (bytes[11] << 8) | (bytes[12] << 16) | (bytes[13] << 24);
  return {
    style: bytes[2] & 0xf, followRecoil: (bytes[2] & 0x10) > 0, centerDotEnabled: (bytes[2] & 0x40) > 0, tStyleEnabled: (bytes[2] & 0x80) > 0,
    outlineMode: bytes[1] === 4 ? (bytes[13] >> 4) & 3 : (bytes[2] & 0x20) > 0 ? 1 : 0,
    red: bytes[3], green: bytes[4], blue: bytes[5], alpha: bytes[6], outlineRed: 0, outlineGreen: 0, outlineBlue: 0, outlineAlpha: 255,
    gap: bytes[7], length: bytes[8], dynamicSpreadLimit: bytes[9], splitDistance: bits & 0x7f,
    innerSplitAlpha: ((bits >> 7) & 0x1f) / 20, outerSplitAlpha: (((bits >> 12) & 0xf) + 6) / 20, splitSizeRatio: ((bits >> 16) & 0x7f) / 100,
    thickness: (bits >> 23) & 0x1f, screenHeight: Math.max(bytes[14] | (bytes[15] << 8), 240), scopeDotScale: 1, scopeDotUseCrosshairColor: false,
  };
}

function encode(c) {
  const bits =
    clamp(c.splitDistance, 0, 127) |
    (Math.round(clamp(c.innerSplitAlpha, 0, 1) * 100) << 7) |
    ((Math.round(clamp(c.outerSplitAlpha, 0.3, 1) * 100) - 30) << 14) |
    (Math.round(clamp(c.splitSizeRatio, 0, 1) * 100) << 21) |
    (Number(c.scopeDotUseCrosshairColor) << 28);
  const height = clamp(c.screenHeight, 0, 65535);
  const gap = clamp(c.gap, -3840, 3840);
  const bytes = new Array(32).fill(0);
  bytes[1] = 1;
  bytes[2] = height & 0xff;
  bytes[3] = height >> 8;
  bytes[4] = clamp(c.style, 0, 9) | (Number(c.followRecoil) << 5) | (Number(c.centerDotEnabled) << 6) | (Number(c.tStyleEnabled) << 7);
  [c.red, c.green, c.blue, c.alpha, c.outlineRed, c.outlineGreen, c.outlineBlue, c.outlineAlpha].forEach((value, i) => (bytes[5 + i] = clamp(value, 0, 255)));
  bytes[13] = clamp(c.thickness, 0, 32) | (clamp(c.outlineMode, 0, 2) << 6);
  bytes[14] = gap & 0xff;
  bytes[15] = (gap >> 8) & 0xff;
  bytes[16] = clamp(c.length, 0, 255);
  bytes[17] = clamp(c.dynamicSpreadLimit, 0, 255);
  bytes[18] = bits & 0xff;
  bytes[19] = (bits >> 8) & 0xff;
  bytes[20] = (bits >> 16) & 0xff;
  bytes[21] = (bits >>> 24) & 0xff;
  bytes[22] = Math.round(clamp(c.scopeDotScale, 0.1, 2) * 100) - 10;
  bytes[0] = checksum(bytes);
  return `CS${bytesToChars(bytes, 44)}`;
}

function convars(c) {
  return [
    ["cl_crosshairstyle", c.style], ["cl_crosshairsize", c.length], ["cl_crosshairthickness", c.thickness], ["cl_crosshairgap", c.gap],
    ["cl_crosshair_drawoutline", c.outlineMode], ["cl_crosshairdot", Number(c.centerDotEnabled)], ["cl_crosshair_t", Number(c.tStyleEnabled)],
    ["cl_crosshair_recoil", Number(c.followRecoil)], ["cl_crosshaircolor_r", c.red], ["cl_crosshaircolor_g", c.green], ["cl_crosshaircolor_b", c.blue],
    ["cl_crosshaircolor_a", c.alpha], ["cl_crosshairoutline_r", c.outlineRed], ["cl_crosshairoutline_g", c.outlineGreen], ["cl_crosshairoutline_b", c.outlineBlue],
    ["cl_crosshairoutline_a", c.outlineAlpha], ["cl_crosshair_screen_height", c.screenHeight], ["cl_crosshair_dynamic_spread_limit", c.dynamicSpreadLimit],
    ["cl_crosshair_dynamic_splitdist", c.splitDistance], ["cl_crosshair_dynamic_splitalpha_innermod", c.innerSplitAlpha],
    ["cl_crosshair_dynamic_splitalpha_outermod", c.outerSplitAlpha], ["cl_crosshair_dynamic_maxdist_splitratio", c.splitSizeRatio],
    ["cl_ironsight_dot_scale", c.scopeDotScale], ["cl_ironsight_usecrosshaircolor", Number(c.scopeDotUseCrosshairColor)],
  ].map(([name, value]) => `${name} "${value}"`).join("; ");
}

const hex = (r, g, b) => `#${[r, g, b].map((value) => value.toString(16).padStart(2, "0")).join("")}`;

export default function (root) {
  const $ = render(root, `
    <div class="field"><label for="code">код прицілу</label><input id="code" type="text" class="mono" placeholder="CS... чі CSGO-xxxxx-xxxxx-xxxxx-xxxxx-xxxxx" autocomplete="off" spellcheck="false"></div>
    <p id="status" class="status" role="status"></p>
    <canvas id="preview" width="480" height="360"></canvas>
    <div class="row">
      <div class="field"><label for="style">стиль</label><select id="style">${styles.map((label, i) => `<option value="${i}">${label}</option>`).join("")}</select></div>
      <div class="field narrow"><label for="length">довжина</label><input id="length" type="number" min="0" max="255"></div>
      <div class="field narrow"><label for="thickness">товщина</label><input id="thickness" type="number" min="0" max="32"></div>
      <div class="field narrow"><label for="gap">проміжок</label><input id="gap" type="number" min="-3840" max="3840"></div>
    </div>
    <div class="row">
      <div class="field narrow"><label for="color">колір</label><input id="color" type="color"></div>
      <div class="field narrow"><label for="alpha">прозорість</label><input id="alpha" type="number" min="0" max="255"></div>
      <div class="field"><label for="outline">обводка</label><select id="outline">${outlines.map((label, i) => `<option value="${i}">${label}</option>`).join("")}</select></div>
      <div class="field narrow"><label for="outline-color">колір обводки</label><input id="outline-color" type="color"></div>
    </div>
    <div class="options">
      <label class="check"><input type="checkbox" id="dot"> точка в центрі</label>
      <label class="check"><input type="checkbox" id="t-style"> T-подібний</label>
      <label class="check"><input type="checkbox" id="recoil"> рухається з віддачею</label>
    </div>
    <div class="field"><label for="out-code">новий код для CS2</label><input id="out-code" type="text" class="mono" readonly></div>
    <div class="field"><label for="out-console">команди в консоль</label><textarea id="out-console" rows="4" class="mono" readonly></textarea></div>
    <div class="actions"><button type="button" class="primary" data-copy="out-code">скопіювати код</button><button type="button" data-copy="out-console">скопіювати команди</button></div>
    <p class="hint">старі коди CSGO-... з вересня 2026 CS2 вже не приймає,встав сюди і отримаєш новий CS...</p>
  `);

  let crosshair = decode(sample);

  function fill() {
    $("#style").value = crosshair.style;
    $("#length").value = crosshair.length;
    $("#thickness").value = crosshair.thickness;
    $("#gap").value = crosshair.gap;
    $("#color").value = hex(crosshair.red, crosshair.green, crosshair.blue);
    $("#alpha").value = crosshair.alpha;
    $("#outline").value = crosshair.outlineMode;
    $("#outline-color").value = hex(crosshair.outlineRed, crosshair.outlineGreen, crosshair.outlineBlue);
    $("#dot").checked = crosshair.centerDotEnabled;
    $("#t-style").checked = crosshair.tStyleEnabled;
    $("#recoil").checked = crosshair.followRecoil;
  }

  function read() {
    const color = $("#color").value;
    const outline = $("#outline-color").value;
    const number = (id) => Math.round(Number($(id).value) || 0);
    Object.assign(crosshair, {
      style: number("#style"), length: number("#length"), thickness: number("#thickness"), gap: number("#gap"), alpha: number("#alpha"), outlineMode: number("#outline"),
      red: parseInt(color.slice(1, 3), 16), green: parseInt(color.slice(3, 5), 16), blue: parseInt(color.slice(5, 7), 16),
      outlineRed: parseInt(outline.slice(1, 3), 16), outlineGreen: parseInt(outline.slice(3, 5), 16), outlineBlue: parseInt(outline.slice(5, 7), 16),
      centerDotEnabled: $("#dot").checked, tStyleEnabled: $("#t-style").checked, followRecoil: $("#recoil").checked,
    });
  }

  function draw() {
    const canvas = $("#preview");
    const context = canvas.getContext("2d");
    const { width, height } = canvas;
    const sky = context.createLinearGradient(0, 0, 0, height);
    sky.addColorStop(0, "#8fa3b0");
    sky.addColorStop(0.55, "#c9b68e");
    sky.addColorStop(1, "#7d6b4c");
    context.fillStyle = sky;
    context.fillRect(0, 0, width, height);
    const zoom = 2;
    const cx = Math.round(width / 2);
    const cy = Math.round(height / 2);
    const c = crosshair;
    const t = Math.max(1, c.thickness) * zoom;
    const gap = c.gap * zoom;
    const length = c.length * zoom;
    const color = `rgba(${c.red}, ${c.green}, ${c.blue}, ${c.alpha / 255})`;
    const rects = [];
    if (c.style === 1 || c.style === 3) {
      context.lineWidth = t;
      if (c.outlineMode) {
        context.strokeStyle = `rgba(${c.outlineRed}, ${c.outlineGreen}, ${c.outlineBlue}, ${c.outlineAlpha / 255})`;
        context.lineWidth = t + zoom * 2;
        context.beginPath();
        context.arc(cx, cy, gap + length + t, 0, Math.PI * 2);
        context.stroke();
        context.lineWidth = t;
      }
      context.strokeStyle = color;
      context.beginPath();
      context.arc(cx, cy, gap + length + t, 0, Math.PI * 2);
      context.stroke();
    } else if (c.style !== 6) {
      const start = Math.max(0, gap + t);
      rects.push([cx + start, cy - t / 2, length, t], [cx - start - length, cy - t / 2, length, t], [cx - t / 2, cy + start, t, length]);
      if (!c.tStyleEnabled) rects.push([cx - t / 2, cy - start - length, t, length]);
    }
    if (c.centerDotEnabled || c.style === 6) rects.push([cx - t / 2, cy - t / 2, t, t]);
    if (c.outlineMode) {
      context.fillStyle = `rgba(${c.outlineRed}, ${c.outlineGreen}, ${c.outlineBlue}, ${c.outlineAlpha / 255})`;
      for (const [x, y, w, h] of rects) context.fillRect(x - zoom, y - zoom, w + zoom * 2, h + zoom * 2);
    }
    context.fillStyle = color;
    for (const [x, y, w, h] of rects) context.fillRect(x, y, w, h);
    context.fillStyle = "rgba(0, 0, 0, 0.45)";
    context.font = "12px system-ui, sans-serif";
    context.fillText("приблизно,збільшено ×2", 8, height - 10);
  }

  function output() {
    $("#out-code").value = encode(crosshair);
    $("#out-console").value = convars(crosshair);
    draw();
  }

  $("#code").addEventListener("input", () => {
    const value = $("#code").value.trim();
    if (!value) return say($("#status"), "");
    try {
      crosshair = decode(value);
      fill();
      output();
      say($("#status"), value.startsWith("CSGO") ? "старий код перетворено,нижче новий" : "приціл розібрано", "ok");
    } catch (error) {
      say($("#status"), error.message, "error");
    }
  });

  root.addEventListener("input", (event) => {
    if (event.target.id === "code" || event.target.readOnly) return;
    read();
    output();
  });
  root.addEventListener("change", (event) => {
    if (event.target.id === "code") return;
    read();
    output();
  });

  fill();
  output();
}
