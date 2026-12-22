import { render, say, escapeHtml } from "/js/ui.js";

const parts = [
  ["protocol", "Протокол"],
  ["hostname", "Хост"],
  ["port", "Порт"],
  ["pathname", "Шлях"],
  ["hash", "Фрагмент"],
  ["username", "Користувач"],
  ["password", "Пароль"],
];

function decoded(href) {
  try {
    return decodeURI(href);
  } catch {
    return href;
  }
}

export default function (root) {
  const $ = render(root, `
    <div class="field">
      <label for="input">Посилання</label>
      <textarea id="input" rows="3" class="mono" spellcheck="false" placeholder="https://roofnyak.info/dns/?name=example.com#top"></textarea>
    </div>
    <p id="status" class="status" role="status"></p>
    <div id="editor" hidden>
      <div class="row">
        ${parts
          .slice(0, 3)
          .map(([id, label]) => `<div class="field${id === "port" ? " narrow" : ""}"><label for="${id}">${label}</label><input id="${id}" type="text" class="mono" autocomplete="off" spellcheck="false"></div>`)
          .join("")}
      </div>
      <div class="field"><label for="pathname">Шлях</label><input id="pathname" type="text" class="mono" autocomplete="off" spellcheck="false"></div>
      <div class="row">
        ${parts
          .slice(4)
          .map(([id, label]) => `<div class="field"><label for="${id}">${label}</label><input id="${id}" type="text" class="mono" autocomplete="off" spellcheck="false"></div>`)
          .join("")}
      </div>
      <h3>Параметри</h3>
      <div class="table-scroll">
        <table class="data">
          <thead><tr><th>Назва</th><th>Значення</th><th></th></tr></thead>
          <tbody id="params"></tbody>
        </table>
      </div>
      <div class="actions">
        <button type="button" id="add">Додати параметр</button>
      </div>
      <div class="field">
        <label for="output">Готове посилання</label>
        <textarea id="output" rows="3" class="mono" readonly></textarea>
      </div>
      <div class="actions">
        <button type="button" class="primary" data-copy="output">Скопіювати</button>
      </div>
      <dl class="kv">
        <dt>Розкодоване</dt><dd class="mono" id="decoded"></dd>
        <dt>Origin</dt><dd class="mono" id="origin"></dd>
      </dl>
    </div>
  `);

  const status = $("#status");
  const paramsBody = $("#params");
  let url = null;
  let params = [];

  function showResult() {
    $("#output").value = url.href;
    $("#decoded").textContent = decoded(url.href);
    $("#origin").textContent = url.origin;
  }

  function drawParams() {
    paramsBody.innerHTML = params
      .map(
        ([key, value], i) => `<tr>
          <td><input type="text" class="mono" data-index="${i}" data-part="0" value="${escapeHtml(key)}" aria-label="Назва параметра"></td>
          <td><input type="text" class="mono" data-index="${i}" data-part="1" value="${escapeHtml(value)}" aria-label="Значення параметра"></td>
          <td><button type="button" class="link" data-remove="${i}">Прибрати</button></td>
        </tr>`,
      )
      .join("");
  }

  function parse() {
    let text = $("#input").value.trim();
    if (!text) {
      $("#editor").hidden = true;
      say(status, "");
      return;
    }
    const assumed = !/^[a-z][a-z0-9+.-]*:/i.test(text);
    if (assumed) text = `https://${text}`;
    try {
      url = new URL(text);
    } catch {
      $("#editor").hidden = true;
      say(status, "Це не схоже на посилання.", "error");
      return;
    }
    say(status, assumed ? "Протокол не вказаний, взято https." : "");
    $("#editor").hidden = false;
    $("#protocol").value = url.protocol.replace(/:$/, "");
    $("#hostname").value = url.hostname;
    $("#port").value = url.port;
    $("#pathname").value = decoded(url.pathname);
    $("#hash").value = decoded(url.hash.replace(/^#/, ""));
    $("#username").value = url.username;
    $("#password").value = url.password;
    params = [...url.searchParams];
    drawParams();
    showResult();
  }

  function rebuild() {
    for (const [id] of parts) url[id] = $(`#${id}`).value;
    url.search = new URLSearchParams(params.filter(([key, value]) => key || value)).toString();
    showResult();
    $("#input").value = url.href;
  }

  $("#input").addEventListener("input", parse);
  for (const [id] of parts) $(`#${id}`).addEventListener("input", rebuild);

  paramsBody.addEventListener("input", (event) => {
    const { index, part } = event.target.dataset;
    params[index][part] = event.target.value;
    rebuild();
  });

  paramsBody.addEventListener("click", (event) => {
    const button = event.target.closest("[data-remove]");
    if (!button) return;
    params.splice(Number(button.dataset.remove), 1);
    drawParams();
    rebuild();
  });

  $("#add").addEventListener("click", () => {
    params.push(["", ""]);
    drawParams();
    paramsBody.querySelector("tr:last-child input").focus();
  });

  $("#input").focus();
}
