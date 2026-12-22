import { render, escapeHtml, fmtNumber } from "/js/ui.js";

const standardButtons = ["A", "B", "X", "Y", "LB", "RB", "LT", "RT", "back", "start", "LS", "RS", "↑", "↓", "←", "→", "home"];
const sticks = [
  ["лівий стік", 0, 1],
  ["правий стік", 2, 3],
];

function axisValue(value) {
  return fmtNumber(value, 3).replace(/^-?0$/, "0");
}

function card(pad) {
  const standard = pad.mapping === "standard";
  const names = pad.buttons.map((_, i) => (standard && standardButtons[i]) || String(i));
  const stickMarkup = standard
    ? `<div class="gamepad-sticks">${sticks
        .map(([label], i) => `<figure class="gamepad-stick"><div class="area"><span class="dot" data-stick="${i}"></span></div><figcaption data-caption="${i}">${label}</figcaption></figure>`)
        .join("")}</div>`
    : pad.axes.map((_, i) => `<div class="gamepad-axis"><span>вісь ${i}</span><meter min="-1" max="1" value="0" data-axis="${i}"></meter><span data-axis-value="${i}">0</span></div>`).join("");
  const vibration = pad.vibrationActuator
    ? `<div class="actions"><button type="button" data-rumble="weak">слабка вібрація</button><button type="button" data-rumble="strong">сильна вібрація</button></div>`
    : `<p class="hint">вібрацію цей браузер чі джойстик не дає</p>`;
  return `<section class="gamepad" data-pad="${pad.index}">
    <h2>${escapeHtml(pad.id)}</h2>
    <p class="muted">${standard ? "стандартна розкладка" : "своя розкладка"}, кнопок ${pad.buttons.length}, осей ${pad.axes.length}</p>
    ${stickMarkup}
    <div class="gamepad-buttons">${names.map((name, i) => `<span class="gamepad-button" data-button="${i}"><span class="fill"></span><span>${escapeHtml(name)}</span></span>`).join("")}</div>
    <p class="hint">відпусти стіки: якшо цифри не нуль,це дрифт</p>
    ${vibration}
  </section>`;
}

export default function (root) {
  if (!("getGamepads" in navigator)) {
    render(root, `<p>цей браузер не бачить джойстики,треба хром,едж чі файрфокс</p>`);
    return;
  }

  const $ = render(root, `
    <p id="status" class="status">підключи джойстик і натисни на ньому будь-яку кнопку</p>
    <div id="pads"></div>
  `);

  const pads = $("#pads");
  const tested = new Map();

  function sync() {
    const connected = [...navigator.getGamepads()].filter(Boolean);
    $("#status").hidden = connected.length > 0;
    const shown = [...pads.querySelectorAll("[data-pad]")].map((node) => Number(node.dataset.pad));
    for (const index of shown) if (!connected.some((pad) => pad.index === index)) pads.querySelector(`[data-pad="${index}"]`).remove();
    for (const pad of connected) {
      if (!shown.includes(pad.index)) {
        pads.insertAdjacentHTML("beforeend", card(pad));
        tested.set(pad.index, new Set());
      }
    }
  }

  function draw() {
    for (const pad of navigator.getGamepads()) {
      if (!pad) continue;
      const node = pads.querySelector(`[data-pad="${pad.index}"]`);
      if (!node) {
        sync();
        continue;
      }
      pad.buttons.forEach((button, i) => {
        const key = node.querySelector(`[data-button="${i}"]`);
        if (button.pressed) tested.get(pad.index).add(i);
        key.classList.toggle("down", button.pressed);
        key.classList.toggle("tested", tested.get(pad.index).has(i));
        key.firstChild.style.height = `${Math.round(button.value * 100)}%`;
      });
      if (pad.mapping === "standard") {
        sticks.forEach(([label, x, y], i) => {
          const dx = pad.axes[x] ?? 0;
          const dy = pad.axes[y] ?? 0;
          node.querySelector(`[data-stick="${i}"]`).style.transform = `translate(${dx * 62}px, ${dy * 62}px)`;
          node.querySelector(`[data-caption="${i}"]`).textContent = `${label}: x ${axisValue(dx)}, y ${axisValue(dy)}`;
        });
      } else {
        pad.axes.forEach((value, i) => {
          node.querySelector(`[data-axis="${i}"]`).value = value;
          node.querySelector(`[data-axis-value="${i}"]`).textContent = axisValue(value);
        });
      }
    }
    requestAnimationFrame(draw);
  }

  pads.addEventListener("click", (event) => {
    const button = event.target.closest("[data-rumble]");
    if (!button) return;
    const pad = navigator.getGamepads()[Number(button.closest("[data-pad]").dataset.pad)];
    const strong = button.dataset.rumble === "strong";
    pad?.vibrationActuator?.playEffect("dual-rumble", { duration: 600, strongMagnitude: strong ? 1 : 0, weakMagnitude: strong ? 0.4 : 1 });
  });

  addEventListener("gamepadconnected", sync);
  addEventListener("gamepaddisconnected", sync);
  sync();
  requestAnimationFrame(draw);
}
