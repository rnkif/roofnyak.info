import { render } from "/js/ui.js";

const colors = ["#8a00ff", "#1d7330", "#b3261e", "#1b5bb0", "#c26a00", "#00838f", "#6d4c41", "#c2185b", "#455a64", "#558b2f"];

export default function (root) {
  const $ = render(root, `
    <dl class="kv"><dt>зараз пальців</dt><dd id="now">0</dd><dt>максимум одночасно</dt><dd id="max">0</dd><dt>екран заявляє</dt><dd>${navigator.maxTouchPoints || "не каже"}</dd></dl>
    <canvas id="area" class="touch-area"></canvas>
  `);

  const area = $("#area");
  const context = area.getContext("2d");
  const touches = new Map();
  let max = 0;

  function draw() {
    const rect = area.getBoundingClientRect();
    area.width = rect.width * devicePixelRatio;
    area.height = rect.height * devicePixelRatio;
    context.scale(devicePixelRatio, devicePixelRatio);
    let n = 0;
    for (const [id, { x, y }] of touches) {
      context.beginPath();
      context.arc(x, y, 34, 0, Math.PI * 2);
      context.fillStyle = colors[n % colors.length];
      context.globalAlpha = 0.85;
      context.fill();
      context.globalAlpha = 1;
      context.fillStyle = "#fff";
      context.font = "600 18px system-ui, sans-serif";
      context.textAlign = "center";
      context.textBaseline = "middle";
      context.fillText(String(n + 1), x, y);
      n++;
    }
    $("#now").textContent = touches.size;
  }

  const point = (event) => {
    const rect = area.getBoundingClientRect();
    return { x: event.clientX - rect.left, y: event.clientY - rect.top };
  };

  area.addEventListener("pointerdown", (event) => {
    area.setPointerCapture(event.pointerId);
    touches.set(event.pointerId, point(event));
    max = Math.max(max, touches.size);
    $("#max").textContent = max;
    draw();
  });
  area.addEventListener("pointermove", (event) => {
    if (!touches.has(event.pointerId)) return;
    touches.set(event.pointerId, point(event));
    draw();
  });
  for (const type of ["pointerup", "pointercancel"]) {
    area.addEventListener(type, (event) => {
      touches.delete(event.pointerId);
      draw();
    });
  }
  draw();
}
