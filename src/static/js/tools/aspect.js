import { render, fmtNumber } from "/js/ui.js";

const presets = ["16:9", "4:3", "21:9", "3:2", "1:1", "4:5", "9:16", "2:1"];
const gcd = (a, b) => (b ? gcd(b, a % b) : a);

export default function (root) {
  const $ = render(root, `
    <div class="row">
      <div class="field narrow"><label for="ratio">пропорції</label><input id="ratio" type="text" class="mono" value="16:9" list="presets" autocomplete="off"><datalist id="presets">${presets.map((p) => `<option value="${p}">`).join("")}</datalist></div>
      <div class="field narrow"><label for="width">ширина</label><input id="width" type="text" inputmode="numeric" value="1920" autocomplete="off"></div>
      <div class="field narrow"><label for="height">висота</label><input id="height" type="text" inputmode="numeric" autocomplete="off"></div>
    </div>
    <p id="status" class="status" role="status"></p>
    <h2>які в розміра пропорції</h2>
    <div class="row">
      <div class="field narrow"><label for="w2">ширина</label><input id="w2" type="text" inputmode="numeric" value="2560" autocomplete="off"></div>
      <div class="field narrow"><label for="h2">висота</label><input id="h2" type="text" inputmode="numeric" value="1080" autocomplete="off"></div>
    </div>
    <p class="big" id="found"></p>
  `);

  const read = (id) => Number($(id).value.replace(/\s/g, "").replace(",", "."));

  function ratio() {
    const match = $("#ratio").value.match(/^\s*(\d+(?:[.,]\d+)?)\s*[:x×/]\s*(\d+(?:[.,]\d+)?)\s*$/);
    return match ? [Number(match[1].replace(",", ".")), Number(match[2].replace(",", "."))] : null;
  }

  function solve(changed) {
    const r = ratio();
    $("#status").textContent = r ? "" : "пропорції пиши як 16:9";
    if (!r) return;
    if (changed === "height") {
      const height = read("#height");
      if (height > 0) $("#width").value = fmtNumber((height * r[0]) / r[1], 2).replace(/\s/g, "");
    } else {
      const width = read("#width");
      if (width > 0) $("#height").value = fmtNumber((width * r[1]) / r[0], 2).replace(/\s/g, "");
    }
  }

  function find() {
    const w = Math.round(read("#w2"));
    const h = Math.round(read("#h2"));
    if (!(w > 0 && h > 0)) return ($("#found").textContent = "");
    const d = gcd(w, h);
    $("#found").textContent = `${w / d}:${h / d} (${fmtNumber(w / h, 3)}:1)`;
  }

  $("#ratio").addEventListener("input", () => solve("width"));
  $("#width").addEventListener("input", () => solve("width"));
  $("#height").addEventListener("input", () => solve("height"));
  $("#w2").addEventListener("input", find);
  $("#h2").addEventListener("input", find);
  solve("width");
  find();
}
