export const delimiters = [
  [",", "Кома"],
  [";", "Крапка з комою"],
  ["\t", "Табуляція"],
  ["|", "Вертикальна риска"],
];

export function parseCsv(text, delimiter) {
  const rows = [];
  let row = [];
  let field = "";
  let quoted = false;
  let i = text.charCodeAt(0) === 0xfeff ? 1 : 0;

  for (; i < text.length; i++) {
    const char = text[i];
    if (quoted) {
      if (char === '"' && text[i + 1] === '"') {
        field += '"';
        i++;
      } else if (char === '"') {
        quoted = false;
      } else {
        field += char;
      }
    } else if (char === '"' && field === "") {
      quoted = true;
    } else if (char === delimiter) {
      row.push(field);
      field = "";
    } else if (char === "\n" || char === "\r") {
      if (char === "\r" && text[i + 1] === "\n") i++;
      row.push(field);
      rows.push(row);
      row = [];
      field = "";
    } else {
      field += char;
    }
  }
  if (field !== "" || row.length) {
    row.push(field);
    rows.push(row);
  }
  return rows;
}

export function detectDelimiter(text) {
  const sample = text.slice(0, 20000);
  let best = ",";
  let bestScore = 0;
  for (const [delimiter] of delimiters) {
    const rows = parseCsv(sample, delimiter).slice(0, 20);
    if (rows.length > 1 && sample.length === 20000) rows.pop();
    const widths = rows.map((row) => row.length);
    const width = widths[0] ?? 0;
    if (width < 2) continue;
    const consistent = widths.filter((w) => w === width).length / widths.length;
    const score = consistent * width;
    if (score > bestScore) {
      best = delimiter;
      bestScore = score;
    }
  }
  return best;
}

export function toCsv(rows, delimiter) {
  return rows
    .map((row) =>
      row
        .map((value) => {
          const text = value === null || value === undefined ? "" : String(value);
          return text.includes(delimiter) || /["\r\n]/.test(text) || text !== text.trim() ? `"${text.replace(/"/g, '""')}"` : text;
        })
        .join(delimiter),
    )
    .join("\n");
}
