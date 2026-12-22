import { render, say, fmtNumber } from "/js/ui.js";

const base = "https://speed.cloudflare.com";
const downloadSizes = [1e5, 1e6, 1e7, 2.5e7, 5e7];
const uploadSizes = [1e5, 1e6, 1e7, 2.5e7];

function mbps(value) {
  return `${fmtNumber(value, value < 10 ? 2 : value < 100 ? 1 : 0)} Мбіт/с`;
}

function ms(value) {
  return `${fmtNumber(value, value < 10 ? 1 : 0)} мс`;
}

function median(values) {
  const sorted = [...values].sort((a, b) => a - b);
  const middle = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[middle] : (sorted[middle - 1] + sorted[middle]) / 2;
}

function percentile90(values) {
  const sorted = [...values].sort((a, b) => a - b);
  return sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * 0.9))];
}

export default function (root) {
  const $ = render(root, `
    <div class="actions">
      <button type="button" class="primary" id="start">Почати тест</button>
      <button type="button" id="stop" hidden>Зупинити</button>
    </div>
    <p id="status" class="status" role="status"></p>
    <dl class="kv">
      <dt>Завантаження</dt><dd id="down" class="big">-</dd>
      <dt>Віддача</dt><dd id="up" class="big">-</dd>
      <dt>Пінг</dt><dd id="ping">-</dd>
      <dt>Джитер</dt><dd id="jitter">-</dd>
      <dt>Сервер</dt><dd id="server">-</dd>
    </dl>
  `);

  const status = $("#status");
  let controller;

  async function latency(signal) {
    const start = performance.now();
    const response = await fetch(`${base}/__down?bytes=0`, { cache: "no-store", signal });
    await response.arrayBuffer();
    const elapsed = performance.now() - start;
    const durations = [...(response.headers.get("server-timing") || "").matchAll(/dur=([\d.]+)/g)].map((m) => Number(m[1]));
    $("#server").textContent = response.headers.get("cf-meta-colo") || "найближчий до тебе Cloudflare";
    return Math.max(0, elapsed - Math.max(0, ...durations));
  }

  async function download(bytes, signal, onProgress) {
    const start = performance.now();
    const response = await fetch(`${base}/__down?bytes=${bytes}`, { cache: "no-store", signal });
    const reader = response.body.getReader();
    let received = 0;
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      received += value.length;
      onProgress((received * 8) / ((performance.now() - start) / 1000) / 1e6);
    }
    return { bytes: received, seconds: (performance.now() - start) / 1000 };
  }

  async function upload(bytes, signal) {
    const start = performance.now();
    const response = await fetch(`${base}/__up`, { method: "POST", body: new Uint8Array(bytes), cache: "no-store", signal });
    await response.arrayBuffer();
    return { bytes, seconds: (performance.now() - start) / 1000 };
  }

  async function throughput(sizes, budget, transfer, show) {
    const begin = performance.now();
    const results = [];
    let index = 0;
    while (performance.now() - begin < budget) {
      const result = await transfer(sizes[index]);
      results.push(result);
      show((result.bytes * 8) / result.seconds / 1e6);
      if (result.seconds < 1 && index < sizes.length - 1) index++;
    }
    const large = results.filter((result) => result.bytes >= 1e6);
    return percentile90((large.length ? large : results).map((result) => (result.bytes * 8) / result.seconds / 1e6));
  }

  async function run() {
    controller = new AbortController();
    const { signal } = controller;
    $("#start").hidden = true;
    $("#stop").hidden = false;
    for (const id of ["down", "up", "ping", "jitter", "server"]) $(`#${id}`).textContent = "-";

    try {
      say(status, "Міряю пінг…");
      const samples = [];
      for (let i = 0; i < 21; i++) samples.push(await latency(signal));
      samples.shift();
      $("#ping").textContent = ms(median(samples));
      const jitter = samples.slice(1).reduce((sum, value, i) => sum + Math.abs(value - samples[i]), 0) / (samples.length - 1);
      $("#jitter").textContent = ms(jitter);

      say(status, "Міряю завантаження…");
      const down = await throughput(downloadSizes, 8000, (size) => download(size, signal, (value) => ($("#down").textContent = mbps(value))), (value) => ($("#down").textContent = mbps(value)));
      $("#down").textContent = mbps(down);

      say(status, "Міряю віддачу…");
      const up = await throughput(uploadSizes, 6000, (size) => upload(size, signal), (value) => ($("#up").textContent = mbps(value)));
      $("#up").textContent = mbps(up);

      say(status, "Готово.", "ok");
    } catch (error) {
      if (error.name === "AbortError") say(status, "Тест зупинено.");
      else say(status, "Зв'язок з сервером Cloudflare обірвався. Перевір інтернет і спробуй ще раз.", "error");
    } finally {
      $("#start").hidden = false;
      $("#stop").hidden = true;
      $("#start").textContent = "Почати знову";
    }
  }

  $("#start").addEventListener("click", run);
  $("#stop").addEventListener("click", () => controller.abort());
}
