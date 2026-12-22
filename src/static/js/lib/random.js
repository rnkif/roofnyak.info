const words = new Uint32Array(2);
const limit53 = 2 ** 53;

export function randomBelow(n) {
  const limit = limit53 - (limit53 % n);
  for (;;) {
    crypto.getRandomValues(words);
    const value = (words[0] >>> 5) * 2 ** 26 + (words[1] >>> 6);
    if (value < limit) return value % n;
  }
}

export function randomString(alphabet, length) {
  const chars = [...alphabet];
  return Array.from({ length }, () => chars[randomBelow(chars.length)]).join("");
}

export function shuffle(items) {
  const result = [...items];
  for (let i = result.length - 1; i > 0; i--) {
    const j = randomBelow(i + 1);
    [result[i], result[j]] = [result[j], result[i]];
  }
  return result;
}
