import { render } from "/js/ui.js";

const pairs = {
  a: "ɐ", b: "q", c: "ɔ", d: "p", e: "ǝ", f: "ɟ", g: "ƃ", h: "ɥ", i: "ᴉ", j: "ɾ", k: "ʞ", l: "l", m: "ɯ", n: "u", o: "o", p: "d", q: "b", r: "ɹ", s: "s", t: "ʇ", u: "n", v: "ʌ", w: "ʍ", x: "x", y: "ʎ", z: "z",
  A: "∀", B: "ꓭ", C: "Ɔ", D: "ꓷ", E: "Ǝ", F: "Ⅎ", G: "⅁", H: "H", I: "I", J: "ſ", K: "ꓘ", L: "˥", M: "W", N: "N", O: "O", P: "Ԁ", Q: "Ό", R: "ꓤ", S: "S", T: "⊥", U: "∩", V: "Λ", W: "M", X: "X", Y: "⅄", Z: "Z",
  а: "ɐ", б: "ƍ", в: "ʚ", г: "ɹ", ґ: "ɹ", д: "ɓ", е: "ǝ", є: "ɘ", ж: "ж", з: "ε", и: "и", і: "ᴉ", ї: "ᴉ", й: "ņ", к: "ʞ", л: "v", м: "w", н: "н", о: "о", п: "u", р: "d", с: "ɔ", т: "ɯ", у: "ʎ", ф: "ф", х: "х", ц: "ǹ", ч: "һ", ш: "m", щ: "m", ь: "q", ю: "oı", я: "ʁ",
  0: "0", 1: "Ɩ", 2: "ᄅ", 3: "Ɛ", 4: "ㄣ", 5: "ϛ", 6: "9", 7: "ㄥ", 8: "8", 9: "6",
  ".": "˙", ",": "'", "'": ",", '"': "„", "?": "¿", "!": "¡", "(": ")", ")": "(", "[": "]", "]": "[", "{": "}", "}": "{", "<": ">", ">": "<", _: "‾", "&": "⅋", ";": "؛",
};

function flip(text) {
  return text
    .split("\n")
    .reverse()
    .map((line) => [...line].reverse().map((char) => pairs[char] ?? pairs[char.toLowerCase()] ?? char).join(""))
    .join("\n");
}

export default function (root) {
  const $ = render(root, `
    <div class="field">
      <label for="input">Текст</label>
      <textarea id="input" rows="5" placeholder="Привіт, як справи?"></textarea>
    </div>
    <div class="field">
      <label for="output">Догори дриґом</label>
      <textarea id="output" rows="5" readonly></textarea>
    </div>
    <div class="actions">
      <button type="button" class="primary" data-copy="output">Скопіювати</button>
    </div>
  `);

  $("#input").addEventListener("input", () => {
    $("#output").value = flip($("#input").value);
  });
  $("#input").focus();
}
