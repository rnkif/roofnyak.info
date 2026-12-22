import { render } from "/js/ui.js";

const sliders = [
  ["x", "зсув по X", -60, 60, 0],
  ["y", "зсув по Y", -60, 60, 8],
  ["blur", "розмиття", 0, 120, 24],
  ["spread", "розтягування", -40, 40, 0],
  ["alpha", "непрозорість, %", 0, 100, 25],
];

function hexToRgb(hex) {
  return [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)).join(" ");
}

export default function (root) {
  const $ = render(root, `
    <div class="shadow-preview"><div class="shadow-box" id="box"></div></div>
    <div id="layers"></div>
    <div class="actions"><button type="button" id="add">додати тінь</button></div>
    <div class="field">
      <label for="css">CSS</label>
      <textarea id="css" rows="3" class="mono" readonly></textarea>
    </div>
    <div class="actions"><button type="button" class="primary" data-copy="css">скопіювати</button></div>
  `);

  let count = 0;

  function addLayer() {
    const n = count++;
    const layer = document.createElement("fieldset");
    layer.className = "shadow-layer";
    layer.dataset.layer = n;
    layer.innerHTML = `<legend>тінь ${n + 1}</legend>
      <div class="row">
        ${sliders.map(([id, label, min, max, value]) => `<div class="field"><label for="${id}-${n}">${label}: <span data-value="${id}"></span></label><input type="range" id="${id}-${n}" data-key="${id}" min="${min}" max="${max}" value="${value}"></div>`).join("")}
        <div class="field narrow"><label for="color-${n}">колір</label><input type="color" id="color-${n}" data-key="color" value="#000000"></div>
      </div>
      <div class="actions">
        <label class="check"><input type="checkbox" data-key="inset"> всередину</label>
        ${n ? `<button type="button" class="link" data-remove>прибрати</button>` : ""}
      </div>`;
    $("#layers").append(layer);
    update();
  }

  function update() {
    const shadows = [...root.querySelectorAll("[data-layer]")].map((layer) => {
      const value = (key) => layer.querySelector(`[data-key="${key}"]`);
      for (const node of layer.querySelectorAll("[data-value]")) node.textContent = value(node.dataset.value).value;
      const [x, y, blur, spread] = ["x", "y", "blur", "spread"].map((key) => `${value(key).value}px`);
      const color = `rgb(${hexToRgb(value("color").value)} / ${value("alpha").value}%)`;
      return `${value("inset").checked ? "inset " : ""}${x} ${y} ${blur} ${spread} ${color}`;
    });
    const css = shadows.join(",\n    ");
    $("#box").style.boxShadow = shadows.join(", ");
    $("#css").value = `box-shadow: ${css};`;
  }

  root.addEventListener("input", update);
  root.addEventListener("click", (event) => {
    if (!event.target.matches("[data-remove]")) return;
    event.target.closest("[data-layer]").remove();
    update();
  });
  $("#add").addEventListener("click", addLayer);
  addLayer();
}
