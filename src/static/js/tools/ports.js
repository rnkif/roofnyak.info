import { render, escapeHtml } from "/js/ui.js";

const ports = [
  [20, "TCP", "FTP (дані)", "Передача файлів у старому FTP."],
  [21, "TCP", "FTP", "Керування FTP-з'єднанням."],
  [22, "TCP", "SSH, SFTP", "Віддалений термінал і передача файлів."],
  [23, "TCP", "Telnet", "Старий термінал без шифрування."],
  [25, "TCP", "SMTP", "Пересилання пошти між серверами. Домашні провайдери часто його блокують."],
  [53, "TCP, UDP", "DNS", "Перетворення доменів на IP-адреси."],
  [67, "UDP", "DHCP (сервер)", "Роздача IP-адрес у мережі."],
  [68, "UDP", "DHCP (клієнт)", "Отримання IP-адреси від роутера."],
  [69, "UDP", "TFTP", "Простий FTP, для прошивок і завантаження по мережі."],
  [80, "TCP", "HTTP", "Сайти без шифрування."],
  [88, "TCP, UDP", "Kerberos", "Вхід у домен Windows."],
  [110, "TCP", "POP3", "Отримання пошти без шифрування."],
  [123, "UDP", "NTP", "Синхронізація часу."],
  [137, "UDP", "NetBIOS", "Імена комп'ютерів у старих мережах Windows."],
  [139, "TCP", "NetBIOS, SMB", "Старий доступ до спільних папок Windows."],
  [143, "TCP", "IMAP", "Пошта без шифрування."],
  [161, "UDP", "SNMP", "Моніторинг роутерів і комутаторів."],
  [179, "TCP", "BGP", "Маршрутизація між провайдерами."],
  [389, "TCP", "LDAP", "Каталоги користувачів."],
  [443, "TCP, UDP", "HTTPS, HTTP/3", "Сайти з шифруванням. UDP для HTTP/3 (QUIC)."],
  [445, "TCP", "SMB", "Спільні папки Windows і Samba. Відкривати в інтернет не можна."],
  [465, "TCP", "SMTPS", "Відправка пошти з поштової програми через TLS."],
  [500, "UDP", "IKE", "Встановлення IPsec VPN."],
  [514, "UDP", "Syslog", "Збір журналів з пристроїв."],
  [515, "TCP", "LPD", "Друк на мережевому принтері."],
  [587, "TCP", "SMTP Submission", "Відправка пошти з поштової програми через STARTTLS."],
  [631, "TCP", "IPP, CUPS", "Друк у Linux і macOS."],
  [636, "TCP", "LDAPS", "LDAP через TLS."],
  [853, "TCP", "DNS over TLS", "Шифрований DNS."],
  [873, "TCP", "rsync", "Синхронізація файлів."],
  [993, "TCP", "IMAPS", "Пошта через TLS."],
  [995, "TCP", "POP3S", "POP3 через TLS."],
  [1080, "TCP", "SOCKS", "Проксі-сервер."],
  [1194, "UDP", "OpenVPN", "VPN-сервер OpenVPN."],
  [1433, "TCP", "Microsoft SQL Server", "База даних."],
  [1701, "UDP", "L2TP", "VPN L2TP."],
  [1723, "TCP", "PPTP", "Старий VPN, вважається небезпечним."],
  [1883, "TCP", "MQTT", "Розумний дім і датчики."],
  [1900, "UDP", "SSDP, UPnP", "Пошук пристроїв у мережі."],
  [2049, "TCP", "NFS", "Мережеві диски в Linux."],
  [3000, "TCP", "Розробка", "Типовий порт для Node.js і Grafana."],
  [3128, "TCP", "Squid", "Проксі-сервер."],
  [3306, "TCP", "MySQL, MariaDB", "База даних."],
  [3389, "TCP", "RDP", "Віддалений робочий стіл Windows. Відкривати в інтернет не варто."],
  [3478, "UDP", "STUN, TURN", "Дзвінки й WebRTC через NAT."],
  [4500, "UDP", "IPsec NAT-T", "IPsec VPN через NAT."],
  [5000, "TCP", "Розробка", "Flask, Docker Registry, Synology DSM."],
  [5060, "TCP, UDP", "SIP", "IP-телефонія."],
  [5222, "TCP", "XMPP", "Чати на Jabber."],
  [5353, "UDP", "mDNS", "Імена .local у локальній мережі."],
  [5432, "TCP", "PostgreSQL", "База даних."],
  [5900, "TCP", "VNC", "Віддалений робочий стіл."],
  [6379, "TCP", "Redis", "Кеш і черги. Без пароля в інтернет не відкривати."],
  [6443, "TCP", "Kubernetes API", "Керування кластером."],
  [6881, "TCP, UDP", "BitTorrent", "Типовий порт торрент-клієнтів."],
  [8000, "TCP", "Розробка", "Типовий порт для Django і python -m http.server."],
  [8080, "TCP", "HTTP (альтернативний)", "Проксі, Tomcat, тестові сервери."],
  [8096, "TCP", "Jellyfin", "Домашній медіасервер."],
  [8123, "TCP", "Home Assistant", "Розумний дім."],
  [8443, "TCP", "HTTPS (альтернативний)", "Адмінки і тестові сервери з TLS."],
  [9000, "TCP", "Portainer, PHP-FPM", "Керування Docker або PHP."],
  [9090, "TCP", "Prometheus, Cockpit", "Моніторинг і адмінка сервера."],
  [9100, "TCP", "Принтер, Node Exporter", "Прямий друк (JetDirect) або метрики Prometheus."],
  [9443, "TCP", "Portainer", "Адмінка Docker через HTTPS."],
  [11434, "TCP", "Ollama", "Локальні нейромережі."],
  [19132, "UDP", "Minecraft Bedrock", "Сервер Minecraft для телефонів і консолей."],
  [25565, "TCP", "Minecraft Java", "Сервер Minecraft Java Edition."],
  [25575, "TCP", "Minecraft RCON", "Віддалене керування сервером Minecraft."],
  [27015, "TCP, UDP", "Steam, Source", "Сервери CS2, Garry's Mod та інших ігор на Source."],
  [27017, "TCP", "MongoDB", "База даних."],
  [32400, "TCP", "Plex", "Домашній медіасервер."],
  [41641, "UDP", "Tailscale", "Пряме з'єднання між пристроями Tailscale."],
  [51820, "UDP", "WireGuard", "VPN-сервер WireGuard."],
];

export default function (root) {
  const $ = render(root, `
    <div class="field">
      <label for="search">Порт або сервіс</label>
      <input id="search" type="search" placeholder="ssh" autocomplete="off">
    </div>
    <p id="nothing" class="muted" hidden>Нічого не знайшлось.</p>
    <div class="table-scroll">
      <table class="data">
        <thead><tr><th class="num">Порт</th><th>Протокол</th><th>Сервіс</th><th>Для чого</th></tr></thead>
        <tbody>
          ${ports
            .map(([port, protocol, service, text]) => `<tr data-search="${escapeHtml(`${port} ${protocol} ${service} ${text}`.toLowerCase())}"><td class="num mono">${port}</td><td>${protocol}</td><td>${escapeHtml(service)}</td><td>${escapeHtml(text)}</td></tr>`)
            .join("")}
        </tbody>
      </table>
    </div>
  `);

  const rows = [...root.querySelectorAll("[data-search]")];

  $("#search").addEventListener("input", () => {
    const query = $("#search").value.toLowerCase().trim();
    const words = query.split(/\s+/).filter(Boolean);
    for (const row of rows) {
      const port = row.firstElementChild.textContent;
      row.hidden = /^\d+$/.test(query) ? !port.startsWith(query) : !words.every((word) => row.dataset.search.includes(word));
    }
    const found = rows.some((row) => !row.hidden);
    $("#nothing").hidden = found;
    $(".table-scroll").hidden = !found;
  });

  $("#search").focus();
}
