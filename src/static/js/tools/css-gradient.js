import { render } from "/js/ui.js";

export default function (root) {
  const $ = render(root, `
    <div class="gradient-preview" id="preview"></div>
    <div class="row">
      <div class="field">
        <label for="type">тип</label>
        <select id="type">
          <option value="linear">лінійний</option>
          <option value="radial">радіальний</option>
          <option value="conic">конічний</option>
        </select>
      </div>
      <div class="field" id="angle-field">
        <label for="angle">кут: <span id="angle-value"></span></label>
        <input id="angle" type="range" min="0" max="360" value="135">
      </div>
    </div>
    <fieldset>
      <legend>кольори</legend>
      <div id="stops"></div>
    </fieldset>
    <div class="actions"><button type="button" id="add">додати колір</button></div>
    <div class="field">
      <label for="css">CSS</label>
      <textarea id="css" rows="2" class="mono" readonly></textarea>
    </div>
    <div class="actions"><button type="button" class="primary" data-copy="css">скопіювати</button></div>
  `);

  function addStop(color, position) {
    const stop = document.createElement("div");
    stop.className = "gradient-stop";
    stop.dataset.stop = "";
    stop.innerHTML = `<div class="field narrow"><label>колір<input type="color" data-key="color" value="${color}"></label></div>
      <div class="field"><label>позиція: <span data-value></span>%<input type="range" min="0" max="100" data-key="position" value="${position}"></label></div>
      <div class="field narrow"><button type="button" class="link" data-remove>прибрати</button></div>`;
    $("#stops").append(stop);
    update();
  }

  function update() {
    const type = $("#type").value;
    $("#angle-field").hidden = type === "radial";
    $("#angle-value").textContent = `${$("#angle").value}°`;
    const stops = [...root.querySelectorAll("[data-stop]")].map((stop) => {
      const position = stop.querySelector('[data-key="position"]').value;
      stop.querySelector("[data-value]").textContent = position;
      return [stop.querySelector('[data-key="color"]').value, Number(position)];
    }).sort((a, b) => a[1] - b[1]);
    const list = stops.map(([color, position]) => `${color} ${position}%`).join(", ");
    const head = { linear: `linear-gradient(${$("#angle").value}deg, `, radial: "radial-gradient(circle, ", conic: `conic-gradient(from ${$("#angle").value}deg, ` }[type];
    const css = `${head}${list})`;
    $("#preview").style.background = css;
    $("#css").value = `background: ${css};`;
  }

  root.addEventListener("input", update);
  root.addEventListener("click", (event) => {
    if (!event.target.matches("[data-remove]") || root.querySelectorAll("[data-stop]").length <= 2) return;
    event.target.closest("[data-stop]").remove();
    update();
  });
  $("#add").addEventListener("click", () => addStop("#ffffff", 50));
  addStop("#8a00ff", 0);
  addStop("#000000", 100);
}
