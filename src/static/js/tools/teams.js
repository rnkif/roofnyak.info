import { render, say, escapeHtml, stored, store } from "/js/ui.js";
import { shuffle } from "/js/lib/random.js";

export default function (root) {
  const $ = render(root, `
    <div class="field">
      <label for="people">хто грає,кожен з нового рядка</label>
      <textarea id="people" rows="10"></textarea>
    </div>
    <div class="row">
      <div class="field narrow">
        <label for="mode">ділити</label>
        <select id="mode"><option value="teams">на команди</option><option value="size">по скільки людей</option></select>
      </div>
      <div class="field narrow">
        <label for="number">скільки</label>
        <input id="number" type="number" min="1" value="2">
      </div>
    </div>
    <div class="actions"><button type="button" class="primary" id="go">поділити</button><button type="button" data-copy="plain">скопіювати</button></div>
    <p id="status" class="status" role="status"></p>
    <div id="teams"></div>
    <pre id="plain" hidden></pre>
  `);

  $("#people").value = stored("teams.people", "");
  $("#people").addEventListener("input", () => store("teams.people", $("#people").value));

  $("#go").addEventListener("click", () => {
    const people = shuffle($("#people").value.split("\n").map((line) => line.trim()).filter(Boolean));
    const number = Math.floor(Number($("#number").value));
    say($("#status"), "");
    if (people.length < 2 || !(number >= 1)) {
      say($("#status"), "треба хоча б двоє людей і число від 1", "error");
      return;
    }
    const count = $("#mode").value === "teams" ? Math.min(number, people.length) : Math.ceil(people.length / number);
    const teams = Array.from({ length: count }, () => []);
    people.forEach((person, i) => teams[i % count].push(person));
    $("#teams").innerHTML = teams.map((team, i) => `<h3>команда ${i + 1}</h3><ul>${team.map((p) => `<li>${escapeHtml(p)}</li>`).join("")}</ul>`).join("");
    $("#plain").textContent = teams.map((team, i) => `команда ${i + 1}: ${team.join(", ")}`).join("\n");
  });
}
