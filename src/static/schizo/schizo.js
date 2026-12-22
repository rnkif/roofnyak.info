const root = document.documentElement;

document.addEventListener("click", (event) => {
  const toggle = event.target.closest("[data-mode]");
  if (!toggle) return;
  if (toggle.dataset.mode === "schizo") localStorage.setItem("roofnyak:schizo", "true");
  else localStorage.removeItem("roofnyak:schizo");
  location.reload();
});

const rand = (n) => Math.floor(Math.random() * n);
const pick = (list) => list[rand(list.length)];
const chance = (p) => Math.random() < p;
const between = (a, b) => a + Math.random() * (b - a);
const shuffle = (list) => list.map((item) => [Math.random(), item]).sort((a, b) => a[0] - b[0]).map(([, item]) => item);

const brand = ["#000000", "#000000", "#1a0033", "#4b00a0", "#6a00c4", "#8a00ff", "#b300ff", "#c266ff"];
const vivid = [...brand, ...brand, "#ff00ff", "#00ffff", "#ffff00", "#00ff00", "#ff0000", "#ffffff", "#ff8c00", "#c0c0c0"];
const light = ["#f3e6ff", "#ead1ff", "#ffffff", "#f7f0ff", "#e6e6e6", "#ffccff", "#ffffcc"];
const dark = ["#6a00c4", "#8a00ff", "#7000ff", "#4b00a0", "#1a0033", "#000000", "#9d00ff"];
const fonts = ['"Comic Sans MS", "Comic Neue", cursive', '"Times New Roman", Times, serif', '"Courier New", monospace', 'Impact, "Arial Black", sans-serif', "Georgia, serif", "Verdana, sans-serif", '"Trebuchet MS", sans-serif', "Tahoma, sans-serif", '"Lucida Console", monospace', '"Arial Black", Arial, sans-serif'];
const readableFonts = ["Verdana, sans-serif", "Tahoma, sans-serif", '"Trebuchet MS", sans-serif', "Georgia, serif", '"Times New Roman", Times, serif', '"Comic Sans MS", "Comic Neue", cursive', 'Arial, "Helvetica Neue", sans-serif'];
const borderStyles = ["solid", "dashed", "dotted", "double", "groove", "ridge", "inset", "outset"];
const animations = ["sz-blink", "sz-spin", "sz-wobble", "sz-hue", "sz-jitter", "sz-slide"];

function rgba() {
  return `rgba(${rand(256)},${rand(256)},${rand(256)},${between(0.1, 1).toFixed(2)})`;
}

function luminance(hex) {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255);
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function inkFor(hex) {
  return luminance(hex) > 0.45 ? "#000" : "#fff";
}

function wildRule(textures) {
  const rules = [`float:${pick(["left", "right", "none", "none"])}`, `vertical-align:${pick(["baseline", "sub", "super", "text-top", "text-bottom", "middle", "top", "bottom"])}`];
  if (chance(0.35)) rules.push(`background-color:${pick(vivid)}`);
  if (chance(0.15)) rules.push(`background-image:url(${pick(textures)})`);
  if (chance(0.4)) rules.push(`border-${pick(["top", "right", "bottom", "left"])}:${rand(24) + 2}px ${pick(borderStyles)} ${rgba()}`);
  if (chance(0.1)) rules.push(`border:${rand(20) + 2}px ${pick(borderStyles)} ${rgba()}`);
  if (chance(0.15)) rules.push(`transform:matrix(${[0, 0, 0, 0, 0, 0].map(() => between(0.3, 3.2).toFixed(1)).join(",")})`);
  else if (chance(0.25)) rules.push(`transform:rotate(${rand(60) - 30}deg) skew(${rand(40) - 20}deg)`);
  if (chance(0.3)) {
    const filters = [];
    if (chance(0.4)) filters.push(`blur(${rand(8)}px)`);
    if (chance(0.5)) filters.push(`hue-rotate(${rand(360)}deg)`);
    if (chance(0.3)) filters.push(`invert(${between(0, 1).toFixed(2)})`);
    if (chance(0.3)) filters.push(`contrast(${rand(150) + 80}%)`);
    if (chance(0.4)) filters.push(`drop-shadow(${rand(50)}px ${rand(50)}px ${rand(40)}px ${rgba()})`);
    if (filters.length) rules.push(`filter:${filters.join(" ")}`);
  }
  if (chance(0.25)) rules.push(`animation:${pick(animations)} ${between(0.4, 9).toFixed(1)}s ${pick(["linear", "ease", "steps(4)", "ease-in-out"])} infinite ${pick(["normal", "alternate", "reverse"])}`);
  if (chance(0.1)) rules.push(`opacity:${between(0.15, 0.9).toFixed(2)}`);
  rules.push(`color:${pick(vivid)}`, `font-family:${pick(fonts)}`, `font-size:${rand(46) + 10}px`);
  if (chance(0.3)) rules.push(`text-shadow:${rand(8)}px ${rand(8)}px 0 ${pick(vivid)}`);
  if (chance(0.2)) rules.push(`letter-spacing:${rand(14) - 2}px`);
  if (chance(0.15)) rules.push("text-decoration:underline wavy");
  return rules.join(";");
}

function linkRule() {
  const background = pick(vivid);
  const rules = [
    `background:${background}`,
    `color:${inkFor(background)}`,
    `font-family:${pick(fonts)}`,
    `font-size:${rand(16) + 13}px`,
    `padding:${rand(6) + 2}px ${rand(10) + 4}px`,
    `border:${rand(5) + 1}px ${pick(borderStyles)} ${pick(vivid)}`,
    `float:${pick(["left", "right", "none"])}`,
    `transform:rotate(${rand(16) - 8}deg)`,
  ];
  if (chance(0.4)) rules.push(`text-decoration:${pick(["underline", "none", "underline overline", "line-through"])}`);
  if (chance(0.2)) rules.push(`animation:${pick(["sz-blink", "sz-jitter", "sz-hue"])} ${between(0.6, 4).toFixed(1)}s steps(3) infinite`);
  return rules.join(";");
}

function stylesheet(css) {
  const style = document.createElement("style");
  style.textContent = css;
  document.head.append(style);
}

function makeClasses(prefix, count, rule) {
  let css = "";
  const names = [];
  for (let i = 0; i < count; i++) {
    names.push(`${prefix}${i}`);
    css += `.${prefix}${i}{${rule()}}\n`;
  }
  stylesheet(css);
  return names;
}

const cp1251 = new TextDecoder("windows-1251");
const cp1252 = new TextDecoder("windows-1252");
const encode1251 = new Map([...cp1251.decode(new Uint8Array(256).map((_, i) => i))].map((char, i) => [char, i]));

function mojibake(text) {
  if (chance(0.5)) return cp1251.decode(new TextEncoder().encode(text));
  return cp1252.decode(new Uint8Array([...text].map((char) => encode1251.get(char) ?? 63)));
}

function el(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

function withBreaks(node, text) {
  text.split(" ⏎ ").forEach((line, i) => {
    if (i) node.append(document.createElement("br"));
    node.append(line);
  });
  return node;
}

function makeFactories(bits, art, textures) {
  return {
    phrase() {
      let text = pick(bits.phrases);
      if (chance(0.25)) text = mojibake(text.replaceAll(" ⏎ ", " "));
      if (chance(0.2)) text = Array(rand(5) + 2).fill(text).join(" ");
      if (chance(0.15)) text = text.toUpperCase();
      return withBreaks(el("span"), text);
    },
    ascii: () => el("pre", "sz-ascii", pick(bits.asciiArt)),
    term: () => el("pre", "sz-term", pick(bits.terminal)),
    listing() {
      const [title, price] = pick(bits.listings);
      const card = el("div", "sz-olx");
      const photo = el("span", "sz-photo");
      photo.style.backgroundImage = `url(${pick(textures)})`;
      card.append(photo, el("span", "", title), el("b", "", price), el("small", "", `Україна · Сьогодні ${String(rand(24)).padStart(2, "0")}:${String(rand(60)).padStart(2, "0")}`));
      return card;
    },
    schedule: () => withBreaks(el("div", "sz-ghp"), pick(bits.schedules)),
    window() {
      const [title, body, buttons] = pick(bits.windows);
      const win = el("div", "sz-win");
      const bar = el("div", "sz-win-title");
      bar.append(el("span", "", title), el("span", "", "_ □ ×"));
      const actions = el("div", "sz-win-buttons");
      buttons.forEach((label) => actions.append(el("span", "", label)));
      win.append(bar, withBreaks(el("div", "sz-win-body"), body), actions);
      return win;
    },
    icon: () => art.pixelIcon(pick(art.iconNames), rand(7) + 2),
    canvas: () =>
      art.makeCanvas(pick(art.canvasKinds), {
        color: pick(vivid),
        label: pick(["Встановлення лінуху...", "Свєт вертається...", "Фартчек сервака...", "Загрузка олдрута..."]),
        text: pick(["roofnyak", "200", "руфняк"]),
        gradient: [pick(vivid), pick(vivid), pick(vivid)],
      }),
    emoji: () => el("span", "", pick(bits.emojiRows)),
    filler() {
      const span = el("span", "", "ㅤ".repeat(rand(60) + 5));
      span.style.backgroundColor = pick(vivid);
      return span;
    },
    pattern() {
      const block = el("span");
      block.style.cssText = `display:inline-block;width:${rand(300) + 20}px;height:${rand(160) + 10}px;background-image:url(${pick(textures)})`;
      return block;
    },
  };
}

const weights = [
  ["phrase", 9],
  ["ascii", 2],
  ["term", 2],
  ["listing", 1],
  ["schedule", 1],
  ["window", 2],
  ["icon", 4],
  ["canvas", 1],
  ["emoji", 2],
  ["filler", 2],
  ["pattern", 3],
];
const weighted = weights.flatMap(([name, weight]) => Array(weight).fill(name));

function randomItem(factories, classes) {
  const node = factories[pick(weighted)]();
  node.classList.add(pick(classes));
  return node;
}

function shard(textures) {
  const node = el("div", "sz-shard");
  const points = Array.from({ length: rand(3) + 3 }, () => `${rand(100)}% ${rand(100)}%`).join(",");
  node.style.cssText = `left:${rand(90)}%;top:${rand(4000)}px;width:${rand(700) + 200}px;height:${rand(900) + 200}px;clip-path:polygon(${points});background-image:url(${pick(textures)});opacity:${between(0.5, 1).toFixed(2)}`;
  return node;
}

function animateTitle(bits, name) {
  const frames = bits.titles.map((bar, i) => `${bar} ${name} ░ ${i % 4 < 2 ? "☺" : "☻"} сайт 200 ▓`);
  let i = 0;
  document.title = frames[0];
  if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  setInterval(() => {
    i = (i + 1) % frames.length;
    document.title = frames[i];
  }, 200);
}

function ieBar() {
  const bar = el("div", "sz-iebar");
  const button = el("button", "", "Клацніть тут, щоб показати нормальну версію...");
  button.type = "button";
  button.dataset.mode = "plain";
  bar.append(el("span", "sz-shield"), el("span", "", "Для захисту вашої безпеки Internet Explorer заблокував цьому сайту показ нормального дизайну."), button);
  return bar;
}

function toolLinks() {
  return [...document.querySelectorAll(".tool-list a")].map((link) => ({
    href: link.getAttribute("href"),
    name: link.textContent,
    search: link.closest("li").dataset.search,
  }));
}

function searchWindow(tools) {
  const win = el("div", "sz-win sz-search");
  const bar = el("div", "sz-win-title");
  bar.append(el("span", "", "пошук.exe"), el("span", "", "_ □ ×"));
  const body = el("div", "sz-win-body");
  const label = el("label", "", "шо шукаєм");
  label.htmlFor = "sz-search";
  const input = el("input");
  input.id = "sz-search";
  input.type = "search";
  input.autocomplete = "off";
  input.placeholder = "base64, резистор, pdf";
  const results = el("ul");
  input.addEventListener("input", () => {
    const words = input.value.toLowerCase().trim().split(/\s+/).filter(Boolean);
    results.replaceChildren();
    if (!words.length) return;
    const found = tools.filter((tool) => words.every((word) => tool.search.includes(word))).slice(0, 12);
    if (!found.length) results.append(el("li", "", "нема такого"));
    for (const tool of found) {
      const item = el("li");
      const link = el("a", "", tool.name);
      link.href = tool.href;
      item.append(link);
      results.append(item);
    }
  });
  body.append(label, input, results);
  win.append(bar, body);
  return win;
}

function welcome(art) {
  const block = el("div", "sz-welcome");
  const icons = el("div");
  ["roof", "kilka", "tomato", "corn", "eye"].forEach((name) => icons.append(art.pixelIcon(name, 5)));
  const nav = el("nav");
  for (const [href, label] of [["/about/", "про мене"], ["/privacy/", "приватність"], ["mailto:rnk@roofnyak.info", "rnk@roofnyak.info"], ["https://www.youtube.com/@Roofnyak", "ютуб"]]) {
    const link = el("a", "", label);
    link.href = href;
    nav.append(link);
  }
  block.append(icons, el("span", "sz-wordart", "руфняккрапкаінфо"));
  for (const lead of document.querySelectorAll("main .lead")) {
    const copy = el("p");
    copy.innerHTML = lead.innerHTML;
    block.append(copy);
  }
  block.append(nav, el("p", "", "сайт героїчно навайбкоджений в claude code"));
  return block;
}

function buildHome(bits, art, textures) {
  const factories = makeFactories(bits, art, textures);
  const wild = makeClasses("sz-w", 100, () => wildRule(textures));
  const linkClasses = makeClasses("sz-a", 40, linkRule);
  const tools = toolLinks();
  const collage = el("div", "sz-collage");
  const layers = [0, 1, 2, 3].map(() => el("div", "sz-layer"));
  const spacer = el("div");
  spacer.style.height = "330px";
  layers[0].append(spacer);

  const front = tools.map((tool) => {
    const link = el("a", pick(linkClasses), tool.name);
    link.href = tool.href;
    return link;
  });
  for (let i = 0; i < 70; i++) front.push(randomItem(factories, wild));
  layers[0].append(...shuffle(front));
  [120, 110, 100].forEach((count, i) => {
    for (let n = 0; n < count; n++) layers[i + 1].append(randomItem(factories, wild));
    for (let n = 0; n < 4; n++) layers[i + 1].append(shard(textures));
  });

  collage.append(...layers, welcome(art));
  document.body.append(collage, ieBar(), searchWindow(tools));
}

function theme(textures) {
  const panel = pick(light);
  const accent = pick(dark);
  const button = pick(vivid);
  const head = pick(fonts);
  return `
html.schizo{--bg:${panel};--text:#111;--muted:#333;--line:${pick(vivid)};--field:#fff;--field-line:#000;--soft:${pick(light)};--accent:${accent};--accent-hover:${pick(dark)};--on-accent:#fff;--error:#d00000;--ok:#006400;--radius:${pick([0, 0, 3, 10])}px;color-scheme:light}
html.schizo body{font-family:${pick(readableFonts)};color:var(--text);background-color:${pick(brand)};background-image:url(${pick(textures)});animation:sz-bgscroll ${rand(700) + 200}s linear infinite}
html.schizo .site-header{background-color:#000;background-image:url(${pick(textures)});border-bottom:${rand(8) + 3}px ${pick(borderStyles)} ${pick(vivid)}}
html.schizo .site-header a{background:${pick(light)};color:#000;padding:2px 8px;border:2px outset #fff;text-decoration:none}
html.schizo .brand{font-family:Impact,"Arial Black",sans-serif;font-size:28px;transform:rotate(${rand(10) - 5}deg)}
html.schizo main.wrap{background:var(--bg);border:${rand(8) + 4}px ${pick(borderStyles)} ${pick(brand)};box-shadow:${rand(24) + 6}px ${rand(24) + 6}px 0 ${pick(["#000", "#6a00c4", "#8a00ff"])};margin-top:28px;margin-bottom:28px;padding-top:24px}
html.schizo h1{font-family:${head};font-size:clamp(26px,8vw,${rand(22) + 34}px);max-width:100%;overflow-wrap:anywhere;background:linear-gradient(${pick(vivid)},${pick(vivid)} 50%,${pick(vivid)} 51%,${pick(vivid)});-webkit-background-clip:text;background-clip:text;color:transparent;-webkit-text-stroke:1px #000;filter:drop-shadow(3px 3px 0 #000);transform:skewX(${rand(20) - 10}deg);display:inline-block}
html.schizo h2{font-family:${pick(fonts)};color:${pick(dark)};text-decoration:underline ${pick(["wavy", "double", "dotted"])} ${pick(vivid)}}
html.schizo .crumbs a{background:${pick(vivid)};color:#000;padding:1px 6px}
html.schizo .lead{font-family:${pick(fonts)};background:${pick(light)};border:2px dashed ${pick(vivid)};padding:4px 8px}
html.schizo button,html.schizo .button{background:${button};color:${inkFor(button)};border:3px ${pick(["outset", "ridge", "solid", "double"])} ${pick(vivid)};font-family:${pick(fonts)};font-weight:bold}
html.schizo button:hover,html.schizo .button:hover{filter:invert(1);color:${inkFor(button)}}
html.schizo button.primary,html.schizo .button.primary{background:${accent};color:#fff;border:3px outset ${pick(vivid)}}
html.schizo button.link{background:none;border:0;color:var(--accent);filter:none}
html.schizo input:not([type=checkbox]):not([type=radio]):not([type=range]):not([type=color]),html.schizo select,html.schizo textarea{border:2px inset #808080;background:#fff;color:#000}
html.schizo file-drop{border:4px ${pick(["dashed", "dotted", "double"])} ${pick(vivid)};background:${pick(light)};color:#000}
html.schizo .field > label,html.schizo legend,html.schizo .label{font-family:${pick(fonts)};color:${pick(dark)}}
html.schizo .tool-list.compact a{display:inline-block;padding:2px 6px;background:${pick(light)};border:2px ${pick(borderStyles)} ${pick(vivid)};font-family:${pick(fonts)}}
html.schizo .tool-list.compact li:nth-child(3n) a{transform:rotate(-4deg)}
html.schizo .tool-list.compact li:nth-child(4n+1) a{transform:rotate(3deg);font-size:120%}
html.schizo .site-footer{background:#000;color:${pick(["#c266ff", "#b300ff", "#d9a6ff"])};border-top:0}
html.schizo .site-footer a,html.schizo .site-footer button.link{color:inherit}
`;
}

function buildBackdrop(bits, art, textures) {
  const factories = makeFactories(bits, art, textures);
  const wild = makeClasses("sz-w", 60, () => wildRule(textures));
  const backdrop = el("div", "sz-backdrop");
  for (let i = 0; i < 70; i++) backdrop.append(randomItem(factories, wild));
  for (let i = 0; i < 3; i++) backdrop.append(shard(textures));
  document.body.prepend(ieBar(), backdrop);
}

if (root.classList.contains("schizo")) {
  const [bits, art] = await Promise.all([import("/schizo/bits.js"), import("/schizo/art.js")]);
  const textures = Array.from({ length: 10 }, () => art.texture([pick(brand), pick(vivid)]));
  const home = document.body.dataset.page === "home";
  if (home) {
    buildHome(bits, art, textures);
    animateTitle(bits, "руфняк");
  } else {
    stylesheet(theme(textures));
    buildBackdrop(bits, art, textures);
    animateTitle(bits, document.querySelector("h1")?.textContent || "руфняк");
  }
}
