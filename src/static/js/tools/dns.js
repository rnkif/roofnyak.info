import { render, say, escapeHtml, fmtNumber } from "/js/ui.js";
import { dnsQuery, isIPv4, isIPv6, reverseName } from "/js/lib/net.js";

const types = ["A", "AAAA", "CNAME", "MX", "NS", "TXT", "SOA", "CAA", "SRV", "HTTPS", "PTR"];
const everyday = ["A", "AAAA", "CNAME", "MX", "NS", "TXT", "SOA", "CAA"];

function hostFrom(text) {
  const value = text.trim();
  if (!value) return "";
  if (/^[a-z][a-z0-9+.-]*:\/\//i.test(value)) return new URL(value).hostname;
  return value.replace(/\/.*$/, "").replace(/\.$/, "");
}

function ttl(seconds) {
  if (seconds < 120) return `${seconds} с`;
  if (seconds < 7200) return `${fmtNumber(seconds / 60, 0)} хв`;
  if (seconds < 172800) return `${fmtNumber(seconds / 3600, 0)} год`;
  return `${fmtNumber(seconds / 86400, 0)} дн`;
}

export default function (root) {
  const $ = render(root, `
    <form id="form">
      <div class="row">
        <div class="field">
          <label for="name">Домен або IP</label>
          <input id="name" type="text" placeholder="roofnyak.info" autocomplete="off" spellcheck="false" required>
        </div>
        <div class="field narrow">
          <label for="type">Тип запису</label>
          <select id="type">
            <option value="all">Усі основні</option>
            ${types.map((type) => `<option>${type}</option>`).join("")}
          </select>
        </div>
        <div class="field narrow">
          <button class="primary">Перевірити</button>
        </div>
      </div>
    </form>
    <p id="status" class="status" role="status"></p>
    <div id="result" class="table-scroll"></div>
  `);

  const status = $("#status");
  const result = $("#result");

  $("#form").addEventListener("submit", async (event) => {
    event.preventDefault();
    result.innerHTML = "";
    let name;
    try {
      name = hostFrom($("#name").value);
    } catch {
      say(status, "Це не схоже на домен або посилання.", "error");
      return;
    }
    let type = $("#type").value;
    if (isIPv4(name) || isIPv6(name)) {
      name = reverseName(name);
      type = "PTR";
      $("#type").value = "PTR";
    }

    say(status, "Запитую…");
    try {
      const queried = type === "all" ? everyday : [type];
      const answers = (await Promise.all(queried.map((t) => dnsQuery(name, t)))).flat();
      const unique = answers.filter((a, i) => answers.findIndex((b) => b.type === a.type && b.data === a.data) === i);
      if (!unique.length) {
        say(status, type === "all" ? `Для ${name} записів нема.` : `Записів ${type} для ${name} нема.`);
        return;
      }
      say(status, "");
      result.innerHTML = `
        <table class="data">
          <thead><tr><th>Тип</th><th>Значення</th><th class="num">TTL</th></tr></thead>
          <tbody>
            ${unique.map((a) => `<tr><td>${a.type}</td><td class="mono">${escapeHtml(a.data)}</td><td class="num">${ttl(a.ttl)}</td></tr>`).join("")}
          </tbody>
        </table>`;
    } catch (error) {
      say(status, error instanceof TypeError ? "Немає зв'язку з DNS-сервером. Перевір інтернет." : error.message, "error");
    }
  });

  $("#name").focus();
}
