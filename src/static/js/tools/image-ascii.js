import { render, stored, store, facts, fmtNumber } from "/js/ui.js";
import { loadImage } from "/js/lib/image.js";

const ramps = {
  classic: ["класика", " .:-=+*#%@"],
  blocks: ["блоки", " ░▒▓█"],
  detailed: ["детально", " .'`^\",:;Il!i><~+_-?][}{1)(|\\/tfjrxnuvczXYUJCLQ0OZmwqpdbkhao*#MW&8%B@$"],
};

export default function (root) {
  const settings = stored("image-ascii.settings", { width: 100, ramp: "classic", invert: false });
  const $ = render(root, `
    <file-drop accept="image/*" paste></file-drop>
    <div class="row">
      <div class="field narrow"><label for="width">ширина,символів</label><input id="width" type="number" min="20" max="400" value="${settings.width}"></div>
      <div class="field narrow"><label for="ramp">символи</label><select id="ramp">${Object.entries(ramps).map(([key, [label]]) => `<option value="${key}"${key === settings.ramp ? " selected" : ""}>${label}</option>`).join("")}</select></div>
    </div>
    <label class="check"><input type="checkbox" id="invert"${settings.invert ? " checked" : ""}> для темного фону</label>
    <p class="big" id="headline"></p>
    <dl class="kv" id="facts"></dl>
    <div class="field"><label for="output">результат</label><textarea id="output" rows="20" class="mono" wrap="off" readonly></textarea></div>
    <div class="actions"><button type="button" class="primary" data-copy="output">скопіювати</button></div>
  `);

  let image;

  function update() {
    const width = Math.min(400, Math.max(20, Number($("#width").value) || 100));
    store("image-ascii.settings", { width, ramp: $("#ramp").value, invert: $("#invert").checked });
    if (!image) return;
    const height = Math.round((image.naturalHeight / image.naturalWidth) * width * 0.5);
    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const context = canvas.getContext("2d", { willReadFrequently: true });
    context.fillStyle = "#fff";
    context.fillRect(0, 0, width, height);
    context.drawImage(image, 0, 0, width, height);
    const data = context.getImageData(0, 0, width, height).data;
    const ramp = [...ramps[$("#ramp").value][1]];
    const lines = [];
    for (let y = 0; y < height; y++) {
      let line = "";
      for (let x = 0; x < width; x++) {
        const i = (y * width + x) * 4;
        let light = (0.2126 * data[i] + 0.7152 * data[i + 1] + 0.0722 * data[i + 2]) / 255;
        if (!$("#invert").checked) light = 1 - light;
        line += ramp[Math.min(ramp.length - 1, Math.floor(light * ramp.length))];
      }
      lines.push(line.trimEnd());
    }
    $("#output").value = lines.join("\n");
    const length = $("#output").value.length;
    const fits = (limit) => (length + 6 <= limit ? "влізе" : `не влізе,треба ширина до ${Math.floor(width * Math.sqrt(limit / (length + 6)))}`);
    $("#headline").textContent = `${width} × ${height} символів`;
    facts($("#facts"), [
      ["всього символів", fmtNumber(length, 0)],
      ["в повідомлення discord (2000)", fits(2000)],
      ["в повідомлення телеграму (4096)", fits(4096)],
    ]);
  }

  $("file-drop").addEventListener("files", async (event) => {
    image = await loadImage(event.detail[0]);
    update();
  });
  root.addEventListener("input", update);
}
