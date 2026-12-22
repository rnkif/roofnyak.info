import { escapeHtml } from "/js/ui.js";

export function orderedFiles(list, describe, onChange) {
  const items = [];

  function draw(focus) {
    list.innerHTML = items
      .map(
        (item, i) => `<li>
          <span>${escapeHtml(item.file.name)}</span>
          <span class="muted">${describe(item)}</span>
          <button type="button" class="link" data-action="up" data-index="${i}"${i === 0 ? " disabled" : ""}>Вище</button>
          <button type="button" class="link" data-action="down" data-index="${i}"${i === items.length - 1 ? " disabled" : ""}>Нижче</button>
          <button type="button" class="link" data-action="remove" data-index="${i}">Прибрати</button>
        </li>`,
      )
      .join("");
    if (focus) list.querySelector(`[data-action="${focus.action}"][data-index="${focus.index}"]:not(:disabled)`)?.focus();
    onChange(items);
  }

  list.addEventListener("click", (event) => {
    const button = event.target.closest("[data-action]");
    if (!button) return;
    const index = Number(button.dataset.index);
    const { action } = button.dataset;
    if (action === "remove") {
      items.splice(index, 1);
      draw();
      return;
    }
    const target = index + (action === "up" ? -1 : 1);
    [items[index], items[target]] = [items[target], items[index]];
    draw({ action, index: target });
  });

  return {
    items,
    add(newItems) {
      items.push(...newItems);
      draw();
    },
    redraw() {
      draw();
    },
  };
}
