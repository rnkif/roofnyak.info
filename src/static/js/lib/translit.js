const table = {
  а: "a",
  б: "b",
  в: "v",
  г: "h",
  ґ: "g",
  д: "d",
  е: "e",
  є: ["ye", "ie"],
  ж: "zh",
  з: "z",
  и: "y",
  і: "i",
  ї: ["yi", "i"],
  й: ["y", "i"],
  к: "k",
  л: "l",
  м: "m",
  н: "n",
  о: "o",
  п: "p",
  р: "r",
  с: "s",
  т: "t",
  у: "u",
  ф: "f",
  х: "kh",
  ц: "ts",
  ч: "ch",
  ш: "sh",
  щ: "shch",
  ь: "",
  ю: ["yu", "iu"],
  я: ["ya", "ia"],
};

const apostrophes = new Set(["'", "’", "ʼ", "`"]);
const isLetter = (char) => char !== undefined && /\p{L}/u.test(char);
const isUpper = (char) => isLetter(char) && char !== char.toLowerCase();

export function transliterate(text) {
  const chars = [...text];
  return chars
    .map((char, i) => {
      const previous = chars[i - 1];
      const lower = char.toLowerCase();
      if (apostrophes.has(char)) return previous?.toLowerCase() in table ? "" : char;
      if (!(lower in table)) return char;
      let value = table[lower];
      if (Array.isArray(value)) value = isLetter(previous) || apostrophes.has(previous) ? value[1] : value[0];
      if (lower === "г" && previous?.toLowerCase() === "з") value = "gh";
      if (char === lower || !value) return value;
      const neighbour = isLetter(chars[i + 1]) ? chars[i + 1] : previous;
      return isUpper(neighbour) ? value.toUpperCase() : value[0].toUpperCase() + value.slice(1);
    })
    .join("");
}
