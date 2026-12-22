import { render, say, download, fmtBytes, fmtNumber, fmtSeconds, escapeHtml, stored, store, facts } from "/js/ui.js";
import { createSteps } from "/js/lib/steps.js";
import { createResult } from "/js/lib/result.js";

const proxy = localStorage.getItem("roofnyak:ytdlp-proxy") || "https://dl.roofnyak.info/";
const choices = [
  ["1080", "відео до 1080p", { format: "bv*[height<=1080][vcodec^=avc1]+ba[acodec^=mp4a]/bv*[height<=1080]+ba/b[height<=1080]/b", merge_output_format: "mp4" }],
  ["720", "відео до 720p", { format: "bv*[height<=720][vcodec^=avc1]+ba[acodec^=mp4a]/bv*[height<=720]+ba/b[height<=720]/b", merge_output_format: "mp4" }],
  ["480", "відео до 480p,менше важить", { format: "bv*[height<=480][vcodec^=avc1]+ba[acodec^=mp4a]/bv*[height<=480]+ba/b[height<=480]/b", merge_output_format: "mp4" }],
  ["audio", "тільки звук", { format: "ba[acodec^=mp4a]/ba/b" }],
  ["mp3", "звук в MP3", { format: "ba/b", postprocessors: [{ key: "FFmpegExtractAudio", preferredcodec: "mp3", preferredquality: "192" }] }],
];
let engine;

async function ytdlp() {
  engine ??= import("/vendor/yt-dlp-wasm-0.9.1/src/browser.mjs").then(({ createYtDlp }) => createYtDlp({
    corsProxy: proxy,
    pyodideIndexURL: "/models/pyodide/314.0.8/",
    ffmpegCoreURL: "/models/ffmpeg-wasm-core-jspi/0.20.0/",
  }));
  try {
    return await engine;
  } catch (error) {
    engine = null;
    throw error;
  }
}

const clock = (seconds) => {
  const s = Math.round(seconds);
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  return `${h ? `${h}:${String(m).padStart(2, "0")}` : m}:${String(s % 60).padStart(2, "0")}`;
};

export default function (root) {
  const saved = stored("video-download.choice", "1080");
  const $ = render(root, `
    <form id="form" class="row">
      <div class="field"><label for="url">посилання</label><input id="url" type="url" placeholder="https://www.youtube.com/watch?v=…" autocomplete="off" spellcheck="false" required></div>
      <div class="field narrow"><span class="label">&nbsp;</span><button type="submit" class="primary" id="find">знайти</button></div>
    </form>
    <ol class="steps" id="steps"></ol>
    <p id="status" class="status" role="status"></p>
    <div id="result" hidden>
      <div class="found" id="found"></div>
      <dl class="kv" id="info"></dl>
      <fieldset>
        <legend>шо качати</legend>
        <div class="options">${choices.map(([id, label]) => `<label class="check"><input type="radio" name="choice" value="${id}"${id === saved ? " checked" : ""}> ${label}</label>`).join("")}</div>
      </fieldset>
      <div class="actions"><button type="button" class="primary" id="get">скачати</button></div>
      <progress id="progress" max="1" value="0" hidden></progress>
      <div id="done"></div>
    </div>
    <p class="note">ютуб,тікток,інста,твіттер,реддіт,саундклауд,твіч,вімео і ще купа сайтів. довгі відоси в 1080p можуть не влізти в памʼять телефона</p>
  `);

  const status = $("#status");
  const steps = createSteps($("#steps"));
  const card = createResult($("#done"));
  let info;
  const reason = (error) => error.message.split("\n")[0].replace(/^ERROR: /, "");

  $("#form").addEventListener("submit", async (event) => {
    event.preventDefault();
    if (typeof WebAssembly.Suspending !== "function") {
      say(status, "браузер застарий для цього: треба хром 137+,фаєрфокс 153+ чі сафарі 27+", "error");
      return;
    }
    $("#find").disabled = true;
    $("#result").hidden = true;
    card.hide();
    steps.reset();
    say(status, "");
    try {
      if (!engine) {
        const starting = steps.add("запускаю yt-dlp,перший раз це довго…");
        await ytdlp();
        starting.done("yt-dlp запущений");
      }
      const instance = await ytdlp();
      const finding = steps.add("шукаю відео…");
      info = await instance.extractInfo($("#url").value.trim(), { noplaylist: true });
      if (info._type === "playlist") throw new Error("це плейлист,дай посилання на одне відео");
      finding.done("знайшов");
      $("#found").innerHTML = `${info.thumbnail ? `<img src="${escapeHtml(info.thumbnail)}" alt="" referrerpolicy="no-referrer">` : ""}<div><h2>${escapeHtml(info.title ?? "без назви")}</h2></div>`;
      const heights = (info.formats ?? []).map((format) => format.height).filter(Number.isFinite);
      const date = /^\d{8}$/.test(info.upload_date ?? "") ? `${info.upload_date.slice(6)}.${info.upload_date.slice(4, 6)}.${info.upload_date.slice(0, 4)}` : "";
      facts($("#info"), [
        ["канал", info.uploader ?? info.channel ?? ""],
        ["тривалість", info.duration ? clock(info.duration) : ""],
        ["сайт", info.extractor_key ?? ""],
        ["переглядів", Number.isFinite(info.view_count) ? fmtNumber(info.view_count, 0) : ""],
        ["опубліковано", date],
        ["найкраща якість", heights.length ? `${Math.max(...heights)}p` : ""],
      ]);
      $("#result").hidden = false;
    } catch (error) {
      steps.add("").fail(`не вийшло: ${reason(error)}`);
    } finally {
      $("#find").disabled = false;
    }
  });

  $("#get").addEventListener("click", async () => {
    const choice = root.querySelector("input[name=choice]:checked").value;
    store("video-download.choice", choice);
    $("#get").disabled = true;
    $("#progress").hidden = false;
    $("#progress").value = 0;
    card.hide();
    say(status, "качаю…");
    const started = performance.now();
    try {
      const instance = await ytdlp();
      const [, label, options] = choices.find(([id]) => id === choice);
      const files = await instance.download(info, { ...options, noplaylist: true }, {
        onProgress: ({ status: state, downloadedBytes, totalBytes }) => {
          if (state === "finished") return say(status, "зводжу відео і звук…");
          if (totalBytes) $("#progress").value = downloadedBytes / totalBytes;
          const speed = (downloadedBytes ?? 0) / Math.max(0.1, (performance.now() - started) / 1000);
          say(status, `качаю: ${fmtBytes(downloadedBytes ?? 0)}${totalBytes ? ` з ${fmtBytes(totalBytes)}` : ""},${fmtBytes(speed)}/с`);
        },
      });
      say(status, "");
      const seconds = (performance.now() - started) / 1000;
      const blobs = files.map((file) => ({ blob: new Blob([file.data], { type: file.mimeType }), name: file.name.split("/").pop() }));
      const total = blobs.reduce((sum, { blob }) => sum + blob.size, 0);
      const [first] = blobs;
      card.show({
        blob: first.blob,
        name: first.name,
        title: `${fmtBytes(total)} · ${first.name.split(".").pop().toUpperCase()}`,
        rows: [
          ["що", label],
          ["файл", blobs.map(({ name }) => name).join(",")],
          ["скачано за", fmtSeconds(seconds)],
          ["швидкість", `${fmtBytes(total / Math.max(0.1, seconds))}/с`],
        ],
      });
      for (const { blob, name } of blobs.slice(1)) download(blob, name);
      download(first.blob, first.name);
    } catch (error) {
      say(status, `не вийшло: ${reason(error)}`, "error");
    } finally {
      $("#get").disabled = false;
      $("#progress").hidden = true;
    }
  });
}
