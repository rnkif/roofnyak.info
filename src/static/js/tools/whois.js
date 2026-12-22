import { render, say, escapeHtml, fmtNumber } from "/js/ui.js";
import { rdap } from "/js/lib/net.js";
import { findEntity, vcard, eventDate, fmtDate } from "/js/lib/rdap.js";

const statuses = {
  active: "активний",
  ok: "активний",
  inactive: "неактивний, без DNS-серверів",
  "client transfer prohibited": "заборонено переносити до іншого реєстратора (захист від крадіжки)",
  "server transfer prohibited": "реєстр заборонив перенесення",
  "client delete prohibited": "заборонено видаляти",
  "server delete prohibited": "реєстр заборонив видалення",
  "client update prohibited": "заборонено змінювати",
  "server update prohibited": "реєстр заборонив зміни",
  "client renew prohibited": "заборонено продовжувати",
  "server renew prohibited": "реєстр заборонив продовження",
  "client hold": "призупинений реєстратором, сайт і пошта не працюють",
  "server hold": "призупинений реєстром, сайт і пошта не працюють",
  "redemption period": "термін минув, власник ще може викупити",
  "pending delete": "скоро буде видалений і звільниться",
  "pending transfer": "переноситься до іншого реєстратора",
  "pending create": "реєструється",
  "pending renew": "продовжується",
  "pending update": "оновлюється",
  "auto renew period": "щойно автоматично продовжений",
  "add period": "щойно зареєстрований",
  "renew period": "щойно продовжений",
  "transfer period": "щойно перенесений",
  "associated": "використовується",
};

function domainFrom(text) {
  const value = text.trim();
  const url = new URL(/^[a-z][a-z0-9+.-]*:\/\//i.test(value) ? value : `http://${value}`);
  return url.hostname.replace(/\.$/, "");
}

function daysLeft(date) {
  const days = Math.ceil((date - Date.now()) / 86400000);
  if (days < 0) return `закінчився ${fmtNumber(-days)} дн. тому`;
  return `лишилось ${fmtNumber(days)} дн.`;
}

export default function (root) {
  const $ = render(root, `
    <form id="form">
      <div class="row">
        <div class="field">
          <label for="domain">Домен</label>
          <input id="domain" type="text" placeholder="roofnyak.info" autocomplete="off" spellcheck="false" required>
        </div>
        <div class="field narrow">
          <button class="primary">Перевірити</button>
        </div>
      </div>
    </form>
    <p id="status" class="status" role="status"></p>
    <div id="result"></div>
  `);

  const status = $("#status");
  const result = $("#result");

  async function lookup(domain) {
    const labels = domain.split(".");
    for (let i = 0; i < labels.length - 1; i++) {
      const name = labels.slice(i).join(".");
      const data = await rdap(`domain/${name}`);
      if (data) return data;
    }
    return null;
  }

  $("#form").addEventListener("submit", async (event) => {
    event.preventDefault();
    result.innerHTML = "";
    let domain;
    try {
      domain = domainFrom($("#domain").value);
    } catch {
      say(status, "Це не схоже на домен. Введи щось на зразок roofnyak.info.", "error");
      return;
    }
    if (!domain.includes(".")) {
      say(status, "Введи домен разом із зоною, наприклад roofnyak.info.", "error");
      return;
    }

    say(status, "Запитую реєстр…");
    try {
      const data = await lookup(domain);
      if (!data) {
        const zone = domain.slice(domain.lastIndexOf("."));
        say(status, `Даних про ${domain} нема. Або домен вільний, або зона ${zone} не підтримує RDAP, і тоді дивись whois на сайті її реєстру.`);
        return;
      }
      say(status, "");
      const registrar = findEntity(data, "registrar");
      const abuse = registrar && findEntity(registrar, "abuse");
      const registered = eventDate(data, "registration");
      const expires = eventDate(data, "expiration");
      const changed = eventDate(data, "last changed");
      const nameservers = (data.nameservers || []).map((ns) => ns.ldhName.toLowerCase());
      const dnssec = data.secureDNS && (data.secureDNS.delegationSigned ? "увімкнений" : "вимкнений");
      const rows = [
        ["Домен", data.unicodeName && data.unicodeName.toLowerCase() !== data.ldhName.toLowerCase() ? `${data.unicodeName} (${data.ldhName.toLowerCase()})` : data.ldhName.toLowerCase()],
        ["Реєстратор", vcard(registrar, "fn")],
        ["Скарги реєстратору", vcard(abuse, "email")],
        ["Зареєстрований", registered && fmtDate(registered)],
        ["Діє до", expires && `${fmtDate(expires)}, ${daysLeft(expires)}`],
        ["Змінений", changed && fmtDate(changed)],
        ["DNSSEC", dnssec],
      ];
      result.innerHTML = `
        <dl class="kv">
          ${rows.filter(([, value]) => value).map(([term, value]) => `<dt>${term}</dt><dd>${escapeHtml(value)}</dd>`).join("")}
          ${nameservers.length ? `<dt>DNS-сервери</dt><dd class="mono">${nameservers.map(escapeHtml).join("<br>")}</dd>` : ""}
        </dl>
        ${data.status?.length ? `<h3>Статус</h3><ul>${data.status.map((s) => `<li>${escapeHtml(statuses[s] ? `${statuses[s]} (${s})` : s)}</li>`).join("")}</ul>` : ""}`;
    } catch (error) {
      say(status, error instanceof TypeError ? "Немає зв'язку з RDAP-сервером. Перевір інтернет." : error.message, "error");
    }
  });

  $("#domain").focus();
}
