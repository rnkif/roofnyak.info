import { escapeHtml, fmtSeconds } from "/js/ui.js";

const doneMark = "✓";

export function createSteps(list) {
  const items = [];
  const draw = () => {
    list.innerHTML = items.map((item) => `<li class="${item.state}" data-mark="${doneMark}">${escapeHtml(item.text)}${item.state === "done" && item.seconds >= 0.3 ? ` <span class="muted">${fmtSeconds(item.seconds)}</span>` : ""}</li>`).join("");
  };
  return {
    reset() {
      items.length = 0;
      draw();
    },
    add(text) {
      const last = items.at(-1);
      if (last?.state === "active") {
        last.state = "done";
        last.seconds = (performance.now() - last.started) / 1000;
      }
      const item = { text, state: "active", started: performance.now() };
      items.push(item);
      draw();
      return {
        set(next) {
          item.text = next;
          draw();
        },
        done(next = item.text) {
          item.text = next;
          item.state = "done";
          item.seconds = (performance.now() - item.started) / 1000;
          draw();
        },
        fail(next) {
          item.text = next;
          item.state = "error";
          draw();
        },
      };
    },
  };
}
