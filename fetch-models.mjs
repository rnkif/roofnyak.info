import { createWriteStream, existsSync } from "node:fs";
import { mkdir, rename } from "node:fs/promises";
import { dirname, join } from "node:path";
import { Readable } from "node:stream";
import { pipeline } from "node:stream/promises";
import { fileURLToPath } from "node:url";

const root = dirname(fileURLToPath(import.meta.url));

export const models = {
  "onnx-community/BiRefNet_lite-ONNX": ["config.json", "preprocessor_config.json", "onnx/model_fp16.onnx"],
  "onnx-community/ormbg-ONNX": ["config.json", "preprocessor_config.json", "onnx/model_quantized.onnx"],
  "Carve/LaMa-ONNX": ["lama_fp32.onnx"],
  "onnx-community/sam2.1-hiera-small-ONNX": [
    "config.json",
    "preprocessor_config.json",
    "processor_config.json",
    "onnx/vision_encoder_fp16.onnx",
    "onnx/vision_encoder_fp16.onnx_data",
    "onnx/vision_encoder_quantized.onnx",
    "onnx/vision_encoder_quantized.onnx_data",
    "onnx/prompt_encoder_mask_decoder_fp16.onnx",
    "onnx/prompt_encoder_mask_decoder_fp16.onnx_data",
    "onnx/prompt_encoder_mask_decoder_quantized.onnx",
    "onnx/prompt_encoder_mask_decoder_quantized.onnx_data",
  ],
  "Xenova/swin2SR-realworld-sr-x4-64-bsrgan-psnr": ["config.json", "preprocessor_config.json", "onnx/model.onnx", "onnx/model_fp16.onnx"],
  "onnx-community/depth-anything-v2-small": ["config.json", "preprocessor_config.json", "onnx/model.onnx", "onnx/model_fp16.onnx"],
  "onnx-community/whisper-small_timestamped": [
    "config.json",
    "generation_config.json",
    "preprocessor_config.json",
    "tokenizer.json",
    "tokenizer_config.json",
    "onnx/encoder_model_quantized.onnx",
    "onnx/decoder_model_merged_quantized.onnx",
  ],
  "onnx-community/whisper-large-v3-turbo_timestamped": [
    "config.json",
    "generation_config.json",
    "preprocessor_config.json",
    "tokenizer.json",
    "tokenizer_config.json",
    "onnx/encoder_model_q4f16.onnx",
    "onnx/decoder_model_merged_q4f16.onnx",
  ],
  "timcsy/demucs-web-onnx": ["htdemucs_embedded.onnx"],
  "skypro1111/lilstressor-uk": ["model.onnx"],
  "opencv/face_detection_yunet": ["face_detection_yunet_2023mar.onnx"],
  "irhamtri/ddcolor-onnx": ["ddcolor-tiny-512-mixed.onnx"],
  "Neus/GFPGANv1.4": ["GFPGANv1.4.onnx"],
  "opencv/license_plate_detection_yunet": ["license_plate_detection_lpd_yunet_2023mar.onnx"],
  "midudev/firefox-translations": ["uk-en/model.uken.intgemm.alphas.bin", "uk-en/lex.50.50.uken.s2t.bin", "uk-en/vocab.uken.spm", "en-uk/model.enuk.intgemm.alphas.bin", "en-uk/lex.50.50.enuk.s2t.bin", "en-uk/vocab.enuk.spm"],
};

const pyodide = "https://cdn.jsdelivr.net/pyodide/v314.0.8/full/";
const pypi = "https://files.pythonhosted.org/packages/";
const ffmpeg = "https://cdn.jsdelivr.net/npm/@project516/ffmpeg-wasm-core-jspi@0.20.0/dist/esm/";
const direct = [
  ...["pyodide.mjs", "pyodide.asm.mjs", "pyodide.asm.wasm", "python_stdlib.zip", "pyodide-lock.json", "micropip-0.11.1-py3-none-any.whl", "pycryptodome-3.23.0-cp37-abi3-pyemscripten_2026_0_wasm32.whl", "brotli-1.2.0-cp314-cp314-pyemscripten_2026_0_wasm32.whl", "certifi-2026.4.22-py3-none-any.whl"].map((file) => [`${pyodide}${file}`, `pyodide/314.0.8/${file}`]),
  [`${pypi}47/d8/a29e4e3991765e7ce4ed1f7e4074fe1ba9da03e0048639734de60f9cadb9/mutagen-1.48.1-py3-none-any.whl`, "pyodide/pypi/mutagen-1.48.1-py3-none-any.whl"],
  [`${pypi}eb/27/9db924cb0dbf22eade78d98fbae77790f9bf6bc729e6ab29aef9d68e4156/websockets-17.4-py3-none-any.whl`, "pyodide/pypi/websockets-17.4-py3-none-any.whl"],
  [`${pypi}96/5b/283da7401a1450e3da44781dc95c6877ffb66769094e4cccf2a3f5443a66/yt_dlp_ejs-0.9.0-py3-none-any.whl`, "pyodide/pypi/yt_dlp_ejs-0.9.0-py3-none-any.whl"],
  ...["ffmpeg-core.js", "ffmpeg-core.wasm"].map((file) => [`${ffmpeg}${file}`, `ffmpeg-wasm-core-jspi/0.20.0/${file}`]),
  ["https://github.com/spotify/basic-pitch/raw/main/basic_pitch/saved_models/icassp_2022/nmp.onnx", "spotify-basic-pitch/nmp.onnx"],
  ...["index.aff", "index.dic"].map((file) => [`https://cdn.jsdelivr.net/npm/dictionary-uk@4.0.0/${file}`, `dictionary-uk/4.0.0/${file}`]),
  ...["gs.js", "gs.wasm"].map((file) => [`https://cdn.jsdelivr.net/npm/@okathira/ghostpdl-wasm@1.1.0/dist/${file}`, `ghostpdl-wasm/1.1.0/${file}`]),
];

async function fetchTo(url, target) {
  if (existsSync(target)) return;
  await mkdir(dirname(target), { recursive: true });
  const response = await fetch(url);
  if (!response.ok) throw new Error(`${url}: HTTP ${response.status}`);
  await pipeline(Readable.fromWeb(response.body), createWriteStream(`${target}.part`));
  await rename(`${target}.part`, target);
  console.log(target);
}

for (const [url, file] of direct) await fetchTo(url, join(root, "models", file));

for (const [repo, files] of Object.entries(models)) {
  for (const file of files) await fetchTo(`https://huggingface.co/${repo}/resolve/main/${file}`, join(root, "models", repo, file));
}
