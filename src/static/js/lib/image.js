export const extensions = {
  "image/png": "png",
  "image/jpeg": "jpg",
  "image/webp": "webp",
  "image/avif": "avif",
  "image/gif": "gif",
  "image/bmp": "bmp",
  "image/x-icon": "ico",
  "image/svg+xml": "svg",
};

export async function loadImage(file) {
  const url = URL.createObjectURL(file);
  const image = new Image();
  image.src = url;
  try {
    await image.decode();
  } catch {
    throw new Error(`Не вдалося відкрити ${file.name}. Можливо, браузер не знає такого формату.`);
  } finally {
    URL.revokeObjectURL(url);
  }
  return image;
}

export function toCanvas(source, width = source.naturalWidth || source.width, height = source.naturalHeight || source.height) {
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(width));
  canvas.height = Math.max(1, Math.round(height));
  canvas.getContext("2d").drawImage(source, 0, 0, canvas.width, canvas.height);
  return canvas;
}

export function canvasBlob(canvas, type = "image/png", quality) {
  return new Promise((resolve, reject) => {
    canvas.toBlob((blob) => {
      if (blob && blob.type === type) resolve(blob);
      else reject(new Error(`Цей браузер не вміє зберігати ${extensions[type]?.toUpperCase() ?? type}.`));
    }, type, quality);
  });
}

export function baseName(filename) {
  return filename.replace(/\.[^.]+$/, "");
}

export async function encodeIco(canvases) {
  const images = await Promise.all(canvases.map((canvas) => canvasBlob(canvas).then((blob) => blob.arrayBuffer())));
  const headerSize = 6 + 16 * images.length;
  const header = new DataView(new ArrayBuffer(headerSize));
  header.setUint16(2, 1, true);
  header.setUint16(4, images.length, true);
  let offset = headerSize;
  images.forEach((image, i) => {
    const entry = 6 + i * 16;
    header.setUint8(entry, canvases[i].width >= 256 ? 0 : canvases[i].width);
    header.setUint8(entry + 1, canvases[i].height >= 256 ? 0 : canvases[i].height);
    header.setUint16(entry + 4, 1, true);
    header.setUint16(entry + 6, 32, true);
    header.setUint32(entry + 8, image.byteLength, true);
    header.setUint32(entry + 12, offset, true);
    offset += image.byteLength;
  });
  return new Blob([header, ...images], { type: "image/x-icon" });
}
