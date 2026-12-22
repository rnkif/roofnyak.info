export function jsonErrorPosition(error, text) {
  const lineColumn = error.message.match(/line (\d+) column (\d+)/);
  if (lineColumn) return { line: Number(lineColumn[1]), column: Number(lineColumn[2]) };
  const position = error.message.match(/position (\d+)/);
  const offset = position ? Number(position[1]) : /end of (json )?(input|data)/i.test(error.message) ? text.length : null;
  if (offset === null) return null;
  const lines = text.slice(0, offset).split("\n");
  return { line: lines.length, column: lines[lines.length - 1].length + 1 };
}

export function jsonErrorText(error, text) {
  const where = jsonErrorPosition(error, text);
  return where ? `У JSON помилка: рядок ${where.line}, позиція ${where.column}.` : "У JSON помилка. Перевір дужки, коми і лапки.";
}
