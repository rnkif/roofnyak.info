import { render, say, escapeHtml, stored, store } from "/js/ui.js";
import { dnsQuery } from "/js/lib/net.js";

const commonSelectors = ["default", "mail", "dkim", "google", "selector1", "selector2", "k1", "s1", "s2"];

function unquote(data) {
  const parts = [...data.matchAll(/"((?:[^"\\]|\\.)*)"/g)].map((m) => m[1].replace(/\\(.)/g, "$1"));
  return parts.length ? parts.join("") : data;
}

async function txt(name) {
  try {
    return (await dnsQuery(name, "TXT")).filter((a) => a.type === "TXT").map((a) => unquote(a.data));
  } catch (error) {
    if (error instanceof TypeError) throw error;
    return [];
  }
}

const isSpf = (record) => /^v=spf1(\s|$)/i.test(record);

function parseTags(record) {
  return Object.fromEntries(
    record
      .split(";")
      .map((part) => part.trim().split(/=(.*)/s).map((s) => s.trim()))
      .filter(([key]) => key)
      .map(([key, value]) => [key.toLowerCase(), value || ""]),
  );
}

function parseTerm(term) {
  const match = term.match(/^([+~?-]?)([a-z0-9]+)(?:[:=/](.*))?$/i);
  return match ? { qualifier: match[1] || "+", name: match[2].toLowerCase(), value: match[3] || "" } : null;
}

async function countLookups(record, budget) {
  let count = 0;
  for (const term of record.split(/\s+/).slice(1)) {
    const parsed = parseTerm(term);
    if (!parsed) continue;
    if (["a", "mx", "ptr", "exists"].includes(parsed.name)) count++;
    if (parsed.name === "include" || parsed.name === "redirect") {
      count++;
      if (budget.left-- > 0) {
        const nested = (await txt(parsed.value)).find(isSpf);
        if (nested) count += await countLookups(nested, budget);
      }
    }
  }
  return count;
}

const qualifiers = { "+": "дозволено", "-": "відхиляти", "~": "позначати підозрілими", "?": "без оцінки" };

function explain({ qualifier, name, value }) {
  switch (name) {
    case "ip4":
    case "ip6":
      return `${qualifiers[qualifier]}: адреси ${value}`;
    case "a":
      return `${qualifiers[qualifier]}: адреси з A-запису ${value || "домену"}`;
    case "mx":
      return `${qualifiers[qualifier]}: поштові сервери з MX ${value || "домену"}`;
    case "include":
      return `${qualifiers[qualifier]}: все, що дозволяє SPF домену ${value}`;
    case "redirect":
      return `правила беруться з ${value}`;
    case "all":
      return `усі інші сервери: ${qualifiers[qualifier]}`;
    case "exists":
      return `${qualifiers[qualifier]}, якщо існує ${value}`;
    case "ptr":
      return `${qualifiers[qualifier]} за зворотним DNS (застарілий спосіб)`;
    default:
      return "";
  }
}

function section(title, verdicts, extra = "") {
  return `<h3>${title}</h3>${verdicts.map(([kind, text]) => `<p class="${kind}">${escapeHtml(text)}</p>`).join("")}${extra}`;
}

function recordBlock(record) {
  return `<pre class="mono">${escapeHtml(record)}</pre>`;
}

async function checkMx(domain) {
  const records = (await dnsQuery(domain, "MX")).filter((a) => a.type === "MX").map((a) => {
    const [priority, host] = a.data.split(/\s+/);
    return { priority: Number(priority), host: host.replace(/\.$/, "") };
  });
  records.sort((a, b) => a.priority - b.priority);
  if (!records.length) return section("MX", [["error", "MX-записів нема, тому пошта на цей домен не приходить."]]);
  if (records.length === 1 && records[0].host === "") return section("MX", [["", "Домен прямо каже, що пошту не приймає (порожній MX)."]]);
  return section(
    "MX",
    [["ok", records.length === 1 ? "Пошту приймає один сервер." : `Серверів, що приймають пошту: ${records.length}. Першим пробують той, у кого менший пріоритет.`]],
    `<table class="data"><thead><tr><th class="num">Пріоритет</th><th>Сервер</th></tr></thead><tbody>${records.map((r) => `<tr><td class="num">${r.priority}</td><td class="mono">${escapeHtml(r.host)}</td></tr>`).join("")}</tbody></table>`,
  );
}

async function checkSpf(domain) {
  const records = (await txt(domain)).filter(isSpf);
  if (!records.length) return section("SPF", [["error", "SPF нема: підробляти листи від імені домену легше, а справжні частіше потрапляють у спам."]]);
  if (records.length > 1) return section("SPF", [["error", "Знайдено кілька SPF-записів. Так не можна: перевірка видасть помилку, лиши один."]], records.map(recordBlock).join(""));

  const record = records[0];
  const terms = record.split(/\s+/).slice(1).map(parseTerm).filter(Boolean);
  const all = terms.find((t) => t.name === "all");
  const redirect = terms.some((t) => t.name === "redirect");
  const lookups = await countLookups(record, { left: 25 });
  const verdicts = [];
  if (all?.qualifier === "+") verdicts.push(["error", "+all дозволяє слати листи від імені домену будь-кому. Заміни на -all або ~all."]);
  else if (all?.qualifier === "?") verdicts.push(["error", "?all нічого не відсікає. Заміни на -all або ~all."]);
  else if (!all && !redirect) verdicts.push(["error", "SPF не закінчується на -all чи ~all, тому чужі сервери не відсікаються."]);
  if (lookups > 10) verdicts.push(["error", `SPF робить приблизно ${lookups} DNS-запитів, а можна не більше 10. Перевірка падатиме з помилкою permerror.`]);
  if (!verdicts.length) verdicts.push(["ok", `SPF налаштований, DNS-запитів при перевірці: приблизно ${lookups} з 10.`]);

  const rows = terms.map((t) => [t.qualifier === "+" ? "" : t.qualifier, t.name, t.value, explain(t)]).filter((row) => row[3]);
  return section(
    "SPF",
    verdicts,
    recordBlock(record) +
      `<div class="table-scroll"><table class="data"><thead><tr><th>Правило</th><th>Що означає</th></tr></thead><tbody>${rows
        .map(([q, name, value, meaning]) => `<tr><td class="mono">${escapeHtml(q + name + (value ? (name === "redirect" ? "=" : ":") + value : ""))}</td><td>${escapeHtml(meaning)}</td></tr>`)
        .join("")}</tbody></table></div>`,
  );
}

async function checkDmarc(domain) {
  const record = (await txt(`_dmarc.${domain}`)).find((r) => /^v=DMARC1/i.test(r));
  if (!record) return section("DMARC", [["error", "DMARC нема. Без нього отримувач сам вирішує, що робити з підробленими листами."]]);
  const tags = parseTags(record);
  const policies = { none: "нічого не робити, тільки слати звіти", quarantine: "класти в спам", reject: "відхиляти" };
  const verdicts = [];
  if (tags.p === "none") verdicts.push(["", "DMARC є, але p=none: підроблені листи не блокуються, приходять тільки звіти."]);
  else if (policies[tags.p]) verdicts.push(["ok", `Листи, що не пройшли перевірку, отримувач має ${policies[tags.p]}.`]);
  else verdicts.push(["error", "У DMARC нема правильного тегу p= (none, quarantine або reject)."]);
  if (tags.pct && Number(tags.pct) < 100) verdicts.push(["", `Правило діє тільки на ${tags.pct}% листів.`]);
  const rows = [
    ["Для піддоменів", tags.sp && policies[tags.sp]],
    ["Звіти", tags.rua?.replace(/mailto:/gi, "")],
    ["Звіти про окремі листи", tags.ruf?.replace(/mailto:/gi, "")],
  ].filter(([, value]) => value);
  return section(
    "DMARC",
    verdicts,
    recordBlock(record) + (rows.length ? `<dl class="kv">${rows.map(([term, value]) => `<dt>${term}</dt><dd>${escapeHtml(value)}</dd>`).join("")}</dl>` : ""),
  );
}

async function describeKey(record) {
  const tags = parseTags(record);
  const key = (tags.p || "").replace(/\s+/g, "");
  if (!key) return "ключ відкликаний (порожній p=)";
  if ((tags.k || "rsa").toLowerCase() === "ed25519") return "Ed25519";
  try {
    const der = Uint8Array.from(atob(key), (c) => c.charCodeAt(0));
    const imported = await crypto.subtle.importKey("spki", der, { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" }, true, ["verify"]);
    return `RSA, ${imported.algorithm.modulusLength} біт`;
  } catch {
    return "RSA, ключ не читається";
  }
}

async function checkDkim(domain, selector) {
  const selectors = selector ? [selector] : commonSelectors;
  const found = (
    await Promise.all(
      selectors.map(async (name) => {
        const record = (await txt(`${name}._domainkey.${domain}`)).find((r) => /(^|;)\s*(v=DKIM1|p=)/i.test(r));
        return record ? { name, record, key: await describeKey(record) } : null;
      }),
    )
  ).filter(Boolean);

  if (!found.length) {
    return section("DKIM", [
      selector
        ? ["error", `Під селектором ${selector} ключа нема.`]
        : ["", "Серед поширених селекторів ключа не знайшлось. Точний селектор видно в заголовку DKIM-Signature (s=…) будь-якого листа з цього домену. Часто це щось на зразок дати, і вгадати його не вийде."],
    ]);
  }
  return section(
    "DKIM",
    found.map((f) => [f.key.startsWith("ключ відкликаний") || f.key.endsWith("не читається") ? "error" : "ok", `Селектор ${f.name}: ${f.key}.`]),
    found.map((f) => recordBlock(f.record)).join(""),
  );
}

async function checkOptional(title, name, pattern, present, absent) {
  const record = (await txt(name)).find((r) => pattern.test(r));
  return section(title, [record ? ["ok", present] : ["", absent]], record ? recordBlock(record) : "");
}

function domainFrom(text) {
  const value = text.trim().replace(/^.*@/, "");
  const url = new URL(/^[a-z][a-z0-9+.-]*:\/\//i.test(value) ? value : `http://${value}`);
  return url.hostname.replace(/\.$/, "");
}

export default function (root) {
  const $ = render(root, `
    <form id="form">
      <div class="row">
        <div class="field">
          <label for="domain">Домен або адреса пошти</label>
          <input id="domain" type="text" placeholder="roofnyak.info" autocomplete="off" spellcheck="false" required>
        </div>
        <div class="field narrow">
          <label for="selector">Селектор DKIM</label>
          <input id="selector" type="text" placeholder="default" autocomplete="off" spellcheck="false">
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
  $("#selector").value = stored("mail-dns.selector", "");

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
    const selector = $("#selector").value.trim();
    store("mail-dns.selector", selector);

    say(status, "Перевіряю…");
    try {
      const sections = await Promise.all([
        checkMx(domain),
        checkSpf(domain),
        checkDmarc(domain),
        checkDkim(domain, selector),
        checkOptional("MTA-STS", `_mta-sts.${domain}`, /^v=STSv1/i, "MTA-STS увімкнений: інші сервери мають слати пошту сюди тільки через TLS.", "MTA-STS нема. Це необов'язково, він змушує інші сервери слати пошту тільки через TLS."),
        checkOptional("TLS-RPT", `_smtp._tls.${domain}`, /^v=TLSRPTv1/i, "TLS-RPT увімкнений: сервери надсилатимуть звіти про проблеми з TLS.", "TLS-RPT нема. Теж необов'язково, це звіти про проблеми з TLS при доставці."),
      ]);
      say(status, "");
      result.innerHTML = sections.join("");
    } catch (error) {
      say(status, error instanceof TypeError ? "Немає зв'язку з DNS-сервером. Перевір інтернет." : error.message, "error");
    }
  });

  $("#domain").focus();
}
