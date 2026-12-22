import { render, say, download, facts, fmtBytes, fmtNumber } from "/js/ui.js";
import { loadImage, toCanvas, canvasBlob, baseName } from "/js/lib/image.js";
import { encrypt, decrypt, isEncrypted } from "/js/lib/encryption.js";

const magic = [0x52, 0x4e, 0x4b, 0x53];

function writeBits(pixels, bytes) {
  let bit = 0;
  for (let i = 0; i < pixels.length && bit < bytes.length * 8; i++) {
    if (i % 4 === 3) continue;
    pixels[i] = (pixels[i] & 0xfe) | ((bytes[bit >> 3] >> (7 - (bit & 7))) & 1);
    bit++;
  }
}

function readBytes(pixels, count, skipBits = 0) {
  const out = new Uint8Array(count);
  let bit = 0;
  for (let i = 0; i < pixels.length && bit < (skipBits + count * 8); i++) {
    if (i % 4 === 3) continue;
    if (bit >= skipBits) {
      const index = bit - skipBits;
      out[index >> 3] |= (pixels[i] & 1) << (7 - (index & 7));
    }
    bit++;
  }
  return out;
}

export default function (root) {
  const $ = render(root, `
    <fieldset>
      <legend>шо робити</legend>
      <div class="options">
        <label class="check"><input type="radio" name="mode" value="hide" checked> сховати текст</label>
        <label class="check"><input type="radio" name="mode" value="reveal"> дістати текст</label>
      </div>
    </fieldset>
    <file-drop accept="image/*" paste></file-drop>
    <div class="field" id="message-field"><label for="message">повідомлення</label><textarea id="message" rows="5"></textarea></div>
    <div class="field"><label for="password">пароль,якшо треба</label><input id="password" type="password" autocomplete="new-password"></div>
    <p class="big" id="capacity"></p>
    <div class="actions"><button type="button" class="primary" id="run" disabled>сховати</button></div>
    <p id="status" class="status" role="status"></p>
    <dl class="kv" id="facts"></dl>
    <div class="field" id="revealed-field" hidden><label for="revealed">знайдений текст</label><textarea id="revealed" rows="5" readonly></textarea></div>
    <p class="note">сховане переживе тільки PNG як є: якшо телеграм чі інший месенджер стисне картинку,текст пропаде</p>
  `);

  let file;
  let canvas;

  const mode = () => root.querySelector("input[name=mode]:checked").value;

  function update() {
    const hide = mode() === "hide";
    $("#message-field").hidden = !hide;
    $("#run").textContent = hide ? "сховати" : "дістати";
    $("#capacity").textContent = canvas && hide ? `влізе приблизно ${Math.floor((canvas.width * canvas.height * 3) / 8) - 48} байт тексту` : "";
    if (canvas && hide) {
      const room = Math.floor((canvas.width * canvas.height * 3) / 8) - 48;
      const used = new TextEncoder().encode($("#message").value).length + ($("#password").value ? 48 : 0);
      facts($("#facts"), [
        ["картинка", `${canvas.width} × ${canvas.height}`],
        ["текст займе", `${fmtBytes(used)},${Math.min(100, Math.round((used / room) * 100))}% місця${used > room ? ",не влізе" : ""}`],
        ["шифрування", $("#password").value ? "AES-GCM,пароль через PBKDF2" : "нема,прочитає будь-хто з цим сайтом"],
      ]);
    } else {
      facts($("#facts"), []);
    }
  }

  $("file-drop").addEventListener("files", async (event) => {
    [file] = event.detail;
    try {
      canvas = toCanvas(await loadImage(file));
      $("#run").disabled = false;
      say($("#status"), file.name);
    } catch (error) {
      say($("#status"), error.message, "error");
    }
    update();
  });

  root.addEventListener("change", update);
  root.addEventListener("input", (event) => {
    if (event.target.matches("#message, #password")) update();
  });

  $("#run").addEventListener("click", async () => {
    const context = canvas.getContext("2d", { willReadFrequently: true });
    const pixels = context.getImageData(0, 0, canvas.width, canvas.height);
    const password = $("#password").value;
    if (mode() === "hide") {
      let payload = new TextEncoder().encode($("#message").value);
      if (password) payload = await encrypt(payload, password);
      const length = payload.length;
      const bytes = new Uint8Array([...magic, length >>> 24, (length >>> 16) & 255, (length >>> 8) & 255, length & 255, ...payload]);
      if (bytes.length * 8 > canvas.width * canvas.height * 3) {
        say($("#status"), "текст не влазить в цю картинку,візьми більшу", "error");
        return;
      }
      writeBits(pixels.data, bytes);
      const out = document.createElement("canvas");
      out.width = canvas.width;
      out.height = canvas.height;
      out.getContext("2d").putImageData(pixels, 0, 0);
      const blob = await canvasBlob(out);
      download(blob, `${baseName(file.name)}-secret.png`);
      say($("#status"), "готово,текст сховано в PNG", "ok");
      facts($("#facts"), [
        ["сховано", `${fmtBytes(payload.length)}${password ? ",зашифровано" : ""}`],
        ["змінено", `${fmtNumber(Math.ceil((bytes.length * 8) / 3), 0)} пікселів з ${fmtNumber(canvas.width * canvas.height, 0)},на око не видно`],
        ["файл", `PNG,${fmtBytes(blob.size)}`],
      ]);
      return;
    }
    const header = readBytes(pixels.data, 8);
    if (!magic.every((byte, i) => header[i] === byte)) {
      say($("#status"), "в цій картинці нічого не сховано (чі її вже стиснули)", "error");
      return;
    }
    const length = (header[4] << 24) | (header[5] << 16) | (header[6] << 8) | header[7];
    let payload = readBytes(pixels.data, length, 64);
    try {
      if (isEncrypted(payload)) {
        if (!password) {
          say($("#status"), "текст під паролем,введи пароль", "error");
          return;
        }
        payload = await decrypt(payload, password);
      }
    } catch {
      say($("#status"), "пароль не той", "error");
      return;
    }
    $("#revealed").value = new TextDecoder().decode(payload);
    $("#revealed-field").hidden = false;
    say($("#status"), "знайшов.", "ok");
    facts($("#facts"), [
      ["знайдено", `${$("#revealed").value.length} символів`],
      ["було зашифровано", password && isEncrypted(readBytes(pixels.data, length, 64)) ? "так,пароль підійшов" : "ні"],
    ]);
  });

  update();
}
