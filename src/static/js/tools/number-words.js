import { render } from "/js/ui.js";
import { plural } from "/js/lib/plural.js";

const ones = [["", "один", "два", "три", "чотири", "п'ять", "шість", "сім", "вісім", "дев'ять"], ["", "одна", "дві", "три", "чотири", "п'ять", "шість", "сім", "вісім", "дев'ять"]];
const teens = ["десять", "одинадцять", "дванадцять", "тринадцять", "чотирнадцять", "п'ятнадцять", "шістнадцять", "сімнадцять", "вісімнадцять", "дев'ятнадцять"];
const tens = ["", "", "двадцять", "тридцять", "сорок", "п'ятдесят", "шістдесят", "сімдесят", "вісімдесят", "дев'яносто"];
const hundreds = ["", "сто", "двісті", "триста", "чотириста", "п'ятсот", "шістсот", "сімсот", "вісімсот", "дев'ятсот"];
const scales = [
  [1, ["тисяча", "тисячі", "тисяч"]],
  [0, ["мільйон", "мільйони", "мільйонів"]],
  [0, ["мільярд", "мільярди", "мільярдів"]],
  [0, ["трильйон", "трильйони", "трильйонів"]],
];

function triple(n, feminine) {
  const words = [hundreds[Math.floor(n / 100)]];
  const rest = n % 100;
  if (rest >= 10 && rest < 20) words.push(teens[rest - 10]);
  else words.push(tens[Math.floor(rest / 10)], ones[feminine ? 1 : 0][rest % 10]);
  return words.filter(Boolean).join(" ");
}

function inWords(value, feminine = false) {
  if (value === 0n) return "нуль";
  const negative = value < 0n;
  let rest = negative ? -value : value;
  const groups = [];
  while (rest > 0n) {
    groups.push(Number(rest % 1000n));
    rest /= 1000n;
  }
  if (groups.length > 5) throw new Error("це більше ніж 999 трильйонів");
  const words = [];
  for (let i = groups.length - 1; i >= 0; i--) {
    const group = groups[i];
    if (!group) continue;
    if (i === 0) words.push(triple(group, feminine));
    else {
      const [scaleFeminine, forms] = scales[i - 1];
      words.push(triple(group, scaleFeminine), plural(group, ...forms));
    }
  }
  return (negative ? "мінус " : "") + words.join(" ");
}

export default function (root) {
  const $ = render(root, `
    <div class="row">
      <div class="field"><label for="number">число чі сума</label><input id="number" type="text" inputmode="decimal" value="1234,56" autocomplete="off"></div>
      <div class="field narrow"><label for="mode">як писати</label><select id="mode"><option value="money">гривні з копійками</option><option value="plain">просто число</option></select></div>
    </div>
    <div class="field"><label for="output">прописом</label><textarea id="output" rows="3" readonly></textarea></div>
    <p id="status" class="status error"></p>
    <div class="actions"><button type="button" class="primary" data-copy="output">скопіювати</button></div>
  `);

  function update() {
    $("#status").textContent = "";
    $("#output").value = "";
    const text = $("#number").value.replace(/\s/g, "").replace(",", ".");
    if (!text) return;
    const match = text.match(/^(-?)(\d+)(?:\.(\d{1,2}))?$/);
    if (!match) {
      $("#status").textContent = $("#mode").value === "money" ? "тут треба число,максимум дві цифри після коми" : "тут треба ціле число чі з копійками";
      return;
    }
    try {
      const whole = BigInt(match[1] + match[2]);
      if ($("#mode").value === "plain") {
        $("#output").value = inWords(whole);
        return;
      }
      const kopecks = Number((match[3] ?? "0").padEnd(2, "0"));
      const hryvnia = plural(Number((whole < 0n ? -whole : whole) % 100n), "гривня", "гривні", "гривень");
      const kopeck = plural(kopecks, "копійка", "копійки", "копійок");
      const sentence = `${inWords(whole, true)} ${hryvnia} ${String(kopecks).padStart(2, "0")} ${kopeck}`;
      $("#output").value = sentence[0].toUpperCase() + sentence.slice(1);
    } catch (error) {
      $("#status").textContent = error.message;
    }
  }

  root.addEventListener("input", update);
  update();
}
