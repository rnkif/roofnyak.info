import { say, download, fmtBytes, fmtNumber, escapeHtml, facts, fmtSeconds } from "/js/ui.js";
import { baseName, extensions } from "/js/lib/image.js";
import { createCompare } from "/js/lib/compare.js";

function change(before, after) {
  const percent = Math.round((after / before - 1) * 100);
  return percent === 0 ? "" : ` (${percent > 0 ? "+" : "−"}${fmtNumber(Math.abs(percent), 0)}%)`;
}

export function setupBatch($, process, zipName, { preview = "image", extension = (item) => extensions[item.blob.type] } = {}) {
  const list = $("#files");
  const status = $("#status");
  list.insertAdjacentHTML("beforebegin", '<div class="batch-result" hidden><p class="big"></p><div></div><dl class="kv"></dl><div class="actions"><button type="button" class="primary"></button></div></div>');
  const block = list.previousElementSibling;
  const headline = block.querySelector(".big");
  const table = block.querySelector("dl");
  const saveOne = block.querySelector(".actions button");
  const holder = block.querySelector("div");
  const compare = preview === "image" ? createCompare(holder, { before: "оригінал", after: "результат" }) : null;
  const player = preview === "audio" ? Object.assign(document.createElement("audio"), { controls: true, preload: "metadata" }) : null;
  if (player) {
    player.className = "batch-player";
    holder.append(player);
  }
  $("#run").hidden = true;
  let items = [];
  let selected = 0;
  let generation = 0;
  let timer;

  const outputName = (item) => `${baseName(item.file.name)}.${extension(item)}`;

  function draw() {
    const done = items.filter((item) => item.blob);
    list.innerHTML = items
      .map((item, i) => {
        let result = `<span class="muted">${item.working ? "обробляю…" : fmtBytes(item.file.size)}</span>`;
        if (item.error) result = `<span class="error">${escapeHtml(item.error)}</span>`;
        else if (item.blob) result = `<span>${item.detail} · ${fmtBytes(item.file.size)} → ${fmtBytes(item.blob.size)}${change(item.file.size, item.blob.size)}</span><button type="button" class="link" data-save="${i}">завантажити</button>`;
        return `<li class="${i === selected ? "selected" : ""}" data-pick="${i}"><span>${escapeHtml(item.file.name)}</span>${result}</li>`;
      })
      .join("");
    block.hidden = !done.length;
    $("#zip").hidden = done.length < 2;
    if (!done.length) return;
    const before = done.reduce((sum, item) => sum + item.file.size, 0);
    const after = done.reduce((sum, item) => sum + item.blob.size, 0);
    headline.textContent = `${done.length === items.length ? "" : `${done.length} з ${items.length}: `}${fmtBytes(before)} → ${fmtBytes(after)}${change(before, after)}`;
  }

  async function showSelected() {
    const item = items[selected];
    if (!item?.blob) return;
    if (compare) await compare.set(item.file, item.blob);
    if (player) {
      if (player.src) URL.revokeObjectURL(player.src);
      player.src = URL.createObjectURL(item.blob);
    }
    facts(table, [
      ["файл", item.file.name],
      ["розмір", item.detail],
      ["формат", extension(item).toUpperCase()],
      ["було", fmtBytes(item.file.size)],
      ["стало", `${fmtBytes(item.blob.size)}${change(item.file.size, item.blob.size)}`],
      ["оброблено за", fmtSeconds(item.seconds)],
    ]);
    saveOne.textContent = `завантажити ${outputName(item)}`;
  }

  async function runAll() {
    const current = ++generation;
    say(status, "");
    for (const item of items) {
      if (item.blob || item.error) continue;
      item.working = true;
      draw();
      const started = performance.now();
      try {
        const result = await process(item.file);
        if (current !== generation) return;
        Object.assign(item, result, { error: null, working: false, seconds: (performance.now() - started) / 1000 });
      } catch (error) {
        if (current !== generation) return;
        Object.assign(item, { error: error.message, working: false });
      }
      if (!items[selected]?.blob || items.indexOf(item) === selected) selected = items.indexOf(item);
      draw();
      if (items.indexOf(item) === selected) await showSelected();
    }
    const failed = items.filter((item) => item.error).length;
    if (failed) say(status, `не вийшло: ${failed} з ${items.length}`, "error");
  }

  const schedule = () => {
    clearTimeout(timer);
    timer = setTimeout(runAll, 250);
  };

  $("file-drop").addEventListener("files", (event) => {
    items = [...items, ...event.detail.map((file) => ({ file }))];
    draw();
    schedule();
  });

  list.addEventListener("click", async (event) => {
    const save = event.target.closest("[data-save]");
    if (save) {
      const item = items[Number(save.dataset.save)];
      download(item.blob, outputName(item));
      return;
    }
    const row = event.target.closest("[data-pick]");
    if (!row) return;
    selected = Number(row.dataset.pick);
    draw();
    await showSelected();
  });

  saveOne.addEventListener("click", () => {
    const item = items[selected];
    if (item?.blob) download(item.blob, outputName(item));
  });

  $("#zip").addEventListener("click", async () => {
    const { zipSync } = await import("/vendor/fflate.js");
    const entries = {};
    for (const item of items.filter((item) => item.blob)) {
      let name = outputName(item);
      for (let n = 2; name in entries; n++) name = `${baseName(item.file.name)}-${n}.${extension(item)}`;
      entries[name] = [new Uint8Array(await item.blob.arrayBuffer()), { level: 0 }];
    }
    download(new Blob([zipSync(entries)], { type: "application/zip" }), zipName);
  });

  draw();

  return {
    reset() {
      generation++;
      items = items.map(({ file }) => ({ file }));
      draw();
      schedule();
    },
  };
}
