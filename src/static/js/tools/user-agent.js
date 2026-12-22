import { render, escapeHtml } from "/js/ui.js";

const bots = [
  [/Googlebot|Google-InspectionTool|AdsBot-Google/i, "Googlebot (Google)"],
  [/bingbot/i, "Bingbot (Microsoft)"],
  [/YandexBot|YandexImages/i, "YandexBot"],
  [/DuckDuckBot/i, "DuckDuckBot"],
  [/Baiduspider/i, "Baiduspider"],
  [/Applebot/i, "Applebot"],
  [/facebookexternalhit|meta-externalagent/i, "бот Facebook"],
  [/Twitterbot/i, "бот X (Twitter)"],
  [/TelegramBot/i, "бот Telegram для прев'ю посилань"],
  [/Discordbot/i, "бот Discord для прев'ю посилань"],
  [/Slackbot/i, "Slackbot"],
  [/WhatsApp/i, "WhatsApp для прев'ю посилань"],
  [/GPTBot|ChatGPT-User|OAI-SearchBot/i, "бот OpenAI"],
  [/ClaudeBot|Claude-User|Claude-SearchBot/i, "бот Anthropic"],
  [/AhrefsBot/i, "AhrefsBot"],
  [/SemrushBot/i, "SemrushBot"],
  [/^curl\//i, "curl"],
  [/^Wget\//i, "Wget"],
  [/python-requests|python-urllib|aiohttp|httpx/i, "скрипт на Python"],
  [/Go-http-client/i, "програма на Go"],
  [/PostmanRuntime/i, "Postman"],
  [/okhttp/i, "програма з бібліотекою OkHttp"],
  [/bot|crawler|spider|crawl/i, "якийсь бот"],
];

const browsers = [
  [/Edg(?:e|A|iOS)?\/([\d.]+)/, "Microsoft Edge"],
  [/OPR\/([\d.]+)|OPiOS\/([\d.]+)|Opera\/[\d.]+.*Version\/([\d.]+)/, "Opera"],
  [/SamsungBrowser\/([\d.]+)/, "Samsung Internet"],
  [/YaBrowser\/([\d.]+)/, "Яндекс Браузер"],
  [/Vivaldi\/([\d.]+)/, "Vivaldi"],
  [/FxiOS\/([\d.]+)|Firefox\/([\d.]+)/, "Firefox"],
  [/CriOS\/([\d.]+)|Chrome\/([\d.]+)/, "Chrome"],
  [/Version\/([\d.]+).*Safari\//, "Safari"],
  [/MSIE ([\d.]+)|Trident\/.*rv:([\d.]+)/, "Internet Explorer"],
];

const windows = { "10.0": "Windows 10 або 11", "6.3": "Windows 8.1", "6.2": "Windows 8", "6.1": "Windows 7", "6.0": "Windows Vista", "5.1": "Windows XP" };

function version(match) {
  return match.slice(1).find(Boolean) || "";
}

function parse(ua) {
  const bot = bots.find(([pattern]) => pattern.test(ua));
  const iOS = /iPhone|iPad|iPod/.test(ua);

  let browser = "невідомий";
  for (const [pattern, name] of browsers) {
    const match = ua.match(pattern);
    if (match) {
      browser = `${name} ${version(match)}`.trim();
      break;
    }
  }

  let engine = "невідомий";
  if (iOS || (/AppleWebKit/.test(ua) && !/Chrome|Chromium/.test(ua))) engine = "WebKit";
  else if (/Chrome|Chromium/.test(ua)) engine = "Blink";
  else if (/Gecko\/\d/.test(ua) && /Firefox/.test(ua)) engine = "Gecko";
  else if (/Trident/.test(ua)) engine = "Trident";

  let os = "невідома";
  let note = "";
  let match;
  if ((match = ua.match(/Windows NT ([\d.]+)/))) {
    os = windows[match[1]] || `Windows NT ${match[1]}`;
    if (match[1] === "10.0") note = "За User-Agent Windows 10 і 11 не розрізнити, обидві пишуть «Windows NT 10.0».";
  } else if ((match = ua.match(/(?:iPhone|CPU) OS ([\d_]+)/))) {
    os = `${/iPad/.test(ua) ? "iPadOS" : "iOS"} ${match[1].replaceAll("_", ".")}`;
  } else if ((match = ua.match(/Android ([\d.]+)/))) {
    os = `Android ${match[1]}`;
  } else if (/Android/.test(ua)) {
    os = "Android";
  } else if ((match = ua.match(/Mac OS X ([\d_.]+)/))) {
    os = "macOS";
    if (match[1].startsWith("10_15")) note = "Браузери на Mac завжди пишуть 10.15, тому справжню версію macOS за User-Agent не видно.";
    else os = `macOS ${match[1].replaceAll("_", ".")}`;
  } else if (/CrOS/.test(ua)) {
    os = "ChromeOS";
  } else if ((match = ua.match(/(Ubuntu|Fedora|Debian|Arch|Mint)/i))) {
    os = `Linux (${match[1]})`;
  } else if (/Linux/.test(ua)) {
    os = "Linux";
  } else if (/FreeBSD/.test(ua)) {
    os = "FreeBSD";
  }

  let device = "комп'ютер";
  if (bot) device = "бот або програма";
  else if (/iPad|Tablet/.test(ua) || (/Android/.test(ua) && !/Mobile/.test(ua))) device = "планшет";
  else if (/Mobi|iPhone|iPod/.test(ua)) device = "телефон";
  else if (/SmartTV|SMART-TV|HbbTV|Tizen|Web0S|AppleTV|CrKey/i.test(ua)) device = "телевізор чи приставка";

  return { bot: bot?.[1], browser: bot ? "" : browser, engine: bot ? "" : engine, os: bot && os === "невідома" ? "" : os, device, note };
}

export default async function (root) {
  const $ = render(root, `
    <div class="field">
      <label for="input">User-Agent</label>
      <textarea id="input" rows="4" class="mono" spellcheck="false"></textarea>
    </div>
    <div class="actions">
      <button type="button" id="mine">Підставити мій</button>
    </div>
    <dl class="kv" id="result"></dl>
    <p id="note" class="note"></p>
    <p id="hints" class="note"></p>
  `);

  let realPlatform = "";
  if (navigator.userAgentData?.getHighEntropyValues) {
    const { platform, platformVersion } = await navigator.userAgentData.getHighEntropyValues(["platformVersion"]);
    if (platform === "Windows" && platformVersion) realPlatform = Number(platformVersion.split(".")[0]) >= 13 ? "Windows 11" : "Windows 10";
    else if (platform === "macOS" && platformVersion) realPlatform = `macOS ${platformVersion}`;
  }

  function update() {
    const ua = $("#input").value.trim();
    const info = parse(ua);
    const rows = [
      ["Бот", info.bot],
      ["Браузер", info.browser],
      ["Рушій", info.engine],
      ["Система", info.os],
      ["Пристрій", info.device],
    ];
    $("#result").innerHTML = ua ? rows.filter(([, value]) => value).map(([term, value]) => `<dt>${term}</dt><dd>${escapeHtml(value)}</dd>`).join("") : "";
    $("#note").textContent = ua ? info.note : "";
    $("#hints").textContent = ua === navigator.userAgent && realPlatform ? `Твій браузер окремо повідомляє точнішу систему: ${realPlatform}.` : "";
  }

  $("#mine").addEventListener("click", () => {
    $("#input").value = navigator.userAgent;
    update();
  });
  $("#input").addEventListener("input", update);
  $("#input").value = navigator.userAgent;
  update();
}
