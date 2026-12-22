import { render, fmtNumber } from "/js/ui.js";

let context;
let playing = [];

function stop() {
  for (const node of playing) node.stop();
  playing = [];
}

function tone(pan, volume) {
  context ??= new AudioContext();
  stop();
  const gain = context.createGain();
  const panner = context.createStereoPanner();
  panner.pan.value = pan;
  gain.gain.value = 0;
  const now = context.currentTime;
  [523.25, 659.25, 783.99].forEach((frequency, i) => {
    const oscillator = context.createOscillator();
    oscillator.frequency.value = frequency;
    oscillator.connect(gain);
    oscillator.start(now + i * 0.18);
    oscillator.stop(now + 1.4);
    playing.push(oscillator);
  });
  gain.gain.linearRampToValueAtTime(volume * 0.25, now + 0.05);
  gain.gain.setValueAtTime(volume * 0.25, now + 1.2);
  gain.gain.linearRampToValueAtTime(0, now + 1.4);
  gain.connect(panner).connect(context.destination);
}

export default function (root) {
  const $ = render(root, `
    <div class="actions">
      <button type="button" data-pan="-1">лівий</button>
      <button type="button" data-pan="0">обидва</button>
      <button type="button" data-pan="1">правий</button>
    </div>
    <div class="field"><label for="volume">гучність: <span id="volume-value"></span></label><input id="volume" type="range" min="1" max="100" value="50"></div>
    <h2>прогін частот</h2>
    <div class="actions"><button type="button" class="primary" id="sweep">20 Гц - 20 кГц</button><button type="button" id="stop">стоп</button></div>
    <p class="big" id="frequency"></p>
  `);

  const volume = () => Number($("#volume").value) / 100;
  let frame;

  root.addEventListener("click", (event) => {
    const button = event.target.closest("[data-pan]");
    if (button) tone(Number(button.dataset.pan), volume());
  });

  $("#volume").addEventListener("input", () => ($("#volume-value").textContent = `${$("#volume").value}%`));
  $("#volume-value").textContent = "50%";

  $("#sweep").addEventListener("click", () => {
    context ??= new AudioContext();
    stop();
    cancelAnimationFrame(frame);
    const oscillator = context.createOscillator();
    const gain = context.createGain();
    const duration = 12;
    const now = context.currentTime;
    oscillator.frequency.setValueAtTime(20, now);
    oscillator.frequency.exponentialRampToValueAtTime(20000, now + duration);
    gain.gain.value = volume() * 0.2;
    oscillator.connect(gain).connect(context.destination);
    oscillator.start(now);
    oscillator.stop(now + duration);
    playing.push(oscillator);
    const show = () => {
      const t = Math.min(1, (context.currentTime - now) / duration);
      $("#frequency").textContent = t < 1 ? `${fmtNumber(20 * 1000 ** t, 0)} Гц` : "";
      if (t < 1 && playing.includes(oscillator)) frame = requestAnimationFrame(show);
      else $("#frequency").textContent = "";
    };
    show();
  });

  $("#stop").addEventListener("click", () => {
    stop();
    $("#frequency").textContent = "";
  });
}
