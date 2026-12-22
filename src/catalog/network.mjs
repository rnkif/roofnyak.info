export default {
  id: "network",
  name: "Мережа",
  tools: [
    { id: "my-ip", name: "Мій IP", desc: "твій айпі,провайдер і країна,все шо бачить про тебе любий сайт", keywords: "ip address айпі айпішник what is my ip провайдер isp asn", external: "айпі показує клаудфлейр (speed.cloudflare.com),інфу про мережу дає RDAP (rdap.org)" },
    { id: "speed-test", name: "Тест швидкості", desc: "скільки реально дає твій інет,качає і відправляє на найближчий сєрвак клаудфлейра", keywords: "speed test speedtest інтернет пінг ping download upload мбіт", external: "тест качає і відправляє дані на speed.cloudflare.com" },
    { id: "dns", name: "DNS-запит", desc: "A,AAAA,MX,TXT і решта записів любого домену,як dig тільки в браузері", keywords: "dns lookup dig nslookup записи домен resolve", external: "запити йдуть на DNS клаудфлейра (cloudflare-dns.com)" },
    { id: "whois", name: "Whois домену", desc: "хто реєстратор,коли домен купили і до коли він проплачений", keywords: "whois rdap домен реєстратор expiry регістратор", external: "дані дає RDAP (rdap.org) і сервер реєстру домену" },
    { id: "ip-lookup", name: "Чия IP-адреса", desc: "чий це айпі: мережа,контора і країна,і для v4 і для v6", keywords: "ip lookup whois asn власник провайдер geo", external: "дані дає RDAP (rdap.org) і регіональний реєстр адрес" },
    { id: "mail-dns", name: "Перевірка пошти домену", desc: "MX,SPF,DMARC і DKIM,перевірка шоб твої листи не летіли в спам", keywords: "mail email spf dkim dmarc mx пошта спам", external: "запити йдуть на DNS клаудфлейра (cloudflare-dns.com)" },
    { id: "webrtc", name: "Витік через WebRTC", desc: "чі палить WebRTC твій справжній айпі,навіть коли врублений впн", keywords: "webrtc leak vpn stun витік приватність", external: "браузер стукає на STUN-сервер гугла (stun.l.google.com)" },
    { id: "subnet", name: "Калькулятор підмереж", desc: "маска,діапазон,broadcast і скільки хостів влізе в підмережу", keywords: "subnet cidr mask маска мережа ipv4 calculator netmask" },
    { id: "ip-convert", name: "IP у число", desc: "айпі в число,hex і двійковий і назад,плюс повна і коротка форма IPv6", keywords: "ip decimal integer hex binary convert ipv6 expand" },
    { id: "url-parser", name: "Розбір URL", desc: "розбирає посилання на шматки: протокол,домен,шлях,параметри", keywords: "url parse query string параметри посилання link" },
    { id: "user-agent", name: "Розбір User-Agent", desc: "шо за браузер,система і пристрій сидять в рядку User-Agent", keywords: "user agent ua браузер parse" },
    { id: "http-status", name: "Коди відповіді HTTP", desc: "шо значить 301,403,502 і решта кодів", keywords: "http status code 404 500 помилка" },
    { id: "ports", name: "Стандартні порти", desc: "який сервіс на якому порту сидить: 22,25,443,25565 і інші", keywords: "port порти tcp udp ssh minecraft" },
  ],
};
