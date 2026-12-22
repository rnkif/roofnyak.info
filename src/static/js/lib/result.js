import { download, facts, fmtBytes } from "/js/ui.js";

export function createResult(container) {
  container.classList.add("result-card");
  container.hidden = true;
  container.innerHTML = '<p class="big"></p><div class="result-preview"></div><dl class="kv"></dl><div class="actions"><button type="button" class="primary"></button></div>';
  const headline = container.querySelector(".big");
  const preview = container.querySelector(".result-preview");
  const table = container.querySelector("dl");
  const button = container.querySelector("button");
  let current;
  let url;
  button.addEventListener("click", () => current && download(current.blob, current.name));
  return {
    show({ blob, name, title, rows = [], preview: kind = blob?.type.split("/")[0] }) {
      current = blob ? { blob, name } : null;
      if (url) URL.revokeObjectURL(url);
      url = blob ? URL.createObjectURL(blob) : null;
      headline.textContent = title ?? (blob ? `готово: ${name} · ${fmtBytes(blob.size)}` : "");
      preview.replaceChildren();
      if (url && blob.type === "application/pdf") {
        const frame = document.createElement("iframe");
        frame.src = url;
        frame.title = name;
        frame.className = "pdf-preview";
        preview.append(frame);
      } else if (url && (kind === "audio" || kind === "video" || kind === "image")) {
        const element = document.createElement(kind === "image" ? "img" : kind);
        element.src = url;
        if (kind !== "image") {
          element.controls = true;
          element.preload = "metadata";
          element.playsInline = true;
        } else element.alt = name;
        preview.append(element);
      }
      facts(table, rows);
      button.textContent = blob ? `завантажити ${name}` : "";
      button.hidden = !blob;
      container.hidden = false;
    },
    hide() {
      container.hidden = true;
    },
  };
}
