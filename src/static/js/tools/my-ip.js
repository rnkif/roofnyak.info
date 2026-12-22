import { render, say, escapeHtml } from "/js/ui.js";
import { rdap, isIPv6 } from "/js/lib/net.js";
import { findEntity, vcard, countryName } from "/js/lib/rdap.js";

function row(term, value) {
  return value ? `<dt>${term}</dt><dd>${escapeHtml(value)}</dd>` : "";
}

export default function (root) {
  const $ = render(root, `
    <p class="big mono" id="ip">…</p>
    <p id="version" class="muted"></p>
    <div class="actions">
      <button type="button" class="primary" data-copy="ip" id="copy" disabled>Скопіювати</button>
      <button type="button" id="again">Перевірити ще раз</button>
    </div>
    <p id="status" class="status" role="status"></p>
    <dl class="kv" id="details"></dl>
  `);

  const status = $("#status");
  const details = $("#details");

  async function check() {
    $("#ip").textContent = "…";
    $("#version").textContent = "";
    $("#copy").disabled = true;
    details.innerHTML = "";
    say(status, "Дивлюсь…");

    let headers;
    try {
      headers = (await fetch("https://speed.cloudflare.com/__down?bytes=0", { cache: "no-store" })).headers;
    } catch {
      $("#ip").textContent = "-";
      say(status, "Немає зв'язку з Cloudflare. Перевір інтернет або вимкни блокувальник, який ріже speed.cloudflare.com.", "error");
      return;
    }

    const ip = headers.get("cf-meta-ip");
    const asn = headers.get("cf-meta-asn");
    const country = headers.get("cf-meta-country");
    $("#ip").textContent = ip;
    $("#version").textContent = isIPv6(ip)
      ? "Це IPv6-адреса: твій провайдер дає IPv6, і сайти з його підтримкою бачать саме її."
      : "Це IPv4-адреса.";
    $("#copy").disabled = false;

    const known =
      row("Країна", country && countryName(country)) +
      row("Місто", headers.get("cf-meta-city")) +
      row("Автономна система", asn && `AS${asn}`) +
      row("Сервер Cloudflare", headers.get("cf-meta-colo"));
    details.innerHTML = known;

    say(status, "Шукаю, чия це мережа…");
    try {
      const data = await rdap(`ip/${ip}`);
      if (!data) {
        say(status, "Реєстр не має даних про цю мережу.");
        return;
      }
      const owner = findEntity(data, "registrant", "org") || findEntity(data, "registrant");
      const range = data.cidr0_cidrs?.map((c) => `${c.v4prefix || c.v6prefix}/${c.length}`).join(", ") || `${data.startAddress} - ${data.endAddress}`;
      details.innerHTML =
        known +
        row("Провайдер", vcard(owner, "fn")) +
        row("Назва мережі", data.name) +
        row("Діапазон", range) +
        (country ? "" : row("Країна", data.country && countryName(data.country)));
      say(status, "");
    } catch (error) {
      say(status, error instanceof TypeError ? "Немає зв'язку з RDAP-сервером, тому провайдера не видно. Перевір інтернет." : error.message, "error");
    }
  }

  $("#again").addEventListener("click", check);
  check();
}
