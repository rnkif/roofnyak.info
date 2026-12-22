import { render, say, stored, store, facts, fmtBytes } from "/js/ui.js";
import { loadImage, baseName } from "/js/lib/image.js";
import { saveCanvas, fitSize } from "/js/lib/canvas.js";

const positions = [
  ["bottom-right", "Знизу праворуч"],
  ["bottom-left", "Знизу ліворуч"],
  ["top-right", "Зверху праворуч"],
  ["top-left", "Зверху ліворуч"],
  ["center", "По центру"],
  ["tile", "Плиткою по всій картинці"],
];

export default function (root) {
  const saved = stored("watermark.settings", { text: "", size: 5, color: "#ffffff", opacity: 60, position: "bottom-right", outline: true });
  const $ = render(root, `
    <file-drop accept="image/*" paste></file-drop>
    <div id="editor" hidden>
      <div class="field">
        <label for="text">Текст</label>
        <input id="text" type="text" placeholder="© 2026 roofnyak" autocomplete="off">
      </div>
      <div class="row">
        <div class="field">
          <label for="position">Де</label>
          <select id="position">${positions.map(([value, label]) => `<option value="${value}">${label}</option>`).join("")}</select>
        </div>
        <div class="field">
          <label for="size">Розмір: <span id="size-value"></span></label>
          <input id="size" type="range" min="2" max="25">
        </div>
        <div class="field">
          <label for="opacity">Непрозорість: <span id="opacity-value"></span></label>
          <input id="opacity" type="range" min="5" max="100">
        </div>
        <div class="field narrow">
          <label for="color">Колір</label>
          <input id="color" type="color">
        </div>
      </div>
      <label class="check"><input type="checkbox" id="outline"> Темна обводка</label>
      <canvas id="preview" class="preview"></canvas>
      <dl class="kv" id="facts"></dl>
      <div class="actions">
        <button type="button" class="primary" id="png">Завантажити PNG</button>
        <button type="button" id="jpg">Завантажити JPG</button>
      </div>
    </div>
    <p id="status" class="status" role="status"></p>
  `);

  $("#text").value = saved.text;
  $("#size").value = saved.size;
  $("#color").value = saved.color;
  $("#opacity").value = saved.opacity;
  $("#position").value = saved.position;
  $("#outline").checked = saved.outline;

  let image;
  let file;

  function settings() {
    return {
      text: $("#text").value,
      size: Number($("#size").value),
      color: $("#color").value,
      opacity: Number($("#opacity").value),
      position: $("#position").value,
      outline: $("#outline").checked,
    };
  }

  function paint(canvas, width, height) {
    const { text, size, color, opacity, position, outline } = settings();
    canvas.width = width;
    canvas.height = height;
    const context = canvas.getContext("2d");
    context.drawImage(image, 0, 0, width, height);
    if (!text.trim()) return canvas;

    const fontSize = (Math.min(width, height) * size) / 100;
    const margin = fontSize * 0.8;
    context.font = `600 ${fontSize}px system-ui, sans-serif`;
    context.globalAlpha = opacity / 100;
    context.fillStyle = color;
    context.strokeStyle = "rgba(0, 0, 0, 0.6)";
    context.lineWidth = Math.max(1, fontSize / 12);
    context.lineJoin = "round";
    const stamp = (x, y) => {
      if (outline) context.strokeText(text, x, y);
      context.fillText(text, x, y);
    };

    if (position === "tile") {
      const step = context.measureText(text).width + fontSize * 3;
      context.textAlign = "center";
      context.textBaseline = "middle";
      context.translate(width / 2, height / 2);
      context.rotate(-Math.PI / 6);
      const reach = Math.hypot(width, height) / 2;
      for (let y = -reach, row = 0; y <= reach; y += fontSize * 4, row++) {
        for (let x = -reach - (row % 2) * (step / 2); x <= reach; x += step) stamp(x, y);
      }
      return canvas;
    }

    const [vertical, horizontal] = position === "center" ? ["middle", "center"] : position.split("-");
    context.textAlign = horizontal === "left" ? "left" : horizontal === "right" ? "right" : "center";
    context.textBaseline = vertical === "top" ? "top" : vertical === "bottom" ? "bottom" : "middle";
    const x = horizontal === "left" ? margin : horizontal === "right" ? width - margin : width / 2;
    const y = vertical === "top" ? margin : vertical === "bottom" ? height - margin : height / 2;
    stamp(x, y);
    return canvas;
  }

  function update() {
    $("#size-value").textContent = `${$("#size").value}%`;
    $("#opacity-value").textContent = `${$("#opacity").value}%`;
    store("watermark.settings", settings());
    if (!image) return;
    paint($("#preview"), ...fitSize(image.naturalWidth, image.naturalHeight, 1200));
    facts($("#facts"), [
      ["на виході", `${image.naturalWidth} × ${image.naturalHeight},як оригінал`],
      ["де", $("#position").selectedOptions[0]?.textContent ?? ""],
      ["розмір тексту", `${$("#size").value}% ширини`],
      ["непрозорість", `${$("#opacity").value}%`],
      ["файл був", `${file.name},${fmtBytes(file.size)}`],
    ]);
  }

  root.addEventListener("input", (event) => {
    if (!event.target.closest("file-drop")) update();
  });

  const save = (type) => saveCanvas(paint(document.createElement("canvas"), image.naturalWidth, image.naturalHeight), `${baseName(file.name)}-watermark`, type);
  $("#png").addEventListener("click", () => save("image/png"));
  $("#jpg").addEventListener("click", () => save("image/jpeg"));

  $("file-drop").addEventListener("files", async (event) => {
    [file] = event.detail;
    try {
      image = await loadImage(file);
    } catch (error) {
      say($("#status"), error.message, "error");
      return;
    }
    say($("#status"), "");
    $("#editor").hidden = false;
    update();
    $("#text").focus();
  });

  update();
}
