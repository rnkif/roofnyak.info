const email = "rnk@roofnyak.info";
const pgp = "34F8 BB03 CB86 3715 DBC7 4BDA B36B 1A4E FEB2 44FF";
const youtube = "https://www.youtube.com/@Roofnyak";
const steam = "https://steamcommunity.com/id/Roofnyak";
const source = "https://github.com/rnkif/roofnyak.info";

function escape(text) {
    return String(text).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
}

function rich(text) {
    return escape(text)
        .replace(/`([^`]+)`/g, "<code>$1</code>")
        .replace(/\[([^\]]+)\]\(([^)\s]+)\)/g, '<a href="$2">$1</a>')
        .replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>")
        .replace(/~~([^~]+)~~/g, "<del>$1</del>")
        .replace(/(^|[^\w*])\*([^*\s][^*]*)\*/g, "$1<em>$2</em>")
        .replace(/\n/g, "<br>\n");
}

function bare(text) {
    return String(text).replace(/\[([^\]]+)\]\([^)\s]+\)/g, "$1").replace(/\*\*|~~|`/g, "").replace(/(^|[^\w*])\*([^*\s][^*]*)\*/g, "$1$2").replace(/\n/g, " ");
}

function plain(text) {
    return escape(bare(text));
}

function soft(text) {
    return rich(text).replaceAll(/,(?=\S)(?![^<]*>)/g, ",<wbr>");
}

function plural(n, one, few, many) {
    if (n % 10 === 1 && n % 100 !== 11) return one;
    if (n % 10 >= 2 && n % 10 <= 4 && (n % 100 < 12 || n % 100 > 14)) return few;
    return many;
}

function navLink(href, label, current) {
    return `<a href="${href}"${href === current ? ' aria-current="page"' : ""}>${rich(label)}</a>`;
}

const origin = "https://roofnyak.info";

function layout({ title, description, path, body, script = "", stylesheet = "", page = "", noindex = false, data = null }) {
    const share = noindex
        ? '<meta name="robots" content="noindex">\n'
        : `<link rel="canonical" href="${origin}${path}">
<meta property="og:type" content="website">
<meta property="og:site_name" content="roofnyak.info">
<meta property="og:locale" content="uk_UA">
<meta property="og:title" content="${plain(title)}">
<meta property="og:description" content="${plain(description)}">
<meta property="og:url" content="${origin}${path}">
<meta property="og:image" content="${origin}/og.png">
<meta property="og:image:width" content="1200">
<meta property="og:image:height" content="630">
<meta name="twitter:card" content="summary_large_image">
${data ? `<script type="application/ld+json">${JSON.stringify(data).replaceAll("<", "\\u003c")}</script>\n` : ""}`;
    return `<!DOCTYPE html>
<html lang="uk">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${plain(title)}</title>
<meta name="description" content="${plain(description)}">
<meta name="theme-color" content="#000000">
${share}<link rel="icon" href="/favicon.ico" sizes="16x16 32x32 48x48">
<link rel="icon" href="/icon.png" type="image/png" sizes="192x192">
<link rel="apple-touch-icon" href="/apple-touch-icon.png">
<script>if (localStorage.getItem("roofnyak:schizo") === "true") document.documentElement.classList.add("schizo");</script>
<link rel="stylesheet" href="/style.css">
<link rel="stylesheet" href="/schizo/schizo.css">
${stylesheet ? `<link rel="stylesheet" href="${stylesheet}">\n` : ""}</head>
<body${page ? ` data-page="${page}"` : ""}>
<header class="site-header">
<div class="wrap">
<a class="brand" href="/" aria-label="roofnyak"><img src="/brand.png" alt="" width="34" height="34"><span>roofnyak</span></a>
<nav aria-label="Меню">
${navLink("/", "Інструменти", path)}
${navLink("/about/", "Про мене", path)}
</nav>
</div>
</header>
<main class="wrap">
${body}
</main>
<footer class="site-footer">
<div class="wrap">
<ul class="footer-links">
<li><a href="mailto:${email}">${email}</a></li>
<li>PGP ${rich(pgp)}</li>
<li><a href="${youtube}">YouTube</a></li>
<li><a href="/privacy/">Приватність</a></li>
<li><a href="/credits/">подяки</a></li>
<li><a href="${source}">код сайту</a></li>
<li><button type="button" class="link" data-mode="schizo">шизо версія</button><button type="button" class="link" data-mode="plain">нормальна версія</button></li>
</ul>
<p class="footer-note">сайт героїчно навайбкоджений в Claude Code</p>
</div>
</footer>
${script}
<script type="module" src="/schizo/schizo.js"></script>
</body>
</html>
`;
}

function toolItem(tool, withDescription) {
    const search = `${tool.name} ${tool.desc} ${tool.keywords ?? ""}`.toLowerCase();
    const description = withDescription ? `<span>${soft(tool.desc)}</span>` : "";
    return `<li data-search="${plain(search)}"><a href="/${tool.id}/">${rich(tool.name)}</a>${description}</li>`;
}

export function home(categories) {
    const count = categories.reduce((sum, category) => sum + category.tools.length, 0);
    const sections = categories
        .map(
            (category) => `<section id="${category.id}" data-category>
<h2>${rich(category.name)}</h2>
<ul class="tool-list">
${category.tools.map((tool) => toolItem(tool, true)).join("\n")}
</ul>
</section>`,
        )
        .join("\n");

    return layout({
        title: "roofnyak.info - інструменти",
        description: "айпі,конвертери,кодування,калькулятори для паяльника і тести заліза,все рахується прямо в браузері",
        path: "/",
        page: "home",
        data: { "@context": "https://schema.org", "@type": "WebSite", name: "roofnyak.info", url: `${origin}/`, inLanguage: "uk" },
        body: `<h1>Інструменти</h1>
<p class="lead">дарова,я руфняк<br>
тут лежить ${count} ${plural(count, "штука", "штуки", "штук")} усілякої хуйні,яку я заєбався шукати по різних сайтах<br>
айпі,конвертери,кодування,калькулятори для паяльника,тести заліза і ще дохуя всього</p>
<p class="lead">все крутиться в тебе в браузері,файли нікуди не летять</p>
<div class="field search">
<label for="search">Пошук</label>
<input id="search" type="search" placeholder="base64, резистор, pdf" autocomplete="off">
</div>
<p id="nothing" hidden>нема такого<br>
напиши на <a href="mailto:${email}">${email}</a>,може зроблю</p>
<ul class="jump">
${categories.map((category) => `<li><a href="#${category.id}">${rich(category.name)}</a></li>`).join("\n")}
</ul>
${sections}`,
        script: `<script type="module" src="/js/home.js"></script>`,
    });
}

export function tool(item, category, hasStylesheet) {
    const others = category.tools.filter((other) => other !== item);
    const external = item.external ? `<p class="note">${rich(item.external)}</p>\n` : "";
  const heavy = item.heavy ? `<p class="note">важка штука: при першому запуску качається модель до ${item.heavy} МБ,а на слабкому залізі вкладка може підвиснути на хвилину-дві</p>\n` : "";
    return layout({
        title: `${item.name} - roofnyak.info`,
        description: item.desc,
        path: `/${item.id}/`,
        data: [
            { "@context": "https://schema.org", "@type": "WebApplication", name: bare(item.name), description: bare(item.desc), url: `${origin}/${item.id}/`, applicationCategory: "UtilitiesApplication", operatingSystem: "Any", inLanguage: "uk", isAccessibleForFree: true, offers: { "@type": "Offer", price: "0", priceCurrency: "UAH" } },
            {
                "@context": "https://schema.org",
                "@type": "BreadcrumbList",
                itemListElement: [
                    { "@type": "ListItem", position: 1, name: "roofnyak.info", item: `${origin}/` },
                    { "@type": "ListItem", position: 2, name: bare(category.name), item: `${origin}/#${category.id}` },
                    { "@type": "ListItem", position: 3, name: bare(item.name), item: `${origin}/${item.id}/` },
                ],
            },
        ],
        stylesheet: hasStylesheet ? `/css/${item.id}.css` : "",
        body: `<p class="crumbs"><a href="/#${category.id}">${rich(category.name)}</a></p>
<h1>${rich(item.name)}</h1>
<p class="lead">${soft(item.desc)}</p>
${heavy}<div id="tool" class="tool"><noscript><p>без JavaScript ця штука не робить</p></noscript></div>
${external}<section class="more">
<h2>Ще в розділі «${rich(category.name)}»</h2>
<ul class="tool-list compact">
${others.map((other) => toolItem(other, false)).join("\n")}
</ul>
</section>`,
        script: `<script type="module">
import "/js/ui.js";
import mount from "/js/tools/${item.id}.js";
mount(document.getElementById("tool"));
</script>`,
    });
}

export function about() {
    return layout({
        title: "Про мене - roofnyak.info",
        description: "хто такий руфняк і як з ним звязатись",
        path: "/about/",
        body: `<div class="prose">
<h1>про мене</h1>
<p>я руфняк,він же rooftag</p>
<p>Люблю компютєрньіє розваги в любому вигляді та також люблю грати в ігріща)</p>
<p>Сайт створювався з метою збору всього що мені потрібно (і не дуже) в одному місці та і чо я зря 180 грн на домєн потратив чи шо</p>
<h2>контакти</h2>
<p>Мило: <a href="mailto:${email}">${email}</a><br>
якшо шось не робить, не хватає якогось інструмента</p>
<p>для шифрованих листів pgp ключ: <code>${rich(pgp)}</code></p>
<p>Арбузова афера: <a href="mailto:abuse@roofnyak.info">abuse@roofnyak.info</a></p>
<p>відоси: <a href="${youtube}">youtube.com/@Roofnyak</a></p>
<p>стьім: <a href="${steam}">steamcommunity.com/id/Roofnyak</a></p>
<p>shitcord (discord) rnk.inf</p>
<p>prod. comedymoon</p>
<p>//</p>
</div>`,
    });
}

export function privacy(categories) {
    const external = categories.flatMap((category) => category.tools.filter((item) => item.external));
    return layout({
        title: "Приватність - roofnyak.info",
        description: "шо бачить сайт і які інструменти стукають на сторонні сервіси",
        path: "/privacy/",
        body: `<div class="prose">
<h1>Приватність</h1>
<p>статистику не збираю,кукі не ставлю<br>
сервак бачить те шо бачить любий сайт: айпі і браузер</p>
<p>файли і текст шо ти кидаєш в інструменти обробляються в тебе в браузері і нікуди не йдуть<br>
деякі інструменти запамятовують налаштування в localStorage,звідти вони тоже нікуди не йдуть</p>
<h2>Сторонні сервіси</h2>
<p>без них ці штуки не роблять:</p>
<ul>
${external.map((item) => `<li><a href="/${item.id}/">${rich(item.name)}</a>: ${rich(item.external)}</li>`).join("\n")}
</ul>
</div>`,
    });
}

export function credits(list) {
  const rows = list
    .map((item) => `<tr><td><a href="${item.url}">${rich(item.name)}</a></td><td>${rich(item.use)}</td><td>${rich(item.license)}</td><td>${rich(item.how)}</td></tr>`)
    .join("\n");
  return layout({
    title: "подяки",
    description: "чий код взятий для сайту і на шо дивився коли робив",
    path: "/credits/",
    body: `<div class="prose">
<h1>подяки</h1>
<p>код який я взяв у інших,і те на шо дивився коли робив сайт<br>
"взято" значить шо код працює тут як є,"натхнення" значить шо підглянув ідею,а код свій</p>
<p>код самого сайту відкритий під AGPL-3.0: <a href="${source}">github.com/rnkif/roofnyak.info</a></p>
</div>
<div class="table-scroll">
<table class="data">
<thead><tr><th>проєкт</th><th>для чого</th><th>ліцензія</th><th>як</th></tr></thead>
<tbody>
${rows}
</tbody>
</table>
</div>`,
  });
}

export function gallery(item, items) {
  const media = items
    .map(({ file, caption, video }) => {
      const src = `/smishynky/${encodeURIComponent(file)}`;
      const body = video ? `<video src="${src}" controls preload="metadata"></video>` : `<a href="${src}"><img src="${src}" alt="${plain(caption || file)}" loading="lazy"></a>`;
      return `<figure>${body}${caption ? `<figcaption>${rich(caption)}</figcaption>` : ""}</figure>`;
    })
    .join("\n");
  return layout({
    title: item.name,
    description: item.desc,
    path: `/${item.id}/`,
    body: `<h1>${rich(item.name)}</h1>
<p class="muted" id="gallery-count"></p>
<div class="gallery" id="gallery">
${media}
</div>
<p id="gallery-empty"${items.length ? " hidden" : ""}>тут поки пусто</p>`,
    script: `<script type="module" src="/js/gallery.js"></script>`,
  });
}

export function notFound() {
    return layout({
        title: "404",
        description: "такої сторінки нема",
        path: "/404",
        noindex: true,
        body: `<div class="prose">
<h1>404</h1>
<p>сайт 200,а от такої сторінки нема<br>
всі інструменти на <a href="/">головній</a></p>
</div>`,
    });
}

export function sitemap(categories, changed = {}) {
    const paths = ["/", "/about/", "/privacy/", "/credits/", ...categories.flatMap((category) => category.tools.map((item) => `/${item.id}/`))];
    return `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${paths.map((path) => `<url><loc>${origin}${path}</loc>${changed[path] ? `<lastmod>${changed[path]}</lastmod>` : ""}</url>`).join("\n")}
</urlset>
`;
}
