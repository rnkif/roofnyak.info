import { render, escapeHtml, fmtNumber, stored, store } from "/js/ui.js";

const functions = { sin: Math.sin, cos: Math.cos, tan: Math.tan, asin: Math.asin, acos: Math.acos, atan: Math.atan, sqrt: Math.sqrt, cbrt: Math.cbrt, ln: Math.log, log: Math.log10, log2: Math.log2, abs: Math.abs, round: Math.round, floor: Math.floor, ceil: Math.ceil, exp: Math.exp };
const trig = new Set(["sin", "cos", "tan"]);
const inverse = new Set(["asin", "acos", "atan"]);
const constants = { pi: Math.PI, "π": Math.PI, e: Math.E };
const keys = ["7", "8", "9", "÷", "(", "4", "5", "6", "×", ")", "1", "2", "3", "−", "^", "0", ",", "%", "+", "√", "sin", "cos", "tan", "π", "e", "ln", "log", "C", "⌫", "="];

function tokenize(text) {
  const tokens = [];
  const source = text.replace(/×/g, "*").replace(/÷/g, "/").replace(/−/g, "-").replace(/√/g, "sqrt");
  let i = 0;
  while (i < source.length) {
    const rest = source.slice(i);
    const space = rest.match(/^\s+/);
    const number = rest.match(/^(\d+(?:[.,]\d*)?|[.,]\d+)(?:e[+-]?\d+)?/i);
    const name = rest.match(/^(π|[a-z]+\d?)/i);
    if (space) i += space[0].length;
    else if (number) {
      tokens.push({ type: "number", value: Number(number[0].replace(",", ".")), at: i });
      i += number[0].length;
    } else if (name) {
      tokens.push({ type: "name", value: name[0].toLowerCase(), at: i });
      i += name[0].length;
    } else if ("+-*/^%()".includes(rest[0])) {
      tokens.push({ type: rest[0], at: i });
      i++;
    } else throw new Error(`незрозумілий символ «${rest[0]}» на позиції ${i + 1}`);
  }
  return tokens;
}

function evaluate(text, degrees) {
  const tokens = tokenize(text);
  let index = 0;
  const peek = () => tokens[index];
  const take = (type) => (peek()?.type === type ? tokens[index++] : null);

  function expression() {
    let value = term();
    for (;;) {
      if (take("+")) value += term();
      else if (take("-")) value -= term();
      else return value;
    }
  }

  function term() {
    let value = unary();
    for (;;) {
      if (take("*")) value *= unary();
      else if (take("/")) value /= unary();
      else if (peek() && ["number", "name", "("].includes(peek().type)) value *= unary();
      else return value;
    }
  }

  function unary() {
    if (take("-")) return -unary();
    if (take("+")) return unary();
    return power();
  }

  function power() {
    const base = postfix();
    return take("^") ? base ** unary() : base;
  }

  function postfix() {
    let value = primary();
    while (take("%")) value /= 100;
    return value;
  }

  function primary() {
    const token = tokens[index++];
    if (!token) throw new Error("вираз обірвався,чогось не вистачає в кінці");
    if (token.type === "number") return token.value;
    if (token.type === "(") {
      const value = expression();
      if (!take(")")) throw new Error("не вистачає закриваючої дужки");
      return value;
    }
    if (token.type === "name") {
      if (token.value in constants) return constants[token.value];
      const fn = functions[token.value];
      if (!fn) throw new Error(`не знаю функції «${token.value}»`);
      const argument = take("(") ? (() => {
        const value = expression();
        if (!take(")")) throw new Error(`не вистачає дужки після ${token.value}(`);
        return value;
      })() : postfix();
      if (degrees && trig.has(token.value)) return fn((argument * Math.PI) / 180);
      if (degrees && inverse.has(token.value)) return (fn(argument) * 180) / Math.PI;
      return fn(argument);
    }
    throw new Error(`«${token.type}» тут не до місця (позиція ${token.at + 1})`);
  }

  const value = expression();
  if (index < tokens.length) throw new Error(`зайве «${tokens[index].type === "number" || tokens[index].type === "name" ? tokens[index].value : tokens[index].type}» на позиції ${tokens[index].at + 1}`);
  return value;
}

function show(value) {
  if (!Number.isFinite(value)) return Number.isNaN(value) ? "не число" : "нескінченність";
  return fmtNumber(Number(value.toPrecision(12)), 10);
}

export default function (root) {
  const $ = render(root, `
    <div class="field">
      <label for="expression">вираз</label>
      <input id="expression" type="text" class="calc-display mono" inputmode="decimal" autocomplete="off" spellcheck="false" placeholder="2*(3+4)^2">
    </div>
    <p class="calc-result" id="result" role="status"></p>
    <p id="status" class="status error"></p>
    <label class="check"><input type="checkbox" id="degrees"${stored("calculator.degrees", true) ? " checked" : ""}> кути в градусах</label>
    <div class="calc-keys" id="keys">${keys.map((key) => `<button type="button" data-key="${escapeHtml(key)}"${key === "=" ? ' class="primary"' : ""}>${escapeHtml(key)}</button>`).join("")}</div>
    <h2>історія</h2>
    <ol id="history" reversed></ol>
  `);

  const input = $("#expression");

  function live() {
    $("#status").textContent = "";
    if (!input.value.trim()) {
      $("#result").textContent = "";
      return null;
    }
    try {
      const value = evaluate(input.value, $("#degrees").checked);
      $("#result").textContent = `= ${show(value)}`;
      return value;
    } catch {
      $("#result").textContent = "";
      return null;
    }
  }

  function commit() {
    if (!input.value.trim()) return;
    try {
      const value = evaluate(input.value, $("#degrees").checked);
      $("#history").insertAdjacentHTML("afterbegin", `<li><span class="mono">${escapeHtml(input.value)}</span> = <b>${escapeHtml(show(value))}</b></li>`);
      while ($("#history").children.length > 30) $("#history").lastElementChild.remove();
      input.value = String(Number(value.toPrecision(12))).replace(".", ",");
      live();
    } catch (error) {
      $("#status").textContent = error.message;
    }
  }

  $("#keys").addEventListener("click", (event) => {
    const key = event.target.closest("[data-key]")?.dataset.key;
    if (!key) return;
    if (key === "=") commit();
    else if (key === "C") input.value = "";
    else if (key === "⌫") input.value = input.value.slice(0, -1);
    else input.value += ["sin", "cos", "tan", "ln", "log", "√"].includes(key) ? `${key}(` : key;
    live();
    input.focus();
  });
  input.addEventListener("input", live);
  input.addEventListener("keydown", (event) => {
    if (event.key === "Enter") commit();
  });
  $("#degrees").addEventListener("change", () => {
    store("calculator.degrees", $("#degrees").checked);
    live();
  });
  input.focus();
}
