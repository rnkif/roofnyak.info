import { decodeAudio } from "/js/lib/audio.js";
import { transformers, device, downloadProgress, withGpuFallback } from "/js/lib/ml.js";

export const languages = [
  ["", "визначити самому"],
  ["ukrainian", "українська"],
  ["english", "англійська"],
  ["russian", "російська"],
  ["polish", "польська"],
  ["german", "німецька"],
  ["french", "французька"],
  ["spanish", "іспанська"],
  ["italian", "італійська"],
  ["czech", "чеська"],
  ["japanese", "японська"],
];

let transcriber;
export let whisperModel = "";

async function load(onPercent) {
  if (!transcriber) {
    const { pipeline } = await transformers();
    const target = await device();
    const [model, dtype] = target === "webgpu" ? ["onnx-community/whisper-large-v3-turbo_timestamped", "q4f16"] : ["onnx-community/whisper-small_timestamped", "q8"];
    transcriber = await pipeline("automatic-speech-recognition", model, {
      device: target,
      dtype: { encoder_model: dtype, decoder_model_merged: dtype },
      progress_callback: downloadProgress(onPercent),
    });
    whisperModel = target === "webgpu" ? "Whisper large-v3-turbo,на відеокарті" : "Whisper small,на процесорі";
  }
  return transcriber;
}

const reset = () => (transcriber = null);

export function loadWhisper(onPercent) {
  return withGpuFallback(() => load(onPercent), reset);
}

export function recognize(audio, options, onPercent) {
  return withGpuFallback(async () => (await load(onPercent))(audio, options), reset);
}

export async function mono16k(file) {
  const buffer = await decodeAudio(file);
  const context = new OfflineAudioContext(1, Math.ceil(buffer.duration * 16000), 16000);
  const source = context.createBufferSource();
  source.buffer = buffer;
  source.connect(context.destination);
  source.start();
  return (await context.startRendering()).getChannelData(0);
}
