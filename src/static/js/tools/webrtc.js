import { render, say, escapeHtml } from "/js/ui.js";

const types = {
  host: "локальна",
  srflx: "публічна (через STUN)",
  prflx: "публічна",
  relay: "ретранслятор",
};

function gather() {
  return new Promise((resolve, reject) => {
    const connection = new RTCPeerConnection({ iceServers: [{ urls: "stun:stun.l.google.com:19302" }] });
    const candidates = [];
    const finish = () => {
      clearTimeout(timer);
      connection.close();
      resolve(candidates);
    };
    const timer = setTimeout(finish, 5000);
    connection.addEventListener("icecandidate", (event) => {
      if (!event.candidate) return finish();
      const parts = event.candidate.candidate.split(" ");
      const type = parts[parts.indexOf("typ") + 1];
      candidates.push({ address: parts[4], protocol: parts[2].toUpperCase(), type });
    });
    connection.createDataChannel("");
    connection
      .createOffer()
      .then((offer) => connection.setLocalDescription(offer))
      .catch(reject);
  });
}

export default function (root) {
  const $ = render(root, `
    <div class="actions">
      <button type="button" class="primary" id="check">Перевірити</button>
    </div>
    <p id="status" class="status" role="status"></p>
    <div id="verdict"></div>
    <div id="result" class="table-scroll"></div>
  `);

  const status = $("#status");

  if (!("RTCPeerConnection" in window)) {
    $("#check").disabled = true;
    say(status, "WebRTC у цьому браузері вимкнений, тому витоку через нього нема.", "ok");
    return;
  }

  async function check() {
    $("#check").disabled = true;
    $("#verdict").innerHTML = "";
    $("#result").innerHTML = "";
    say(status, "Збираю адреси…");
    try {
      const candidates = await gather();
      const unique = candidates.filter((c, i) => candidates.findIndex((d) => d.address === c.address && d.type === c.type) === i);
      const publicAddresses = [...new Set(unique.filter((c) => c.type === "srflx" || c.type === "prflx").map((c) => c.address))];
      const localAddresses = unique.filter((c) => c.type === "host" && !c.address.endsWith(".local")).map((c) => c.address);
      say(status, "");

      const lines = [];
      if (publicAddresses.length) {
        lines.push(`Через WebRTC сайти бачать публічну адресу ${escapeHtml(publicAddresses.join(", "))}. Якщо ввімкнений VPN, а це твоя справжня адреса, а не адреса VPN, то це витік. Порівняй з адресою на сторінці <a href="/my-ip/">Мій IP</a>.`);
      } else {
        lines.push("Публічна адреса через WebRTC не видна.");
      }
      if (localAddresses.length) {
        lines.push(`Браузер також показує адресу в локальній мережі: ${escapeHtml(localAddresses.join(", "))}.`);
      } else if (unique.some((c) => c.address.endsWith(".local"))) {
        lines.push("Локальну адресу браузер ховає за випадковим іменем .local, так і має бути.");
      }
      $("#verdict").innerHTML = lines.map((line) => `<p>${line}</p>`).join("");

      if (unique.length) {
        $("#result").innerHTML = `
          <table class="data">
            <thead><tr><th>Адреса</th><th>Тип</th><th>Протокол</th></tr></thead>
            <tbody>${unique.map((c) => `<tr><td class="mono">${escapeHtml(c.address)}</td><td>${types[c.type] || escapeHtml(c.type)}</td><td>${escapeHtml(c.protocol)}</td></tr>`).join("")}</tbody>
          </table>`;
      }
    } catch {
      say(status, "Браузер не дав запустити WebRTC. Можливо, його блокує розширення.", "error");
    } finally {
      $("#check").disabled = false;
    }
  }

  $("#check").addEventListener("click", check);
  check();
}
