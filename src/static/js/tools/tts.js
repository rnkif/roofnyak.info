import { render, say, escapeHtml, stored, store } from "/js/ui.js";

export default function (root) {
  if (!("speechSynthesis" in window)) {
    render(root, `<p>Цей браузер не вміє озвучувати текст. Спробуй Chrome, Edge, Firefox чи Safari.</p>`);
    return;
  }

  const saved = stored("tts.settings", { voice: "", rate: 1, pitch: 1 });
  const $ = render(root, `
    <div class="field">
      <label for="input">Текст</label>
      <textarea id="input" rows="8">Дарова. Це перевірка голосу.</textarea>
    </div>
    <div class="field">
      <label for="voice">Голос</label>
      <select id="voice"></select>
      <p class="hint" id="voice-hint"></p>
    </div>
    <div class="row">
      <div class="field">
        <label for="rate">Швидкість: <span id="rate-value"></span></label>
        <input id="rate" type="range" min="0.5" max="2" step="0.1" value="${saved.rate}">
      </div>
      <div class="field">
        <label for="pitch">Висота: <span id="pitch-value"></span></label>
        <input id="pitch" type="range" min="0.5" max="2" step="0.1" value="${saved.pitch}">
      </div>
    </div>
    <div class="actions">
      <button type="button" class="primary" id="speak">Озвучити</button>
      <button type="button" id="pause" disabled>Пауза</button>
      <button type="button" id="stop" disabled>Зупинити</button>
    </div>
    <p id="status" class="status" role="status"></p>
  `);

  const synth = window.speechSynthesis;
  let voices = [];

  function loadVoices() {
    voices = synth
      .getVoices()
      .slice()
      .sort((a, b) => Number(b.lang.startsWith("uk")) - Number(a.lang.startsWith("uk")) || a.lang.localeCompare(b.lang) || a.name.localeCompare(b.name));
    $("#voice").innerHTML = voices.map((voice, i) => `<option value="${i}">${escapeHtml(voice.name)} (${voice.lang})</option>`).join("");
    const savedIndex = voices.findIndex((voice) => voice.voiceURI === saved.voice);
    if (savedIndex > -1) $("#voice").value = savedIndex;
    $("#voice-hint").textContent =
      voices.length && !voices.some((voice) => voice.lang.startsWith("uk"))
        ? "Українського голосу в системі нема, тому текст прочитає інший голос з акцентом."
        : "";
  }

  function updateLabels() {
    $("#rate-value").textContent = `${$("#rate").value}×`;
    $("#pitch-value").textContent = $("#pitch").value;
  }

  function setPlaying(playing) {
    $("#pause").disabled = !playing;
    $("#stop").disabled = !playing;
    $("#pause").textContent = "Пауза";
  }

  $("#speak").addEventListener("click", () => {
    const text = $("#input").value.trim();
    if (!text) return;
    synth.cancel();
    const utterance = new SpeechSynthesisUtterance(text);
    const voice = voices[Number($("#voice").value)];
    if (voice) {
      utterance.voice = voice;
      utterance.lang = voice.lang;
    }
    utterance.rate = Number($("#rate").value);
    utterance.pitch = Number($("#pitch").value);
    utterance.onend = () => setPlaying(false);
    utterance.onerror = (event) => {
      setPlaying(false);
      if (event.error !== "canceled" && event.error !== "interrupted") say($("#status"), "Не вдалося озвучити. Спробуй інший голос.", "error");
    };
    store("tts.settings", { voice: voice?.voiceURI ?? "", rate: utterance.rate, pitch: utterance.pitch });
    say($("#status"), "");
    synth.speak(utterance);
    setPlaying(true);
  });

  $("#pause").addEventListener("click", () => {
    if (synth.paused) {
      synth.resume();
      $("#pause").textContent = "Пауза";
    } else {
      synth.pause();
      $("#pause").textContent = "Продовжити";
    }
  });

  $("#stop").addEventListener("click", () => {
    synth.cancel();
    setPlaying(false);
  });

  root.addEventListener("input", updateLabels);
  synth.addEventListener("voiceschanged", loadVoices);
  loadVoices();
  updateLabels();
}
