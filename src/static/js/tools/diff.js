import { render, escapeHtml, fmtNumber, debounce } from "/js/ui.js";

function diff(before, after) {
  let start = 0;
  while (start < before.length && start < after.length && before[start] === after[start]) start++;
  let end = 0;
  while (end < before.length - start && end < after.length - start && before[before.length - 1 - end] === after[after.length - 1 - end]) end++;
  const head = before.slice(0, start).map((token) => ["same", token]);
  const tail = before.slice(before.length - end).map((token) => ["same", token]);
  const middle = myers(before.slice(start, before.length - end), after.slice(start, after.length - end));
  return [...head, ...middle, ...tail];
}

function myers(a, b) {
  const max = a.length + b.length;
  const offset = max + 1;
  const v = new Int32Array(2 * max + 3);
  const trace = [];
  for (let d = 0; d <= max; d++) {
    if (d * v.length > 5e7) return [...a.map((token) => ["del", token]), ...b.map((token) => ["add", token])];
    trace.push(v.slice());
    for (let k = -d; k <= d; k += 2) {
      let x = k === -d || (k !== d && v[offset + k - 1] < v[offset + k + 1]) ? v[offset + k + 1] : v[offset + k - 1] + 1;
      let y = x - k;
      while (x < a.length && y < b.length && a[x] === b[y]) {
        x++;
        y++;
      }
      v[offset + k] = x;
      if (x >= a.length && y >= b.length) return backtrack(trace, a, b, offset);
    }
  }
}

function backtrack(trace, a, b, offset) {
  const ops = [];
  let x = a.length;
  let y = b.length;
  for (let d = trace.length - 1; d >= 0; d--) {
    const v = trace[d];
    const k = x - y;
    const previousK = k === -d || (k !== d && v[offset + k - 1] < v[offset + k + 1]) ? k + 1 : k - 1;
    const previousX = v[offset + previousK];
    const previousY = previousX - previousK;
    while (x > previousX && y > previousY) {
      ops.push(["same", a[--x]]);
      y--;
    }
    if (d > 0) ops.push(x === previousX ? ["add", b[--y]] : ["del", a[--x]]);
    x = previousX;
    y = previousY;
  }
  return ops.reverse();
}

const tags = { same: "span", add: "ins", del: "del" };
const marks = { same: "  ", add: "+ ", del: "- " };

export default function (root) {
  const $ = render(root, `
    <div class="cols">
      <div class="field">
        <label for="before">Було</label>
        <textarea id="before" rows="10"></textarea>
      </div>
      <div class="field">
        <label for="after">Стало</label>
        <textarea id="after" rows="10"></textarea>
      </div>
    </div>
    <fieldset>
      <legend>Порівнювати</legend>
      <div class="options">
        <label class="check"><input type="radio" name="mode" value="lines" checked> По рядках</label>
        <label class="check"><input type="radio" name="mode" value="words"> По словах</label>
      </div>
    </fieldset>
    <p id="summary" class="status big" role="status"></p>
    <pre id="result" class="diff"></pre>
  `);

  function update() {
    const before = $("#before").value;
    const after = $("#after").value;
    const byLines = root.querySelector("input[name=mode]:checked").value === "lines";
    const split = (text) => (byLines ? text.split("\n") : text.match(/\s+|[^\s]+/g) ?? []);
    const ops = diff(split(before), split(after));
    const added = ops.filter(([type, token]) => type === "add" && (byLines || /\S/.test(token))).length;
    const removed = ops.filter(([type, token]) => type === "del" && (byLines || /\S/.test(token))).length;
    const unit = byLines ? "рядків" : "слів";

    if (!before && !after) $("#summary").textContent = "";
    else if (!added && !removed) $("#summary").textContent = "Тексти однакові.";
    else $("#summary").textContent = `Додано ${unit}: ${fmtNumber(added, 0)}, видалено: ${fmtNumber(removed, 0)}.`;

    $("#result").innerHTML = byLines
      ? ops.map(([type, line]) => `<${tags[type]} class="line">${marks[type]}${escapeHtml(line)}</${tags[type]}>`).join("")
      : ops.map(([type, token]) => `<${tags[type]}>${escapeHtml(token)}</${tags[type]}>`).join("");
    $("#result").hidden = !before && !after;
  }

  root.addEventListener("input", debounce(update, 200));
  root.addEventListener("change", update);
  update();
}
