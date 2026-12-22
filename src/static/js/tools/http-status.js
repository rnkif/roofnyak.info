import { render, escapeHtml } from "/js/ui.js";

const groups = [
  ["1xx: інформаційні", [
    [100, "Continue", "Сервер отримав заголовки, можна слати тіло запиту."],
    [101, "Switching Protocols", "Сервер перемикається на інший протокол, наприклад WebSocket."],
    [103, "Early Hints", "Попередні заголовки, щоб браузер почав вантажити стилі й скрипти заздалегідь."],
  ]],
  ["2xx: успіх", [
    [200, "OK", "Усе добре, відповідь у тілі."],
    [201, "Created", "Запит створив новий ресурс."],
    [202, "Accepted", "Запит прийнятий, але ще обробляється."],
    [204, "No Content", "Усе добре, але відповідати нічим."],
    [206, "Partial Content", "Віддано шматок файлу, так працює докачування і перемотка відео."],
  ]],
  ["3xx: перенаправлення", [
    [301, "Moved Permanently", "Сторінка назавжди переїхала на іншу адресу, пошуковики оновлять посилання."],
    [302, "Found", "Тимчасове перенаправлення."],
    [303, "See Other", "Результат треба забрати GET-запитом з іншої адреси, часто після відправки форми."],
    [304, "Not Modified", "Файл не змінився, браузер бере його з кешу."],
    [307, "Temporary Redirect", "Тимчасове перенаправлення зі збереженням методу запиту."],
    [308, "Permanent Redirect", "Постійне перенаправлення зі збереженням методу запиту."],
  ]],
  ["4xx: помилка запиту", [
    [400, "Bad Request", "Запит зламаний або має неправильний формат."],
    [401, "Unauthorized", "Треба увійти: нема логіна або токена."],
    [402, "Payment Required", "Треба заплатити. Використовується рідко."],
    [403, "Forbidden", "Доступ заборонений, навіть якщо ти увійшов."],
    [404, "Not Found", "Такої сторінки або файлу нема."],
    [405, "Method Not Allowed", "Цей метод (GET, POST…) тут не дозволений."],
    [406, "Not Acceptable", "Сервер не може віддати відповідь у форматі, який просить клієнт."],
    [407, "Proxy Authentication Required", "Треба увійти на проксі-сервері."],
    [408, "Request Timeout", "Клієнт занадто довго слав запит, сервер перестав чекати."],
    [409, "Conflict", "Запит суперечить поточному стану, наприклад хтось уже змінив той самий запис."],
    [410, "Gone", "Ресурс видалений назавжди і не повернеться."],
    [411, "Length Required", "Сервер хоче заголовок Content-Length."],
    [412, "Precondition Failed", "Не виконалась умова із заголовків If-Match чи If-Unmodified-Since."],
    [413, "Content Too Large", "Тіло запиту завелике, наприклад файл більший за ліміт сервера."],
    [414, "URI Too Long", "Адреса задовга."],
    [415, "Unsupported Media Type", "Сервер не приймає такий тип даних."],
    [416, "Range Not Satisfiable", "Запитаний шматок файлу виходить за його межі."],
    [418, "I'm a teapot", "Жарт з RFC 2324: сервер - чайник і каву не варить."],
    [421, "Misdirected Request", "Запит прийшов не на той сервер, часто через спільне HTTP/2-з'єднання."],
    [422, "Unprocessable Content", "Формат правильний, але дані не проходять перевірку."],
    [423, "Locked", "Ресурс заблокований (WebDAV)."],
    [425, "Too Early", "Сервер не хоче обробляти запит, який може повторитись (TLS early data)."],
    [426, "Upgrade Required", "Треба перейти на інший протокол."],
    [428, "Precondition Required", "Сервер вимагає умовний запит, щоб не затерти чужі зміни."],
    [429, "Too Many Requests", "Забагато запитів, треба почекати."],
    [431, "Request Header Fields Too Large", "Заголовки завеликі, часто через роздуті cookies."],
    [451, "Unavailable For Legal Reasons", "Заблоковано з юридичних причин."],
    [499, "Client Closed Request", "Код nginx: клієнт закрив з'єднання, не дочекавшись відповіді."],
  ]],
  ["5xx: помилка сервера", [
    [500, "Internal Server Error", "Щось зламалось на сервері. Причина в його журналах."],
    [501, "Not Implemented", "Сервер не вміє такий метод."],
    [502, "Bad Gateway", "Проксі (nginx, Cloudflare) отримав погану відповідь від сервера за ним, часто той просто впав."],
    [503, "Service Unavailable", "Сервер перевантажений або на обслуговуванні."],
    [504, "Gateway Timeout", "Проксі не дочекався відповіді від сервера за ним."],
    [505, "HTTP Version Not Supported", "Сервер не підтримує цю версію HTTP."],
    [507, "Insufficient Storage", "На сервері скінчилось місце."],
    [508, "Loop Detected", "Сервер знайшов нескінченний цикл (WebDAV)."],
    [511, "Network Authentication Required", "Треба увійти в мережу, як у Wi-Fi в кафе чи метро."],
    [520, "Web Server Returned an Unknown Error", "Код Cloudflare: сервер відповів чимось незрозумілим або порожнім."],
    [521, "Web Server Is Down", "Код Cloudflare: сервер не приймає з'єднання, найчастіше він вимкнений."],
    [522, "Connection Timed Out", "Код Cloudflare: не вдалося з'єднатися з сервером за відведений час."],
    [523, "Origin Is Unreachable", "Код Cloudflare: до сервера нема маршруту, перевір DNS-записи."],
    [524, "A Timeout Occurred", "Код Cloudflare: сервер з'єднався, але відповідав довше 100 секунд."],
    [525, "SSL Handshake Failed", "Код Cloudflare: не вдалося встановити TLS із сервером."],
    [526, "Invalid SSL Certificate", "Код Cloudflare: сертифікат на сервері недійсний."],
  ]],
];

export default function (root) {
  const $ = render(root, `
    <div class="field">
      <label for="search">Код або слово</label>
      <input id="search" type="search" placeholder="502" autocomplete="off">
    </div>
    <p id="nothing" class="muted" hidden>Такого коду тут нема.</p>
    <div class="table-scroll">
      <table class="data">
        <thead><tr><th>Код</th><th>Назва</th><th>Що означає</th></tr></thead>
        ${groups
          .map(
            ([title, codes]) => `<tbody data-group>
              <tr><th colspan="3" scope="colgroup">${title}</th></tr>
              ${codes
                .map(([code, name, text]) => `<tr data-search="${escapeHtml(`${code} ${name} ${text}`.toLowerCase())}"><td class="mono">${code}</td><td>${name}</td><td>${escapeHtml(text)}</td></tr>`)
                .join("")}
            </tbody>`,
          )
          .join("")}
      </table>
    </div>
  `);

  const rows = [...root.querySelectorAll("[data-search]")];
  const sections = [...root.querySelectorAll("[data-group]")];

  $("#search").addEventListener("input", () => {
    const words = $("#search").value.toLowerCase().trim().split(/\s+/).filter(Boolean);
    for (const row of rows) row.hidden = !words.every((word) => row.dataset.search.includes(word));
    for (const section of sections) section.hidden = !section.querySelector("tr[data-search]:not([hidden])");
    const found = sections.some((section) => !section.hidden);
    $("#nothing").hidden = found;
    $(".table-scroll").hidden = !found;
  });

  $("#search").focus();
}
