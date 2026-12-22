import { render, say, escapeHtml } from "/js/ui.js";
import { base64ToBytes } from "/js/lib/base64.js";
import { plural } from "/js/lib/plural.js";

const claims = [
  ["iat", "Видано"],
  ["nbf", "Діє з"],
  ["exp", "Діє до"],
];

const dateFormat = new Intl.DateTimeFormat("uk-UA", { dateStyle: "long", timeStyle: "medium" });

function decodePart(part, name) {
  try {
    return JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(base64ToBytes(part)));
  } catch {
    throw new Error(`Не вдалося прочитати ${name}. Перевір, чи токен скопійований повністю.`);
  }
}

function relative(seconds) {
  const abs = Math.abs(seconds);
  const [value, one, few, many] =
    abs < 3600 ? [Math.round(abs / 60), "хвилину", "хвилини", "хвилин"]
    : abs < 172800 ? [Math.round(abs / 3600), "годину", "години", "годин"]
    : [Math.round(abs / 86400), "день", "дні", "днів"];
  return `${value} ${plural(value, one, few, many)}`;
}

export default function (root) {
  const $ = render(root, `
    <div class="field">
      <label for="token">JWT</label>
      <textarea id="token" rows="5" class="mono" spellcheck="false" placeholder="eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9…"></textarea>
    </div>
    <p id="status" class="status" role="status"></p>
    <dl class="kv" id="claims"></dl>
    <div class="cols">
      <div class="field">
        <label for="header">Заголовок</label>
        <textarea id="header" rows="6" readonly class="mono"></textarea>
      </div>
      <div class="field">
        <label for="payload">Дані</label>
        <textarea id="payload" rows="12" readonly class="mono"></textarea>
      </div>
    </div>
    <div class="actions">
      <button type="button" data-copy="payload">Скопіювати дані</button>
    </div>
    <p class="note">Підпис тут не перевіряється: для цього потрібен секретний ключ сервера.</p>
  `);

  const status = $("#status");

  function update() {
    $("#header").value = "";
    $("#payload").value = "";
    $("#claims").innerHTML = "";
    say(status, "");
    const token = $("#token").value.trim().replace(/^Bearer\s+/i, "");
    if (!token) return;
    const parts = token.split(".");
    if (parts.length !== 3) {
      say(status, "У JWT мають бути три частини, розділені крапками.", "error");
      return;
    }
    try {
      const header = decodePart(parts[0], "заголовок");
      const payload = decodePart(parts[1], "дані");
      $("#header").value = JSON.stringify(header, null, 2);
      $("#payload").value = JSON.stringify(payload, null, 2);
      const now = Date.now() / 1000;
      const rows = [["Алгоритм", escapeHtml(header.alg ?? "не вказаний")]];
      for (const [claim, label] of claims) {
        if (typeof payload[claim] !== "number") continue;
        let text = dateFormat.format(new Date(payload[claim] * 1000));
        if (claim === "exp") {
          text += payload.exp < now
            ? ` <span class="error">(закінчився ${relative(now - payload.exp)} тому)</span>`
            : ` (ще ${relative(payload.exp - now)})`;
        }
        if (claim === "nbf" && payload.nbf > now) text += ` <span class="error">(ще не діє)</span>`;
        rows.push([label, text]);
      }
      if (payload.sub !== undefined) rows.push(["Суб'єкт (sub)", escapeHtml(String(payload.sub))]);
      if (payload.iss !== undefined) rows.push(["Видавець (iss)", escapeHtml(String(payload.iss))]);
      $("#claims").innerHTML = rows.map(([dt, dd]) => `<dt>${dt}</dt><dd>${dd}</dd>`).join("");
    } catch (error) {
      say(status, error.message, "error");
    }
  }

  $("#token").addEventListener("input", update);
  $("#token").focus();
}
