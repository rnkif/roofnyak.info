import { render, say, fmtNumber } from "/js/ui.js";
import { ipToInt, intToIp } from "/js/lib/ipv4.js";

const special = [
  ["10.0.0.0", 8, "приватна (RFC 1918)"],
  ["172.16.0.0", 12, "приватна (RFC 1918)"],
  ["192.168.0.0", 16, "приватна (RFC 1918)"],
  ["100.64.0.0", 10, "спільна адреса провайдера (CGNAT)"],
  ["127.0.0.0", 8, "loopback, сам комп'ютер"],
  ["169.254.0.0", 16, "link-local, видається сама, коли нема DHCP"],
  ["0.0.0.0", 8, "службова, «ця мережа»"],
  ["192.0.2.0", 24, "для документації"],
  ["198.51.100.0", 24, "для документації"],
  ["203.0.113.0", 24, "для документації"],
  ["224.0.0.0", 4, "multicast"],
  ["240.0.0.0", 4, "зарезервована"],
];

function binary(value) {
  return intToIp(value)
    .split(".")
    .map((part) => Number(part).toString(2).padStart(8, "0"))
    .join(".");
}

function parsePrefix(text) {
  const value = text.trim().replace(/^\//, "");
  if (/^\d{1,2}$/.test(value) && Number(value) <= 32) return Number(value);
  const mask = ipToInt(value);
  if (mask === null) return null;
  const wildcard = 2 ** 32 - 1 - mask;
  const bits = Math.log2(wildcard + 1);
  return Number.isInteger(bits) ? 32 - bits : null;
}

function describe(network, prefix) {
  const size = 2 ** (32 - prefix);
  const broadcast = network + size - 1;
  if (prefix === 32) return { network, broadcast, first: network, last: network, hosts: 1, size };
  if (prefix === 31) return { network, broadcast, first: network, last: broadcast, hosts: 2, size };
  return { network, broadcast, first: network + 1, last: broadcast - 1, hosts: size - 2, size };
}

function kind(ip) {
  if (ip === 2 ** 32 - 1) return "широкомовна для всієї мережі";
  const match = special.find(([start, bits]) => Math.floor(ip / 2 ** (32 - bits)) === Math.floor(ipToInt(start) / 2 ** (32 - bits)));
  return match ? match[2] : "публічна";
}

function ipClass(ip) {
  const first = Math.floor(ip / 2 ** 24);
  if (first < 128) return "A";
  if (first < 192) return "B";
  if (first < 224) return "C";
  if (first < 240) return "D";
  return "E";
}

export default function (root) {
  const $ = render(root, `
    <div class="row">
      <div class="field">
        <label for="address">IP-адреса</label>
        <input id="address" type="text" value="192.168.1.10/24" autocomplete="off" spellcheck="false">
      </div>
      <div class="field">
        <label for="mask">Маска або префікс</label>
        <input id="mask" type="text" placeholder="255.255.255.0 або 24" autocomplete="off" spellcheck="false">
      </div>
    </div>
    <p id="status" class="status" role="status"></p>
    <dl class="kv" id="result"></dl>
    <h2>Поділ на підмережі</h2>
    <div class="row">
      <div class="field narrow">
        <label for="parts">Скільки підмереж</label>
        <input id="parts" type="number" min="2" value="4">
      </div>
    </div>
    <p id="split-status" class="status" role="status"></p>
    <div id="split" class="table-scroll"></div>
  `);

  const status = $("#status");
  const result = $("#result");

  function update() {
    result.innerHTML = "";
    $("#split").innerHTML = "";
    say($("#split-status"), "");
    let [address, inlinePrefix] = $("#address").value.trim().split(/\s*[\/\s]\s*/);
    const ip = ipToInt(address || "");
    if (ip === null) {
      say(status, "Адреса має бути на зразок 192.168.1.10.", "error");
      return;
    }
    const prefix = parsePrefix(inlinePrefix ?? $("#mask").value);
    if (prefix === null) {
      say(status, "Маска має бути префіксом від 0 до 32 або на зразок 255.255.255.0.", "error");
      return;
    }
    say(status, "");

    const size = 2 ** (32 - prefix);
    const net = describe(ip - (ip % size), prefix);
    const mask = 2 ** 32 - size;
    const rows = [
      ["Мережа", `${intToIp(net.network)}/${prefix}`],
      ["Маска", intToIp(mask)],
      ["Wildcard", intToIp(size - 1)],
      ["Широкомовна адреса", prefix >= 31 ? "нема" : intToIp(net.broadcast)],
      ["Перша адреса для хостів", intToIp(net.first)],
      ["Остання адреса для хостів", intToIp(net.last)],
      ["Адрес для хостів", fmtNumber(net.hosts)],
      ["Всього адрес", fmtNumber(net.size)],
      ["Клас", ipClass(ip)],
      ["Тип адреси", kind(ip)],
      ["Адреса двійково", binary(ip)],
      ["Маска двійково", binary(mask)],
    ];
    result.innerHTML = rows.map(([term, value]) => `<dt>${term}</dt><dd${term.includes("двійково") ? ' class="mono"' : ""}>${value}</dd>`).join("");

    const parts = Number($("#parts").value);
    if (!Number.isInteger(parts) || parts < 2) return;
    const bits = Math.ceil(Math.log2(parts));
    const childPrefix = prefix + bits;
    if (childPrefix > 32) {
      say($("#split-status"), `Мережа /${prefix} замала, щоб поділити її на стільки частин.`, "error");
      return;
    }
    const count = 2 ** bits;
    const childSize = 2 ** (32 - childPrefix);
    const shown = Math.min(count, 256);
    const children = Array.from({ length: shown }, (_, i) => describe(net.network + i * childSize, childPrefix));
    say(
      $("#split-status"),
      `Підмереж: ${fmtNumber(count)}, префікс кожної /${childPrefix}, адрес для хостів у кожній: ${fmtNumber(children[0].hosts)}.${count > shown ? ` Нижче перші ${shown}.` : ""}`,
    );
    $("#split").innerHTML = `
      <table class="data">
        <thead><tr><th>Мережа</th><th>Перша</th><th>Остання</th><th>Широкомовна</th></tr></thead>
        <tbody>${children
          .map((c) => `<tr><td class="mono">${intToIp(c.network)}/${childPrefix}</td><td class="mono">${intToIp(c.first)}</td><td class="mono">${intToIp(c.last)}</td><td class="mono">${childPrefix >= 31 ? "-" : intToIp(c.broadcast)}</td></tr>`)
          .join("")}</tbody>
      </table>`;
  }

  root.addEventListener("input", update);
  update();
}
