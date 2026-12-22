import { render, escapeHtml } from "/js/ui.js";

const letters = (codes) => codes.split(" ").map((c) => [`Key${c}`, c]);
const digits = "1234567890".split("").map((d) => [`Digit${d}`, d]);
const gap = (w) => [null, "", w];

const main = [
  [["Escape", "Esc"], gap(1), ...[1, 2, 3, 4].map((n) => [`F${n}`, `F${n}`]), gap(0.5), ...[5, 6, 7, 8].map((n) => [`F${n}`, `F${n}`]), gap(0.5), ...[9, 10, 11, 12].map((n) => [`F${n}`, `F${n}`])],
  [["Backquote", "`"], ...digits, ["Minus", "-"], ["Equal", "="], ["Backspace", "Backspace", 2]],
  [["Tab", "Tab", 1.5], ...letters("Q W E R T Y U I O P"), ["BracketLeft", "["], ["BracketRight", "]"], ["Backslash", "\\", 1.5]],
  [["CapsLock", "Caps Lock", 1.75], ...letters("A S D F G H J K L"), ["Semicolon", ";"], ["Quote", "'"], ["Enter", "Enter", 2.25]],
  [["ShiftLeft", "Shift", 2.25], ...letters("Z X C V B N M"), ["Comma", ","], ["Period", "."], ["Slash", "/"], ["ShiftRight", "Shift", 2.75]],
  [["ControlLeft", "Ctrl", 1.25], ["MetaLeft", "Win", 1.25], ["AltLeft", "Alt", 1.25], ["Space", "", 6.25], ["AltRight", "Alt", 1.25], ["MetaRight", "Win", 1.25], ["ContextMenu", "Menu", 1.25], ["ControlRight", "Ctrl", 1.25]],
];

const navigation = [
  [["PrintScreen", "PrtSc"], ["ScrollLock", "ScrLk"], ["Pause", "Pause"]],
  [["Insert", "Ins"], ["Home", "Home"], ["PageUp", "PgUp"]],
  [["Delete", "Del"], ["End", "End"], ["PageDown", "PgDn"]],
  [],
  [gap(1), ["ArrowUp", "↑"], gap(1)],
  [["ArrowLeft", "←"], ["ArrowDown", "↓"], ["ArrowRight", "→"]],
];

const numpad = [
  [],
  [["NumLock", "Num"], ["NumpadDivide", "/"], ["NumpadMultiply", "*"], ["NumpadSubtract", "-"]],
  [["Numpad7", "7"], ["Numpad8", "8"], ["Numpad9", "9"], ["NumpadAdd", "+"]],
  [["Numpad4", "4"], ["Numpad5", "5"], ["Numpad6", "6"]],
  [["Numpad1", "1"], ["Numpad2", "2"], ["Numpad3", "3"], ["NumpadEnter", "Enter"]],
  [["Numpad0", "0", 2], ["NumpadDecimal", "."]],
];

const locations = ["основна", "ліва", "права", "цифровий блок"];

function block(rows) {
  const keys = (row) =>
    row
      .map(([code, label, width = 1]) => `<span class="key${code ? "" : " gap"}"${code ? ` data-code="${code}"` : ""} style="--w: ${width}">${escapeHtml(label)}</span>`)
      .join("");
  return `<div class="block">${rows.map((row) => `<div class="keys">${keys(row)}</div>`).join("")}</div>`;
}

export default function (root) {
  const $ = render(root, `
    <div class="keyboard" id="keyboard" tabindex="0" aria-label="Клавіатура для тесту">
      ${block(main)}${block(navigation)}${block(numpad)}
    </div>
    <p id="focus-hint" class="hint">Клацни по клавіатурі вище, щоб вона ловила натискання.</p>
    <dl class="kv" id="info">
      <dt>key</dt><dd id="key">-</dd>
      <dt>code</dt><dd id="code">-</dd>
      <dt>keyCode</dt><dd id="keycode">-</dd>
      <dt>Розташування</dt><dd id="location">-</dd>
      <dt>Модифікатори</dt><dd id="mods">-</dd>
      <dt>Перевірено</dt><dd id="count">0</dd>
    </dl>
    <div class="actions">
      <button type="button" id="reset">Скинути</button>
    </div>
    <p class="note">Деякі комбінації, як Alt+Tab чи клавішу Win, перехоплює система, і браузер їх не бачить.</p>
  `);

  const keyboard = $("#keyboard");
  const tested = new Set();

  function keyElement(code) {
    return keyboard.querySelector(`[data-code="${code}"]`);
  }

  function show(event) {
    $("#key").textContent = event.key === " " ? "(пробіл)" : event.key;
    $("#code").textContent = event.code || "-";
    $("#keycode").textContent = event.keyCode;
    $("#location").textContent = locations[event.location] ?? event.location;
    const mods = [["ctrlKey", "Ctrl"], ["shiftKey", "Shift"], ["altKey", "Alt"], ["metaKey", "Meta"]].filter(([prop]) => event[prop]).map(([, name]) => name);
    $("#mods").textContent = mods.join(" + ") || "-";
  }

  function mark(event) {
    tested.add(event.code);
    keyElement(event.code)?.classList.add("tested");
    $("#count").textContent = tested.size;
  }

  keyboard.addEventListener("keydown", (event) => {
    event.preventDefault();
    show(event);
    mark(event);
    keyElement(event.code)?.classList.add("down");
  });

  keyboard.addEventListener("keyup", (event) => {
    event.preventDefault();
    mark(event);
    keyElement(event.code)?.classList.remove("down");
  });

  keyboard.addEventListener("focus", () => ($("#focus-hint").hidden = true));
  keyboard.addEventListener("blur", () => {
    $("#focus-hint").hidden = false;
    keyboard.querySelectorAll(".down").forEach((key) => key.classList.remove("down"));
  });

  $("#reset").addEventListener("click", () => {
    tested.clear();
    keyboard.querySelectorAll(".tested, .down").forEach((key) => key.classList.remove("tested", "down"));
    $("#count").textContent = "0";
    keyboard.focus();
  });

  keyboard.focus();
}
