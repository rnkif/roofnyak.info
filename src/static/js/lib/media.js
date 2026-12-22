const deviceWords = {
  video: {
    blocked: "Браузер не дав доступу до камери. Дозволь його в налаштуваннях сайту (значок зліва від адреси) і спробуй ще раз.",
    missing: "Камеру не знайдено. Перевір, чи вона підключена.",
    busy: "Камера зайнята іншою програмою. Закрий Zoom, Discord чи іншу вкладку з камерою і спробуй ще раз.",
  },
  audio: {
    blocked: "Браузер не дав доступу до мікрофона. Дозволь його в налаштуваннях сайту (значок зліва від адреси) і спробуй ще раз.",
    missing: "Мікрофон не знайдено. Перевір, чи він підключений.",
    busy: "Мікрофон зайнятий іншою програмою. Закрий програми, які можуть його використовувати, і спробуй ще раз.",
  },
};

export async function getMedia(constraints) {
  if (!navigator.mediaDevices?.getUserMedia) {
    throw new Error("Браузер не дає цій сторінці доступу до камери й мікрофона. Потрібен Chrome, Firefox чи Safari і адреса з https.");
  }
  const words = deviceWords[constraints.video ? "video" : "audio"];
  try {
    return await navigator.mediaDevices.getUserMedia(constraints);
  } catch (error) {
    if (error.name === "NotAllowedError" || error.name === "SecurityError") throw new Error(words.blocked);
    if (error.name === "NotFoundError" || error.name === "OverconstrainedError") throw new Error(words.missing);
    if (error.name === "NotReadableError" || error.name === "AbortError") throw new Error(words.busy);
    throw error;
  }
}

export async function listDevices(kind) {
  return (await navigator.mediaDevices.enumerateDevices()).filter((device) => device.kind === kind && device.deviceId);
}

export function stopStream(stream) {
  stream?.getTracks().forEach((track) => track.stop());
}

export function fmtTime(seconds, decimals = 0) {
  const scale = 10 ** decimals;
  const total = Math.floor(seconds * scale + 1e-6) / scale;
  const minutes = Math.floor(total / 60);
  const rest = (total - minutes * 60).toFixed(decimals).replace(".", ",");
  return `${minutes}:${rest.padStart(decimals ? decimals + 3 : 2, "0")}`;
}

export function watchLevel(stream, onLevel) {
  const context = new AudioContext();
  context.resume();
  const analyser = context.createAnalyser();
  analyser.fftSize = 2048;
  context.createMediaStreamSource(stream).connect(analyser);
  const samples = new Float32Array(analyser.fftSize);
  let frame;
  const tick = () => {
    analyser.getFloatTimeDomainData(samples);
    let peak = 0;
    for (const sample of samples) peak = Math.max(peak, Math.abs(sample));
    onLevel(peak > 0 ? 20 * Math.log10(peak) : -Infinity);
    frame = requestAnimationFrame(tick);
  };
  tick();
  return () => {
    cancelAnimationFrame(frame);
    context.close();
  };
}

let playbackContext;
let playing;

export function playBuffer(buffer, { offset = 0, duration, gain = 1, rate = 1, onEnded } = {}) {
  stopPlayback();
  playbackContext ??= new AudioContext();
  playbackContext.resume();
  const source = playbackContext.createBufferSource();
  source.buffer = buffer;
  source.playbackRate.value = rate;
  const volume = playbackContext.createGain();
  volume.gain.value = gain;
  source.connect(volume).connect(playbackContext.destination);
  const startedAt = playbackContext.currentTime;
  playing = source;
  source.addEventListener("ended", () => {
    if (playing === source) playing = null;
    onEnded?.();
  });
  source.start(0, offset, duration);
  return () => (playing === source ? offset + (playbackContext.currentTime - startedAt) * rate : null);
}

export function stopPlayback() {
  playing?.stop();
  playing = null;
}
