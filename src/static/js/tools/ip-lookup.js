import { render, say, escapeHtml } from "/js/ui.js";
import { rdap, isIPv4, isIPv6 } from "/js/lib/net.js";
import { findEntity, vcard, eventDate, fmtDate, countryName } from "/js/lib/rdap.js";

const registries = {
  "whois.ripe.net": "RIPE NCC (Європа, Близький Схід, Центральна Азія)",
  "whois.arin.net": "ARIN (Північна Америка)",
  "whois.apnic.net": "APNIC (Азія й Океанія)",
  "whois.lacnic.net": "LACNIC (Латинська Америка)",
  "whois.afrinic.net": "AFRINIC (Африка)",
};

export default function (root) {
  const $ = render(root, `
    <form id="form">
      <div class="row">
        <div class="field">
          <label for="ip">IP-адреса</label>
          <input id="ip" type="text" placeholder="8.8.8.8" autocomplete="off" spellcheck="false" required>
        </div>
        <div class="field narrow">
          <button class="primary">Перевірити</button>
        </div>
      </div>
    </form>
    <p id="status" class="status" role="status"></p>
    <dl class="kv" id="result"></dl>
  `);

  const status = $("#status");
  const result = $("#result");

  $("#form").addEventListener("submit", async (event) => {
    event.preventDefault();
    result.innerHTML = "";
    const ip = $("#ip").value.trim();
    if (!isIPv4(ip) && !isIPv6(ip)) {
      say(status, "Це не IP-адреса. Введи щось на зразок 8.8.8.8 або 2001:4860:4860::8888. Для доменів є DNS-запит.", "error");
      return;
    }

    say(status, "Запитую реєстр…");
    try {
      const data = await rdap(`ip/${ip}`);
      if (!data) {
        say(status, "Реєстр не має даних про цю адресу. Можливо, це приватна адреса, як 192.168.x.x.");
        return;
      }
      say(status, "");
      const owner = findEntity(data, "registrant", "org") || findEntity(data, "registrant");
      const abuse = findEntity(data, "abuse");
      const cidrs = data.cidr0_cidrs?.map((c) => `${c.v4prefix || c.v6prefix}/${c.length}`).join(", ");
      const registered = eventDate(data, "registration");
      const changed = eventDate(data, "last changed");
      const rows = [
        ["Діапазон", `${data.startAddress} - ${data.endAddress}`],
        ["CIDR", cidrs],
        ["Назва мережі", data.name],
        ["Організація", vcard(owner, "fn")],
        ["Країна", data.country && countryName(data.country)],
        ["Тип", data.type],
        ["Пошта для скарг", vcard(abuse, "email")],
        ["Реєстр", registries[data.port43] || data.port43],
        ["Зареєстрована", registered && fmtDate(registered)],
        ["Змінена", changed && fmtDate(changed)],
      ];
      result.innerHTML = rows
        .filter(([, value]) => value)
        .map(([term, value]) => `<dt>${term}</dt><dd>${escapeHtml(value)}</dd>`)
        .join("");
    } catch (error) {
      say(status, error instanceof TypeError ? "Немає зв'язку з RDAP-сервером. Перевір інтернет." : error.message, "error");
    }
  });

  $("#ip").focus();
}
