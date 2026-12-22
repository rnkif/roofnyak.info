import { render, facts } from "/js/ui.js";

const who = [
  ["owner", "власник"],
  ["group", "група"],
  ["other", "інші"],
];
const rights = [
  ["r", "читання", 4],
  ["w", "запис", 2],
  ["x", "виконання", 1],
];
const specials = [
  ["setuid", "setuid", 4],
  ["setgid", "setgid", 2],
  ["sticky", "sticky", 1],
];

export default function (root) {
  const $ = render(root, `
    <p class="big mono" id="headline"></p>
    <dl class="kv" id="facts"></dl>
    <div class="table-scroll">
      <table class="data">
        <thead><tr><th></th>${rights.map(([, label]) => `<th>${label}</th>`).join("")}</tr></thead>
        <tbody>
          ${who.map(([id, label]) => `<tr><th>${label}</th>${rights.map(([right]) => `<td><input type="checkbox" id="${id}-${right}" aria-label="${label}: ${right}"></td>`).join("")}</tr>`).join("")}
        </tbody>
      </table>
    </div>
    <div class="options">
      ${specials.map(([id, label]) => `<label class="check"><input type="checkbox" id="${id}"> ${label}</label>`).join("")}
    </div>
    <div class="row">
      <div class="field">
        <label for="octal">числом</label>
        <input id="octal" type="text" class="mono" inputmode="numeric" value="755" autocomplete="off">
      </div>
      <div class="field">
        <label for="symbolic">буквами</label>
        <input id="symbolic" type="text" class="mono" readonly>
      </div>
    </div>
    <div class="field">
      <label for="command">команда</label>
      <input id="command" type="text" class="mono" readonly>
    </div>
    <div class="actions"><button type="button" data-copy="command">скопіювати</button></div>
    <p id="status" class="status error" role="status"></p>
  `);

  function fromBoxes() {
    const special = specials.reduce((sum, [id, , bit]) => sum + ($(`#${id}`).checked ? bit : 0), 0);
    const parts = who.map(([id]) => rights.reduce((sum, [right, , bit]) => sum + ($(`#${id}-${right}`).checked ? bit : 0), 0));
    $("#octal").value = (special ? special : "") + parts.join("");
    show();
  }

  function fromOctal() {
    const value = $("#octal").value.trim();
    if (!/^[0-7]{3,4}$/.test(value)) {
      $("#status").textContent = "треба 3 чі 4 цифри від 0 до 7,типу 755 чі 4755";
      return;
    }
    $("#status").textContent = "";
    const padded = value.padStart(4, "0");
    specials.forEach(([id, , bit]) => ($(`#${id}`).checked = (Number(padded[0]) & bit) > 0));
    who.forEach(([id], i) => rights.forEach(([right, , bit]) => ($(`#${id}-${right}`).checked = (Number(padded[i + 1]) & bit) > 0)));
    show();
  }

  function show() {
    const symbols = who.map(([id], i) => {
      const [r, w, x] = rights.map(([right]) => $(`#${id}-${right}`).checked);
      const special = $(`#${specials[i][0]}`).checked;
      const execute = special ? (i === 2 ? (x ? "t" : "T") : x ? "s" : "S") : x ? "x" : "-";
      return (r ? "r" : "-") + (w ? "w" : "-") + execute;
    });
    $("#symbolic").value = symbols.join("");
    $("#headline").textContent = `${$("#octal").value} · ${symbols.join("")}`;
    facts($("#facts"), who.map(([id, label]) => {
      const allowed = rights.filter(([right]) => $(`#${id}-${right}`).checked).map(([, name]) => name.toLowerCase());
      return [label.toLowerCase(), allowed.length ? allowed.join(",") : "нічого"];
    }));
    $("#command").value = `chmod ${$("#octal").value} файл`;
  }

  root.addEventListener("change", (event) => {
    if (event.target.type === "checkbox") fromBoxes();
  });
  $("#octal").addEventListener("input", fromOctal);
  fromOctal();
}
