import { render, say, escapeHtml } from "/js/ui.js";
import { expandIPv6, reverseName } from "/js/lib/net.js";
import { ipToInt, intToIp } from "/js/lib/ipv4.js";

function parseIPv4(text) {
  const value = text.trim().replace(/\s+/g, "");
  const dotted = ipToInt(value);
  if (dotted !== null) return dotted;
  let number = null;
  if (/^\d+$/.test(value)) number = Number(value);
  else if (/^0x[0-9a-f]{1,8}$/i.test(value)) number = parseInt(value, 16);
  else if (/^[01]{32}$/.test(value)) number = parseInt(value, 2);
  else if (/^[01]{8}(\.[01]{8}){3}$/.test(value)) number = parseInt(value.replaceAll(".", ""), 2);
  return number !== null && number <= 2 ** 32 - 1 ? number : null;
}

function octets(value, radix, width) {
  return intToIp(value)
    .split(".")
    .map((part) => Number(part).toString(radix).toUpperCase().padStart(width, "0"));
}

function compressIPv6(groups) {
  const parts = groups.map((group) => parseInt(group, 16).toString(16));
  if (parts.slice(0, 5).every((part) => part === "0") && parts[5] === "ffff") {
    return `::ffff:${intToIp(parseInt(groups[6] + groups[7], 16))}`;
  }
  let best = { start: -1, length: 0 };
  for (let i = 0; i < 8; i++) {
    let length = 0;
    while (i + length < 8 && parts[i + length] === "0") length++;
    if (length > best.length) best = { start: i, length };
    i += length;
  }
  if (best.length < 2) return parts.join(":");
  return `${parts.slice(0, best.start).join(":")}::${parts.slice(best.start + best.length).join(":")}`;
}

function rows(list) {
  return list
    .map(([term, id, value]) => `<dt>${term}</dt><dd><span id="${id}" class="mono">${escapeHtml(value)}</span> <button type="button" class="link" data-copy="${id}">Скопіювати</button></dd>`)
    .join("");
}

export default function (root) {
  const $ = render(root, `
    <h2>IPv4</h2>
    <div class="field">
      <label for="v4">Адреса або число</label>
      <input id="v4" type="text" value="192.168.1.10" autocomplete="off" spellcheck="false">
      <p class="hint">Можна ввести 192.168.1.10, 3232235786, 0xC0A8010A або двійковий запис.</p>
    </div>
    <p id="v4-status" class="status" role="status"></p>
    <dl class="kv" id="v4-result"></dl>
    <h2>IPv6</h2>
    <div class="field">
      <label for="v6">Адреса</label>
      <input id="v6" type="text" value="2001:0db8:0000:0000:0000:ff00:0042:8329" autocomplete="off" spellcheck="false">
    </div>
    <p id="v6-status" class="status" role="status"></p>
    <dl class="kv" id="v6-result"></dl>
  `);

  function updateV4() {
    const value = parseIPv4($("#v4").value);
    $("#v4-result").innerHTML = "";
    if (value === null) {
      say($("#v4-status"), "Не схоже на IPv4-адресу чи число від 0 до 4 294 967 295.", "error");
      return;
    }
    say($("#v4-status"), "");
    $("#v4-result").innerHTML = rows([
      ["Звичайний вигляд", "v4-dotted", intToIp(value)],
      ["Десяткове число", "v4-decimal", String(value)],
      ["Шістнадцяткове", "v4-hex", `0x${value.toString(16).toUpperCase().padStart(8, "0")}`],
      ["Hex по байтах", "v4-hex-dotted", octets(value, 16, 2).join(".")],
      ["Двійкове", "v4-binary", value.toString(2).padStart(32, "0")],
      ["Двійкове по байтах", "v4-binary-dotted", octets(value, 2, 8).join(".")],
      ["Вісімкове по байтах", "v4-octal", octets(value, 8, 4).join(".")],
      ["У форматі IPv6", "v4-mapped", `::ffff:${intToIp(value)}`],
    ]);
  }

  function updateV6() {
    const groups = expandIPv6($("#v6").value);
    $("#v6-result").innerHTML = "";
    if (!groups) {
      say($("#v6-status"), "Не схоже на IPv6-адресу. Приклад: 2001:db8::1.", "error");
      return;
    }
    say($("#v6-status"), "");
    const full = groups.join(":");
    $("#v6-result").innerHTML = rows([
      ["Скорочена форма", "v6-short", compressIPv6(groups)],
      ["Повна форма", "v6-full", full],
      ["Зворотна зона", "v6-reverse", reverseName(full)],
    ]);
  }

  $("#v4").addEventListener("input", updateV4);
  $("#v6").addEventListener("input", updateV6);
  updateV4();
  updateV6();
}
