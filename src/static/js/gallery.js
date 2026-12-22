import { escapeHtml } from "/js/ui.js";

const grid = document.getElementById("gallery");
const count = document.getElementById("gallery-count");
const empty = document.getElementById("gallery-empty");

function figure({ file, caption, video }) {
  const src = `/gallery/${encodeURIComponent(file)}`;
  const body = video ? `<video src="${src}" controls preload="metadata"></video>` : `<a href="${src}"><img src="${src}" alt="${escapeHtml(caption || file)}" loading="lazy"></a>`;
  return `<figure>${body}${caption ? `<figcaption>${escapeHtml(caption)}</figcaption>` : ""}</figure>`;
}

async function load() {
  let items = [];
  try {
    const response = await fetch("/gallery/manifest.json", { cache: "no-cache" });
    if (response.ok) items = (await response.json()).items ?? [];
  } catch {}
  if (items.length) grid.insertAdjacentHTML("afterbegin", items.map(figure).join(""));
  const total = grid.children.length;
  empty.hidden = total > 0;
  count.textContent = total ? `${total} ${total % 10 === 1 && total % 100 !== 11 ? "штука" : [2, 3, 4].includes(total % 10) && ![12, 13, 14].includes(total % 100) ? "штуки" : "штук"},нові зверху` : "";
}

load();
