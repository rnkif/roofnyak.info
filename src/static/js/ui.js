const numberFormats = new Map();

const textValue = Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, "value");
const encoder = new TextEncoder();

function countWord(n, one, few, many) {
  const tail = n % 100;
  if (tail % 10 === 1 && tail !== 11) return one;
  if (tail % 10 >= 2 && tail % 10 <= 4 && (tail < 12 || tail > 14)) return few;
  return many;
}

function textStats(textarea) {
  const stats = document.createElement("p");
  stats.className = "text-stats";
  stats.setAttribute("aria-live", "off");
  textarea.after(stats);
  const update = () => {
    const text = textValue.get.call(textarea);
    if (!text) {
      stats.textContent = "";
      return;
    }
    const chars = [...text].length;
    const words = (text.match(/[\p{L}\p{N}'’]+/gu) ?? []).length;
    const lines = text.split("\n").length;
    const bytes = encoder.encode(text).length;
    stats.textContent = [
      `${fmtNumber(chars, 0)} ${countWord(chars, "символ", "символи", "символів")}`,
      `${fmtNumber(words, 0)} ${countWord(words, "слово", "слова", "слів")}`,
      `${fmtNumber(lines, 0)} ${countWord(lines, "рядок", "рядки", "рядків")}`,
      fmtBytes(bytes),
    ].join(" · ");
  };
  Object.defineProperty(textarea, "value", {
    configurable: true,
    get: () => textValue.get.call(textarea),
    set: (value) => {
      textValue.set.call(textarea, value);
      update();
    },
  });
  textarea.addEventListener("input", update);
  update();
}

export function render(root, markup) {
  root.innerHTML = markup;
  for (const textarea of root.querySelectorAll("textarea:not([data-nostats])")) textStats(textarea);
  return (selector) => root.querySelector(selector);
}

export function escapeHtml(text) {
  return String(text).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
}

export function fmtSeconds(seconds) {
  if (seconds < 0.1) return "менше 0,1 с";
  if (seconds < 60) return `${fmtNumber(seconds, 1)} с`;
  return `${Math.floor(seconds / 60)} хв ${Math.round(seconds % 60)} с`;
}

export function fmtNumber(value, maxDigits = 2) {
  if (!numberFormats.has(maxDigits)) {
    numberFormats.set(maxDigits, new Intl.NumberFormat("uk-UA", { maximumFractionDigits: maxDigits }));
  }
  return numberFormats.get(maxDigits).format(value);
}

export function fmtBytes(bytes) {
  const units = ["Б", "КБ", "МБ", "ГБ", "ТБ"];
  let value = bytes;
  let unit = 0;
  while (value >= 1024 && unit < units.length - 1) {
    value /= 1024;
    unit++;
  }
  return `${fmtNumber(value, unit === 0 ? 0 : 1)} ${units[unit]}`;
}

export function facts(element, rows) {
  element.innerHTML = rows
    .filter(([, value]) => value !== null && value !== undefined && value !== "")
    .map(([key, value]) => `<dt>${escapeHtml(key)}</dt><dd>${escapeHtml(String(value))}</dd>`)
    .join("");
}

export function say(element, text, kind = "") {
  element.textContent = text;
  element.classList.toggle("error", kind === "error");
  element.classList.toggle("ok", kind === "ok");
}

export function flash(button, label) {
  if (!button.dataset.label) button.dataset.label = button.textContent;
  button.textContent = label;
  clearTimeout(button.flashTimer);
  button.flashTimer = setTimeout(() => {
    button.textContent = button.dataset.label;
  }, 1500);
}

export async function copyText(text, button) {
  await navigator.clipboard.writeText(text);
  if (button) flash(button, "Скопійовано");
}

export function toast(text) {
  let box = document.querySelector(".toast");
  if (!box) {
    box = document.createElement("div");
    box.className = "toast";
    box.setAttribute("role", "status");
    document.body.append(box);
  }
  box.textContent = text;
  box.classList.add("shown");
  clearTimeout(box.timer);
  box.timer = setTimeout(() => box.classList.remove("shown"), 2600);
}

export function download(data, filename, type = "text/plain;charset=utf-8") {
  const blob = data instanceof Blob ? data : new Blob([data], { type });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 10000);
  toast(`✓ збережено: ${filename} · ${fmtBytes(blob.size)}`);
}

export function debounce(fn, ms = 250) {
  let timer;
  return (...args) => {
    clearTimeout(timer);
    timer = setTimeout(() => fn(...args), ms);
  };
}

export function stored(key, fallback) {
  const raw = localStorage.getItem(`roofnyak:${key}`);
  return raw === null ? fallback : JSON.parse(raw);
}

export function store(key, value) {
  localStorage.setItem(`roofnyak:${key}`, JSON.stringify(value));
}

document.addEventListener("click", (event) => {
  const button = event.target.closest("[data-copy]");
  if (!button) return;
  const source = document.getElementById(button.dataset.copy);
  copyText("value" in source ? source.value : source.textContent, button);
});

class FileDrop extends HTMLElement {
  connectedCallback() {
    if (this.input) return;
    const multiple = this.hasAttribute("multiple");
    this.input = document.createElement("input");
    this.input.type = "file";
    this.input.multiple = multiple;
    if (this.hasAttribute("accept")) this.input.accept = this.getAttribute("accept");

    const button = document.createElement("button");
    button.type = "button";
    button.textContent = this.getAttribute("label") || (multiple ? "Вибрати файли" : "Вибрати файл");
    button.addEventListener("click", () => this.input.click());

    const text = document.createElement("span");
    text.textContent = this.hasAttribute("paste")
      ? "або перетягни сюди чи встав з буфера"
      : "або перетягни сюди";

    this.button = button;
    this.chosen = document.createElement("div");
    this.chosen.className = "chosen";
    this.chosen.setAttribute("aria-live", "polite");
    this.append(button, text, this.input, this.chosen);

    this.input.addEventListener("change", () => {
      this.emit([...this.input.files]);
      this.input.value = "";
    });
    this.addEventListener("dragover", (event) => {
      event.preventDefault();
      this.classList.add("over");
    });
    this.addEventListener("dragleave", () => this.classList.remove("over"));
    this.addEventListener("drop", (event) => {
      event.preventDefault();
      this.classList.remove("over");
      this.emit([...event.dataTransfer.files]);
    });
    if (this.hasAttribute("paste")) {
      document.addEventListener("paste", (event) => {
        if (event.target.closest("input, textarea")) return;
        this.emit([...event.clipboardData.files]);
      });
    }
  }

  emit(files) {
    const accepted = files.filter((file) => this.accepts(file));
    const rejected = files.filter((file) => !this.accepts(file));
    this.show(this.input.multiple ? accepted : accepted.slice(0, 1), rejected);
    if (!accepted.length) return;
    this.dispatchEvent(new CustomEvent("files", { detail: this.input.multiple ? accepted : accepted.slice(0, 1) }));
  }

  show(files, rejected) {
    for (const url of this.urls ?? []) URL.revokeObjectURL(url);
    this.urls = [];
    this.chosen.replaceChildren();
    if (rejected.length) {
      const note = document.createElement("p");
      note.className = "error";
      note.textContent = `не підходить: ${rejected.map((file) => file.name).join(", ")}. тут треба ${this.expected()}`;
      this.chosen.append(note);
    }
    if (!files.length) return;
    if (this.input.multiple) {
      const line = document.createElement("p");
      line.textContent = `додано файлів: ${files.length},разом ${fmtBytes(files.reduce((sum, file) => sum + file.size, 0))}`;
      this.chosen.append(line);
      return;
    }
    const [file] = files;
    const chip = document.createElement("div");
    chip.className = "chip";
    const kind = file.type.split("/")[0];
    const info = document.createElement("span");
    info.className = "chip-info";
    const name = document.createElement("b");
    name.textContent = file.name;
    const meta = document.createElement("span");
    meta.textContent = fmtBytes(file.size);
    info.append(name, meta);
    const url = URL.createObjectURL(file);
    this.urls.push(url);
    let thumb;
    if (kind === "image") {
      thumb = document.createElement("img");
      thumb.alt = "";
      thumb.src = url;
      thumb.onload = () => (meta.textContent = `${thumb.naturalWidth} × ${thumb.naturalHeight},${fmtBytes(file.size)}`);
    } else {
      thumb = document.createElement("span");
      thumb.textContent = (file.name.split(".").pop() || kind).slice(0, 4).toUpperCase();
      if (kind === "video" || kind === "audio") {
        const media = document.createElement(kind);
        media.preload = "metadata";
        media.src = url;
        media.onloadedmetadata = () => {
          const time = Math.round(media.duration);
          const size = kind === "video" && media.videoWidth ? `${media.videoWidth} × ${media.videoHeight},` : "";
          if (Number.isFinite(time)) meta.textContent = `${size}${Math.floor(time / 60)}:${String(time % 60).padStart(2, "0")},${fmtBytes(file.size)}`;
        };
      }
    }
    thumb.className = "chip-thumb";
    chip.append(thumb, info);
    this.chosen.append(chip);
    this.button.textContent = "інший файл";
  }

  expected() {
    const accept = this.getAttribute("accept") ?? "";
    const kinds = { "image/*": "картинка", "video/*": "відео", "audio/*": "звук", "application/pdf": "PDF" };
    const known = accept.split(",").map((rule) => kinds[rule.trim()]).filter(Boolean);
    return known.length ? [...new Set(known)].join(" чі ") : accept.split(",").map((rule) => rule.trim()).join(" ");
  }

  accepts(file) {
    const accept = this.getAttribute("accept");
    if (!accept) return true;
    return accept.split(",").some((rule) => {
      rule = rule.trim().toLowerCase();
      if (rule.startsWith(".")) return file.name.toLowerCase().endsWith(rule);
      if (rule.endsWith("/*")) return file.type.startsWith(rule.slice(0, -1));
      return file.type === rule;
    });
  }
}

customElements.define("file-drop", FileDrop);
