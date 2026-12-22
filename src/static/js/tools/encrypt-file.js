import { render, say, download, fmtBytes, escapeHtml } from "/js/ui.js";
import { createResult } from "/js/lib/result.js";
import { encrypt, decrypt, isEncrypted } from "/js/lib/encryption.js";

function pack(name, data) {
  const nameBytes = new TextEncoder().encode(name);
  const out = new Uint8Array(2 + nameBytes.length + data.length);
  new DataView(out.buffer).setUint16(0, nameBytes.length);
  out.set(nameBytes, 2);
  out.set(data, 2 + nameBytes.length);
  return out;
}

function unpack(bytes) {
  const length = new DataView(bytes.buffer, bytes.byteOffset).getUint16(0);
  return { name: new TextDecoder().decode(bytes.subarray(2, 2 + length)), data: bytes.subarray(2 + length) };
}

export default function (root) {
  const $ = render(root, `
    <file-drop></file-drop>
    <p id="file" hidden></p>
    <form id="form" hidden>
      <div class="field">
        <label for="password">Пароль</label>
        <input id="password" type="password" autocomplete="new-password" required>
        <label class="check"><input type="checkbox" id="show"> Показати пароль</label>
      </div>
      <div class="field" id="repeat-field">
        <label for="repeat">Пароль ще раз</label>
        <input id="repeat" type="password" autocomplete="new-password">
      </div>
      <div class="actions">
        <button class="primary" id="submit">Зашифрувати</button>
      </div>
    </form>
    <p id="status" class="status" role="status"></p>
    <p class="note">Зашифрований файл матиме розширення .rnk і відкриється тільки тут, з тим самим паролем. Назва файлу теж шифрується.</p>
  `);

  const status = $("#status");
  const result = document.createElement("div");
  status.after(result);
  const card = createResult(result);
  let file = null;
  let bytes = null;
  let encrypted = false;

  $("file-drop").addEventListener("files", async (event) => {
    [file] = event.detail;
    bytes = new Uint8Array(await file.arrayBuffer());
    encrypted = isEncrypted(bytes);
    $("#file").hidden = false;
    $("#file").innerHTML = `<strong>${escapeHtml(file.name)}</strong>, ${fmtBytes(file.size)}${encrypted ? ", зашифрований" : ""}`;
    $("#form").hidden = false;
    $("#repeat-field").hidden = encrypted;
    $("#repeat").required = !encrypted;
    $("#submit").textContent = encrypted ? "Розшифрувати" : "Зашифрувати";
    say(status, "");
    $("#password").focus();
  });

  $("#show").addEventListener("change", () => {
    const type = $("#show").checked ? "text" : "password";
    $("#password").type = type;
    $("#repeat").type = type;
  });

  $("#form").addEventListener("submit", async (event) => {
    event.preventDefault();
    const password = $("#password").value;
    if (!encrypted && password !== $("#repeat").value) {
      say(status, "Паролі не збігаються.", "error");
      return;
    }
    card.hide();
    try {
      if (encrypted) {
        say(status, "розшифровую…");
        const { name, data } = unpack(await decrypt(bytes, password));
        const blob = new Blob([data]);
        say(status, "");
        card.show({ blob, name, title: `розшифровано: ${name}`, rows: [["зашифрований файл", `${file.name},${fmtBytes(file.size)}`], ["всередині був", `${name},${fmtBytes(blob.size)}`], ["пароль", "підійшов"]] });
        download(blob, name);
      } else {
        say(status, "шифрую…");
        const blob = new Blob([await encrypt(pack(file.name, bytes), password)]);
        say(status, "");
        card.show({ blob, name: `${file.name}.rnk`, title: `зашифровано: ${file.name}.rnk`, rows: [["оригінал", `${file.name},${fmtBytes(file.size)}`], ["шифр", "AES-256-GCM,ключ з пароля через PBKDF2"], ["зашифрований", fmtBytes(blob.size)], ["відкрити", "закинь .rnk сюди ж і введи той самий пароль"]] });
        download(blob, `${file.name}.rnk`);
      }
    } catch (error) {
      say(status, error.message, "error");
    }
  });
}
