import { render, say, download, debounce, stored, store, facts, fmtNumber } from "/js/ui.js";
import { baseName } from "/js/lib/image.js";
import { fmtTime } from "/js/lib/media.js";
import { plural } from "/js/lib/plural.js";

const rates = ["23.976", "24", "25", "29.97", "30", "50", "60"];
const timing = /^\s*((?:\d+:)?\d{1,2}:\d{2}[.,]\d{1,3})\s*-->\s*((?:\d+:)?\d{1,2}:\d{2}[.,]\d{1,3})(.*)$/;

function toMs(text) {
  const [clock, fraction] = text.split(/[.,]/);
  const parts = clock.split(":").map(Number);
  while (parts.length < 3) parts.unshift(0);
  const [hours, minutes, seconds] = parts;
  return ((hours * 60 + minutes) * 60 + seconds) * 1000 + Number(fraction.padEnd(3, "0"));
}

function fromMs(ms, separator) {
  const pad = (n, width = 2) => String(n).padStart(width, "0");
  const hours = Math.floor(ms / 3600000);
  const minutes = Math.floor(ms / 60000) % 60;
  const seconds = Math.floor(ms / 1000) % 60;
  return `${pad(hours)}:${pad(minutes)}:${pad(seconds)}${separator}${pad(ms % 1000, 3)}`;
}

function parse(text) {
  return text
    .replace(/^\uFEFF/, "")
    .replace(/\r\n?/g, "\n")
    .split(/\n{2,}/)
    .map((block) => {
      const lines = block.trim().split("\n");
      const index = lines.findIndex((line) => timing.test(line));
      if (index === -1) return null;
      const [, start, end, settings] = lines[index].match(timing);
      return { start: toMs(start), end: toMs(end), settings: settings.trim(), text: lines.slice(index + 1).join("\n") };
    })
    .filter(Boolean);
}

function write(cues, format) {
  if (format === "srt") {
    return cues.map((cue, i) => `${i + 1}\n${fromMs(cue.start, ",")} --> ${fromMs(cue.end, ",")}\n${cue.text}`).join("\n\n") + "\n";
  }
  const body = cues.map((cue) => `${fromMs(cue.start, ".")} --> ${fromMs(cue.end, ".")}${cue.settings ? ` ${cue.settings}` : ""}\n${cue.text}`).join("\n\n");
  return `WEBVTT\n\n${body}\n`;
}

export default function (root) {
  const saved = stored("subtitles.format", "vtt");
  const $ = render(root, `
    <file-drop accept=".srt,.vtt,text/vtt,text/plain"></file-drop>
    <div class="field">
      <label for="input">Субтитри</label>
      <textarea id="input" rows="10" class="mono" spellcheck="false"></textarea>
    </div>
    <div class="row">
      <div class="field">
        <label for="format">Зберегти як</label>
        <select id="format">
          <option value="srt"${saved === "srt" ? " selected" : ""}>SRT</option>
          <option value="vtt"${saved === "vtt" ? " selected" : ""}>VTT</option>
        </select>
      </div>
      <div class="field">
        <label for="shift">Зсув, секунд</label>
        <input id="shift" type="text" inputmode="decimal" value="0" autocomplete="off">
      </div>
      <div class="field">
        <label for="from-rate">Частота кадрів джерела</label>
        <select id="from-rate">${rates.map((rate) => `<option value="${rate}"${rate === "25" ? " selected" : ""}>${rate.replace(".", ",")}</option>`).join("")}</select>
      </div>
      <div class="field">
        <label for="to-rate">Частота кадрів відео</label>
        <select id="to-rate">${rates.map((rate) => `<option value="${rate}"${rate === "25" ? " selected" : ""}>${rate.replace(".", ",")}</option>`).join("")}</select>
      </div>
    </div>
    <p class="hint">Додатний зсув затримує субтитри, від'ємний показує їх раніше. Частоту кадрів міняй, тільки якщо субтитри поступово розходяться з відео.</p>
    <p class="big" id="headline"></p>
    <dl class="kv" id="facts"></dl>
    <p id="status" class="status" role="status"></p>
    <div class="field">
      <label for="output">Результат</label>
      <textarea id="output" rows="10" class="mono" readonly></textarea>
    </div>
    <div class="actions">
      <button type="button" class="primary" id="save">Завантажити</button>
      <button type="button" data-copy="output">Скопіювати</button>
    </div>
  `);

  const status = $("#status");
  let name = "subtitles";

  function update() {
    const format = $("#format").value;
    store("subtitles.format", format);
    $("#output").value = "";
    $("#save").disabled = true;
    say(status, "");
    say($("#headline"), "");
    facts($("#facts"), []);
    if (!$("#input").value.trim()) return;
    const shift = Number($("#shift").value.trim().replace(",", ".") || 0);
    if (!Number.isFinite(shift)) {
      say(status, "Зсув має бути числом секунд, наприклад -1,5.", "error");
      return;
    }
    const ratio = Number($("#from-rate").value) / Number($("#to-rate").value);
    const cues = parse($("#input").value);
    if (!cues.length) {
      say(status, "Не знайшов жодного субтитру. Потрібен формат SRT або VTT.", "error");
      return;
    }
    const moved = cues.map((cue) => ({ ...cue, start: Math.round(cue.start * ratio + shift * 1000), end: Math.round(cue.end * ratio + shift * 1000) }));
    const early = moved.filter((cue) => cue.start < 0).length;
    if (early) {
      say(status, `Після зсуву ${early} ${plural(early, "субтитр починається", "субтитри починаються", "субтитрів починаються")} раніше початку відео. Зменш зсув.`, "error");
      return;
    }
    $("#output").value = write(moved, format);
    $("#save").disabled = false;
    say($("#headline"), `Субтитрів: ${cues.length}.`);
    facts($("#facts"), [
      ["перший", `${fmtTime(moved[0].start / 1000, 3)}${shift || ratio !== 1 ? `,був ${fmtTime(cues[0].start / 1000, 3)}` : ""}`],
      ["останній закінчується", `${fmtTime(moved.at(-1).end / 1000, 3)}${shift || ratio !== 1 ? `,був ${fmtTime(cues.at(-1).end / 1000, 3)}` : ""}`],
      ["зсув", shift ? `${shift > 0 ? "+" : ""}${fmtNumber(shift, 3)} с` : "нема"],
      ["частота кадрів", ratio !== 1 ? `×${fmtNumber(ratio, 5)}` : "без змін"],
      ["на виході", format.toUpperCase()],
    ]);
  }

  $("file-drop").addEventListener("files", async (event) => {
    const [file] = event.detail;
    name = baseName(file.name);
    $("#input").value = await file.text();
    update();
  });

  $("#input").addEventListener("input", debounce(update));
  $("#shift").addEventListener("input", debounce(update));
  root.addEventListener("change", update);
  update();
  $("#save").addEventListener("click", () => {
    const format = $("#format").value;
    download($("#output").value, `${name}.${format}`, format === "vtt" ? "text/vtt;charset=utf-8" : "application/x-subrip;charset=utf-8");
  });
}
