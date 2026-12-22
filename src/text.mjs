import { readFile, writeFile, mkdir } from "node:fs/promises";
import { existsSync } from "node:fs";
import { dirname } from "node:path";

const cyrillic = /[\u0400-\u04ff]/;
const letter = /\p{L}/u;
const regexBefore = new Set([..."(,=:[!&|?{};+-*%<>~^"]);
const regexKeywords = new Set(["return", "typeof", "case", "do", "else", "in", "of", "void", "yield", "await"]);

function scanStrings(source) {
  const tokens = [];
  const templates = [];
  let i = 0;
  let previous = "";
  let word = "";

  function readQuoted(quote) {
    const start = i + 1;
    i++;
    while (source[i] !== quote) i += source[i] === "\\" ? 2 : 1;
    tokens.push({ kind: quote, start, end: i });
    i++;
  }

  function readTemplate() {
    i++;
    let start = i;
    const template = { start: i, parts: [], exprs: [] };
    while (source[i] !== "`") {
      if (source[i] === "\\") {
        i += 2;
      } else if (source[i] === "$" && source[i + 1] === "{") {
        template.parts.push({ start, end: i });
        i += 2;
        const from = i;
        readCode("}");
        template.exprs.push([from, i - 1]);
        start = i;
      } else {
        i++;
      }
    }
    template.parts.push({ start, end: i });
    template.end = i;
    template.html = template.parts.some((part) => /<[a-z!/?]/i.test(source.slice(part.start, part.end)));
    templates.push(template);
    for (const part of template.parts) tokens.push({ kind: "`", start: part.start, end: part.end, html: template.html, template });
    i++;
  }

  function readRegex() {
    i++;
    let inClass = false;
    while (inClass || source[i] !== "/") {
      if (source[i] === "\\") i++;
      else if (source[i] === "[") inClass = true;
      else if (source[i] === "]") inClass = false;
      i++;
    }
    i++;
    while (/[a-z]/i.test(source[i] ?? "")) i++;
  }

  function readCode(until) {
    let depth = 0;
    while (i < source.length) {
      const char = source[i];
      if (until && char === "}" && depth === 0) {
        i++;
        return;
      }
      if (char === "{") depth++;
      if (char === "}") depth--;
      if (char === '"' || char === "'") {
        readQuoted(char);
        previous = "a";
        word = "";
      } else if (char === "`") {
        readTemplate();
        previous = "a";
        word = "";
      } else if (char === "/" && source[i + 1] === "/") {
        while (i < source.length && source[i] !== "\n") i++;
      } else if (char === "/" && source[i + 1] === "*") {
        i = source.indexOf("*/", i) + 2;
      } else if (char === "/" && (previous === "" || regexBefore.has(previous) || regexKeywords.has(word))) {
        readRegex();
        previous = "a";
        word = "";
      } else {
        if (!/\s/.test(char)) {
          previous = char;
          word = /[\w$]/.test(char) ? word + char : "";
        }
        i++;
      }
    }
  }

  readCode();
  tokens.templates = templates.sort((a, b) => a.start - b.start);
  return tokens;
}

function segments(source, token) {
  const text = source.slice(token.start, token.end);
  const found = [];
  const push = (from, to, inTag, attribute, tag = "", known = false) => {
    const raw = text.slice(from, to);
    if (!inTag && !known && token.kind === "`" && /^\s*"|=["']/.test(raw)) {
      for (const match of raw.matchAll(/([\w-]*)=(["'])([^"']*)/g)) {
        const at = from + match.index + match[1].length + 2;
        push(at, at + match[3].length, true, match[1], raw.slice(0, match.index));
      }
      return;
    }
    const lead = raw.length - raw.trimStart().length;
    const value = raw.trim();
    if (value) found.push({ start: token.start + from + lead, end: token.start + from + lead + value.length, value, inTag, attribute, tag, kind: token.kind, html: token.html, context: token.context, template: token.template });
  };
  let i = 0;
  const firstClose = text.indexOf(">");
  const insideTag = /<[a-z!/?][^<>]*$/i.test(source.slice(Math.max(0, token.start - 400), token.start));
  if (token.kind === "`" && (insideTag || (firstClose !== -1 && !text.slice(0, firstClose).includes("<")))) {
    i = firstClose === -1 ? text.length : firstClose + 1;
    const rest = text.slice(0, firstClose === -1 ? text.length : firstClose);
    const opening = source.slice(Math.max(0, source.lastIndexOf("<", token.start)), token.start) + rest;
    for (const match of rest.matchAll(/([\w-]+)=(["'])([^"']*)/g)) {
      const from = match.index + match[1].length + 2;
      push(from, from + match[3].length, true, match[1], opening);
    }
  }
  let textStart = i;
  let known = false;
  while (i < text.length) {
    if (text[i] === "<" && /[a-z/!?]/i.test(text[i + 1] ?? "")) {
      push(textStart, i, false, undefined, "", known);
      const close = text.indexOf(">", i);
      const tag = close === -1 ? text.slice(i) : text.slice(i, close);
      for (const match of tag.matchAll(/([\w-]+)=(["'])(.*?)\2/g)) {
        const from = i + match.index + match[1].length + 2;
        push(from, from + match[3].length, true, match[1], tag);
      }
      const open = close === -1 ? tag.match(/([\w-]+)=(["'])([^"']*)$/) : null;
      if (open) {
        const from = i + open.index + open[1].length + 2;
        push(from, from + open[3].length, true, open[1], tag);
      }
      i = close === -1 ? text.length : close + 1;
      const raw = tag.match(/^<(script|style)\b/i);
      if (raw) {
        const end = text.indexOf(`</${raw[1]}`, i);
        i = end === -1 ? text.length : end;
      }
      textStart = i;
      known = true;
    } else {
      i++;
    }
  }
  push(textStart, text.length, false, undefined, "", known);
  return found;
}

const visibleAttributes = new Set(["placeholder", "title", "alt", "aria-label", "label"]);
const codeLike = /^[/.#]|^(?:[a-z][\w.:-]*\/[\w./:-]*|[\w.:-]*\.[\w-]+\/[\w./:-]*|\w+:\/\/\S*|(?=\S*[a-z])[A-Za-z][\w.+-]*\/[\w./+-]+)$|[{};=]/;
const cssCode = /(?:^|,\s*)(?:serif|sans-serif|monospace|cursive|fantasy|system-ui)$|^[a-z-]+:\S|^[a-z][a-z0-9]*(?:-[a-z0-9]+)+(?:\s+[a-z][a-z0-9]*(?:-[a-z0-9]+)+)*$/;
const symbol = /[^\x00-\x7f]/;
const idLike = /^[a-z0-9_.$#@:/+-]+$|^[a-z]+[A-Z]\w*$/;
const keyCodes = /^(?:Key[A-Z]|Digit\d|Numpad\w*|Arrow\w+|Control\w*|Shift\w*|Alt\w*|Meta\w*|Page(?:Up|Down)|Bracket\w+|CapsLock|ScrollLock|NumLock|PrintScreen|ContextMenu|Backquote|Backslash|Semicolon|Quote|Comma|Period|Slash|Minus|Equal|Backspace|Enter|Tab|Escape|Space|Delete|Insert|Home|End|Pause|F\d+)$/;
const identifiers = /^(?:SHA-\d+|AES-[A-Z]+|PBKDF2|HKDF|HMAC|ECDSA|ECDH|Ed25519|X25519|RSA-[A-Z]+|RSASSA-PKCS1-v1_5|P-\d+|UTF-\d+[A-Z]*|ISO-8859-\d+|KOI8-[A-Z]|GET|POST|PUT|DELETE|HEAD|OPTIONS|PATCH|NF[CD]|NFK[CD])$/;
const cssLike = /\b\d+(?:\.\d+)?(?:px|em|rem|vh|vw|deg|ms)\b|^\d+%$|rgba?\(|hsla?\(|#[\da-f]{3,8}\b/i;
const codeCall = /\b(?:getContext|createElement(?:NS)?|(?:add|remove)EventListener|querySelector(?:All)?|closest|matches|(?:get|set|remove|has|toggle)Attribute|getElementById|startsWith|endsWith|includes|indexOf|lastIndexOf|split|join|replace(?:All)?|pad(?:Start|End)|normalize|localeCompare|toLocale\w*|DateTimeFormat|NumberFormat|Collator|Segmenter|DisplayNames|RelativeTimeFormat|PluralRules|ListFormat|supportedValuesOf|TextDecoder|TextEncoder|(?:get|set|remove)Item|stored|store|digest|(?:import|export|derive|generate|wrap|unwrap)Key|deriveBits|sign|verify|encrypt|decrypt|fetch|import|Blob|File|canvasBlob|toBlob|toDataURL|convertToBlob|isTypeSupported|canPlayType|matchMedia|supports|test|exec|match|RegExp|(?:get|set|remove)Property(?:Value)?|dispatchEvent|Event|CustomEvent|createObjectURL|getUserMedia|getParameter|getExtension|has|get|set|delete|append|download|saveCanvas|from_pretrained|pipeline|Tensor|fetchModel)\s*\((?:[^()]*,)?\s*$/;
const labelKey = /\b(?:label|title|text|desc|description|hint|caption|placeholder|note|message|summary|legend|heading|tooltip)\s*:\s*$/;
const firstOfPair = /\[\s*(-?0x[\da-f]+|-?[\d.]+|"[^"\n]*"|'[^'\n]*')\s*,\s*$/i;

function codeString(value, context) {
  return codeLike.test(value) || cssLike.test(value) || cssCode.test(value) || (/[{,]\s*$/.test(context.before) && /^\s*:/.test(context.after)) || keyCodes.test(value) || identifiers.test(value) || /(?:===|!==|==|!=|\bcase)\s*$/.test(context.before) || /^\s*(?:===|!==|==|!=)/.test(context.after) || codeCall.test(context.before);
}

function asciiText(segment, mode) {
  const { value, context } = segment;
  if (!context || !/[A-Za-z]/.test(value) || codeString(value, context)) return false;
  if (mode === "page" && /^const \w+ = $/m.test(context.before.split("\n").pop())) return true;
  if (labelKey.test(context.before)) return true;
  if (/^[A-Z][a-z]+$/.test(value) && /\[\s*$/.test(context.before) && /^\s*,\s*[^\s"'`]/.test(context.after)) return true;
  if (idLike.test(value)) return false;
  const first = /\[\s*$/.test(context.before);
  const row = context.row && (!first || /\s/.test(value));
  if (row || labelKey.test(context.before)) return true;
  if (/\s/.test(value) && /[A-Za-z]{2}/.test(value)) return /[A-Z]/.test(value) || first || value.split(/\s+/).length >= 4;
  if (/[\w$]+\s*:\s*\[\s*$/.test(context.before)) return true;
  const pair = context.before.match(firstOfPair);
  return Boolean(pair && !/^[A-Z]{1,2}$/.test(value) && (/^-?[\d.x]/i.test(pair[1]) || idLike.test(pair[1].slice(1, -1))));
}

function wanted(segment, mode) {
  const { value } = segment;
  if (/^(\\[nrt])+$/.test(value)) return false;
  if (segment.inTag) {
    if (segment.attribute === "value") return /^<input\b/i.test(segment.tag) && !/type=["']?(?:hidden|checkbox|radio|range|color|file|number)/i.test(segment.tag) && letter.test(value);
    return visibleAttributes.has(segment.attribute) && letter.test(value);
  }
  if (value.length > 24 && !/\s/.test(value)) return false;
  if (cyrillic.test(value)) return true;
  if (segment.kind === "`" && (segment.html || mode === "page")) return !codeLike.test(value.replaceAll("=", ""));
  if (mode === "all") return letter.test(value) || symbol.test(value);
  if (symbol.test(value) && !/[\p{L}\p{N}]/u.test(value)) return true;
  return segment.kind !== "`" && asciiText(segment, mode);
}

function withContext(source, tokens) {
  const inString = new Uint8Array(source.length);
  for (const token of tokens) inString.fill(1, Math.max(0, token.start - 1), token.end + 1);
  for (const token of tokens) {
    if (token.kind === "`") continue;
    let open = -1;
    let close = -1;
    for (let i = token.start - 2, depth = 0; i >= 0 && i > token.start - 600; i--) {
      if (inString[i]) continue;
      const char = source[i];
      if (char === "]" || char === ")" || char === "}") depth++;
      else if (char === "[" || char === "(" || char === "{") {
        if (depth === 0) {
          if (char === "[") open = i;
          break;
        }
        depth--;
      }
    }
    if (open !== -1) {
      for (let i = token.end + 1, depth = 0; i < source.length && i < open + 600; i++) {
        if (inString[i]) continue;
        const char = source[i];
        if (char === "[" || char === "(" || char === "{") depth++;
        else if (char === "]" || char === ")" || char === "}") {
          if (depth === 0) {
            if (char === "]") close = i;
            break;
          }
          depth--;
        }
      }
    }
    token.context = {
      before: source.slice(Math.max(0, token.start - 100), token.start - 1),
      after: source.slice(token.end + 1, token.end + 30),
      row: close !== -1 && tokens.some((other) => other !== token && other.start > open && other.end < close && cyrillic.test(source.slice(other.start, other.end))),
    };
  }
  return tokens;
}

function extract(source, mode, skip) {
  const tokens = withContext(source, scanStrings(source));
  const found = tokens
    .filter((token) => !skip?.test(source.slice(Math.max(0, token.start - 6), token.start)))
    .flatMap((token) => segments(source, token))
    .filter((segment) => wanted(segment, mode));
  found.templates = tokens.templates;
  return found;
}

function markdown(text, html) {
  return (html ? text.replace(/\n/g, "<br>\n") : text)
    .replace(/`([^`]+)`/g, "<code>$1</code>")
    .replace(/!\[([^\]]*)\]\(([^)\s]+)\)/g, '<img src="$2" alt="$1">')
    .replace(/\[([^\]]+)\]\(([^)\s]+)\)/g, '<a href="$2">$1</a>')
    .replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>")
    .replace(/~~([^~]+)~~/g, "<del>$1</del>")
    .replace(/(^|[^\w*])\*([^*\s][^*]*)\*/g, "$1<em>$2</em>");
}

const shown = (value) => value.replaceAll("\n", "\\n");
const unshown = (value) => value.replace(/(?<!\\)\\n/g, "\n");
const AsyncFunction = (async () => {}).constructor;

export const problems = [];

function escapeFor(kind, value) {
  const closed = /(?<!\\)(?:\\\\)*\\$/.test(value) ? `${value}\\` : value;
  if (kind === "`") return closed.replace(/(?<!\\)`/g, "\\`").replace(/(?<!\\)\$\{/g, "\\${");
  return closed.replace(new RegExp(`(?<!\\\\)${kind}`, "g"), `\\${kind}`);
}

function compiles(literal) {
  try {
    new AsyncFunction(`return ${literal};`);
    return true;
  } catch {
    return false;
  }
}

function parse(text) {
  const edits = new Map();
  for (const block of text.split(/\n\s*\n/)) {
    const lines = block.split("\n").filter((line) => !line.startsWith("#"));
    const arrow = lines.findIndex((line) => line.startsWith("→"));
    if (arrow < 1) continue;
    edits.set(lines.slice(0, arrow).join("\n"), lines[arrow].slice(1).replace(/^ /, ""));
  }
  return edits;
}

function sentencesOf(source, template) {
  const { parts, exprs } = template;
  if (!exprs.length) return [];
  if (!template.html) return [{ template, start: template.start, end: template.end, pieces: parts.map(({ start, end }) => [start, end]), exprs }];
  const runs = [];
  let run = null;
  const first = source.slice(parts[0].start, parts[0].end);
  const firstClose = first.indexOf(">");
  let inTag = firstClose !== -1 && !first.slice(0, firstClose).includes("<");
  parts.forEach((part, n) => {
    const text = source.slice(part.start, part.end);
    let textStart = 0;
    let i = 0;
    while (i < text.length) {
      if (inTag) {
        const close = text.indexOf(">", i);
        if (close === -1) break;
        inTag = false;
        i = close + 1;
        textStart = i;
      } else if (text[i] === "<" && /[a-z/!?]/i.test(text[i + 1] ?? "")) {
        if (run) {
          run.pieces.push([part.start + textStart, part.start + i]);
          runs.push(run);
          run = null;
        }
        inTag = true;
        i++;
      } else {
        i++;
      }
    }
    if (inTag) return;
    if (n < exprs.length) {
      run ??= { template, pieces: [], exprs: [] };
      run.pieces.push([part.start + textStart, part.end]);
      run.exprs.push(exprs[n]);
    } else if (run) {
      run.pieces.push([part.start + textStart, part.end]);
      runs.push(run);
      run = null;
    }
  });
  for (const found of runs) {
    found.start = found.pieces[0][0];
    found.end = found.pieces.at(-1)[1];
  }
  return runs;
}

function sentence(source, { pieces }) {
  let joined = "";
  pieces.forEach(([from, to], n) => {
    joined += source.slice(from, to);
    if (n < pieces.length - 1) joined += `{${n + 1}}`;
  });
  const lead = joined.match(/^\s*/)[0];
  const trail = joined.slice(lead.length).match(/\s*$/)[0];
  return { lead, trail, value: shown(joined.slice(lead.length, joined.length - trail.length)) };
}

function hint(source, { exprs }) {
  const short = (code) => {
    const flat = code.replace(/\s+/g, " ").trim();
    return flat.length > 60 ? `${flat.slice(0, 59)}…` : flat;
  };
  return `# ${exprs.map(([from, to], n) => `{${n + 1}} = ${short(source.slice(from, to))}`).join(" · ")}`;
}

function migrate(source, { pieces }, edits, consumed) {
  let joined = "";
  let changed = false;
  pieces.forEach(([from, to], n) => {
    let raw = source.slice(from, to);
    const value = raw.trim();
    const edit = value ? edits.get(shown(value)) : undefined;
    if (edit !== undefined && edit !== shown(value)) {
      raw = raw.replace(value, unshown(edit));
      if (!edit.trim()) raw = raw.replace(/ {2,}/g, " ");
      consumed.add(shown(value));
      changed = true;
    }
    joined += raw;
    if (n < pieces.length - 1) joined += `{${n + 1}}`;
  });
  return changed ? shown(joined.trim()) : undefined;
}

function removal(source, segment) {
  let { start, end } = segment;
  if (segment.kind === "`") {
    const before = source.slice(0, start).match(/<([a-z0-9]+)\b[^<>]*>\s*$/i);
    const after = source.slice(end).match(/^\s*<\/([a-z0-9]+)>/i);
    if (before && after && before[1].toLowerCase() === after[1].toLowerCase()) {
      start -= before[0].length;
      end += after[0].length;
    } else {
      const br = source.slice(end).match(/^\s*<br>\s*/i) ?? source.slice(0, start).match(/<br>\s*$/i);
      if (br && br.index === 0) end += br[0].length;
      else if (br) start -= br[0].length;
      else {
        const after = source.slice(end).match(/^[ \t]*/)[0].length;
        if (after) end += after;
        else start -= source.slice(0, start).match(/[ \t]*$/)[0].length;
      }
    }
  } else {
    const open = source.lastIndexOf("[", start);
    const close = source.indexOf("]", end);
    const list = source.slice(open + 1, close);
    const strings = list.match(/"(?:[^"\\]|\\.)*"|'(?:[^'\\]|\\.)*'/g) ?? [];
    const rest = list.replace(/"(?:[^"\\]|\\.)*"|'(?:[^'\\]|\\.)*'/g, "").replace(/[\s,]/g, "");
    const whole = source[start - 1] === segment.kind && source[end] === segment.kind;
    if (!whole || open === -1 || close === -1 || rest || strings.length < 3) return [start, end];
    start -= 1;
    end += 1;
    const comma = source.slice(end).match(/^\s*,/);
    if (comma) end += comma[0].length;
    const lineStart = source.lastIndexOf("\n", start - 1) + 1;
    if (!source.slice(lineStart, start).trim() && source[end] === "\n") {
      start = lineStart;
      end += 1;
    }
  }
  return [start, end];
}

export async function applyText(source, textPath, label, mode = "cyrillic", skip) {
  const found = extract(source, mode, skip);
  if (!found.length) return source;
  const current = existsSync(textPath) ? await readFile(textPath, "utf8") : "";
  const edits = parse(current);
  const shortPath = textPath.slice(textPath.indexOf("text/"));
  const complain = (original, reason) => problems.push(`${shortPath}: «${original.length > 70 ? `${original.slice(0, 69)}…` : original}» не застосовано,${reason}`);

  const inside = (segment, run) => segment.template === run.template && !segment.inTag && run.pieces.some(([from, to]) => segment.start >= from && segment.end <= to);
  const runs = found.templates.flatMap((template) => sentencesOf(source, template)).filter((run) => found.some((segment) => inside(segment, run)));
  const simple = found.filter((segment) => !runs.some((run) => inside(segment, run)));
  const consumed = new Set();
  const entries = simple.map((segment) => ({ start: segment.start, original: shown(segment.value) }));
  for (const run of runs) {
    Object.assign(run, sentence(source, run));
    if (!edits.has(run.value)) {
      const migrated = migrate(source, run, edits, consumed);
      if (migrated !== undefined) edits.set(run.value, migrated);
    }
    entries.push({ start: run.start, original: run.value, note: hint(source, run) });
  }
  entries.sort((a, b) => a.start - b.start);

  const page = label.match(/^js\/tools\/([\w-]+)\.js$/);
  let body = `# ${label}${page ? ` (сторінка roofnyak.info/${page[1]}/)` : ""}
# зверху оригінал,під стрілкою твоя версія. міняй тільки те шо після "→ ",оригінал не чіпай. якшо після стрілки пусто,цей текст видаляється. \\n це новий рядок
# {1},{2}... це те шо підставляє код (число,імʼя файлу,розмір). рядок з # над текстом каже шо це. їх можна переставляти,повторювати чі прибрати,нових номерів не буває
# markdown: **жирний**, *курсив*, [посилання](https://...), \`код\`, ~~закреслений~~. якшо в якомусь місці він показується як є,значить там тільки простий текст
# build перевіряє правки: якшо правка зламає код,вона не застосується,а build напише яка і чому
`;
  const seen = new Set();
  for (const { original, note } of entries) {
    if (seen.has(original)) continue;
    seen.add(original);
    body += `\n${note ? `${note}\n` : ""}${original}\n→ ${edits.get(original) ?? original}\n`;
  }
  const orphans = [...edits].filter(([original, edited]) => !seen.has(original) && !consumed.has(original) && edited !== original);
  if (orphans.length) {
    body += `\n# ↓ цих текстів вже нема в коді (їх переписали чі прибрали). твої правки лежать тут шоб не пропали,якшо текст вернеться вони знов спрацюють. можна стерти\n`;
    for (const [original, edited] of orphans) body += `\n${original}\n→ ${edited}\n`;
  }
  if (body !== current) {
    await mkdir(dirname(textPath), { recursive: true });
    await writeFile(textPath, body);
  }

  const units = [];
  const cut = (from, to) => units.push({ start: from, end: to, render: () => "" });
  for (const segment of simple) {
    const original = shown(segment.value);
    const edited = edits.get(original);
    if (edited === undefined || edited === original) continue;
    if (!edited.trim()) {
      cut(...removal(source, segment));
      continue;
    }
    const value = escapeFor(segment.kind, segment.inTag ? unshown(edited).replaceAll('"', "&quot;") : segment.kind === "`" ? markdown(unshown(edited), segment.html) : edited);
    if (!compiles(`${segment.kind}${value}${segment.kind}`)) {
      complain(original, "бо ламає код (мабуть зайвий \\ чі лапка)");
      continue;
    }
    units.push({ start: segment.start, end: segment.end, render: () => value });
  }
  for (const run of runs) {
    const { lead, trail, value: original } = run;
    const edited = edits.get(original);
    if (edited === undefined || edited === original) continue;
    const missing = [...edited.matchAll(/\{(\d+)\}/g)].find(([, n]) => !run.exprs[n - 1]);
    if (missing) {
      complain(original, `бо в оригіналі нема ${missing[0]}`);
      continue;
    }
    if (!edited.trim()) {
      if (run.template.html) cut(...removal(source, { start: run.start + lead.length, end: run.end - trail.length, kind: "`" }));
      else cut(run.start, run.end);
      continue;
    }
    const text = escapeFor("`", markdown(unshown(edited), run.template.html));
    if (!compiles(`\`${lead}${text.replace(/\{(\d+)\}/g, "${0}")}${trail}\``)) {
      complain(original, "бо ламає код (мабуть зайвий \\)");
      continue;
    }
    units.push({ start: run.start, end: run.end, render: () => lead + text.replace(/\{(\d+)\}/g, (_, n) => `\${${rewrite(...run.exprs[n - 1])}}`) + trail });
  }
  units.sort((a, b) => a.start - b.start || b.end - a.end);

  function rewrite(from, to) {
    let out = "";
    let at = from;
    for (const unit of units) {
      if (unit.start >= to) break;
      if (unit.start < at || unit.end > to) continue;
      out += source.slice(at, unit.start) + unit.render();
      at = unit.end;
    }
    return out + source.slice(at, to);
  }
  return rewrite(0, source.length);
}
