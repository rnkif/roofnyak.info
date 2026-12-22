import { render, stored, store } from "/js/ui.js";

const fonts = {
  sans: ["без засічок", "bold {size}px system-ui, sans-serif"],
  serif: ["з засічками", "bold {size}px Georgia, serif"],
  mono: ["моноширинний", "bold {size}px ui-monospace, monospace"],
  pixel: ["тонкий", "{size}px ui-monospace, monospace"],
};

export default function (root) {
  const settings = stored("ascii-banner.settings", { font: "sans", width: 80, char: "█" });
  const $ = render(root, `
    <div class="field"><label for="text">текст</label><input id="text" type="text" value="roofnyak" autocomplete="off"></div>
    <div class="row">
      <div class="field narrow"><label for="font">шрифт</label><select id="font">${Object.entries(fonts).map(([key, [label]]) => `<option value="${key}"${key === settings.font ? " selected" : ""}>${label}</option>`).join("")}</select></div>
      <div class="field narrow"><label for="width">ширина,символів</label><input id="width" type="number" min="20" max="300" value="${settings.width}"></div>
      <div class="field narrow"><label for="char">символ</label><input id="char" type="text" maxlength="2" value="${settings.char}"></div>
    </div>
    <div class="field"><label for="output">банер</label><textarea id="output" rows="12" class="mono" readonly wrap="off"></textarea></div>
    <div class="actions"><button type="button" class="primary" data-copy="output">скопіювати</button></div>
  `);

  function update() {
    const text = $("#text").value || " ";
    const width = Math.min(300, Math.max(20, Number($("#width").value) || 80));
    const char = $("#char").value || "█";
    store("ascii-banner.settings", { font: $("#font").value, width, char });
    const canvas = document.createElement("canvas");
    const context = canvas.getContext("2d", { willReadFrequently: true });
    const size = 48;
    const font = fonts[$("#font").value][1].replace("{size}", size);
    context.font = font;
    const measured = Math.ceil(context.measureText(text).width) + 4;
    canvas.width = measured;
    canvas.height = size + 12;
    context.font = font;
    context.textBaseline = "top";
    context.fillText(text, 2, 4);
    const columns = Math.min(width, measured);
    const cell = measured / columns;
    const rows = Math.round(canvas.height / (cell * 2));
    const pixels = context.getImageData(0, 0, canvas.width, canvas.height).data;
    const lines = [];
    for (let row = 0; row < rows; row++) {
      let line = "";
      for (let column = 0; column < columns; column++) {
        const x = Math.floor(column * cell + cell / 2);
        const y = Math.floor(row * cell * 2 + cell);
        line += pixels[(y * canvas.width + x) * 4 + 3] > 110 ? char : " ";
      }
      lines.push(line.trimEnd());
    }
    while (lines.length && !lines[0].trim()) lines.shift();
    while (lines.length && !lines.at(-1).trim()) lines.pop();
    $("#output").value = lines.join("\n");
  }

  root.addEventListener("input", update);
  update();
}
