import { render, say, escapeHtml, facts } from "/js/ui.js";
import { loadImage, toCanvas } from "/js/lib/image.js";

let jsQR;

function fields(text, separator) {
  const found = {};
  for (const [, key, value] of text.matchAll(new RegExp(`(?:^|${separator})([A-Z]+):((?:\\\\.|[^${separator}\\\\])*)`, "g"))) found[key] = value.replace(/\\(.)/g, "$1");
  return found;
}

function describe(data) {
  if (/^https?:\/\//i.test(data)) {
    try {
      const url = new URL(data);
      return ["посилання", [["сайт", url.hostname], ["шлях", url.pathname + url.search === "/" ? "" : url.pathname + url.search], ["увага", url.hostname.includes("xn--") ? "домен з нелатинськими буквами,перевір шо це не підробка" : url.protocol === "http:" ? "без https" : ""]]];
    } catch {
      return ["посилання", []];
    }
  }
  if (/^WIFI:/i.test(data)) {
    const wifi = fields(data.slice(5), ";");
    return ["вайфай", [["мережа", wifi.S ?? ""], ["пароль", wifi.P ?? "без пароля"], ["захист", wifi.T || "нема"], ["прихована", wifi.H === "true" ? "так" : ""]]];
  }
  if (/^BEGIN:VCARD/i.test(data)) {
    const line = (key) => data.match(new RegExp(`^${key}[^:\\n]*:(.*)$`, "im"))?.[1]?.trim() ?? "";
    return ["контакт", [["імʼя", line("FN") || line("N").replace(/;+/g, " ").trim()], ["телефон", line("TEL")], ["пошта", line("EMAIL")], ["організація", line("ORG")]]];
  }
  if (/^mailto:/i.test(data)) return ["пошта", [["кому", decodeURIComponent(data.slice(7).split("?")[0])]]];
  if (/^tel:/i.test(data)) return ["телефон", [["номер", data.slice(4)]]];
  if (/^(SMSTO|sms):/i.test(data)) return ["смс", [["номер", data.split(":")[1] ?? ""], ["текст", data.split(":").slice(2).join(":")]]];
  if (/^geo:/i.test(data)) return ["місце на карті", [["координати", data.slice(4).split("?")[0]]]];
  return ["текст", []];
}

export default function (root) {
  const $ = render(root, `
    <file-drop accept="image/*" paste></file-drop>
    <div class="actions"><button type="button" id="camera">сканувати камерою</button><button type="button" id="stop" hidden>зупинити камеру</button></div>
    <video id="video" class="preview" playsinline muted hidden></video>
    <p id="status" class="status" role="status"></p>
    <div id="result" hidden>
      <p class="big" id="headline"></p>
      <dl class="kv" id="facts"></dl>
      <div class="field"><label for="text">шо в коді</label><textarea id="text" rows="4" readonly></textarea></div>
      <div class="actions"><button type="button" class="primary" data-copy="text">скопіювати</button><a id="open" class="button" hidden target="_blank" rel="noopener noreferrer">відкрити посилання</a></div>
    </div>
  `);

  let stream;

  function show(data) {
    $("#result").hidden = false;
    $("#text").value = data;
    const isLink = /^https?:\/\//i.test(data);
    $("#open").hidden = !isLink;
    if (isLink) $("#open").href = data;
    say($("#status"), "");
    const [kind, rows] = describe(data);
    $("#headline").textContent = kind;
    facts($("#facts"), [...rows, ["символів", data.length]]);
  }

  function scan(canvas) {
    const context = canvas.getContext("2d", { willReadFrequently: true });
    const { data, width, height } = context.getImageData(0, 0, canvas.width, canvas.height);
    return jsQR(data, width, height)?.data ?? null;
  }

  function stop() {
    stream?.getTracks().forEach((track) => track.stop());
    stream = null;
    $("#video").hidden = $("#stop").hidden = true;
    $("#camera").hidden = false;
  }

  $("file-drop").addEventListener("files", async (event) => {
    jsQR ??= (await import("/vendor/jsqr.js")).default;
    try {
      const image = await loadImage(event.detail[0]);
      const found = scan(toCanvas(image));
      if (found === null) say($("#status"), "QR-коду тут не видно,спробуй чіткішу картинку", "error");
      else show(found);
    } catch (error) {
      say($("#status"), error.message, "error");
    }
  });

  $("#camera").addEventListener("click", async () => {
    jsQR ??= (await import("/vendor/jsqr.js")).default;
    try {
      stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: "environment" } });
    } catch {
      say($("#status"), "камеру не дали: дозволь доступ в налаштуваннях браузера", "error");
      return;
    }
    const video = $("#video");
    video.srcObject = stream;
    video.hidden = $("#stop").hidden = false;
    $("#camera").hidden = true;
    await video.play();
    say($("#status"), "наведи камеру на QR-код");
    const canvas = document.createElement("canvas");
    const tick = () => {
      if (!stream) return;
      if (video.videoWidth) {
        canvas.width = video.videoWidth;
        canvas.height = video.videoHeight;
        canvas.getContext("2d").drawImage(video, 0, 0);
        const found = scan(canvas);
        if (found !== null) {
          show(found);
          stop();
          return;
        }
      }
      requestAnimationFrame(tick);
    };
    tick();
  });

  $("#stop").addEventListener("click", stop);
}
