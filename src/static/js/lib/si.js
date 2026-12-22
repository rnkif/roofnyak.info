const prefixes = {
  p: 1e-12,
  п: 1e-12,
  n: 1e-9,
  н: 1e-9,
  u: 1e-6,
  µ: 1e-6,
  μ: 1e-6,
  мк: 1e-6,
  m: 1e-3,
  м: 1e-3,
  r: 1,
  R: 1,
  k: 1e3,
  K: 1e3,
  к: 1e3,
  M: 1e6,
  М: 1e6,
  G: 1e9,
  Г: 1e9,
};

const steps = [
  [1e9, "Г"],
  [1e6, "М"],
  [1e3, "к"],
  [1, ""],
  [1e-3, "м"],
  [1e-6, "мк"],
  [1e-9, "н"],
  [1e-12, "п"],
];

export function parseSI(text) {
  const value = text.trim().replace(",", ".").replace(/\s+/g, "");
  if (!value) return NaN;
  const rkm = value.match(/^(\d*)(мк|[pпnнuµμmмrRkKкMМGГ])(\d+)$/);
  if (rkm) return Number(`${rkm[1] || 0}.${rkm[3]}`) * prefixes[rkm[2]];
  const plain = value.match(/^([+-]?(?:\d+\.?\d*|\.\d+)(?:[eE][+-]?\d+)?)(мк|[pпnнuµμmмkKкMМGГ])?$/);
  if (!plain) return NaN;
  return Number(plain[1]) * (plain[2] ? prefixes[plain[2]] : 1);
}

export function formatSI(value, unit, digits = 4) {
  if (!Number.isFinite(value)) return "-";
  if (value === 0) return `0 ${unit}`;
  const abs = Math.abs(value);
  const [factor, prefix] = steps.find(([step]) => abs >= step * (1 - 0.5 * 10 ** -digits)) ?? steps[steps.length - 1];
  const scaled = Number((value / factor).toPrecision(digits));
  return `${String(scaled).replace(".", ",")} ${prefix}${unit}`;
}
