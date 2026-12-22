import { render } from "/js/ui.js";

const colors = [
  ["#000000", "Чорний"],
  ["#ffffff", "Білий"],
  ["#ff0000", "Червоний"],
  ["#00ff00", "Зелений"],
  ["#0000ff", "Синій"],
  ["#808080", "Сірий"],
  ["#00ffff", "Блакитний"],
  ["#ff00ff", "Пурпуровий"],
  ["#ffff00", "Жовтий"],
];

export default function (root) {
  const $ = render(root, `
    <p>Битий піксель на чорному світиться, на білому чи кольоровому залишається темною або іншого кольору крапкою. Протри екран перед тестом, щоб не сплутати піксель з пилом.</p>
    <div class="actions">
      <button type="button" class="primary" id="start">Почати на весь екран</button>
    </div>
    <ul class="colors">
      ${colors.map(([color, name], i) => `<li><button type="button" data-index="${i}"><span class="swatch" style="background: ${color}"></span>${name}</button></li>`).join("")}
    </ul>
  `);

  let screen;
  let index = 0;

  function close() {
    if (!screen) return;
    screen.remove();
    screen = null;
    removeEventListener("keydown", onKey);
    if (document.fullscreenElement) document.exitFullscreen();
  }

  function show(next) {
    if (next >= colors.length || next < 0) {
      close();
      return;
    }
    index = next;
    screen.style.background = colors[index][0];
  }

  function onKey(event) {
    if (event.key === "Escape") close();
    if (["ArrowRight", "ArrowDown", " ", "Enter"].includes(event.key)) show(index + 1);
    if (["ArrowLeft", "ArrowUp"].includes(event.key)) show(index - 1);
    screen?.querySelector("p")?.remove();
    event.preventDefault();
  }

  function open(start) {
    screen = document.createElement("div");
    screen.className = "screen";
    screen.innerHTML = "<p>Клацни або натисни стрілку, щоб змінити колір. Після останнього кольору тест закриється, вийти раніше можна клавішею Esc.</p>";
    screen.addEventListener("click", () => {
      screen.querySelector("p")?.remove();
      show(index + 1);
    });
    document.body.append(screen);
    show(start);
    addEventListener("keydown", onKey);
    screen.requestFullscreen?.().catch(() => {});
  }

  document.addEventListener("fullscreenchange", () => {
    if (!document.fullscreenElement) close();
  });

  $("#start").addEventListener("click", () => open(0));
  root.querySelector(".colors").addEventListener("click", (event) => {
    const button = event.target.closest("[data-index]");
    if (button) open(Number(button.dataset.index));
  });
}
