import { plural } from "/js/lib/plural.js";
import { render, say, escapeHtml, fmtNumber, download } from "/js/ui.js";
import { loadImage, canvasBlob, baseName } from "/js/lib/image.js";

const mainTags = {
  0x010e: "ImageDescription",
  0x010f: "Make",
  0x0110: "Model",
  0x0112: "Orientation",
  0x011a: "XResolution",
  0x011b: "YResolution",
  0x0128: "ResolutionUnit",
  0x0131: "Software",
  0x0132: "DateTime",
  0x013b: "Artist",
  0x013c: "HostComputer",
  0x0213: "YCbCrPositioning",
  0x8298: "Copyright",
  0x8769: "ExifIFDPointer",
  0x8825: "GPSInfoIFDPointer",
  0x829a: "ExposureTime",
  0x829d: "FNumber",
  0x8822: "ExposureProgram",
  0x8827: "ISOSpeedRatings",
  0x9000: "ExifVersion",
  0x9003: "DateTimeOriginal",
  0x9004: "DateTimeDigitized",
  0x9010: "OffsetTime",
  0x9011: "OffsetTimeOriginal",
  0x9101: "ComponentsConfiguration",
  0x9201: "ShutterSpeedValue",
  0x9202: "ApertureValue",
  0x9203: "BrightnessValue",
  0x9204: "ExposureBiasValue",
  0x9205: "MaxApertureValue",
  0x9207: "MeteringMode",
  0x9209: "Flash",
  0x920a: "FocalLength",
  0x927c: "MakerNote",
  0x9286: "UserComment",
  0x9290: "SubSecTime",
  0x9291: "SubSecTimeOriginal",
  0x9292: "SubSecTimeDigitized",
  0xa000: "FlashpixVersion",
  0xa001: "ColorSpace",
  0xa002: "PixelXDimension",
  0xa003: "PixelYDimension",
  0xa005: "InteroperabilityIFDPointer",
  0xa217: "SensingMethod",
  0xa401: "CustomRendered",
  0xa402: "ExposureMode",
  0xa403: "WhiteBalance",
  0xa404: "DigitalZoomRatio",
  0xa405: "FocalLengthIn35mmFilm",
  0xa406: "SceneCaptureType",
  0xa420: "ImageUniqueID",
  0xa430: "CameraOwnerName",
  0xa431: "BodySerialNumber",
  0xa432: "LensSpecification",
  0xa433: "LensMake",
  0xa434: "LensModel",
};

const gpsTags = {
  0: "GPSVersionID",
  1: "GPSLatitudeRef",
  2: "GPSLatitude",
  3: "GPSLongitudeRef",
  4: "GPSLongitude",
  5: "GPSAltitudeRef",
  6: "GPSAltitude",
  7: "GPSTimeStamp",
  12: "GPSSpeedRef",
  13: "GPSSpeed",
  16: "GPSImgDirectionRef",
  17: "GPSImgDirection",
  18: "GPSMapDatum",
  27: "GPSProcessingMethod",
  29: "GPSDateStamp",
};

const orientations = {
  1: "звичайна",
  2: "віддзеркалення по горизонталі",
  3: "поворот на 180°",
  4: "віддзеркалення по вертикалі",
  5: "віддзеркалення і поворот на 90° проти годинникової",
  6: "поворот на 90° за годинниковою",
  7: "віддзеркалення і поворот на 90° за годинниковою",
  8: "поворот на 90° проти годинникової",
};

const typeSizes = { 1: 1, 2: 1, 3: 2, 4: 4, 5: 8, 7: 1, 9: 4, 10: 8 };
const ascii = new TextDecoder("latin1");
const utf8 = new TextDecoder();

function readTiff(bytes) {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const little = view.getUint16(0) === 0x4949;
  const fields = [];
  const values = {};

  function value(type, count, offset) {
    if (type === 2) return utf8.decode(bytes.subarray(offset, offset + count)).replace(/\0.*$/s, "").trim();
    if (type === 1 || type === 7) return bytes.slice(offset, offset + count);
    const list = [];
    for (let i = 0; i < count; i++) {
      const at = offset + i * typeSizes[type];
      if (type === 3) list.push(view.getUint16(at, little));
      else if (type === 4) list.push(view.getUint32(at, little));
      else if (type === 9) list.push(view.getInt32(at, little));
      else if (type === 5) list.push(view.getUint32(at, little) / view.getUint32(at + 4, little) || 0);
      else if (type === 10) list.push(view.getInt32(at, little) / view.getInt32(at + 4, little) || 0);
    }
    return count === 1 ? list[0] : list;
  }

  function readIfd(offset, section, names) {
    const count = view.getUint16(offset, little);
    for (let i = 0; i < count; i++) {
      const entry = offset + 2 + i * 12;
      const tag = view.getUint16(entry, little);
      const type = view.getUint16(entry + 2, little);
      const length = view.getUint32(entry + 4, little);
      if (!typeSizes[type]) continue;
      const at = length * typeSizes[type] <= 4 ? entry + 8 : view.getUint32(entry + 8, little);
      const name = names[tag] ?? `0x${tag.toString(16).padStart(4, "0")}`;
      const result = value(type, length, at);
      values[name] = result;
      if (!name.endsWith("Pointer")) fields.push({ section, name, value: result });
    }
    return view.getUint32(offset + 2 + count * 12, little);
  }

  const next = readIfd(view.getUint32(4, little), "IFD0", mainTags);
  if (values.ExifIFDPointer) readIfd(values.ExifIFDPointer, "Exif", mainTags);
  if (values.GPSInfoIFDPointer) readIfd(values.GPSInfoIFDPointer, "GPS", gpsTags);
  return { fields, values, thumbnail: next > 0 };
}

function parseJpeg(bytes) {
  const found = { tiff: null, xmp: false, iptc: false, comment: "" };
  let offset = 2;
  while (offset < bytes.length - 3) {
    if (bytes[offset] !== 0xff) break;
    const marker = bytes[offset + 1];
    if (marker === 0xff) {
      offset++;
      continue;
    }
    if (marker === 0xd8 || marker === 0x01 || (marker >= 0xd0 && marker <= 0xd7)) {
      offset += 2;
      continue;
    }
    if (marker === 0xda || marker === 0xd9) break;
    const length = (bytes[offset + 2] << 8) | bytes[offset + 3];
    const data = bytes.subarray(offset + 4, offset + 2 + length);
    const head = ascii.decode(data.subarray(0, 30));
    if (marker === 0xe1 && head.startsWith("Exif\0")) found.tiff = data.subarray(6);
    if (marker === 0xe1 && head.startsWith("http://ns.adobe.com/xap/")) found.xmp = true;
    if (marker === 0xed) found.iptc = true;
    if (marker === 0xfe) found.comment = utf8.decode(data);
    offset += 2 + length;
  }
  return found;
}

function* pngChunks(bytes) {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  let offset = 8;
  while (offset + 8 <= bytes.length) {
    const length = view.getUint32(offset);
    const type = ascii.decode(bytes.subarray(offset + 4, offset + 8));
    yield { type, start: offset, end: offset + 12 + length, data: bytes.subarray(offset + 8, offset + 8 + length) };
    offset += 12 + length;
  }
}

function parsePng(bytes) {
  const found = { tiff: null, xmp: false, text: [] };
  for (const chunk of pngChunks(bytes)) {
    if (chunk.type === "eXIf") found.tiff = chunk.data;
    if (chunk.type === "tEXt" || chunk.type === "iTXt" || chunk.type === "zTXt") {
      const split = chunk.data.indexOf(0);
      const keyword = ascii.decode(chunk.data.subarray(0, split));
      if (keyword === "XML:com.adobe.xmp") {
        found.xmp = true;
        continue;
      }
      let text = "(стиснутий текст)";
      if (chunk.type === "tEXt") text = ascii.decode(chunk.data.subarray(split + 1));
      if (chunk.type === "iTXt" && chunk.data[split + 1] === 0) {
        let at = split + 3;
        at = chunk.data.indexOf(0, at) + 1;
        at = chunk.data.indexOf(0, at) + 1;
        text = utf8.decode(chunk.data.subarray(at));
      }
      found.text.push({ section: "PNG", name: keyword, value: text });
    }
  }
  return found;
}

function* webpChunks(bytes) {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  let offset = 12;
  while (offset + 8 <= bytes.length) {
    const size = view.getUint32(offset + 4, true);
    yield { type: ascii.decode(bytes.subarray(offset, offset + 4)), start: offset, end: offset + 8 + size + (size % 2), data: bytes.subarray(offset + 8, offset + 8 + size) };
    offset += 8 + size + (size % 2);
  }
}

function parseWebp(bytes) {
  const found = { tiff: null, xmp: false };
  for (const chunk of webpChunks(bytes)) {
    if (chunk.type === "EXIF") found.tiff = ascii.decode(chunk.data.subarray(0, 6)) === "Exif\0\0" ? chunk.data.subarray(6) : chunk.data;
    if (chunk.type === "XMP ") found.xmp = true;
  }
  return found;
}

function detect(bytes) {
  if (bytes[0] === 0xff && bytes[1] === 0xd8) return "jpeg";
  if (ascii.decode(bytes.subarray(0, 8)) === "\x89PNG\r\n\x1a\n") return "png";
  if (ascii.decode(bytes.subarray(0, 4)) === "RIFF" && ascii.decode(bytes.subarray(8, 12)) === "WEBP") return "webp";
  return null;
}

function orientationSegment(orientation) {
  const segment = new Uint8Array(36);
  const view = new DataView(segment.buffer);
  segment.set([0xff, 0xe1, 0, 34, 0x45, 0x78, 0x69, 0x66, 0, 0, 0x4d, 0x4d, 0, 0x2a, 0, 0, 0, 8, 0, 1, 0x01, 0x12, 0, 3, 0, 0, 0, 1]);
  view.setUint16(28, orientation);
  return segment;
}

function stripJpeg(bytes, orientation) {
  const keep = [bytes.subarray(0, 2)];
  if (orientation > 1) keep.push(orientationSegment(orientation));
  let offset = 2;
  while (offset < bytes.length - 3) {
    const marker = bytes[offset + 1];
    if (marker === 0xda) break;
    const length = (bytes[offset + 2] << 8) | bytes[offset + 3];
    const isApp = marker >= 0xe0 && marker <= 0xef;
    const kept = marker === 0xe0 || marker === 0xe2 || marker === 0xee;
    if ((!isApp || kept) && marker !== 0xfe) keep.push(bytes.subarray(offset, offset + 2 + length));
    offset += 2 + length;
  }
  keep.push(bytes.subarray(offset));
  return new Blob(keep, { type: "image/jpeg" });
}

function stripPng(bytes) {
  const drop = new Set(["eXIf", "tEXt", "zTXt", "iTXt", "tIME"]);
  const keep = [bytes.subarray(0, 8)];
  for (const chunk of pngChunks(bytes)) if (!drop.has(chunk.type)) keep.push(bytes.subarray(chunk.start, chunk.end));
  return new Blob(keep, { type: "image/png" });
}

function stripWebp(bytes) {
  const keep = [];
  for (const chunk of webpChunks(bytes)) {
    if (chunk.type === "EXIF" || chunk.type === "XMP ") continue;
    const copy = bytes.slice(chunk.start, chunk.end);
    if (chunk.type === "VP8X") copy[8] &= ~0x0c;
    keep.push(copy);
  }
  const size = keep.reduce((sum, part) => sum + part.length, 4);
  const header = new Uint8Array(12);
  header.set(bytes.subarray(0, 12));
  new DataView(header.buffer).setUint32(4, size, true);
  return new Blob([header, ...keep], { type: "image/webp" });
}

function show(value) {
  if (value instanceof Uint8Array) {
    const text = ascii.decode(value).replace(/\0+$/, "");
    return /^[\x20-\x7e]+$/.test(text) ? text : `${fmtNumber(value.length)} байт`;
  }
  if (Array.isArray(value)) return value.map(show).join(", ");
  if (typeof value === "number") return fmtNumber(value, 6);
  return value;
}

function exifDate(text) {
  const match = /^(\d{4}):(\d{2}):(\d{2}) (\d{2}):(\d{2})/.exec(text ?? "");
  if (!match) return text;
  const date = new Date(match[1], match[2] - 1, match[3], match[4], match[5]);
  return date.toLocaleString("uk-UA", { dateStyle: "long", timeStyle: "short" });
}

function coordinate(parts, ref) {
  if (!Array.isArray(parts) || parts.length !== 3) return null;
  const [degrees, minutes, seconds] = parts;
  const value = degrees + minutes / 60 + seconds / 3600;
  return ref === "S" || ref === "W" ? -value : value;
}

function summary(values, extra) {
  const rows = [];
  const add = (label, text) => text && rows.push([label, escapeHtml(text)]);
  add("Камера", [values.Make, values.Model].filter(Boolean).join(" "));
  add("Об'єктив", [values.LensMake, values.LensModel].filter(Boolean).join(" "));
  add("Знято", exifDate(values.DateTimeOriginal ?? values.DateTime));
  if (values.ExposureTime) {
    const seconds = values.ExposureTime;
    add("Витримка", seconds >= 1 ? `${fmtNumber(seconds, 1)} с` : `1/${fmtNumber(Math.round(1 / seconds), 0)} с`);
  }
  if (values.FNumber) add("Діафрагма", `f/${fmtNumber(values.FNumber, 1)}`);
  if (values.ISOSpeedRatings) add("ISO", String(Array.isArray(values.ISOSpeedRatings) ? values.ISOSpeedRatings[0] : values.ISOSpeedRatings));
  if (values.FocalLength) {
    const equivalent = values.FocalLengthIn35mmFilm ? ` (${values.FocalLengthIn35mmFilm} мм в еквіваленті)` : "";
    add("Фокусна відстань", `${fmtNumber(values.FocalLength, 1)} мм${equivalent}`);
  }
  if (values.Flash !== undefined) add("Спалах", values.Flash & 1 ? "спрацював" : "не спрацював");
  if (values.Orientation) add("Орієнтація", orientations[values.Orientation] ?? String(values.Orientation));
  if (values.PixelXDimension) add("Розмір", `${values.PixelXDimension}×${values.PixelYDimension}`);
  add("Програма", values.Software);
  add("Комп'ютер", values.HostComputer);
  add("Автор", values.Artist);
  add("Авторські права", values.Copyright);
  add("Власник камери", values.CameraOwnerName);
  add("Серійний номер камери", values.BodySerialNumber);
  add("Опис", values.ImageDescription);

  const latitude = coordinate(values.GPSLatitude, values.GPSLatitudeRef);
  const longitude = coordinate(values.GPSLongitude, values.GPSLongitudeRef);
  if (latitude !== null && longitude !== null) {
    const lat = latitude.toFixed(6);
    const lon = longitude.toFixed(6);
    rows.push(["Координати", `${lat}, ${lon} · <a href="https://www.openstreetmap.org/?mlat=${lat}&amp;mlon=${lon}#map=17/${lat}/${lon}" target="_blank" rel="noopener noreferrer">Відкрити на карті</a>`]);
  }
  if (values.GPSAltitude) rows.push(["Висота", `${fmtNumber(values.GPSAltitude * (values.GPSAltitudeRef?.[0] === 1 ? -1 : 1), 0)} м`]);
  if (extra.thumbnail) rows.push(["Мініатюра", "є, може показувати фото до обрізки"]);
  if (extra.xmp) rows.push(["XMP", "є"]);
  if (extra.iptc) rows.push(["IPTC", "є"]);
  if (extra.comment) add("Коментар", extra.comment);
  return { rows, hasGps: latitude !== null };
}

export default function (root) {
  const $ = render(root, `
    <file-drop accept="image/*"></file-drop>
    <div id="result" hidden>
      <p class="big" id="headline"></p>
      <p id="warning" hidden><strong>У фото записані координати місця зйомки.</strong></p>
      <dl class="kv" id="summary"></dl>
      <details id="all-fields">
        <summary id="all-title"></summary>
        <div class="table-scroll"><table class="data"><thead><tr><th>Розділ</th><th>Поле</th><th>Значення</th></tr></thead><tbody id="all"></tbody></table></div>
      </details>
      <div class="actions">
        <button type="button" class="primary" id="strip">Завантажити без метаданих</button>
      </div>
      <p class="hint" id="strip-hint"></p>
    </div>
    <p id="status" class="status" role="status"></p>
  `);

  const status = $("#status");
  let file;
  let bytes;
  let format;
  let orientation = 1;

  $("file-drop").addEventListener("files", async (event) => {
    [file] = event.detail;
    bytes = new Uint8Array(await file.arrayBuffer());
    format = detect(bytes);
    say(status, "");

    let found = { tiff: null };
    let parsed = { fields: [], values: {}, thumbnail: false };
    try {
      if (format === "jpeg") found = parseJpeg(bytes);
      if (format === "png") found = parsePng(bytes);
      if (format === "webp") found = parseWebp(bytes);
      if (found.tiff) parsed = readTiff(found.tiff);
    } catch {
      say(status, "Частина метаданих пошкоджена, показую те, що вдалося прочитати.", "error");
    }

    orientation = format === "jpeg" ? (parsed.values.Orientation ?? 1) : 1;
    const { rows, hasGps } = summary(parsed.values, { ...found, thumbnail: parsed.thumbnail });
    const fields = [...parsed.fields, ...(found.text ?? [])];

    $("#result").hidden = false;
    $("#warning").hidden = !hasGps;
    $("#headline").textContent = fields.length ? `${fields.length} ${plural(fields.length, "поле", "поля", "полів")} метаданих${hasGps ? ",є геолокація" : ""}` : "метаданих нема";
    $("#summary").innerHTML = rows.map(([label, value]) => `<dt>${label}</dt><dd>${value}</dd>`).join("");
    $("#all-fields").hidden = !fields.length;
    $("#all-title").textContent = `Усі поля (${fields.length})`;
    $("#all").innerHTML = fields.map(({ section, name, value }) => `<tr><td>${section}</td><td>${escapeHtml(name)}</td><td class="mono">${escapeHtml(show(value))}</td></tr>`).join("");
    if (!rows.length && !fields.length) say(status, format ? "Метаданих у файлі нема." : "Цей формат я не розбираю, але можу зберегти копію без метаданих у PNG.");
    $("#strip-hint").textContent = format
      ? "Картинка не перекодовується, якість лишається та сама."
      : "Картинка збережеться як PNG, метадані при цьому не переносяться.";
  });

  $("#strip").addEventListener("click", async () => {
    const name = `${baseName(file.name)}-clean`;
    if (format === "jpeg") return download(stripJpeg(bytes, orientation), `${name}.jpg`);
    if (format === "png") return download(stripPng(bytes), `${name}.png`);
    if (format === "webp") return download(stripWebp(bytes), `${name}.webp`);
    try {
      const image = await loadImage(file);
      const canvas = document.createElement("canvas");
      canvas.width = image.naturalWidth;
      canvas.height = image.naturalHeight;
      canvas.getContext("2d").drawImage(image, 0, 0);
      download(await canvasBlob(canvas), `${name}.png`);
    } catch (error) {
      say(status, error.message, "error");
    }
  });
}
