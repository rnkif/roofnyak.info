import { render, stored, store } from "/js/ui.js";
import { randomBelow } from "/js/lib/random.js";

const colors = ["#8a00ff", "#1d1d1f", "#c266ff", "#4b00a0", "#6a00c4", "#2a2a2e", "#b300ff", "#3d3d42"];

export default function (root) {
  const $ = render(root, `
    <div class="cols">
      <div class="field">
        <label for="items">варіанти,кожен з нового рядка</label>
        <textarea id="items" rows="10" placeholder="піца&#10;шаурма&#10;пельмені"></textarea>
      </div>
      <div>
        <canvas id="wheel" class="wheel" width="840" height="840"></canvas>
      </div>
    </div>
    <label class="check"><input type="checkbox" id="remove"> прибирати того,хто випав</label>
    <div class="actions"><button type="button" class="primary" id="spin">крутити</button></div>
    <p class="big" id="result" role="status"></p>
  `);

  const canvas = $("#wheel");
  const context = canvas.getContext("2d");
  let angle = 0;
  let spinning = false;

  const items = () => $("#items").value.split("\n").map((line) => line.trim()).filter(Boolean);

  function draw() {
    const list = items();
    const size = canvas.width;
    const radius = size / 2 - 20;
    context.clearRect(0, 0, size, size);
    if (!list.length) return;
    const slice = (Math.PI * 2) / list.length;
    context.save();
    context.translate(size / 2, size / 2);
    context.rotate(angle);
    list.forEach((item, i) => {
      context.beginPath();
      context.moveTo(0, 0);
      context.arc(0, 0, radius, i * slice, (i + 1) * slice);
      context.fillStyle = colors[i % colors.length];
      context.fill();
      context.save();
      context.rotate(i * slice + slice / 2);
      context.fillStyle = "#fff";
      context.font = `${Math.max(18, Math.min(40, 260 / list.length + 14))}px system-ui, sans-serif`;
      context.textAlign = "right";
      context.textBaseline = "middle";
      context.fillText(item.length > 22 ? `${item.slice(0, 21)}…` : item, radius - 24, 0);
      context.restore();
    });
    context.restore();
    context.beginPath();
    context.moveTo(size - 8, size / 2);
    context.lineTo(size - 52, size / 2 - 22);
    context.lineTo(size - 52, size / 2 + 22);
    context.fillStyle = "#e8e8e6";
    context.strokeStyle = "#000";
    context.lineWidth = 4;
    context.fill();
    context.stroke();
  }

  function winner() {
    const list = items();
    const slice = (Math.PI * 2) / list.length;
    const pointer = ((Math.PI * 2 - (angle % (Math.PI * 2))) % (Math.PI * 2));
    return Math.floor(pointer / slice) % list.length;
  }

  function finish() {
    spinning = false;
    const list = items();
    const index = winner();
    $("#result").textContent = list[index];
    if ($("#remove").checked) {
      list.splice(index, 1);
      $("#items").value = list.join("\n");
      store("wheel.items", $("#items").value);
      draw();
    }
  }

  $("#spin").addEventListener("click", () => {
    if (spinning || items().length < 2) return;
    $("#result").textContent = "";
    const target = angle + Math.PI * 2 * (5 + randomBelow(4)) + (randomBelow(3600) / 3600) * Math.PI * 2;
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) {
      angle = target;
      draw();
      finish();
      return;
    }
    spinning = true;
    const start = angle;
    const began = performance.now();
    const step = (time) => {
      const t = Math.min(1, (time - began) / 3500);
      angle = start + (target - start) * (1 - (1 - t) ** 3);
      draw();
      if (t < 1) requestAnimationFrame(step);
      else finish();
    };
    requestAnimationFrame(step);
  });

  $("#items").value = stored("wheel.items", "");
  $("#items").addEventListener("input", () => {
    store("wheel.items", $("#items").value);
    draw();
  });
  draw();
}
