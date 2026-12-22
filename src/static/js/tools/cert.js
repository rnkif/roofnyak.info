import { render, say, escapeHtml } from "/js/ui.js";
import { sha, toHex } from "/js/lib/hash.js";
import { base64ToBytes } from "/js/lib/base64.js";
import { plural, daysFrom } from "/js/lib/plural.js";

const nameFields = {
  "2.5.4.3": "CN",
  "2.5.4.6": "C",
  "2.5.4.7": "L",
  "2.5.4.8": "ST",
  "2.5.4.10": "O",
  "2.5.4.11": "OU",
  "2.5.4.5": "serialNumber",
  "1.2.840.113549.1.9.1": "E",
};

const signatures = {
  "1.2.840.113549.1.1.5": "SHA-1 з RSA",
  "1.2.840.113549.1.1.10": "RSA-PSS",
  "1.2.840.113549.1.1.11": "SHA-256 з RSA",
  "1.2.840.113549.1.1.12": "SHA-384 з RSA",
  "1.2.840.113549.1.1.13": "SHA-512 з RSA",
  "1.2.840.10045.4.3.2": "ECDSA з SHA-256",
  "1.2.840.10045.4.3.3": "ECDSA з SHA-384",
  "1.2.840.10045.4.3.4": "ECDSA з SHA-512",
  "1.3.101.112": "Ed25519",
  "1.3.101.113": "Ed448",
};

const curves = {
  "1.2.840.10045.3.1.7": "P-256",
  "1.3.132.0.34": "P-384",
  "1.3.132.0.35": "P-521",
};

const purposes = {
  "1.3.6.1.5.5.7.3.1": "TLS-сервер",
  "1.3.6.1.5.5.7.3.2": "TLS-клієнт",
  "1.3.6.1.5.5.7.3.3": "підпис коду",
  "1.3.6.1.5.5.7.3.4": "пошта",
  "1.3.6.1.5.5.7.3.8": "мітки часу",
  "1.3.6.1.5.5.7.3.9": "OCSP",
};

const dateFormat = new Intl.DateTimeFormat("uk-UA", { dateStyle: "long", timeStyle: "short" });

function tlv(bytes, offset = 0) {
  if (offset + 2 > bytes.length) throw new Error("Сертифікат обрізаний або пошкоджений.");
  const tag = bytes[offset];
  let length = bytes[offset + 1];
  let header = 2;
  if (length & 0x80) {
    const count = length & 0x7f;
    length = 0;
    for (let i = 0; i < count; i++) length = length * 256 + bytes[offset + 2 + i];
    header += count;
  }
  const start = offset + header;
  if (start + length > bytes.length) throw new Error("Сертифікат обрізаний або пошкоджений.");
  return { tag, value: bytes.subarray(start, start + length), end: start + length, raw: bytes.subarray(offset, start + length) };
}

function children(node) {
  const list = [];
  for (let offset = 0; offset < node.value.length; ) {
    const child = tlv(node.value, offset);
    list.push(child);
    offset = child.end;
  }
  return list;
}

function oid(bytes) {
  const parts = [Math.floor(bytes[0] / 40), bytes[0] % 40];
  let value = 0;
  for (const byte of bytes.subarray(1)) {
    value = value * 128 + (byte & 0x7f);
    if (!(byte & 0x80)) {
      parts.push(value);
      value = 0;
    }
  }
  return parts.join(".");
}

function text(node) {
  if (node.tag === 0x1e) {
    let out = "";
    for (let i = 0; i + 1 < node.value.length; i += 2) out += String.fromCharCode((node.value[i] << 8) | node.value[i + 1]);
    return out;
  }
  return new TextDecoder(node.tag === 0x0c ? "utf-8" : "latin1").decode(node.value);
}

function name(node) {
  return children(node)
    .flatMap((set) => children(set))
    .map((pair) => {
      const [type, value] = children(pair);
      const id = oid(type.value);
      return `${nameFields[id] ?? id}=${text(value)}`;
    })
    .join(", ");
}

function time(node) {
  const value = text(node);
  const digits = node.tag === 0x17 ? value.slice(0, 12) : value.slice(0, 14);
  const year = node.tag === 0x17 ? Number(digits.slice(0, 2)) + (Number(digits.slice(0, 2)) >= 50 ? 1900 : 2000) : Number(digits.slice(0, 4));
  const rest = digits.slice(node.tag === 0x17 ? 2 : 4).match(/../g).map(Number);
  return new Date(Date.UTC(year, rest[0] - 1, rest[1], rest[2], rest[3], rest[4] ?? 0));
}

function hexColons(bytes) {
  return toHex(bytes).toUpperCase().match(/../g).join(":");
}

function publicKey(node) {
  const [algorithm, key] = children(node);
  const [type, parameters] = children(algorithm);
  const id = oid(type.value);
  if (id === "1.2.840.113549.1.1.1") {
    const [modulus] = children(tlv(key.value.subarray(1)));
    const bytes = modulus.value[0] === 0 ? modulus.value.subarray(1) : modulus.value;
    return `RSA, ${(bytes.length - 1) * 8 + bytes[0].toString(2).length} біт`;
  }
  if (id === "1.2.840.10045.2.1") return `EC ${curves[oid(parameters.value)] ?? oid(parameters.value)}`;
  return signatures[id] ?? id;
}

function extensions(tbs) {
  const holder = tbs.find((node) => node.tag === 0xa3);
  const found = {};
  if (!holder) return found;
  for (const extension of children(children(holder)[0])) {
    const parts = children(extension);
    found[oid(parts[0].value)] = tlv(parts[parts.length - 1].value);
  }
  return found;
}

function altNames(node) {
  return children(node).map((entry) => {
    if (entry.tag === 0x87) {
      return entry.value.length === 4
        ? [...entry.value].join(".")
        : toHex(entry.value).match(/.{4}/g).join(":").replace(/(^|:)0{1,3}/g, "$1");
    }
    return new TextDecoder().decode(entry.value);
  });
}

async function describe(der) {
  const [tbsNode, algorithm] = children(tlv(der));
  const tbs = children(tbsNode);
  const fields = tbs[0].tag === 0xa0 ? tbs.slice(1) : tbs;
  const [serial, , issuer, validity, subject, keyInfo] = fields;
  const [notBefore, notAfter] = children(validity).map(time);
  const found = extensions(tbs);
  const rows = [];

  const subjectName = name(subject);
  const issuerName = name(issuer);
  rows.push(["Кому виданий", escapeHtml(subjectName || "-")]);
  rows.push(["Ким виданий", subjectName === issuerName ? `${escapeHtml(issuerName)} (самопідписаний)` : escapeHtml(issuerName)]);
  rows.push(["Діє з", dateFormat.format(notBefore)]);

  const left = daysFrom(notAfter);
  let status = `ще ${left} ${plural(left, "день", "дні", "днів")}`;
  if (notAfter < new Date()) status = `<span class="error">закінчився ${-left} ${plural(-left, "день", "дні", "днів")} тому</span>`;
  else if (notBefore > new Date()) status = `<span class="error">ще не почав діяти</span>`;
  rows.push(["Діє до", `${dateFormat.format(notAfter)} (${status})`]);

  if (found["2.5.29.17"]) rows.push(["Домени й адреси", altNames(found["2.5.29.17"]).map(escapeHtml).join("<br>")]);
  if (found["2.5.29.37"]) rows.push(["Призначення", children(found["2.5.29.37"]).map((node) => purposes[oid(node.value)] ?? oid(node.value)).join(", ")]);
  const constraints = found["2.5.29.19"] && children(found["2.5.29.19"]);
  if (constraints?.[0]?.tag === 0x01 && constraints[0].value[0]) rows.push(["Центр сертифікації", "так, цим сертифікатом підписують інші"]);
  rows.push(["Серійний номер", `<span class="mono">${hexColons(serial.value)}</span>`]);
  rows.push(["Підпис", signatures[oid(children(algorithm)[0].value)] ?? oid(children(algorithm)[0].value)]);
  rows.push(["Ключ", publicKey(keyInfo)]);
  rows.push(["SHA-256", `<span class="mono">${hexColons(await sha("SHA-256", der))}</span>`]);
  rows.push(["SHA-1", `<span class="mono">${hexColons(await sha("SHA-1", der))}</span>`]);
  rows.headline = `${subjectName || "без імені"} · ${notAfter < new Date() ? `прострочений ${-left} ${plural(-left, "день", "дні", "днів")} тому` : `дійсний ще ${left} ${plural(left, "день", "дні", "днів")}`}`;
  return rows;
}

function certificates(input) {
  if (typeof input !== "string") return [input];
  const blocks = [...input.matchAll(/-----BEGIN CERTIFICATE-----([\s\S]*?)-----END CERTIFICATE-----/g)];
  if (blocks.length) return blocks.map((block) => base64ToBytes(block[1]));
  return [base64ToBytes(input)];
}

export default function (root) {
  const $ = render(root, `
    <file-drop accept=".pem,.crt,.cer,.der,.cert"></file-drop>
    <div class="field">
      <label for="pem">Сертифікат у PEM</label>
      <textarea id="pem" rows="8" class="mono" spellcheck="false" placeholder="-----BEGIN CERTIFICATE-----"></textarea>
      <p class="hint">Можна вставити цілий ланцюжок, наприклад fullchain.pem.</p>
    </div>
    <p id="status" class="status" role="status"></p>
    <div id="result"></div>
  `);

  const status = $("#status");

  async function show(input) {
    $("#result").innerHTML = "";
    say(status, "");
    if (typeof input === "string" && !input.trim()) return;
    try {
      const list = certificates(input);
      const described = await Promise.all(list.map(describe));
      $("#result").innerHTML = described
        .map((rows, i) => `
          ${list.length > 1 ? `<h2>Сертифікат ${i + 1} з ${list.length}</h2>` : ""}
          <p class="big">${escapeHtml(rows.headline)}</p>
          <dl class="kv">${rows.map(([dt, dd]) => `<dt>${dt}</dt><dd>${dd}</dd>`).join("")}</dl>`)
        .join("");
    } catch (error) {
      say(status, error.message.startsWith("Сертифікат") || error.message.startsWith("Це не") ? error.message : "Не вдалося розібрати сертифікат. Перевір, чи це X.509 у PEM або DER.", "error");
    }
  }

  $("#pem").addEventListener("input", () => show($("#pem").value));
  $("file-drop").addEventListener("files", async (event) => {
    const bytes = new Uint8Array(await event.detail[0].arrayBuffer());
    const asText = new TextDecoder().decode(bytes);
    if (asText.includes("-----BEGIN")) {
      $("#pem").value = asText;
      show(asText);
    } else {
      $("#pem").value = "";
      show(bytes);
    }
  });
}
