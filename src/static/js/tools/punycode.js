import { render, say } from "/js/ui.js";

const base = 36;
const tMin = 1;
const tMax = 26;

function adapt(delta, points, first) {
  delta = first ? Math.floor(delta / 700) : delta >> 1;
  delta += Math.floor(delta / points);
  let k = 0;
  while (delta > ((base - tMin) * tMax) >> 1) {
    delta = Math.floor(delta / (base - tMin));
    k += base;
  }
  return k + Math.floor(((base - tMin + 1) * delta) / (delta + 38));
}

function threshold(k, bias) {
  if (k <= bias) return tMin;
  if (k >= bias + tMax) return tMax;
  return k - bias;
}

const digit = (d) => String.fromCharCode(d < 26 ? 97 + d : 22 + d);

function digitValue(code) {
  if (code >= 48 && code <= 57) return code - 22;
  if (code >= 65 && code <= 90) return code - 65;
  if (code >= 97 && code <= 122) return code - 97;
  return base;
}

function encodeLabel(label) {
  const codes = Array.from(label, (char) => char.codePointAt(0));
  let output = codes.filter((code) => code < 128).map((code) => String.fromCharCode(code)).join("");
  const basic = output.length;
  if (basic) output += "-";
  let n = 128;
  let delta = 0;
  let bias = 72;
  let handled = basic;
  while (handled < codes.length) {
    const next = Math.min(...codes.filter((code) => code >= n));
    delta += (next - n) * (handled + 1);
    n = next;
    for (const code of codes) {
      if (code < n) delta++;
      if (code !== n) continue;
      let q = delta;
      for (let k = base; ; k += base) {
        const t = threshold(k, bias);
        if (q < t) break;
        output += digit(t + ((q - t) % (base - t)));
        q = Math.floor((q - t) / (base - t));
      }
      output += digit(q);
      bias = adapt(delta, handled + 1, handled === basic);
      delta = 0;
      handled++;
    }
    delta++;
    n++;
  }
  return output;
}

function decodeLabel(label) {
  const delimiter = label.lastIndexOf("-");
  const output = delimiter > 0 ? Array.from(label.slice(0, delimiter), (char) => char.charCodeAt(0)) : [];
  let n = 128;
  let bias = 72;
  let i = 0;
  for (let index = delimiter > 0 ? delimiter + 1 : 0; index < label.length; ) {
    const old = i;
    for (let weight = 1, k = base; ; k += base) {
      if (index >= label.length) throw new Error(`Частина «xn--${label}» обірвана.`);
      const value = digitValue(label.charCodeAt(index++));
      if (value >= base) throw new Error(`У частині «xn--${label}» є недопустимий символ.`);
      i += value * weight;
      const t = threshold(k, bias);
      if (value < t) break;
      weight *= base - t;
    }
    bias = adapt(i - old, output.length + 1, old === 0);
    n += Math.floor(i / (output.length + 1));
    i %= output.length + 1;
    output.splice(i++, 0, n);
  }
  return String.fromCodePoint(...output);
}

function splitAddress(text) {
  const value = text.trim();
  const at = value.lastIndexOf("@");
  return at === -1 ? ["", value] : [value.slice(0, at + 1), value.slice(at + 1)];
}

function toAscii(text) {
  const [local, domain] = splitAddress(text);
  const labels = domain.normalize("NFC").toLocaleLowerCase("uk").split(/[.。．｡]/);
  return local + labels.map((label) => (/^[\x00-\x7f]*$/.test(label) ? label : `xn--${encodeLabel(label)}`)).join(".");
}

function toUnicode(text) {
  const [local, domain] = splitAddress(text);
  return local + domain.split(".").map((label) => (/^xn--/i.test(label) ? decodeLabel(label.slice(4).toLowerCase()) : label)).join(".");
}

export default function (root) {
  const $ = render(root, `
    <div class="cols">
      <div class="field">
        <label for="unicode">Домен</label>
        <input id="unicode" type="text" spellcheck="false" placeholder="приклад.укр">
      </div>
      <div class="field">
        <label for="ascii">Punycode</label>
        <input id="ascii" type="text" class="mono" spellcheck="false" placeholder="xn--80aikifvh.xn--j1amh">
      </div>
    </div>
    <p id="status" class="status" role="status"></p>
    <div class="actions">
      <button type="button" class="primary" data-copy="ascii">Скопіювати Punycode</button>
      <button type="button" data-copy="unicode">Скопіювати домен</button>
    </div>
    <p class="hint">Можна вставити й пошту: зміниться тільки частина після @.</p>
  `);

  const status = $("#status");

  $("#unicode").addEventListener("input", () => {
    say(status, "");
    $("#ascii").value = toAscii($("#unicode").value);
  });

  $("#ascii").addEventListener("input", () => {
    say(status, "");
    try {
      $("#unicode").value = toUnicode($("#ascii").value);
    } catch (error) {
      say(status, error.message, "error");
    }
  });

  $("#unicode").focus();
}
