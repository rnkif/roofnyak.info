import { render, fmtNumber } from "/js/ui.js";

const buttons = ["Ліва", "Середня", "Права", "Назад", "Вперед"];
const wheelUnits = ["пікселів", "рядків", "сторінок"];
const chatterLimit = 50;

export default function (root) {
  const $ = render(root, `
    <ul class="buttons" id="buttons">
      ${buttons.map((name, i) => `<li data-button="${i}">${name}</li>`).join("")}
    </ul>
    <div class="pad" id="pad">Клацай кнопками, крути колесо і води мишкою тут</div>
    <dl class="kv">
      <dt>Інтервал між кліками</dt><dd id="interval">-</dd>
      <dt>Самовільні подвійні кліки</dt><dd id="chatter">0</dd>
      <dt>Колесо</dt><dd id="wheel">-</dd>
      <dt>Частота опитування</dt><dd id="polling">-</dd>
    </dl>
    <div class="actions">
      <button type="button" id="reset">Скинути</button>
    </div>
    <p class="note">Самовільний подвійний клік: два натискання однієї кнопки швидше ніж за ${chatterLimit} мс. Так зазвичай поводиться зношена кнопка, людина так швидко не клацає.</p>
  `);

  const pad = $("#pad");
  let lastDown = [];
  let chatter = 0;
  let wheel = { up: 0, down: 0, side: 0 };
  let stamps = [];
  let fastest = 0;

  function item(button) {
    return $(`[data-button="${button}"]`);
  }

  function showWheel(event) {
    const parts = [`вгору ${wheel.up}`, `вниз ${wheel.down}`];
    if (wheel.side) parts.push(`вбік ${wheel.side}`);
    const delta = event ? `, останній крок ${fmtNumber(Math.abs(event.deltaY || event.deltaX), 1)} ${wheelUnits[event.deltaMode]}` : "";
    $("#wheel").textContent = `${parts.join(", ")}${delta}`;
  }

  function track(events) {
    for (const event of events) stamps.push(event.timeStamp);
    stamps = stamps.slice(-200);
    if (stamps.length < 30) return;
    const intervals = stamps.slice(1).map((stamp, i) => stamp - stamps[i]).filter((gap) => gap > 0 && gap < 50).sort((a, b) => a - b);
    if (intervals.length < 20) return;
    const rate = 1000 / intervals[Math.floor(intervals.length / 2)];
    fastest = Math.max(fastest, rate);
    $("#polling").textContent = `${fmtNumber(Math.round(rate / 10) * 10, 0)} Гц, максимум ${fmtNumber(Math.round(fastest / 10) * 10, 0)} Гц`;
  }

  pad.addEventListener("mousedown", (event) => {
    event.preventDefault();
    item(event.button)?.classList.add("down", "tested");
    const now = performance.now();
    if (lastDown[event.button]) {
      const gap = now - lastDown[event.button];
      $("#interval").textContent = `${fmtNumber(gap, 0)} мс (${buttons[event.button]?.toLowerCase() ?? `кнопка ${event.button + 1}`})`;
      if (gap < chatterLimit) $("#chatter").textContent = ++chatter;
    }
    lastDown[event.button] = now;
  });
  addEventListener("mouseup", (event) => {
    item(event.button)?.classList.remove("down");
    if (event.target === pad && event.button > 2) event.preventDefault();
  });
  pad.addEventListener("contextmenu", (event) => event.preventDefault());
  pad.addEventListener("auxclick", (event) => event.preventDefault());

  pad.addEventListener(
    "wheel",
    (event) => {
      event.preventDefault();
      if (event.deltaY < 0) wheel.up++;
      if (event.deltaY > 0) wheel.down++;
      if (event.deltaX) wheel.side++;
      showWheel(event);
    },
    { passive: false },
  );

  if ("onpointerrawupdate" in pad) {
    pad.addEventListener("pointerrawupdate", (event) => event.pointerType === "mouse" && track([event]));
  } else {
    pad.addEventListener("pointermove", (event) => event.pointerType === "mouse" && track(event.getCoalescedEvents?.() ?? [event]));
  }

  $("#reset").addEventListener("click", () => {
    lastDown = [];
    chatter = 0;
    wheel = { up: 0, down: 0, side: 0 };
    stamps = [];
    fastest = 0;
    root.querySelectorAll("[data-button]").forEach((element) => element.classList.remove("down", "tested"));
    $("#interval").textContent = "-";
    $("#chatter").textContent = "0";
    $("#wheel").textContent = "-";
    $("#polling").textContent = "-";
  });
}
