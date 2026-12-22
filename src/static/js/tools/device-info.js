import { render, escapeHtml, copyText } from "/js/ui.js";

function gpu() {
  const gl = document.createElement("canvas").getContext("webgl");
  if (!gl) return "WebGL нема";
  const debug = gl.getExtension("WEBGL_debug_renderer_info");
  return debug ? gl.getParameter(debug.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER);
}

async function collect() {
  const yes = (value) => (value ? "так" : "нє");
  const rows = [
    ["екран", `${screen.width} × ${screen.height}`],
    ["вікно", `${innerWidth} × ${innerHeight}`],
    ["щільність пікселів", devicePixelRatio],
    ["глибина кольору", `${screen.colorDepth} біт`],
    ["орієнтація", screen.orientation?.type ?? "-"],
    ["тема системи", matchMedia("(prefers-color-scheme: dark)").matches ? "темна" : "світла"],
    ["менше анімацій", yes(matchMedia("(prefers-reduced-motion: reduce)").matches)],
    ["HDR", yes(matchMedia("(dynamic-range: high)").matches)],
    ["потоків проца", navigator.hardwareConcurrency ?? "не каже"],
    ["памяті", navigator.deviceMemory ? `≈ ${navigator.deviceMemory} ГБ (браузер округлює)` : "не каже"],
    ["відюха", gpu()],
    ["WebGPU", yes(await navigator.gpu?.requestAdapter().catch(() => null))],
    ["сенсорний екран", navigator.maxTouchPoints ? `так,${navigator.maxTouchPoints} дотиків` : "нє"],
    ["мова", navigator.languages?.join(", ") ?? navigator.language],
    ["часовий пояс", Intl.DateTimeFormat().resolvedOptions().timeZone],
    ["платформа", navigator.userAgentData?.platform || navigator.platform || "-"],
    ["браузер", navigator.userAgentData?.brands?.filter((b) => !/not/i.test(b.brand)).map((b) => `${b.brand} ${b.version}`).join(", ") || "-"],
    ["user agent", navigator.userAgent],
    ["кукі", yes(navigator.cookieEnabled)],
    ["do not track", navigator.doNotTrack === "1" ? "увімкнено" : "вимкнено"],
    ["мережа", navigator.connection ? `${navigator.connection.effectiveType ?? "-"},≈ ${navigator.connection.downlink ?? "?"} Мбіт/с` : "не каже"],
  ];
  if (navigator.getBattery) {
    const battery = await navigator.getBattery().catch(() => null);
    if (battery) rows.push(["батарея", `${Math.round(battery.level * 100)}%${battery.charging ? ",заряджається" : ""}`]);
  }
  if (navigator.storage?.estimate) {
    const { quota } = await navigator.storage.estimate();
    if (quota) rows.push(["місце для сайтів", `≈ ${(quota / 1e9).toFixed(1)} ГБ`]);
  }
  return rows;
}

export default async function (root) {
  const $ = render(root, `
    <dl class="kv" id="list"></dl>
    <div class="actions"><button type="button" class="primary" id="copy">скопіювати все</button></div>
  `);
  const rows = await collect();
  $("#list").innerHTML = rows.map(([key, value]) => `<dt>${key}</dt><dd>${escapeHtml(String(value))}</dd>`).join("");
  $("#copy").addEventListener("click", () => copyText(rows.map(([key, value]) => `${key}: ${value}`).join("\n"), $("#copy")));
}
